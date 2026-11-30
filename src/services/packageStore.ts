import { useSyncExternalStore } from 'react';

import type {
  ActivityEntry,
  NewPackageInput,
  PackageNote,
  PackageStatus,
  WarehousePackage,
} from '../models/package.model';

import { buildHubs } from './hubs';
import type { HubDef } from './hubs';
import type { PackageRepository } from './packageRepository';

/**
 * Origen de los datos que muestra la interfaz. La app no lleva datos propios:
 * 'none' significa que no hay base de datos configurada y la lista está vacía.
 */
export type DataSource = 'none' | 'loading' | 'remote' | 'error';

const EMPTY_PACKAGES: readonly WarehousePackage[] = Object.freeze([]);
const EMPTY_HUBS: readonly HubDef[] = Object.freeze([]);

/**
 * Estado privado del módulo; los arrays nunca se mutan, solo se reemplazan por una
 * copia nueva en cada operación. Empieza vacío: todo se carga desde Supabase.
 */
let state: readonly WarehousePackage[] = EMPTY_PACKAGES;
let hubs: readonly HubDef[] = EMPTY_HUBS;
let history: readonly ActivityEntry[] = Object.freeze([]);
/** Notas de inspección: viven solo en memoria durante el turno (no se guardan en Supabase). */
let notes: readonly PackageNote[] = Object.freeze([]);
let entrySeq = 0;
let pkgSeq = 0;
let noteSeq = 0;
let source: DataSource = 'none';
let repository: PackageRepository | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function setStatus(id: string, status: PackageStatus): void {
  state = Object.freeze(state.map((p) => (p.id === id ? Object.freeze({ ...p, status }) : p)));
}

function setHub(id: string, destinationHub: string): void {
  state = Object.freeze(state.map((p) => (p.id === id ? Object.freeze({ ...p, destinationHub }) : p)));
}

/** Mayor número secuencial de los códigos LTK-XXXX-ES cargados (para continuar la serie). */
function highestTrackingSeq(packages: readonly WarehousePackage[]): number {
  return packages.reduce((max, p) => {
    const match = /^LTK-(\d{4})-ES$/.exec(p.trackingCode);
    return match?.[1] ? Math.max(max, Number(match[1])) : max;
  }, 0);
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSnapshot(): readonly WarehousePackage[] {
  return state;
}

/** Historial cronológico (el más antiguo primero) de cambios de estado. */
export function getActivitySnapshot(): readonly ActivityEntry[] {
  return history;
}

/** Catálogo de hubs cargado de la base de datos. */
export function getHubsSnapshot(): readonly HubDef[] {
  return hubs;
}

/** Notas de inspección registradas por los operarios durante el turno. */
export function getNotesSnapshot(): readonly PackageNote[] {
  return notes;
}

/** Origen actual de los datos (sin base de datos, cargando, base de datos o error). */
export function getDataSourceSnapshot(): DataSource {
  return source;
}

/**
 * Conecta el store a un repositorio persistente: carga los paquetes y, desde
 * ese momento, cada cambio de estado, alta o desvío se guarda también en la base de datos.
 * Si la carga falla, la lista queda como estaba (vacía al arrancar) y el origen pasa a 'error'.
 */
export async function connectRepository(repo: PackageRepository): Promise<void> {
  source = 'loading';
  notify();
  try {
    const [remote, hubRecords] = await Promise.all([repo.list(), repo.listHubs()]);
    state = Object.freeze([...remote]);
    hubs = buildHubs(hubRecords);
    history = Object.freeze([]);
    pkgSeq = highestTrackingSeq(remote);
    repository = repo;
    source = 'remote';
  } catch {
    repository = null;
    source = 'error';
  }
  notify();
}

/**
 * Ejecuta una escritura remota tras el cambio optimista local. Sin repositorio no hace nada;
 * si la escritura falla, aplica `rollback`, marca el origen como 'error' y notifica.
 */
function persist(write: (repo: PackageRepository) => Promise<void>, rollback: () => void): void {
  if (!repository) return;
  write(repository).catch(() => {
    rollback();
    source = 'error';
    notify();
  });
}

/**
 * Cambia el estado de un paquete sin mutar y lo registra en el historial.
 * Un id inexistente o un estado idéntico al actual no hacen nada.
 */
export function updateStatus(id: string, newStatus: PackageStatus): void {
  const current = state.find((p) => p.id === id);
  if (!current || current.status === newStatus) {
    return;
  }
  entrySeq += 1;
  const entry: ActivityEntry = Object.freeze({
    id: `act-${entrySeq}`,
    packageId: current.id,
    trackingCode: current.trackingCode,
    from: current.status,
    to: newStatus,
    at: new Date(),
  });
  setStatus(id, newStatus);
  history = Object.freeze([...history, entry]);
  notify();
  persist(
    (repo) => repo.setStatus(id, newStatus),
    () => {
      setStatus(id, entry.from);
      history = Object.freeze(history.filter((h) => h.id !== entry.id));
    },
  );
}

/** Registra un nuevo paquete en tránsito con código secuencial LTK-XXXX-ES. */
export function addPackage(input: NewPackageInput): WarehousePackage {
  pkgSeq += 1;
  const weight = Math.max(0.1, Math.round(input.weightKg * 100) / 100);
  const created: WarehousePackage = Object.freeze({
    id: crypto.randomUUID(),
    trackingCode: `LTK-${String(pkgSeq).padStart(4, '0')}-ES`,
    destinationHub: input.destinationHub.trim(),
    weightKg: weight,
    priority: input.priority,
    status: 'IN_TRANSIT',
    timestamp: new Date(),
  });
  state = Object.freeze([created, ...state]);
  notify();
  persist(
    (repo) => repo.create(created),
    () => {
      state = Object.freeze(state.filter((p) => p.id !== created.id));
    },
  );
  return created;
}

/** Reasigna el hub de destino de un paquete existente sin mutarlo. */
export function reroutePackage(id: string, destinationHub: string): void {
  const target = state.find((p) => p.id === id);
  const cleanHub = destinationHub.trim();
  if (!target || !cleanHub || target.destinationHub === cleanHub) {
    return;
  }
  const previousHub = target.destinationHub;
  setHub(id, cleanHub);
  notify();
  persist(
    (repo) => repo.setHub(id, cleanHub),
    () => setHub(id, previousHub),
  );
}

/** Añade una nota de inspección con marca temporal (solo en memoria del turno). */
export function addNote(packageId: string, text: string): void {
  const clean = text.trim();
  if (!clean || !state.some((p) => p.id === packageId)) {
    return;
  }
  noteSeq += 1;
  const note: PackageNote = Object.freeze({
    id: `note-${noteSeq}`,
    packageId,
    text: clean,
    at: new Date(),
  });
  notes = Object.freeze([note, ...notes]);
  notify();
}

/** Revierte el último cambio registrado y lo retira del historial. Devuelve la entrada revertida. */
export function undoLast(): ActivityEntry | undefined {
  const last = history[history.length - 1];
  if (!last) {
    return undefined;
  }
  setStatus(last.packageId, last.from);
  history = Object.freeze(history.slice(0, -1));
  notify();
  persist(
    (repo) => repo.setStatus(last.packageId, last.from),
    () => {
      setStatus(last.packageId, last.to);
      history = Object.freeze([...history, last]);
    },
  );
  return last;
}

/**
 * Reinicia el turno: vacía historial y notas y vuelve a cargar los paquetes tal como
 * están guardados en la base de datos. Sin base de datos la lista queda vacía.
 */
export async function resetShift(): Promise<void> {
  history = Object.freeze([]);
  notes = Object.freeze([]);
  entrySeq = 0;
  noteSeq = 0;
  const repo = repository;
  if (!repo) {
    state = EMPTY_PACKAGES;
    pkgSeq = 0;
    notify();
    return;
  }
  notify();
  await connectRepository(repo);
}

/** Vacía todo el estado y desconecta la base de datos (uso en tests). */
export function resetStore(): void {
  state = EMPTY_PACKAGES;
  hubs = EMPTY_HUBS;
  history = Object.freeze([]);
  notes = Object.freeze([]);
  entrySeq = 0;
  pkgSeq = 0;
  noteSeq = 0;
  source = 'none';
  repository = null;
  notify();
}

/** Hook de lectura reactiva de los paquetes. */
export function usePackages(): readonly WarehousePackage[] {
  return useSyncExternalStore(subscribe, getSnapshot);
}

/** Hook de lectura reactiva del historial de cambios. */
export function useActivity(): readonly ActivityEntry[] {
  return useSyncExternalStore(subscribe, getActivitySnapshot);
}

/** Hook de lectura reactiva del catálogo de hubs. */
export function useHubs(): readonly HubDef[] {
  return useSyncExternalStore(subscribe, getHubsSnapshot);
}

/** Hook de lectura reactiva de las notas de inspección. */
export function useNotes(): readonly PackageNote[] {
  return useSyncExternalStore(subscribe, getNotesSnapshot);
}

/** Hook de lectura reactiva del origen de los datos. */
export function useDataSource(): DataSource {
  return useSyncExternalStore(subscribe, getDataSourceSnapshot);
}
