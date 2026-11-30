import { describe, expect, test } from 'vitest';

import type { WarehousePackage } from '../models/package.model';
import { TEST_HUBS } from '../test/fixtures';

import {
  BALEARES_OUTLINES,
  CANARIAS_OUTLINES,
  PORTUGAL_OUTLINE,
  SPAIN_OUTLINE,
  VIEWBOX,
  centerHub,
  cycleDuration,
  ease,
  hubByName,
  pointAlong,
  projectGeo,
  routeBetween,
  routeForHub,
  simulate,
  summarizeHubs,
  transitProgress,
} from './fleetSimulation';
import { buildHubs } from './hubs';
import type { HubDef } from './hubs';

const HUBS: readonly HubDef[] = buildHubs(TEST_HUBS);
const CENTER_HUB: HubDef = requireHub(centerHub(HUBS));

function requireHub(hub: HubDef | undefined): HubDef {
  if (!hub) throw new Error('hub inexistente en los datos de prueba');
  return hub;
}

function pkg(id: string, hub: string, status: WarehousePackage['status']): WarehousePackage {
  return {
    id,
    trackingCode: `LTK-${id}-ES`,
    destinationHub: hub,
    weightKg: 1,
    priority: 'STANDARD',
    status,
    timestamp: new Date('2026-03-02T08:00:00Z'),
  };
}

const BARCELONA = 'Barcelona - El Prat';

describe('geometria cartografica', () => {
  test('el contorno de Espana y archipielagos tiene detalle geografico dentro del viewBox', () => {
    expect(SPAIN_OUTLINE.length).toBeGreaterThanOrEqual(70);
    expect(PORTUGAL_OUTLINE.length).toBeGreaterThanOrEqual(25);
    expect(BALEARES_OUTLINES).toHaveLength(4);
    expect(CANARIAS_OUTLINES).toHaveLength(7);
    for (const p of SPAIN_OUTLINE) {
      expect(p.x).toBeGreaterThanOrEqual(VIEWBOX.x);
      expect(p.x).toBeLessThanOrEqual(VIEWBOX.width);
      expect(p.y).toBeGreaterThanOrEqual(VIEWBOX.y);
      expect(p.y).toBeLessThanOrEqual(VIEWBOX.height);
    }
  });

  test('la proyeccion geografica situa correctamente los puntos cardinales de los hubs', () => {
    const coruna = hubByName(HUBS, 'A Coruña - Sabón');
    const barcelona = hubByName(HUBS, BARCELONA);
    const malaga = hubByName(HUBS, 'Málaga - Guadalhorce');
    expect(coruna && barcelona && malaga).toBeTruthy();
    if (!coruna || !barcelona || !malaga) return;
    expect(coruna.point.x).toBeLessThan(CENTER_HUB.point.x);
    expect(barcelona.point.x).toBeGreaterThan(CENTER_HUB.point.x);
    expect(malaga.point.y).toBeGreaterThan(CENTER_HUB.point.y);
    expect(barcelona.distanceKm).toBeGreaterThan(450);
    expect(barcelona.distanceKm).toBeLessThan(560);
    expect(projectGeo(CENTER_HUB.geo)).toEqual(CENTER_HUB.point);
  });

  test('las rutas conectan el centro con cada hub con trazado continuo', () => {
    for (const hub of HUBS) {
      const route = routeForHub(hub, CENTER_HUB);
      expect(route[0]).toEqual(CENTER_HUB.point);
      expect(route[route.length - 1]).toEqual(hub.point);
      if (!hub.isCenter) {
        expect(route.length).toBeGreaterThan(10);
      }
    }
  });

  test('pointAlong recorre la ruta de extremo a extremo', () => {
    const route = routeBetween({ x: 0, y: 0 }, { x: 100, y: 40 }, -15);
    expect(pointAlong(route, 0)).toEqual({ x: 0, y: 0 });
    expect(pointAlong(route, 1)).toEqual({ x: 100, y: 40 });
    const half = pointAlong(route, 0.5);
    expect(half.x).toBeGreaterThan(0);
    expect(half.x).toBeLessThan(100);
    expect(pointAlong([], 0.5)).toEqual({ x: 0, y: 0 });
  });

  test('ease es monótona y sin rebote', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    let previous = 0;
    for (let t = 0; t <= 1; t += 0.05) {
      const value = ease(t);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  test('todos los hubs del mock existen', () => {
    expect(hubByName(HUBS, BARCELONA)?.short).toBe('BCN');
    expect(hubByName(HUBS, 'Inexistente')).toBeUndefined();
    expect(HUBS.filter((h) => h.isCenter)).toHaveLength(1);
  });
});

describe('simulate', () => {
  test('el ciclo dura entre 12 y 20 s y es periódico', () => {
    const id = 'abc';
    const duration = cycleDuration(id);
    expect(duration).toBeGreaterThanOrEqual(12000);
    expect(duration).toBeLessThanOrEqual(20000);
    expect(transitProgress(id, 5000)).toBeCloseTo(transitProgress(id, 5000 + duration));
    const progress = transitProgress(id, 0);
    expect(progress).toBeGreaterThanOrEqual(0);
    expect(progress).toBeLessThan(1);
  });

  test('en tránsito: la posición está sobre la ruta y avanza con el tiempo', () => {
    const packages = [pkg('1', BARCELONA, 'IN_TRANSIT')];
    const hub = hubByName(HUBS, BARCELONA);
    if (!hub) throw new Error('hub');
    const route = routeForHub(hub, CENTER_HUB);
    for (const t of [0, 4000, 9000, 15000]) {
      const [marker] = simulate(packages, HUBS, t);
      expect(marker?.moving).toBe(true);
      expect(marker?.point).toEqual(pointAlong(route, ease(transitProgress('1', t))));
    }
    const a = simulate(packages, HUBS, 0)[0];
    const b = simulate(packages, HUBS, 3000)[0];
    expect(a?.point).not.toEqual(b?.point);
  });

  test('inspeccionados quedan detenidos junto a su hub y rechazados junto al centro', () => {
    const packages = [pkg('1', BARCELONA, 'INSPECTED'), pkg('2', BARCELONA, 'REJECTED')];
    const hub = hubByName(HUBS, BARCELONA);
    if (!hub) throw new Error('hub');
    const [inspected, rejected] = simulate(packages, HUBS, 0);
    expect(inspected?.moving).toBe(false);
    expect(rejected?.moving).toBe(false);
    expect(Math.abs((inspected?.point.x ?? 0) - hub.point.x)).toBeLessThan(40);
    expect(Math.abs((rejected?.point.x ?? 0) - CENTER_HUB.point.x)).toBeLessThan(60);
    expect(simulate(packages, HUBS, 5000)[0]?.point).toEqual(inspected?.point);
  });

  test('los paquetes de un mismo grupo no se solapan', () => {
    const packages = [pkg('1', BARCELONA, 'INSPECTED'), pkg('2', BARCELONA, 'INSPECTED')];
    const [a, b] = simulate(packages, HUBS, 0);
    expect(a?.point).not.toEqual(b?.point);
  });

  test('ignora paquetes de hubs desconocidos', () => {
    expect(simulate([pkg('1', 'Nowhere', 'IN_TRANSIT')], HUBS, 0)).toHaveLength(0);
  });

  test('summarizeHubs cuenta por estado', () => {
    const packages = [
      pkg('1', BARCELONA, 'INSPECTED'),
      pkg('2', BARCELONA, 'IN_TRANSIT'),
      pkg('3', BARCELONA, 'REJECTED'),
    ];
    const summary = summarizeHubs(packages, HUBS).find((s) => s.hub.name === BARCELONA);
    expect(summary).toMatchObject({ transit: 1, inspected: 1, rejected: 1, total: 3 });
  });
});
