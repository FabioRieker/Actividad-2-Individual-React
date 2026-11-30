/** Hubs logísticos de la red y utilidades geográficas ligeras (sin contornos del mapa). */

/** Punto en las coordenadas del mapa (unidades del viewBox). */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Coordenada geografica decimal (longitud este positiva, latitud norte positiva). */
export type LonLat = readonly [lon: number, lat: number];

export interface HubDef {
  readonly id: string;
  /** Texto exacto de destinationHub en los datos. */
  readonly name: string;
  /** Sigla logistica para rotulos compactos. */
  readonly short: string;
  readonly geo: LonLat;
  readonly point: Point;
  /** Distancia aproximada en linea recta desde el centro de Madrid (km). */
  readonly distanceKm: number;
  readonly isCenter: boolean;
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

export const MADRID_GEO: LonLat = [-3.56, 40.42];

function makeHub(id: string, name: string, short: string, geo: LonLat, isCenter = false): HubDef {
  return {
    id,
    name,
    short,
    geo,
    point: projectGeo(geo),
    distanceKm: isCenter ? 0 : haversineKm(MADRID_GEO, geo),
    isCenter,
  };
}

export const CENTER_HUB: HubDef = makeHub('madrid', 'Madrid - Coslada', 'MAD', MADRID_GEO, true);

export const HUBS: readonly HubDef[] = [
  CENTER_HUB,
  makeHub('barcelona', 'Barcelona - El Prat', 'BCN', [2.08, 41.3]),
  makeHub('valencia', 'Valencia - Silla', 'VLC', [-0.41, 39.36]),
  makeHub('sevilla', 'Sevilla - La Rinconada', 'SVQ', [-5.98, 37.49]),
  makeHub('bilbao', 'Bilbao - Zamudio', 'BIO', [-2.86, 43.28]),
  makeHub('zaragoza', 'Zaragoza - Plaza', 'ZAZ', [-0.99, 41.63]),
  makeHub('malaga', 'Málaga - Guadalhorce', 'AGP', [-4.48, 36.68]),
  makeHub('coruna', 'A Coruña - Sabón', 'LCG', [-8.49, 43.32]),
];

export function hubByName(name: string): HubDef | undefined {
  return HUBS.find((hub) => hub.name === name);
}
