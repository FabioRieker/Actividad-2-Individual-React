import {
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonViewDidEnter,
  useIonViewWillLeave,
} from '@ionic/react';
import { addOutline, pauseOutline, playOutline, pricetagOutline } from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { PackageLink } from '../components/PackageLink';
import { useAnimationClock } from '../hooks/useAnimationClock';
import { useFocusHeading } from '../hooks/useFocusHeading';
import { usePageEnter } from '../hooks/usePageEnter';
import type { PackageStatus } from '../models/package.model';
import {
  AFRICA_OUTLINE,
  BALEARES_OUTLINES,
  CANARIAS_OUTLINES,
  CANARY_BOX,
  CENTER_HUB,
  FRANCE_OUTLINE,
  GRATICULE_LATS,
  GRATICULE_LONS,
  HUBS,
  PORTUGAL_OUTLINE,
  SPAIN_OUTLINE,
  VIEWBOX,
  routeForHub,
  simulate,
  summarizeHubs,
  type HubDef,
  type Point,
} from '../services/fleetSimulation';
import { addPackage, reroutePackage, updateStatus, usePackages } from '../services/packageStore';
import { STATUS_LABEL } from '../utils/labels';
import './PageShell.css';
import './Red.css';

type LabelPlacement = { readonly dx: number; readonly dy: number; readonly anchor: 'start' | 'middle' | 'end' };
type StatusFilter = 'ALL' | PackageStatus;
type SimSpeed = 1 | 2 | 4;

const LABELS: Record<string, LabelPlacement> = {
  madrid: { dx: -16, dy: -16, anchor: 'end' },
  barcelona: { dx: 12, dy: -10, anchor: 'start' },
  valencia: { dx: 14, dy: 4, anchor: 'start' },
  sevilla: { dx: -14, dy: 4, anchor: 'end' },
  bilbao: { dx: 0, dy: -16, anchor: 'middle' },
  zaragoza: { dx: 14, dy: 4, anchor: 'start' },
  malaga: { dx: 14, dy: 8, anchor: 'start' },
  coruna: { dx: 0, dy: -16, anchor: 'middle' },
};

const STATUS_CLASS: Record<PackageStatus, string> = {
  IN_TRANSIT: 'transit',
  INSPECTED: 'inspected',
  REJECTED: 'rejected',
};

const FILTER_OPTIONS: readonly { readonly value: StatusFilter; readonly label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'IN_TRANSIT', label: 'En tránsito' },
  { value: 'INSPECTED', label: 'Inspeccionados' },
  { value: 'REJECTED', label: 'Rechazados' },
];

const SPEEDS: readonly SimSpeed[] = [1, 2, 4];

const weightFormat = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

function pointsAttr(points: readonly Point[]): string {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

function plural(count: number): string {
  return count === 1 ? '1 paquete' : `${count} paquetes`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatClock(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function cityOf(hub: HubDef): string {
  return hub.name.split(' - ')[0] ?? hub.name;
}

/** Estimacion orientativa de transito por carretera a 80 km/h medios desde Madrid. */
function formatEta(distanceKm: number): string {
  if (distanceKm <= 0) return 'Hub origen';
  const totalMin = Math.round((distanceKm / 80) * 60);
  const h = Math.floor(totalMin / 60);
  const m = Math.round((totalMin % 60) / 5) * 5;
  if (m === 60) return `~${h + 1} h`;
  return m > 0 ? `~${h} h ${m} min` : `~${h} h`;
}

const SPAIN_POINTS = pointsAttr(SPAIN_OUTLINE);
const PORTUGAL_POINTS = pointsAttr(PORTUGAL_OUTLINE);
const FRANCE_POINTS = pointsAttr(FRANCE_OUTLINE);
const AFRICA_POINTS = pointsAttr(AFRICA_OUTLINE);
const BALEARES_POINTS = BALEARES_OUTLINES.map(pointsAttr);
const CANARIAS_POINTS = CANARIAS_OUTLINES.map(pointsAttr);
const SNAPSHOT_TIME = 0;

const Red: React.FC = () => {
  const headingRef = useFocusHeading();
  const mainRef = usePageEnter<HTMLDivElement>();
  const packages = usePackages();
  const [active, setActive] = useState(true);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [showCodes, setShowCodes] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedPkgId, setFocusedPkgId] = useState<string | null>(null);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [announcement, setAnnouncement] = useState('');

  const hubButtons = useRef(new Map<string, HTMLButtonElement>());
  const markerNodes = useRef(new Map<string, SVGGElement>());
  const panelRef = useRef<HTMLElement>(null);
  const packagesRef = useRef(packages);

  useIonViewDidEnter(() => setActive(true));
  useIonViewWillLeave(() => setActive(false));

  useEffect(() => {
    packagesRef.current = packages;
  });

  const summaries = useMemo(() => summarizeHubs(packages), [packages]);
  const markers = useMemo(() => simulate(packages, SNAPSHOT_TIME), [packages]);
  const selectedHub = HUBS.find((hub) => hub.id === selectedId);
  const highlightedHub = selectedHub ?? HUBS.find((hub) => hub.id === hoveredId);
  const selectedPackages = useMemo(
    () => (selectedHub ? packages.filter((p) => p.destinationHub === selectedHub.name) : []),
    [packages, selectedHub],
  );
  const selectedWeight = useMemo(() => selectedPackages.reduce((sum, p) => sum + p.weightKg, 0), [selectedPackages]);
  const movingCount = useMemo(
    () => packages.filter((p) => p.status === 'IN_TRANSIT' && p.destinationHub !== CENTER_HUB.name).length,
    [packages],
  );

  // Las marcas en transito se mueven directamente en el DOM (60 fps sin re-render por fotograma).
  const onFrame = useCallback((time: number): void => {
    for (const marker of simulate(packagesRef.current, time)) {
      if (!marker.moving) continue;
      const node = markerNodes.current.get(marker.id);
      if (!node) continue;
      node.style.transform = `translate(${marker.point.x}px, ${marker.point.y}px)`;
      const trail = node.querySelector('line');
      if (trail) {
        trail.setAttribute('x1', String(marker.trail.x - marker.point.x));
        trail.setAttribute('y1', String(marker.trail.y - marker.point.y));
      }
    }
  }, []);
  useAnimationClock(onFrame, active && !paused, speed);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  const close = useCallback((): void => {
    setFocusedPkgId(null);
    setSelectedId((current) => {
      if (current) hubButtons.current.get(current)?.focus();
      return null;
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedId, close]);

  useEffect(() => {
    const panel = panelRef.current;
    if (selectedId && panel && typeof panel.scrollIntoView === 'function') {
      panel.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedId]);

  const handleQuickStatus = useCallback((pkgId: string, trackingCode: string, next: PackageStatus): void => {
    updateStatus(pkgId, next);
    setAnnouncement(`${trackingCode} marcado como ${STATUS_LABEL[next].toLowerCase()}`);
  }, []);

  const handleQuickReroute = useCallback((pkgId: string, trackingCode: string, nextHubName: string): void => {
    reroutePackage(pkgId, nextHubName);
    const targetHub = HUBS.find((h) => h.name === nextHubName);
    if (targetHub) setSelectedId(targetHub.id);
    setFocusedPkgId(pkgId);
    setAnnouncement(`${trackingCode} desviado a ${nextHubName}`);
  }, []);

  const handleDispatchToHub = useCallback((hub: HubDef): void => {
    const created = addPackage({
      destinationHub: hub.name,
      weightKg: 6.5,
      priority: 'STANDARD',
    });
    setFocusedPkgId(created.id);
    setAnnouncement(`Nuevo envío ${created.trackingCode} despachado hacia ${hub.name}`);
  }, []);

  const activeRoute = highlightedHub && !highlightedHub.isCenter ? pointsAttr(routeForHub(highlightedHub)) : '';
  const activeMid = highlightedHub && !highlightedHub.isCenter ? routeForHub(highlightedHub)[10] : undefined;

  return (
    <IonPage className="lt-page">
      <IonHeader>
        <IonToolbar>
          <IonTitle>
            <h1 className="lt-page__title" ref={headingRef} tabIndex={-1}>
              Red
            </h1>
          </IonTitle>
          <div slot="end" className="lt-red__status">
            <span className="lt-tag lt-tag--plain lt-red__sim">Simulación</span>
            <span className="lt-red__clock">{clock}</span>
          </div>
        </IonToolbar>
      </IonHeader>
      <IonContent className="lt-page__content">
        <main className="lt-page__main" ref={mainRef}>
          <div role="status" className="lt-sr-only">
            {announcement}
          </div>
          <div className="lt-red-wrap">
            <div className="lt-red">
              <section className="lt-red__map-block" aria-label="Mapa de la red">
                {/* Barra operativa del mapa: simulacion, velocidad, codigos en ruta y filtros */}
                <div className="lt-red__toolbar" role="toolbar" aria-label="Controles del mapa">
                  <div className="lt-red__tool-group">
                    <button type="button" className="lt-red__ctrl-btn" onClick={() => setPaused((p) => !p)}>
                      <IonIcon icon={paused ? playOutline : pauseOutline} aria-hidden="true" />
                      <span>{paused ? 'Reanudar' : 'Pausar'}</span>
                    </button>
                    <div className="lt-red__speeds" role="group" aria-label="Velocidad de simulación">
                      {SPEEDS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`lt-red__speed-btn${speed === s ? ' is-active' : ''}`}
                          aria-pressed={speed === s}
                          onClick={() => setSpeed(s)}
                        >
                          {s}×
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className={`lt-red__ctrl-btn${showCodes ? ' is-active' : ''}`}
                      aria-pressed={showCodes}
                      onClick={() => setShowCodes((c) => !c)}
                    >
                      <IonIcon icon={pricetagOutline} aria-hidden="true" />
                      <span>Códigos</span>
                    </button>
                  </div>

                  <div className="lt-red__filters" role="group" aria-label="Filtrar estado en el mapa">
                    {FILTER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`lt-red__filter-btn${statusFilter === opt.value ? ' is-active' : ''}`}
                        aria-pressed={statusFilter === opt.value}
                        onClick={() => setStatusFilter(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lt-red__stage" data-selected={highlightedHub ? 'true' : 'false'}>
                  <svg
                    className="lt-red__svg"
                    viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`}
                    role="img"
                    aria-labelledby="red-title red-desc"
                  >
                    <title id="red-title">Mapa esquemático de la red logística</title>
                    <desc id="red-desc">
                      Mapa vectorial operativo de España con el centro de clasificación de Madrid y siete hubs de
                      destino. La tabla Estado de la red recoge los mismos datos.
                    </desc>

                    {/* Reticula geografica */}
                    <g className="lt-red__graticule" aria-hidden="true">
                      {GRATICULE_LONS.map((g) => (
                        <g key={g.label}>
                          <line x1={g.x} y1={0} x2={g.x} y2={VIEWBOX.height} />
                          <text x={g.x + 4} y={14}>
                            {g.label}
                          </text>
                        </g>
                      ))}
                      {GRATICULE_LATS.map((g) => (
                        <g key={g.label}>
                          <line x1={0} y1={g.y} x2={VIEWBOX.width} y2={g.y} />
                          <text x={8} y={g.y - 4}>
                            {g.label}
                          </text>
                        </g>
                      ))}
                    </g>

                    {/* Contexto iberico y fronterizo */}
                    <polygon className="lt-red__neighbor" points={FRANCE_POINTS} />
                    <polygon className="lt-red__neighbor" points={AFRICA_POINTS} />
                    <polygon className="lt-red__neighbor" points={PORTUGAL_POINTS} />

                    {/* Espana peninsular + Baleares */}
                    <polygon className="lt-red__land" points={SPAIN_POINTS} />
                    {BALEARES_POINTS.map((pts, index) => (
                      <polygon key={`bal-${index}`} className="lt-red__land" points={pts} />
                    ))}

                    {/* Recuadro de Canarias */}
                    <g className="lt-red__canary" aria-hidden="true">
                      <rect
                        className="lt-red__canary-box"
                        x={CANARY_BOX.x}
                        y={CANARY_BOX.y}
                        width={CANARY_BOX.width}
                        height={CANARY_BOX.height}
                        rx={2}
                      />
                      <text className="lt-red__canary-label" x={CANARY_BOX.x + 8} y={CANARY_BOX.y + 14}>
                        Canarias
                      </text>
                      {CANARIAS_POINTS.map((pts, index) => (
                        <polygon key={`can-${index}`} className="lt-red__land lt-red__land--canary" points={pts} />
                      ))}
                    </g>

                    {/* Escala grafica real (150 km / 300 km) */}
                    <g className="lt-red__scale" aria-hidden="true">
                      <line x1={576} y1={502} x2={735} y2={502} />
                      <line x1={576} y1={497} x2={576} y2={502} />
                      <line x1={655.5} y1={498} x2={655.5} y2={502} />
                      <line x1={735} y1={497} x2={735} y2={502} />
                      <text x={576} y={493}>
                        0
                      </text>
                      <text x={655.5} y={493} textAnchor="middle">
                        150
                      </text>
                      <text x={735} y={493} textAnchor="end">
                        300 km
                      </text>
                    </g>

                    {/* Rutas geodesicas */}
                    {HUBS.filter((hub) => !hub.isCenter).map((hub) => (
                      <polyline
                        key={hub.id}
                        className={`lt-red__route${highlightedHub?.id === hub.id ? ' is-selected' : ''}`}
                        points={pointsAttr(routeForHub(hub))}
                        pathLength={1}
                      />
                    ))}

                    {/* Ruta destacada con distancia y ETA */}
                    {highlightedHub && !highlightedHub.isCenter ? (
                      <g key={highlightedHub.id} className="lt-red__active">
                        <polyline className="lt-red__active-casing" points={activeRoute} pathLength={1} />
                        <polyline className="lt-red__active-line" points={activeRoute} pathLength={1} />
                        {activeMid ? (
                          <g
                            transform={`translate(${activeMid.x}, ${activeMid.y + (highlightedHub.id === 'barcelona' ? 18 : -14)})`}
                          >
                            <rect className="lt-red__dist-bg" x={-74} y={-11} width={148} height={20} rx={2} />
                            <text className="lt-red__dist-text" x={0} y={3} textAnchor="middle">
                              {highlightedHub.distanceKm} km · {formatEta(highlightedHub.distanceKm)}
                            </text>
                          </g>
                        ) : null}
                      </g>
                    ) : null}

                    {/* Nodos de hubs */}
                    {HUBS.map((hub) => {
                      const label = LABELS[hub.id];
                      const isSelected = selectedId === hub.id;
                      const isHovered = hoveredId === hub.id;
                      return (
                        <g
                          key={hub.id}
                          className={`lt-red__hub${hub.isCenter ? ' is-center' : ''}${isSelected || isHovered ? ' is-selected' : ''}`}
                        >
                          {isSelected ? (
                            <circle
                              className="lt-red__pulse"
                              cx={hub.point.x}
                              cy={hub.point.y}
                              r={hub.isCenter ? 16 : 12}
                            />
                          ) : null}
                          {hub.isCenter ? (
                            <>
                              <circle className="lt-red__center-ring" cx={hub.point.x} cy={hub.point.y} r={12} />
                              <circle
                                className="lt-red__mark lt-red__mark--center"
                                cx={hub.point.x}
                                cy={hub.point.y}
                                r={5.5}
                              />
                            </>
                          ) : (
                            <circle className="lt-red__mark" cx={hub.point.x} cy={hub.point.y} r={5.5} />
                          )}
                          {label ? (
                            <>
                              <text
                                className={`lt-red__label lt-red__label--full${hub.isCenter ? ' is-center' : ''}`}
                                x={hub.point.x + label.dx}
                                y={hub.point.y + label.dy}
                                textAnchor={label.anchor}
                              >
                                {hub.isCenter ? 'Madrid · M02' : cityOf(hub)}
                              </text>
                              <text
                                className={`lt-red__label lt-red__label--short${hub.isCenter ? ' is-center' : ''}`}
                                x={hub.point.x + label.dx}
                                y={hub.point.y + label.dy}
                                textAnchor={label.anchor}
                              >
                                {hub.short}
                              </text>
                            </>
                          ) : null}
                        </g>
                      );
                    })}

                    {/* Marcadores de paquetes interactivos con codigo en ruta opcional */}
                    {markers.map((marker) => {
                      const muted = statusFilter !== 'ALL' && marker.status !== statusFilter;
                      return (
                        <g
                          key={marker.id}
                          ref={(node) => {
                            if (node) markerNodes.current.set(marker.id, node);
                            else markerNodes.current.delete(marker.id);
                          }}
                          className={`lt-red__pkg lt-red__pkg--${STATUS_CLASS[marker.status]}${marker.moving ? '' : ' is-parked'}${muted ? ' is-muted' : ''}${focusedPkgId === marker.id ? ' is-focused' : ''}`}
                          style={{ transform: `translate(${marker.point.x}px, ${marker.point.y}px)` }}
                          onClick={() => {
                            setSelectedId(marker.hubId);
                            setFocusedPkgId(marker.id);
                          }}
                        >
                          <title>
                            {marker.trackingCode} · {STATUS_LABEL[marker.status]}
                          </title>
                          <line
                            className="lt-red__trail"
                            x1={marker.trail.x - marker.point.x}
                            y1={marker.trail.y - marker.point.y}
                            x2={0}
                            y2={0}
                          />
                          <circle className="lt-red__pkg-hit" cx={0} cy={0} r={10} />
                          <circle className="lt-red__pkg-mark" cx={0} cy={0} r={marker.moving ? 5 : 4} />
                          {showCodes && marker.moving && !muted ? (
                            <text className="lt-red__pkg-tag" x={9} y={3}>
                              {marker.trackingCode.replace('-ES', '')}
                            </text>
                          ) : null}
                        </g>
                      );
                    })}
                  </svg>

                  {/* Botones HTML accesibles sobre cada hub */}
                  {HUBS.map((hub) => {
                    const summary = summaries.find((s) => s.hub.id === hub.id);
                    const total = summary?.total ?? 0;
                    return (
                      <button
                        key={hub.id}
                        type="button"
                        ref={(node) => {
                          if (node) hubButtons.current.set(hub.id, node);
                          else hubButtons.current.delete(hub.id);
                        }}
                        className={`lt-red__hit${hub.isCenter ? ' is-center' : ''}`}
                        style={{
                          left: `${((hub.point.x - VIEWBOX.x) / VIEWBOX.width) * 100}%`,
                          top: `${((hub.point.y - VIEWBOX.y) / VIEWBOX.height) * 100}%`,
                        }}
                        aria-label={`${hub.name}: ${plural(total)}`}
                        aria-pressed={selectedId === hub.id}
                        onMouseEnter={() => setHoveredId(hub.id)}
                        onMouseLeave={() => setHoveredId((h) => (h === hub.id ? null : h))}
                        onFocus={() => setHoveredId(hub.id)}
                        onBlur={() => setHoveredId((h) => (h === hub.id ? null : h))}
                        onClick={() => {
                          setFocusedPkgId(null);
                          setSelectedId((current) => (current === hub.id ? null : hub.id));
                        }}
                      />
                    );
                  })}
                </div>

                <div className="lt-red__foot">
                  <ul className="lt-red__legend" aria-label="Leyenda">
                    <li>
                      <span className="lt-red__swatch lt-red__swatch--transit" aria-hidden="true" />
                      En tránsito
                    </li>
                    <li>
                      <span className="lt-red__swatch lt-red__swatch--inspected" aria-hidden="true" />
                      Inspeccionado
                    </li>
                    <li>
                      <span className="lt-red__swatch lt-red__swatch--rejected" aria-hidden="true" />
                      Rechazado
                    </li>
                  </ul>
                  <span className="lt-red__tip lt-mono">Clic en hub o envío para despachar o desviar</span>
                </div>
              </section>

              {selectedHub ? (
                <section className="lt-red__panel" ref={panelRef} aria-labelledby="red-panel-title">
                  <div className="lt-red__panel-head">
                    <div>
                      <h2 className="lt-red__panel-title" id="red-panel-title">
                        {selectedHub.name}
                      </h2>
                      <p className="lt-red__panel-sub lt-mono">
                        {selectedHub.isCenter
                          ? `${selectedHub.short} · Centro de clasificación`
                          : `${selectedHub.short} · ${selectedHub.distanceKm} km · ${formatEta(selectedHub.distanceKm)}`}
                      </p>
                    </div>
                    <button type="button" className="lt-btn lt-red__close" onClick={close}>
                      Cerrar
                    </button>
                  </div>

                  <div className="lt-red__corridor-bar">
                    <span className="lt-mono">
                      Carga: <strong>{weightFormat.format(selectedWeight)} kg</strong>
                    </span>
                    <button
                      type="button"
                      className="lt-red__dispatch-btn"
                      onClick={() => handleDispatchToHub(selectedHub)}
                    >
                      <IonIcon icon={addOutline} aria-hidden="true" />
                      <span>Despachar envío</span>
                    </button>
                  </div>

                  {selectedPackages.length === 0 ? (
                    <p className="lt-muted lt-red__empty">Este hub no tiene paquetes asignados.</p>
                  ) : (
                    <ul className="lt-red__list" aria-label={`Paquetes de ${selectedHub.name}`}>
                      {selectedPackages.map((pkg) => (
                        <li
                          key={pkg.id}
                          className={`lt-red__item${focusedPkgId === pkg.id ? ' is-focused' : ''}`}
                          data-status={pkg.status}
                        >
                          <div className="lt-red__item-top">
                            <span className="lt-red__item-code">
                              <PackageLink id={pkg.id} trackingCode={pkg.trackingCode} />
                            </span>
                            <span className={`lt-tag lt-tag--status-${STATUS_CLASS[pkg.status]}`}>
                              {STATUS_LABEL[pkg.status]}
                            </span>
                          </div>
                          <span className="lt-red__item-weight lt-mono">{weightFormat.format(pkg.weightKg)} kg</span>
                          <div className="lt-red__item-actions">
                            <button
                              type="button"
                              className="lt-red__mini-btn lt-red__mini-btn--ok"
                              disabled={pkg.status === 'INSPECTED'}
                              onClick={() => handleQuickStatus(pkg.id, pkg.trackingCode, 'INSPECTED')}
                            >
                              Inspeccionar
                            </button>
                            <button
                              type="button"
                              className="lt-red__mini-btn"
                              disabled={pkg.status === 'REJECTED'}
                              onClick={() => handleQuickStatus(pkg.id, pkg.trackingCode, 'REJECTED')}
                            >
                              Rechazar
                            </button>
                            <button
                              type="button"
                              className="lt-red__mini-btn"
                              disabled={pkg.status === 'IN_TRANSIT'}
                              onClick={() => handleQuickStatus(pkg.id, pkg.trackingCode, 'IN_TRANSIT')}
                            >
                              En tránsito
                            </button>
                          </div>
                          <label className="lt-red__reroute">
                            <span>Desviar a</span>
                            <select
                              aria-label={`Desviar ${pkg.trackingCode} a otro hub`}
                              value={pkg.destinationHub}
                              onChange={(e) => handleQuickReroute(pkg.id, pkg.trackingCode, e.target.value)}
                            >
                              {HUBS.map((h) => (
                                <option key={h.id} value={h.name}>
                                  {h.short} · {cityOf(h)}
                                </option>
                              ))}
                            </select>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : (
                <aside className="lt-red__panel lt-red__directory" aria-label="Directorio de hubs">
                  <div className="lt-red__panel-head">
                    <div>
                      <h2 className="lt-red__panel-title">Corredores activos</h2>
                      <p className="lt-red__panel-sub lt-mono">
                        {movingCount} en ruta · {HUBS.length} hubs · {paused ? 'pausado' : `${speed}×`}
                      </p>
                    </div>
                  </div>
                  <p className="lt-red__hint lt-muted">
                    Selecciona un hub para inspeccionar su ETA, despachar nuevos envíos o desviar paquetes entre
                    corredores.
                  </p>
                  <ul className="lt-red__dir-list">
                    {summaries.map((summary) => (
                      <li key={summary.hub.id}>
                        <button
                          type="button"
                          className={`lt-red__dir-btn${hoveredId === summary.hub.id ? ' is-hovered' : ''}`}
                          onMouseEnter={() => setHoveredId(summary.hub.id)}
                          onMouseLeave={() => setHoveredId((h) => (h === summary.hub.id ? null : h))}
                          onClick={() => setSelectedId(summary.hub.id)}
                        >
                          <span className="lt-red__dir-code lt-mono">{summary.hub.short}</span>
                          <span className="lt-red__dir-name">{cityOf(summary.hub)}</span>
                          <span className="lt-red__dir-count lt-mono">{plural(summary.total)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </aside>
              )}

              <section className="lt-red__table-block" aria-labelledby="red-table-title">
                <h2 className="lt-red__table-title" id="red-table-title">
                  Estado de la red
                </h2>
                <div className="lt-red__table-wrap">
                  <table className="lt-red__table">
                    <thead>
                      <tr>
                        <th scope="col">Hub</th>
                        <th scope="col">
                          <span className="lt-red__full">En tránsito</span>
                          <span className="lt-red__short" aria-hidden="true">
                            Trán.
                          </span>
                        </th>
                        <th scope="col">
                          <span className="lt-red__full">Inspeccionados</span>
                          <span className="lt-red__short" aria-hidden="true">
                            Insp.
                          </span>
                        </th>
                        <th scope="col">
                          <span className="lt-red__full">Rechazados</span>
                          <span className="lt-red__short" aria-hidden="true">
                            Rech.
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaries.map((summary) => (
                        <tr
                          key={summary.hub.id}
                          className={selectedId === summary.hub.id ? 'is-selected' : undefined}
                          onMouseEnter={() => setHoveredId(summary.hub.id)}
                          onMouseLeave={() => setHoveredId((h) => (h === summary.hub.id ? null : h))}
                          onClick={() => setSelectedId((curr) => (curr === summary.hub.id ? null : summary.hub.id))}
                        >
                          <th scope="row">
                            <span className="lt-red__row-code lt-mono">{summary.hub.short}</span>
                            {summary.hub.name}
                          </th>
                          <td>{summary.transit}</td>
                          <td>{summary.inspected}</td>
                          <td>{summary.rejected}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        </main>
      </IonContent>
    </IonPage>
  );
};

export default Red;
