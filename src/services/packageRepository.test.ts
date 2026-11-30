import { beforeEach, describe, expect, it } from 'vitest';

import type { PackageStatus, WarehousePackage } from '../models/package.model';

import { rowToPackage } from './packageRepository';
import type { PackageRepository } from './packageRepository';
import {
  connectRepository,
  getActivitySnapshot,
  getDataSourceSnapshot,
  getSnapshot,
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

function fakeRepository(packages: readonly WarehousePackage[], failWrites = false) {
  const writes: { id: string; status: PackageStatus }[] = [];
  const repo: PackageRepository = {
    list: () => Promise.resolve(packages),
    setStatus: (id, status) => {
      writes.push({ id, status });
      return failWrites ? Promise.reject(new Error('sin red')) : Promise.resolve();
    },
  };
  return { repo, writes };
}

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
    expect(getDataSourceSnapshot()).toBe('local');
    await connectRepository(repo);
    expect(getSnapshot()).toEqual(remote);
    expect(getDataSourceSnapshot()).toBe('remote');
  });

  it('conserva los datos locales si la carga falla', async () => {
    const before = getSnapshot();
    await connectRepository({
      list: () => Promise.reject(new Error('caída')),
      setStatus: () => Promise.resolve(),
    });
    expect(getSnapshot()).toBe(before);
    expect(getDataSourceSnapshot()).toBe('error');
  });

  it('guarda cada cambio y cada deshacer en el repositorio', async () => {
    const { repo, writes } = fakeRepository(getSnapshot());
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
    const { repo } = fakeRepository(getSnapshot(), true);
    await connectRepository(repo);
    const target = first();
    updateStatus(target.id, 'REJECTED');
    expect(first().status).toBe('REJECTED');
    await flush();
    expect(first().status).toBe(target.status);
    expect(getActivitySnapshot()).toHaveLength(0);
    expect(getDataSourceSnapshot()).toBe('error');
  });
});
