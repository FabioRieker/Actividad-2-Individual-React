import { beforeEach, describe, expect, it } from 'vitest';

import type { WarehousePackage } from '../models/package.model';
import { TEST_HUBS, TEST_PACKAGES, fakeRepository } from '../test/fixtures';

import { rowToHub, rowToPackage } from './packageRepository';
import {
  addPackage,
  connectRepository,
  getActivitySnapshot,
  getDataSourceSnapshot,
  getNotesSnapshot,
  getSnapshot,
  addNote,
  reroutePackage,
  resetShift,
  resetStore,
  undoLast,
  updateStatus,
} from './packageStore';

const ROW = {
  id: '3f8a1c52-7b3e-4d19-9a6c-0e5d2b7f1a01',
  tracking_code: 'LTK-0001-ES',
  destination_hub: 'Madrid - Coslada',
  weight_kg: '4.20',
  priority: 'CRITICAL',
  status: 'IN_TRANSIT',
  timestamp: '2026-03-02T08:15:00+00:00',
};

describe('rowToPackage', () => {
  it('convierte una fila snake_case al modelo y acepta numeric como texto', () => {
    const pkg = rowToPackage(ROW);
    expect(pkg).toEqual({
      id: ROW.id,
      trackingCode: 'LTK-0001-ES',
      destinationHub: 'Madrid - Coslada',
      weightKg: 4.2,
      priority: 'CRITICAL',
      status: 'IN_TRANSIT',
      timestamp: new Date('2026-03-02T08:15:00Z'),
    });
    expect(Object.isFrozen(pkg)).toBe(true);
  });

  it.each([
    ['prioridad desconocida', { ...ROW, priority: 'URGENT' }],
    ['estado desconocido', { ...ROW, status: 'LOST' }],
    ['peso no numérico', { ...ROW, weight_kg: 'mucho' }],
    ['fecha inválida', { ...ROW, timestamp: 'ayer' }],
    ['id ausente', { ...ROW, id: undefined }],
    ['no es objeto', 'fila'],
  ])('descarta filas con %s', (_caso, row) => {
    expect(rowToPackage(row)).toBeNull();
  });
});

describe('rowToHub', () => {
  const HUB_ROW = {
    id: 'bilbao',
    name: 'Bilbao - Zamudio',
    iata: 'BIO',
    lon: '-2.8600',
    lat: '43.2800',
    is_center: false,
    label_dx: 0,
    label_dy: -16,
    label_anchor: 'middle',
    route_bend: '-18.00',
  };

  it('convierte una fila de hubs al catálogo', () => {
    expect(rowToHub(HUB_ROW)).toEqual({
      id: 'bilbao',
      name: 'Bilbao - Zamudio',
      short: 'BIO',
      geo: [-2.86, 43.28],
      isCenter: false,
      label: { dx: 0, dy: -16, anchor: 'middle' },
      routeBend: -18,
    });
  });

  it.each([
    ['ancla desconocida', { ...HUB_ROW, label_anchor: 'left' }],
    ['longitud no numérica', { ...HUB_ROW, lon: 'oeste' }],
    ['is_center no booleano', { ...HUB_ROW, is_center: 'no' }],
  ])('descarta filas con %s', (_caso, row) => {
    expect(rowToHub(row)).toBeNull();
  });
});

function first(): WarehousePackage {
  const pkg = getSnapshot()[0];
  if (!pkg) throw new Error('store vacío');
  return pkg;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('packageStore conectado a un repositorio', () => {
  beforeEach(() => {
    resetStore();
  });

  it('carga los paquetes remotos y marca el origen como remoto', async () => {
    const remote = [rowToPackage(ROW)].filter((p): p is WarehousePackage => p !== null);
    const { repo } = fakeRepository(remote);
    expect(getDataSourceSnapshot()).toBe('none');
    await connectRepository(repo);
    expect(getSnapshot()).toEqual(remote);
    expect(getDataSourceSnapshot()).toBe('remote');
  });

  it('si la carga falla la lista sigue vacía y el origen pasa a error', async () => {
    const before = getSnapshot();
    await connectRepository({
      list: () => Promise.reject(new Error('caída')),
      listHubs: () => Promise.resolve(TEST_HUBS),
      setStatus: () => Promise.resolve(),
      create: () => Promise.resolve(),
      setHub: () => Promise.resolve(),
    });
    expect(getSnapshot()).toBe(before);
    expect(getDataSourceSnapshot()).toBe('error');
  });

  it('guarda cada cambio y cada deshacer en el repositorio', async () => {
    const { repo, writes } = fakeRepository(TEST_PACKAGES);
    await connectRepository(repo);
    const target = first();
    updateStatus(target.id, 'REJECTED');
    undoLast();
    expect(writes).toEqual([
      { id: target.id, status: 'REJECTED' },
      { id: target.id, status: target.status },
    ]);
  });

  it('revierte el cambio optimista si la escritura falla', async () => {
    const { repo } = fakeRepository(TEST_PACKAGES, true);
    await connectRepository(repo);
    const target = first();
    updateStatus(target.id, 'REJECTED');
    expect(first().status).toBe('REJECTED');
    await flush();
    expect(first().status).toBe(target.status);
    expect(getActivitySnapshot()).toHaveLength(0);
    expect(getDataSourceSnapshot()).toBe('error');
  });

  it('guarda las altas continuando la serie de códigos cargada', async () => {
    const { repo, created } = fakeRepository(TEST_PACKAGES);
    await connectRepository(repo);
    const pkg = addPackage({ destinationHub: ' Bilbao - Zamudio ', weightKg: 3.456, priority: 'LOW' });
    expect(pkg.trackingCode).toBe('LTK-0009-ES');
    expect(pkg.destinationHub).toBe('Bilbao - Zamudio');
    expect(pkg.weightKg).toBe(3.46);
    expect(created).toEqual([pkg]);
  });

  it('retira el alta si la base de datos la rechaza', async () => {
    const { repo } = fakeRepository(TEST_PACKAGES, true);
    await connectRepository(repo);
    const pkg = addPackage({ destinationHub: 'Madrid - Coslada', weightKg: 1, priority: 'STANDARD' });
    expect(getSnapshot()[0]).toBe(pkg);
    await flush();
    expect(getSnapshot().some((p) => p.id === pkg.id)).toBe(false);
  });

  it('guarda el desvío de hub y lo revierte si falla', async () => {
    const ok = fakeRepository(TEST_PACKAGES);
    await connectRepository(ok.repo);
    const target = first();
    reroutePackage(target.id, 'Zaragoza - Plaza');
    expect(ok.hubs).toEqual([{ id: target.id, hub: 'Zaragoza - Plaza' }]);

    resetStore();
    const ko = fakeRepository(TEST_PACKAGES, true);
    await connectRepository(ko.repo);
    const original = first().destinationHub;
    reroutePackage(first().id, 'Zaragoza - Plaza');
    await flush();
    expect(first().destinationHub).toBe(original);
  });

  it('resetShift recarga desde la base de datos y vacía notas e historial', async () => {
    const { repo } = fakeRepository(TEST_PACKAGES);
    await connectRepository(repo);
    const target = first();
    updateStatus(target.id, 'REJECTED');
    addNote(target.id, 'Caja golpeada');
    await resetShift();
    expect(getActivitySnapshot()).toHaveLength(0);
    expect(getNotesSnapshot()).toHaveLength(0);
    expect(getDataSourceSnapshot()).toBe('remote');
  });
});
