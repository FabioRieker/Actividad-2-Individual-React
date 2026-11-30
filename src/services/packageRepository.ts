import type { SupabaseClient } from '@supabase/supabase-js';

import type {
  ActivityEntry,
  PackageNote,
  PackagePriority,
  PackageStatus,
  WarehousePackage,
} from '../models/package.model';

import type { HubRecord, LabelPlacement, LonLat } from './hubs';

/** Cambio de estado tal como se guarda en `package_activity` (sin datos derivados del paquete). */
export type ActivityRecord = Omit<ActivityEntry, 'trackingCode'>;

/** Contrato de persistencia de paquetes: el store no sabe qué base de datos hay detrás. */
export interface PackageRepository {
  list(): Promise<readonly WarehousePackage[]>;
  listHubs(): Promise<readonly HubRecord[]>;
  /** Historial completo, del cambio más antiguo al más reciente. */
  listActivity(): Promise<readonly ActivityRecord[]>;
  /** Notas de inspección, de la más reciente a la más antigua. */
  listNotes(): Promise<readonly PackageNote[]>;
  /** Registra un cambio de estado; la base de datos lo aplica al paquete en la misma operación. */
  recordStatusChange(entry: ActivityRecord): Promise<void>;
  /** Deshace un cambio registrado: la base de datos devuelve el paquete al estado anterior. */
  undoStatusChange(entryId: string): Promise<void>;
  addNote(note: PackageNote): Promise<void>;
  create(pkg: WarehousePackage): Promise<void>;
  setHub(id: string, destinationHub: string): Promise<void>;
}

const PRIORITIES: readonly PackagePriority[] = ['CRITICAL', 'STANDARD', 'LOW'];
const STATUSES: readonly PackageStatus[] = ['IN_TRANSIT', 'INSPECTED', 'REJECTED'];

function isPriority(value: unknown): value is PackagePriority {
  return PRIORITIES.some((p) => p === value);
}

export function isPackageStatus(value: unknown): value is PackageStatus {
  return STATUSES.some((s) => s === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Postgres devuelve `numeric` como número o como texto según la versión de PostgREST. */
function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Convierte una fila de la tabla `packages` (snake_case) al modelo de la app.
 * Valida cada campo en tiempo de ejecución: una fila corrupta se descarta (null)
 * en lugar de llegar a la interfaz con tipos falsos.
 */
export function rowToPackage(row: unknown): WarehousePackage | null {
  if (!isRecord(row)) return null;
  const { id, tracking_code, destination_hub, weight_kg, priority, status, timestamp } = row;
  const weightKg = toNumber(weight_kg);
  const date = typeof timestamp === 'string' ? new Date(timestamp) : null;
  if (
    typeof id !== 'string' ||
    typeof tracking_code !== 'string' ||
    typeof destination_hub !== 'string' ||
    weightKg === null ||
    !isPriority(priority) ||
    !isPackageStatus(status) ||
    date === null ||
    Number.isNaN(date.getTime())
  ) {
    return null;
  }
  return Object.freeze({
    id,
    trackingCode: tracking_code,
    destinationHub: destination_hub,
    weightKg,
    priority,
    status,
    timestamp: date,
  });
}

function toDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Convierte una fila de `package_activity`; null si algún campo no es válido. */
export function rowToActivity(row: unknown): ActivityRecord | null {
  if (!isRecord(row)) return null;
  const { id, package_id, from_status, to_status, at } = row;
  const date = toDate(at);
  if (
    typeof id !== 'string' ||
    typeof package_id !== 'string' ||
    !isPackageStatus(from_status) ||
    !isPackageStatus(to_status) ||
    date === null
  ) {
    return null;
  }
  return Object.freeze({ id, packageId: package_id, from: from_status, to: to_status, at: date });
}

/** Convierte una fila de `package_notes`; null si algún campo no es válido. */
export function rowToNote(row: unknown): PackageNote | null {
  if (!isRecord(row)) return null;
  const { id, package_id, text, at } = row;
  const date = toDate(at);
  if (typeof id !== 'string' || typeof package_id !== 'string' || typeof text !== 'string' || date === null) {
    return null;
  }
  return Object.freeze({ id, packageId: package_id, text, at: date });
}

const ANCHORS: readonly LabelPlacement['anchor'][] = ['start', 'middle', 'end'];

function isAnchor(value: unknown): value is LabelPlacement['anchor'] {
  return ANCHORS.some((a) => a === value);
}

/** Convierte una fila de la tabla `hubs` al catálogo de la app; null si algún campo no es válido. */
export function rowToHub(row: unknown): HubRecord | null {
  if (!isRecord(row)) return null;
  const { id, name, iata, lon, lat, is_center, label_dx, label_dy, label_anchor, route_bend } = row;
  const lonN = toNumber(lon);
  const latN = toNumber(lat);
  const dx = toNumber(label_dx);
  const dy = toNumber(label_dy);
  const bend = toNumber(route_bend);
  if (
    typeof id !== 'string' ||
    typeof name !== 'string' ||
    typeof iata !== 'string' ||
    typeof is_center !== 'boolean' ||
    !isAnchor(label_anchor) ||
    lonN === null ||
    latN === null ||
    dx === null ||
    dy === null ||
    bend === null
  ) {
    return null;
  }
  const geo: LonLat = Object.freeze([lonN, latN]);
  return Object.freeze({
    id,
    name,
    short: iata,
    geo,
    isCenter: is_center,
    label: Object.freeze({ dx, dy, anchor: label_anchor }),
    routeBend: bend,
  });
}

const HUB_COLUMNS = 'id, name, iata, lon, lat, is_center, label_dx, label_dy, label_anchor, route_bend';

const COLUMNS = 'id, tracking_code, destination_hub, weight_kg, priority, status, timestamp';

/**
 * Adaptador de Supabase (PostgREST). Las políticas RLS permiten leer, dar de alta paquetes
 * en tránsito, cambiar `destination_hub`, registrar o deshacer (24 h) cambios de estado y
 * añadir notas. El estado de un paquete solo cambia a través del historial.
 */
export function createSupabaseRepository(client: SupabaseClient): PackageRepository {
  return {
    async list() {
      const { data, error } = await client.from('packages').select(COLUMNS).order('timestamp');
      if (error) throw new Error(`Supabase: ${error.message}`);
      const rows: readonly unknown[] = data ?? [];
      return Object.freeze(rows.map(rowToPackage).filter((p): p is WarehousePackage => p !== null));
    },
    async listHubs() {
      const { data, error } = await client
        .from('hubs')
        .select(HUB_COLUMNS)
        .order('is_center', { ascending: false })
        .order('name');
      if (error) throw new Error(`Supabase: ${error.message}`);
      const rows: readonly unknown[] = data ?? [];
      return Object.freeze(rows.map(rowToHub).filter((h): h is HubRecord => h !== null));
    },
    async listActivity() {
      const { data, error } = await client
        .from('package_activity')
        .select('id, package_id, from_status, to_status, at')
        .order('at');
      if (error) throw new Error(`Supabase: ${error.message}`);
      const rows: readonly unknown[] = data ?? [];
      return Object.freeze(rows.map(rowToActivity).filter((a): a is ActivityRecord => a !== null));
    },
    async listNotes() {
      const { data, error } = await client
        .from('package_notes')
        .select('id, package_id, text, at')
        .order('at', { ascending: false });
      if (error) throw new Error(`Supabase: ${error.message}`);
      const rows: readonly unknown[] = data ?? [];
      return Object.freeze(rows.map(rowToNote).filter((n): n is PackageNote => n !== null));
    },
    async recordStatusChange(entry) {
      const { error } = await client.from('package_activity').insert({
        id: entry.id,
        package_id: entry.packageId,
        from_status: entry.from,
        to_status: entry.to,
      });
      if (error) throw new Error(`Supabase: ${error.message}`);
    },
    async undoStatusChange(entryId) {
      // select() devuelve las filas borradas: si RLS no deja borrar (más de 24 h) llega vacío
      const { data, error } = await client.from('package_activity').delete().eq('id', entryId).select('id');
      if (error) throw new Error(`Supabase: ${error.message}`);
      if (!data || data.length === 0) throw new Error('Supabase: el cambio ya no se puede deshacer');
    },
    async addNote(note) {
      const { error } = await client.from('package_notes').insert({
        id: note.id,
        package_id: note.packageId,
        text: note.text,
      });
      if (error) throw new Error(`Supabase: ${error.message}`);
    },
    async create(pkg) {
      const { error } = await client.from('packages').insert({
        id: pkg.id,
        tracking_code: pkg.trackingCode,
        destination_hub: pkg.destinationHub,
        weight_kg: pkg.weightKg,
        priority: pkg.priority,
        status: pkg.status,
        timestamp: pkg.timestamp.toISOString(),
      });
      if (error) throw new Error(`Supabase: ${error.message}`);
    },
    async setHub(id, destinationHub) {
      const { error } = await client.from('packages').update({ destination_hub: destinationHub }).eq('id', id);
      if (error) throw new Error(`Supabase: ${error.message}`);
    },
  };
}
