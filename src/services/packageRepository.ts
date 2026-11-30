import type { SupabaseClient } from '@supabase/supabase-js';

import type { PackagePriority, PackageStatus, WarehousePackage } from '../models/package.model';

/** Contrato de persistencia de paquetes: el store no sabe qué base de datos hay detrás. */
export interface PackageRepository {
  list(): Promise<readonly WarehousePackage[]>;
  setStatus(id: string, status: PackageStatus): Promise<void>;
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

const COLUMNS = 'id, tracking_code, destination_hub, weight_kg, priority, status, timestamp';

/** Adaptador de Supabase (PostgREST). La política RLS solo permite leer y cambiar `status`. */
export function createSupabaseRepository(client: SupabaseClient): PackageRepository {
  return {
    async list() {
      const { data, error } = await client.from('packages').select(COLUMNS).order('timestamp');
      if (error) throw new Error(`Supabase: ${error.message}`);
      const rows: readonly unknown[] = data ?? [];
      return Object.freeze(rows.map(rowToPackage).filter((p): p is WarehousePackage => p !== null));
    },
    async setStatus(id, status) {
      const { error } = await client.from('packages').update({ status }).eq('id', id);
      if (error) throw new Error(`Supabase: ${error.message}`);
    },
  };
}
