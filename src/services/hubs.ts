/**
 * Tipos de los hubs logísticos y utilidades geográficas ligeras.
 * El catálogo de hubs vive en Supabase (tabla `hubs`); aquí no hay datos.
 */

/** Punto en las coordenadas del mapa (unidades del viewBox). */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Coordenada geografica decimal (longitud este positiva, latitud norte positiva). */
export type LonLat = readonly [lon: number, lat: number];

/** Colocación del rótulo del hub en el mapa, relativa a su punto. */
export interface LabelPlacement {
  readonly dx: number;
  readonly dy: number;
  readonly anchor: 'start' | 'middle' | 'end';
}

export interface HubDef {
  readonly id: string;
  /** Texto exacto de destinationHub en los datos. */
  readonly name: string;
  /** Sigla logistica para rotulos compactos. */
  readonly short: string;
  readonly geo: LonLat;
  readonly point: Point;
  /** Distancia aproximada en linea recta desde el hub central (km). */
  readonly distanceKm: number;
  readonly isCenter: boolean;
  readonly label: LabelPlacement;
  /** Curvatura lateral de la ruta desde el centro (separa corredores próximos). */
  readonly routeBend: number;
}

/** Fila de la tabla `hubs` ya validada, antes de calcular su posición en el mapa. */
export interface HubRecord {
  readonly id: string;
  readonly name: string;
  readonly short: string;
  readonly geo: LonLat;
  readonly isCenter: boolean;
  readonly label: LabelPlacement;
  readonly routeBend: number;
}

/** Proyeccion equirectangular compensada a 40°N para la Peninsula Iberica y Baleares. */
export function projectGeo([lon, lat]: LonLat): Point {
  const x = Math.round((56 + (lon - -10.0) * 45.2) * 10) / 10;
  const y = Math.round((34 + (44.3 - lat) * 54.0) * 10) / 10;
  return { x, y };
}

/** Distancia geodesica aproximada (Haversine) en km redondeados. */
export function haversineKm([lon1, lat1]: LonLat, [lon2, lat2]: LonLat): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Completa los hubs con su punto proyectado y la distancia al hub central.
 * Devuelve el catálogo congelado; sin hub central las distancias quedan a 0.
 */
export function buildHubs(records: readonly HubRecord[]): readonly HubDef[] {
  const center = records.find((r) => r.isCenter);
  return Object.freeze(
    records.map((r) =>
      Object.freeze({
        ...r,
        point: projectGeo(r.geo),
        distanceKm: center && !r.isCenter ? haversineKm(center.geo, r.geo) : 0,
      }),
    ),
  );
}

/** Hub central (origen de las rutas) del catálogo, si existe. */
export function centerHub(hubs: readonly HubDef[]): HubDef | undefined {
  return hubs.find((hub) => hub.isCenter);
}

export function hubByName(hubs: readonly HubDef[], name: string): HubDef | undefined {
  return hubs.find((hub) => hub.name === name);
}
