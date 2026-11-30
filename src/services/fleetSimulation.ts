import type { PackageStatus, WarehousePackage } from '../models/package.model';

import { CENTER_HUB, HUBS, haversineKm, hubByName, projectGeo } from './hubs';
import type { HubDef, LonLat, Point } from './hubs';

export { CENTER_HUB, HUBS, haversineKm, hubByName, projectGeo };
export type { HubDef, LonLat, Point };

export const VIEWBOX = { x: 0, y: 0, width: 760, height: 530 } as const;

function projectPoly(coords: readonly LonLat[]): readonly Point[] {
  return coords.map(projectGeo);
}

/** Contorno geografico detallado de la Espana peninsular (lat/lon reales). */
const SPAIN_MAINLAND_GEO: readonly LonLat[] = [
  // Costa cantabrica (Irun -> Estaca de Bares)
  [-1.79, 43.37],
  [-2.0, 43.33],
  [-2.42, 43.31],
  [-2.78, 43.43],
  [-3.05, 43.36],
  [-3.42, 43.47],
  [-3.81, 43.47],
  [-4.38, 43.39],
  [-4.92, 43.46],
  [-5.36, 43.55],
  [-5.85, 43.66],
  [-6.25, 43.56],
  [-6.78, 43.57],
  [-7.22, 43.59],
  [-7.68, 43.79],
  [-8.02, 43.73],
  // Costa gallega (A Coruna -> Finisterre -> Rias Baixas -> Miño)
  [-8.41, 43.38],
  [-8.86, 43.28],
  [-9.27, 42.9],
  [-9.11, 42.73],
  [-9.02, 42.48],
  [-8.88, 42.16],
  [-8.87, 41.87],
  // Frontera hispano-portuguesa (norte -> sur)
  [-8.19, 42.14],
  [-8.13, 41.83],
  [-7.44, 41.82],
  [-7.08, 41.95],
  [-6.55, 41.97],
  [-6.19, 41.58],
  [-6.47, 41.29],
  [-6.86, 41.03],
  [-6.81, 40.32],
  [-7.02, 39.67],
  [-7.49, 39.66],
  [-7.27, 39.35],
  [-7.05, 38.88],
  [-7.18, 38.49],
  [-6.95, 38.15],
  [-7.46, 37.98],
  [-7.44, 37.53],
  [-7.4, 37.18],
  // Golfo de Cadiz y Estrecho
  [-6.95, 37.15],
  [-6.52, 36.98],
  [-6.37, 36.74],
  [-6.28, 36.52],
  [-6.03, 36.18],
  [-5.61, 36.01],
  [-5.35, 36.12],
  // Costa mediterranea andaluza y levantina
  [-5.18, 36.41],
  [-4.63, 36.53],
  [-4.41, 36.71],
  [-3.89, 36.74],
  [-3.45, 36.73],
  [-2.83, 36.7],
  [-2.46, 36.83],
  [-2.19, 36.72],
  [-1.82, 37.12],
  [-1.55, 37.41],
  [-1.12, 37.56],
  [-0.69, 37.63],
  [-0.74, 37.82],
  [-0.52, 38.2],
  [-0.42, 38.34],
  [-0.08, 38.54],
  [0.23, 38.74],
  [-0.06, 38.94],
  [-0.32, 39.46],
  [-0.04, 39.96],
  [0.45, 40.42],
  [0.86, 40.72],
  [0.92, 41.02],
  [1.25, 41.12],
  [1.73, 41.22],
  [2.18, 41.38],
  [2.78, 41.68],
  [3.18, 41.94],
  [3.32, 42.32],
  [3.16, 42.44],
  // Pirineos (Mediterraneo -> Cantabrico)
  [2.56, 42.36],
  [1.92, 42.46],
  [1.46, 42.56],
  [0.74, 42.84],
  [0.06, 42.73],
  [-0.55, 42.81],
  [-1.15, 43.02],
  [-1.49, 43.25],
];

/** Contorno de Portugal para contexto geografico iberico completo. */
const PORTUGAL_GEO: readonly LonLat[] = [
  [-8.87, 41.87],
  [-8.19, 42.14],
  [-8.13, 41.83],
  [-7.44, 41.82],
  [-7.08, 41.95],
  [-6.55, 41.97],
  [-6.19, 41.58],
  [-6.47, 41.29],
  [-6.86, 41.03],
  [-6.81, 40.32],
  [-7.02, 39.67],
  [-7.49, 39.66],
  [-7.27, 39.35],
  [-7.05, 38.88],
  [-7.18, 38.49],
  [-6.95, 38.15],
  [-7.46, 37.98],
  [-7.44, 37.53],
  [-7.4, 37.18],
  // Costa atlantica portuguesa (Algarve -> Lisboa -> Oporto -> Miño)
  [-7.93, 36.99],
  [-8.48, 37.09],
  [-8.99, 37.02],
  [-8.81, 37.65],
  [-8.86, 38.14],
  [-9.16, 38.46],
  [-9.5, 38.78],
  [-9.38, 39.36],
  [-8.98, 39.88],
  [-8.74, 40.64],
  [-8.72, 41.15],
  [-8.83, 41.55],
];

/** Islas Baleares: Mallorca, Menorca, Ibiza y Formentera. */
const BALEARES_GEO: readonly (readonly LonLat[])[] = [
  // Mallorca
  [
    [2.34, 39.58],
    [2.78, 39.82],
    [3.19, 39.95],
    [3.47, 39.73],
    [3.24, 39.38],
    [2.99, 39.27],
    [2.64, 39.52],
  ],
  // Menorca
  [
    [3.82, 40.02],
    [4.08, 40.09],
    [4.32, 39.88],
    [4.12, 39.81],
    [3.83, 39.92],
  ],
  // Ibiza
  [
    [1.21, 38.94],
    [1.52, 39.11],
    [1.64, 38.97],
    [1.41, 38.84],
  ],
  // Formentera
  [
    [1.4, 38.73],
    [1.57, 38.68],
    [1.47, 38.65],
    [1.38, 38.7],
  ],
];

/** Contexto suave del sur de Francia (norte de los Pirineos). */
const FRANCE_CONTEXT_GEO: readonly LonLat[] = [
  [-1.79, 43.37],
  [-1.49, 43.25],
  [-1.15, 43.02],
  [-0.55, 42.81],
  [0.06, 42.73],
  [0.74, 42.84],
  [1.46, 42.56],
  [1.92, 42.46],
  [2.56, 42.36],
  [3.16, 42.44],
  [3.08, 42.98],
  [3.52, 43.35],
  [4.55, 43.45],
  [4.6, 44.3],
  [-1.4, 44.3],
  [-1.52, 43.62],
];

/** Contexto suave del norte de Marruecos (estrecho de Gibraltar). */
const AFRICA_CONTEXT_GEO: readonly LonLat[] = [
  [-6.15, 35.6],
  [-5.88, 35.79],
  [-5.34, 35.91],
  [-5.18, 35.6],
  [-2.95, 35.6],
  [-2.95, 35.4],
  [-6.15, 35.4],
];

/** Islas Canarias proyectadas dentro de su recuadro cartografico inferior izquierdo. */
export const CANARY_BOX = { x: 36, y: 424, width: 172, height: 84 } as const;

function projectCanary([lon, lat]: LonLat): Point {
  const x = Math.round((CANARY_BOX.x + 12 + (lon - -18.2) * 31.0) * 10) / 10;
  const y = Math.round((CANARY_BOX.y + 18 + (29.45 - lat) * 31.0) * 10) / 10;
  return { x, y };
}

const CANARIAS_GEO: readonly (readonly LonLat[])[] = [
  // La Palma
  [
    [-17.99, 28.84],
    [-17.75, 28.82],
    [-17.78, 28.46],
    [-17.96, 28.64],
  ],
  // El Hierro
  [
    [-18.14, 27.76],
    [-17.9, 27.84],
    [-17.95, 27.64],
  ],
  // La Gomera
  [
    [-17.34, 28.18],
    [-17.12, 28.17],
    [-17.16, 28.02],
    [-17.34, 28.06],
  ],
  // Tenerife
  [
    [-16.92, 28.34],
    [-16.13, 28.59],
    [-16.24, 28.32],
    [-16.56, 28.0],
    [-16.84, 28.12],
  ],
  // Gran Canaria
  [
    [-15.81, 28.13],
    [-15.42, 28.18],
    [-15.37, 27.85],
    [-15.65, 27.74],
    [-15.82, 27.94],
  ],
  // Fuerteventura
  [
    [-14.01, 28.74],
    [-13.82, 28.62],
    [-14.02, 28.2],
    [-14.48, 28.04],
    [-14.32, 28.25],
    [-14.12, 28.58],
  ],
  // Lanzarote
  [
    [-13.52, 29.24],
    [-13.42, 29.15],
    [-13.66, 28.84],
    [-13.86, 28.88],
    [-13.68, 29.08],
  ],
];

export const SPAIN_OUTLINE: readonly Point[] = projectPoly(SPAIN_MAINLAND_GEO);
export const PORTUGAL_OUTLINE: readonly Point[] = projectPoly(PORTUGAL_GEO);
export const BALEARES_OUTLINES: readonly (readonly Point[])[] = BALEARES_GEO.map(projectPoly);
export const FRANCE_OUTLINE: readonly Point[] = projectPoly(FRANCE_CONTEXT_GEO);
export const AFRICA_OUTLINE: readonly Point[] = projectPoly(AFRICA_CONTEXT_GEO);
export const CANARIAS_OUTLINES: readonly (readonly Point[])[] = CANARIAS_GEO.map((island) => island.map(projectCanary));

/** Lineas de reticula geografica (meridianos y paralelos) para el marco cartografico. */
export const GRATICULE_LONS: readonly { readonly label: string; readonly x: number }[] = [-8, -6, -4, -2, 0, 2, 4].map(
  (lon) => ({
    label: lon === 0 ? '0°' : lon < 0 ? `${Math.abs(lon)}°W` : `${lon}°E`,
    x: projectGeo([lon, 44.3]).x,
  }),
);

export const GRATICULE_LATS: readonly { readonly label: string; readonly y: number }[] = [42, 40, 38, 36].map(
  (lat) => ({
    label: `${lat}°N`,
    y: projectGeo([-10.0, lat]).y,
  }),
);

/** Curvatura lateral sutil para separar visualmente corredores proximos (p. ej. Zaragoza y Barcelona). */
const ROUTE_BEND: Record<string, number> = {
  barcelona: 24,
  zaragoza: -16,
  valencia: 16,
  bilbao: -18,
  coruna: -22,
  sevilla: -20,
  malaga: 18,
};

/** Ruta curva geodesica suave (Bezier cuadratica muestreada) entre dos puntos. */
export function routeBetween(from: Point, to: Point, bend = 0, steps = 20): readonly Point[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return [from, to];
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (from.x + to.x) / 2 + nx * bend;
  const cy = (from.y + to.y) / 2 + ny * bend;
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const inv = 1 - t;
    const x = Math.round((inv * inv * from.x + 2 * inv * t * cx + t * t * to.x) * 10) / 10;
    const y = Math.round((inv * inv * from.y + 2 * inv * t * cy + t * t * to.y) * 10) / 10;
    pts.push({ x, y });
  }
  return pts;
}

export function routeForHub(hub: HubDef): readonly Point[] {
  if (hub.isCenter) return [CENTER_HUB.point, hub.point];
  return routeBetween(CENTER_HUB.point, hub.point, ROUTE_BEND[hub.id] ?? 0);
}

function segmentLength(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Posicion a lo largo de la polilinea; t en [0, 1] se mide sobre la longitud total. */
export function pointAlong(route: readonly Point[], t: number): Point {
  const first = route[0];
  const last = route[route.length - 1];
  if (!first || !last) return { x: 0, y: 0 };
  if (t <= 0) return first;
  if (t >= 1) return last;
  let total = 0;
  for (let i = 1; i < route.length; i += 1) {
    const a = route[i - 1];
    const b = route[i];
    if (a && b) total += segmentLength(a, b);
  }
  if (total === 0) return first;
  let remaining = Math.min(Math.max(t, 0), 1) * total;
  for (let i = 1; i < route.length; i += 1) {
    const a = route[i - 1];
    const b = route[i];
    if (!a || !b) continue;
    const length = segmentLength(a, b);
    if (remaining <= length && length > 0) {
      const f = remaining / length;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    remaining -= length;
  }
  return last;
}

/** Aceleracion y frenado suaves, sin rebote. */
export function ease(t: number): number {
  const c = Math.min(Math.max(t, 0), 1);
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
}

function hash(text: string): number {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h;
}

/** Duracion del ciclo centro -> hub, entre 12 y 20 s segun el paquete. */
export function cycleDuration(id: string): number {
  return 12000 + (hash(id) % 9) * 1000;
}

/** Fraccion del ciclo [0, 1) en el instante dado; cada paquete tiene su propia fase. */
export function transitProgress(id: string, timeMs: number): number {
  const duration = cycleDuration(id);
  const phase = hash(`${id}#fase`) % duration;
  return ((timeMs + phase) % duration) / duration;
}

export interface PackageMarker {
  readonly id: string;
  readonly trackingCode: string;
  readonly hubId: string;
  readonly status: PackageStatus;
  readonly point: Point;
  /** Posicion unos instantes antes: origen de la estela. */
  readonly trail: Point;
  /** true si la posicion cambia con el tiempo (paquete en transito). */
  readonly moving: boolean;
}

/** Calcula la posicion de cada paquete en el instante dado. Funcion pura. */
export function simulate(packages: readonly WarehousePackage[], timeMs: number): readonly PackageMarker[] {
  const slots = new Map<string, number>();
  const markers: PackageMarker[] = [];
  for (const pkg of packages) {
    const hub = hubByName(pkg.destinationHub);
    if (!hub) continue;
    const key = `${pkg.status === 'REJECTED' ? CENTER_HUB.id : hub.id}:${pkg.status}`;
    const slot = slots.get(key) ?? 0;
    slots.set(key, slot + 1);
    if (pkg.status === 'IN_TRANSIT' && hub.isCenter) {
      const point: Point = { x: hub.point.x - 14 + slot * 11, y: hub.point.y + 24 };
      markers.push({
        id: pkg.id,
        trackingCode: pkg.trackingCode,
        hubId: hub.id,
        status: pkg.status,
        point,
        trail: point,
        moving: false,
      });
      continue;
    }
    if (pkg.status === 'IN_TRANSIT') {
      const route = routeForHub(hub);
      const progress = transitProgress(pkg.id, timeMs);
      markers.push({
        id: pkg.id,
        trackingCode: pkg.trackingCode,
        hubId: hub.id,
        status: pkg.status,
        point: pointAlong(route, ease(progress)),
        trail: pointAlong(route, ease(Math.max(0, progress - 0.045))),
        moving: true,
      });
      continue;
    }
    const base = pkg.status === 'REJECTED' ? CENTER_HUB : hub;
    const drop = base.isCenter ? 24 : 18;
    const offsetX = base.isCenter ? 14 : -10;
    const point: Point = { x: base.point.x + offsetX + slot * 10, y: base.point.y + drop };
    markers.push({
      id: pkg.id,
      trackingCode: pkg.trackingCode,
      hubId: hub.id,
      status: pkg.status,
      point,
      trail: point,
      moving: false,
    });
  }
  return markers;
}

export interface HubSummary {
  readonly hub: HubDef;
  readonly transit: number;
  readonly inspected: number;
  readonly rejected: number;
  readonly total: number;
}

export function summarizeHubs(packages: readonly WarehousePackage[]): readonly HubSummary[] {
  return HUBS.map((hub) => {
    const own = packages.filter((p) => p.destinationHub === hub.name);
    const count = (status: PackageStatus): number => own.filter((p) => p.status === status).length;
    return {
      hub,
      transit: count('IN_TRANSIT'),
      inspected: count('INSPECTED'),
      rejected: count('REJECTED'),
      total: own.length,
    };
  });
}
