import { useSyncExternalStore } from 'react';

import type { ActivityEntry, PackageStatus, WarehousePackage } from '../models/package.model';

import type { PackageRepository } from './packageRepository';

/** Origen de los datos que muestra la interfaz. */
export type DataSource = 'local' | 'loading' | 'remote' | 'error';

function createMock(): readonly WarehousePackage[] {
  const packages: readonly WarehousePackage[] = [
    {
      id: '3f8a1c52-7b3e-4d19-9a6c-0e5d2b7f1a01',
      trackingCode: 'LTK-0001-ES',
      destinationHub: 'Madrid - Coslada',
      weightKg: 4.2,
      priority: 'CRITICAL',
      status: 'IN_TRANSIT',
      timestamp: new Date('2026-03-02T08:15:00Z'),
    },
    {
      id: '9b2e4d70-1c6a-4f83-8d52-6a1f3c9e2b02',
      trackingCode: 'LTK-0002-ES',
      destinationHub: 'Barcelona - El Prat',
      weightKg: 12.75,
      priority: 'STANDARD',
      status: 'INSPECTED',
      timestamp: new Date('2026-03-02T09:40:00Z'),
    },
    {
      id: 'c41d7e96-5a28-4b0f-a3e1-2d8c6f4b7a03',
      trackingCode: 'LTK-0003-ES',
      destinationHub: 'Valencia - Silla',
      weightKg: 0.8,
      priority: 'LOW',
      status: 'REJECTED',
      timestamp: new Date('2026-03-02T10:05:00Z'),
    },
    {
      id: '7d5f0a38-e2b4-4c61-b9a7-8f3e1d6c5b04',
      trackingCode: 'LTK-0004-ES',
      destinationHub: 'Sevilla - La Rinconada',
      weightKg: 23.4,
      priority: 'CRITICAL',
      status: 'INSPECTED',
      timestamp: new Date('2026-03-03T07:30:00Z'),
    },
    {
      id: 'a86c3b14-9d07-4e52-8c1a-5b2f7e0d9c05',
      trackingCode: 'LTK-0005-ES',
      destinationHub: 'Bilbao - Zamudio',
      weightKg: 7.1,
      priority: 'STANDARD',
      status: 'IN_TRANSIT',
      timestamp: new Date('2026-03-03T11:20:00Z'),
    },
    {
      id: '2e9b6f81-4a3d-4c75-b0e8-1c7a5d3f8b06',
      trackingCode: 'LTK-0006-ES',
      destinationHub: 'Zaragoza - Plaza',
      weightKg: 15.0,
      priority: 'LOW',
      status: 'IN_TRANSIT',
      timestamp: new Date('2026-03-03T13:50:00Z'),
    },
    {
      id: 'f07a4d25-b81c-4e93-9d60-3a9e2c5b1f07',
      trackingCode: 'LTK-0007-ES',
      destinationHub: 'Málaga - Guadalhorce',
      weightKg: 2.35,
      priority: 'CRITICAL',
      status: 'REJECTED',
      timestamp: new Date('2026-03-04T08:00:00Z'),
    },
    {
      id: '5c1e8a97-3f64-4b28-a7d5-9e0b4f6a2d08',
      trackingCode: 'LTK-0008-ES',
      destinationHub: 'A Coruña - Sabón',
      weightKg: 9.9,
      priority: 'STANDARD',
      status: 'INSPECTED',
      timestamp: new Date('2026-03-04T12:25:00Z'),
    },
  ];
  return Object.freeze(packages.map((p) => Object.freeze(p)));
}

/**
 * Estado privado del módulo; los arrays nunca se mutan, solo se reemplazan por una
 * copia nueva en `updateStatus` y `undoLast`.
 */
let state: readonly WarehousePackage[] = createMock();
let history: readonly ActivityEntry[] = Object.freeze([]);
let entrySeq = 0;
let source: DataSource = 'local';
let repository: PackageRepository | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function setStatus(id: string, status: PackageStatus): void {
  state = Object.freeze(state.map((p) => (p.id === id ? Object.freeze({ ...p, status }) : p)));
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

/** Origen actual de los datos (mock local, cargando, base de datos o error). */
export function getDataSourceSnapshot(): DataSource {
  return source;
}

/**
 * Conecta el store a un repositorio persistente: carga los paquetes y, desde
 * ese momento, cada cambio de estado se guarda también en la base de datos.
 * Si la carga falla se conservan los datos locales y el origen pasa a 'error'.
 */
export async function connectRepository(repo: PackageRepository): Promise<void> {
  source = 'loading';
  notify();
  try {
    const remote = await repo.list();
    state = Object.freeze([...remote]);
    history = Object.freeze([]);
    repository = repo;
    source = 'remote';
  } catch {
    repository = null;
    source = 'error';
  }
  notify();
}

/** Guarda el cambio en remoto; si falla, deshace el cambio optimista de esa entrada. */
function persist(entry: ActivityEntry, status: PackageStatus, rollback: () => void): void {
  if (!repository) return;
  repository.setStatus(entry.packageId, status).catch(() => {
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
  persist(entry, newStatus, () => {
    setStatus(id, entry.from);
    history = Object.freeze(history.filter((h) => h.id !== entry.id));
  });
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
  persist(last, last.from, () => {
    setStatus(last.packageId, last.to);
    history = Object.freeze([...history, last]);
  });
  return last;
}

/** Restablece el mock inicial y vacía el historial (uso en tests). */
export function resetStore(): void {
  state = createMock();
  history = Object.freeze([]);
  entrySeq = 0;
  source = 'local';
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

/** Hook de lectura reactiva del origen de los datos. */
export function useDataSource(): DataSource {
  return useSyncExternalStore(subscribe, getDataSourceSnapshot);
}
