/**
 * Datos y repositorio falso SOLO para los tests unitarios.
 * La aplicación no importa este archivo: en ejecución todo se carga desde Supabase.
 * Replica el contenido de supabase/seed.sql y de la migración de hubs.
 */
import type { PackageNote, PackageStatus, WarehousePackage } from '../models/package.model';
import type { HubRecord, LonLat } from '../services/hubs';
import type { ActivityRecord, PackageRepository } from '../services/packageRepository';
import { connectRepository, resetStore } from '../services/packageStore';

function pkg(
  id: string,
  n: number,
  destinationHub: string,
  weightKg: number,
  priority: WarehousePackage['priority'],
  status: PackageStatus,
  iso: string,
): WarehousePackage {
  return Object.freeze({
    id,
    trackingCode: `LTK-${String(n).padStart(4, '0')}-ES`,
    destinationHub,
    weightKg,
    priority,
    status,
    timestamp: new Date(iso),
  });
}

export const TEST_PACKAGES: readonly WarehousePackage[] = Object.freeze([
  pkg(
    '3f8a1c52-7b3e-4d19-9a6c-0e5d2b7f1a01',
    1,
    'Madrid - Coslada',
    4.2,
    'CRITICAL',
    'IN_TRANSIT',
    '2026-03-02T08:15:00Z',
  ),
  pkg(
    '9b2e4d70-1c6a-4f83-8d52-6a1f3c9e2b02',
    2,
    'Barcelona - El Prat',
    12.75,
    'STANDARD',
    'INSPECTED',
    '2026-03-02T09:40:00Z',
  ),
  pkg('c41d7e96-5a28-4b0f-a3e1-2d8c6f4b7a03', 3, 'Valencia - Silla', 0.8, 'LOW', 'REJECTED', '2026-03-02T10:05:00Z'),
  pkg(
    '7d5f0a38-e2b4-4c61-b9a7-8f3e1d6c5b04',
    4,
    'Sevilla - La Rinconada',
    23.4,
    'CRITICAL',
    'INSPECTED',
    '2026-03-03T07:30:00Z',
  ),
  pkg(
    'a86c3b14-9d07-4e52-8c1a-5b2f7e0d9c05',
    5,
    'Bilbao - Zamudio',
    7.1,
    'STANDARD',
    'IN_TRANSIT',
    '2026-03-03T11:20:00Z',
  ),
  pkg('2e9b6f81-4a3d-4c75-b0e8-1c7a5d3f8b06', 6, 'Zaragoza - Plaza', 15.0, 'LOW', 'IN_TRANSIT', '2026-03-03T13:50:00Z'),
  pkg(
    'f07a4d25-b81c-4e93-9d60-3a9e2c5b1f07',
    7,
    'Málaga - Guadalhorce',
    2.35,
    'CRITICAL',
    'REJECTED',
    '2026-03-04T08:00:00Z',
  ),
  pkg(
    '5c1e8a97-3f64-4b28-a7d5-9e0b4f6a2d08',
    8,
    'A Coruña - Sabón',
    9.9,
    'STANDARD',
    'INSPECTED',
    '2026-03-04T12:25:00Z',
  ),
]);

function hub(
  id: string,
  name: string,
  short: string,
  lon: number,
  lat: number,
  label: HubRecord['label'],
  routeBend: number,
  isCenter = false,
): HubRecord {
  const geo: LonLat = Object.freeze([lon, lat]);
  return Object.freeze({ id, name, short, geo, isCenter, label, routeBend });
}

export const TEST_HUBS: readonly HubRecord[] = Object.freeze([
  hub('madrid', 'Madrid - Coslada', 'MAD', -3.56, 40.42, { dx: -16, dy: -16, anchor: 'end' }, 0, true),
  hub('barcelona', 'Barcelona - El Prat', 'BCN', 2.08, 41.3, { dx: 12, dy: -10, anchor: 'start' }, 24),
  hub('valencia', 'Valencia - Silla', 'VLC', -0.41, 39.36, { dx: 14, dy: 4, anchor: 'start' }, 16),
  hub('sevilla', 'Sevilla - La Rinconada', 'SVQ', -5.98, 37.49, { dx: -14, dy: 4, anchor: 'end' }, -20),
  hub('bilbao', 'Bilbao - Zamudio', 'BIO', -2.86, 43.28, { dx: 0, dy: -16, anchor: 'middle' }, -18),
  hub('zaragoza', 'Zaragoza - Plaza', 'ZAZ', -0.99, 41.63, { dx: 14, dy: 4, anchor: 'start' }, -16),
  hub('malaga', 'Málaga - Guadalhorce', 'AGP', -4.48, 36.68, { dx: 14, dy: 8, anchor: 'start' }, 18),
  hub('coruna', 'A Coruña - Sabón', 'LCG', -8.49, 43.32, { dx: 0, dy: -16, anchor: 'middle' }, -22),
]);

export interface FakeRepository {
  readonly repo: PackageRepository;
  /** Cambios de estado registrados (equivale a filas insertadas en package_activity). */
  readonly recorded: ActivityRecord[];
  /** Ids de los cambios deshechos (filas borradas de package_activity). */
  readonly undone: string[];
  readonly notesAdded: PackageNote[];
  readonly created: WarehousePackage[];
  readonly hubs: { id: string; hub: string }[];
}

interface FakeOptions {
  readonly failWrites?: boolean;
  readonly activity?: readonly ActivityRecord[];
  readonly notes?: readonly PackageNote[];
}

/** Repositorio en memoria que registra las escrituras; con `failWrites` todas fallan. */
export function fakeRepository(
  packages: readonly WarehousePackage[] = TEST_PACKAGES,
  options: FakeOptions = {},
): FakeRepository {
  const recorded: ActivityRecord[] = [];
  const undone: string[] = [];
  const notesAdded: PackageNote[] = [];
  const created: WarehousePackage[] = [];
  const hubs: { id: string; hub: string }[] = [];
  const result = (): Promise<void> => (options.failWrites ? Promise.reject(new Error('sin red')) : Promise.resolve());
  const repo: PackageRepository = {
    list: () => Promise.resolve(packages),
    listHubs: () => Promise.resolve(TEST_HUBS),
    listActivity: () => Promise.resolve(options.activity ?? []),
    listNotes: () => Promise.resolve(options.notes ?? []),
    recordStatusChange: (entry) => {
      recorded.push(entry);
      return result();
    },
    undoStatusChange: (id) => {
      undone.push(id);
      return result();
    },
    addNote: (note) => {
      notesAdded.push(note);
      return result();
    },
    create: (p) => {
      created.push(p);
      return result();
    },
    setHub: (id, h) => {
      hubs.push({ id, hub: h });
      return result();
    },
  };
  return { repo, recorded, undone, notesAdded, created, hubs };
}

/** Deja el store como tras cargar la base de datos de prueba. */
export async function loadTestData(): Promise<FakeRepository> {
  resetStore();
  const fake = fakeRepository();
  await connectRepository(fake.repo);
  return fake;
}
