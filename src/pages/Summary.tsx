import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { useMemo } from 'react';

import { useFocusHeading } from '../hooks/useFocusHeading';
import { usePageEnter } from '../hooks/usePageEnter';
import type { PackagePriority, WarehousePackage } from '../models/package.model';
import { usePackages } from '../services/packageStore';
import { formatShare, percentOf, PRIORITY_LABEL } from '../utils/labels';
import './PageShell.css';
import './Summary.css';

interface HubBucket {
  readonly label: string;
  readonly count: number;
  readonly weightKg: number;
}

interface PriorityBucket {
  readonly label: string;
  readonly count: number;
  readonly weightKg: number;
  readonly tone: 'high' | 'medium' | 'low';
}

const PRIORITY_ORDER: readonly { readonly key: PackagePriority; readonly tone: 'high' | 'medium' | 'low' }[] = [
  { key: 'CRITICAL', tone: 'high' },
  { key: 'STANDARD', tone: 'medium' },
  { key: 'LOW', tone: 'low' },
];

const weightFormat = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

const DIAL_RADIUS = 54;
const DIAL_CIRC = 2 * Math.PI * DIAL_RADIUS;
const DIAL_TICKS = Array.from({ length: 24 }, (_, i) => i * 15);

const Summary: React.FC = () => {
  const headingRef = useFocusHeading();
  const mainRef = usePageEnter<HTMLElement>();
  const packages = usePackages();
  const total = packages.length;

  const stats = useMemo(() => {
    const count = (status: WarehousePackage['status']): number => packages.filter((p) => p.status === status).length;
    const hubMap = new Map<string, { count: number; weightKg: number }>();
    for (const p of packages) {
      const prev = hubMap.get(p.destinationHub) ?? { count: 0, weightKg: 0 };
      hubMap.set(p.destinationHub, { count: prev.count + 1, weightKg: prev.weightKg + p.weightKg });
    }
    const byHub: readonly HubBucket[] = [...hubMap.entries()]
      .map(([label, v]) => ({ label, count: v.count, weightKg: v.weightKg }))
      .sort((a, b) => b.weightKg - a.weightKg);

    const byPriority: readonly PriorityBucket[] = PRIORITY_ORDER.map(({ key, tone }) => {
      const list = packages.filter((p) => p.priority === key);
      return {
        label: PRIORITY_LABEL[key],
        count: list.length,
        weightKg: list.reduce((sum, p) => sum + p.weightKg, 0),
        tone,
      };
    });

    const maxHubWeight = byHub.reduce((m, b) => Math.max(m, b.weightKg), 1);

    return {
      transit: count('IN_TRANSIT'),
      inspected: count('INSPECTED'),
      rejected: count('REJECTED'),
      weight: packages.reduce((sum, p) => sum + p.weightKg, 0),
      byHub,
      byPriority,
      maxHubWeight,
    };
  }, [packages]);

  const inspectedPct = percentOf(stats.inspected, total);
  const inspLen = total > 0 ? (stats.inspected / total) * DIAL_CIRC : 0;
  const transitLen = total > 0 ? (stats.transit / total) * DIAL_CIRC : 0;
  const rejLen = total > 0 ? (stats.rejected / total) * DIAL_CIRC : 0;

  return (
    <IonPage className="lt-page">
      <IonHeader>
        <IonToolbar>
          <IonTitle>
            <h1 className="lt-page__title" ref={headingRef} tabIndex={-1}>
              Resumen
            </h1>
          </IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="lt-page__content">
        <main className="lt-page__main" ref={mainRef}>
          <section className="lt-sum-hero" aria-label="Telemetría del turno">
            <div className="lt-sum-dial-wrap">
              <svg className="lt-sum-dial" viewBox="0 0 140 140" aria-hidden="true">
                <g className="lt-sum-dial__ticks">
                  {DIAL_TICKS.map((deg) => (
                    <line
                      key={deg}
                      x1={70}
                      y1={4}
                      x2={70}
                      y2={deg % 90 === 0 ? 11 : 8}
                      transform={`rotate(${deg} 70 70)`}
                    />
                  ))}
                </g>
                <circle className="lt-sum-dial__track" cx={70} cy={70} r={DIAL_RADIUS} />
                {stats.inspected > 0 && (
                  <circle
                    className="lt-sum-dial__arc lt-sum-dial__arc--inspected"
                    cx={70}
                    cy={70}
                    r={DIAL_RADIUS}
                    strokeDasharray={`${Math.max(0, inspLen - 3)} ${DIAL_CIRC}`}
                    strokeDashoffset={0}
                  />
                )}
                {stats.transit > 0 && (
                  <circle
                    className="lt-sum-dial__arc lt-sum-dial__arc--transit"
                    cx={70}
                    cy={70}
                    r={DIAL_RADIUS}
                    strokeDasharray={`${Math.max(0, transitLen - 3)} ${DIAL_CIRC}`}
                    strokeDashoffset={-inspLen}
                  />
                )}
                {stats.rejected > 0 && (
                  <circle
                    className="lt-sum-dial__arc lt-sum-dial__arc--rejected"
                    cx={70}
                    cy={70}
                    r={DIAL_RADIUS}
                    strokeDasharray={`${Math.max(0, rejLen - 3)} ${DIAL_CIRC}`}
                    strokeDashoffset={-(inspLen + transitLen)}
                  />
                )}
              </svg>
              <div className="lt-sum-dial__center">
                <span className="lt-sum-dial__pct lt-mono">{percentFormat.format(inspectedPct)}%</span>
                <span className="lt-sum-dial__sub">inspeccionado</span>
              </div>
            </div>

            <ul className="lt-sum-kpis" aria-label="Indicadores">
              <li className="lt-sum-kpi">
                <span className="lt-sum-kpi__label">Paquetes totales</span>
                <span className="lt-sum-kpi__value">{total}</span>
              </li>
              <li className="lt-sum-kpi lt-sum-kpi--transit">
                <span className="lt-sum-kpi__label">En tránsito</span>
                <span className="lt-sum-kpi__value">{stats.transit}</span>
              </li>
              <li className="lt-sum-kpi lt-sum-kpi--inspected">
                <span className="lt-sum-kpi__label">Inspeccionados</span>
                <span className="lt-sum-kpi__value">{stats.inspected}</span>
              </li>
              <li className="lt-sum-kpi lt-sum-kpi--rejected">
                <span className="lt-sum-kpi__label">Rechazados</span>
                <span className="lt-sum-kpi__value">{stats.rejected}</span>
              </li>
              <li className="lt-sum-kpi">
                <span className="lt-sum-kpi__label">Inspeccionado</span>
                <span className="lt-sum-kpi__value">{percentFormat.format(inspectedPct)} %</span>
              </li>
              <li className="lt-sum-kpi">
                <span className="lt-sum-kpi__label">Peso total</span>
                <span className="lt-sum-kpi__value">{weightFormat.format(stats.weight)} kg</span>
              </li>
            </ul>
          </section>

          <div className="lt-sum-grid">
            <section className="lt-panel" aria-labelledby="sum-hub">
              <div className="lt-panel__head-row">
                <h2 className="lt-panel__title" id="sum-hub">
                  Paquetes por destino
                </h2>
                <span className="lt-panel__note lt-mono">Ordenado por carga (kg)</span>
              </div>
              <ul className="lt-bars lt-bars--weight" aria-label="Paquetes por destino">
                {stats.byHub.map((b) => (
                  <li key={b.label}>
                    <span className="lt-bars__name">{b.label}</span>
                    <span className="lt-bars__meta">
                      <strong className="lt-mono">{weightFormat.format(b.weightKg)} kg</strong>
                      <span className="lt-bars__value">{formatShare(b.count, total)}</span>
                    </span>
                    <span className="lt-bars__track" aria-hidden="true">
                      <span
                        className="lt-bars__fill"
                        style={{ width: `${Math.max(4, Math.round((b.weightKg / stats.maxHubWeight) * 100))}%` }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="lt-panel" aria-labelledby="sum-prio">
              <div className="lt-panel__head-row">
                <h2 className="lt-panel__title" id="sum-prio">
                  Paquetes por prioridad
                </h2>
                <span className="lt-panel__note lt-mono">Cuota y peso</span>
              </div>
              <ul className="lt-bars lt-bars--priority" aria-label="Paquetes por prioridad">
                {stats.byPriority.map((b) => (
                  <li key={b.label} data-tone={b.tone}>
                    <span className="lt-bars__name">{b.label}</span>
                    <span className="lt-bars__meta">
                      <strong className="lt-mono">{weightFormat.format(b.weightKg)} kg</strong>
                      <span className="lt-bars__value">{formatShare(b.count, total)}</span>
                    </span>
                    <span className="lt-bars__track" aria-hidden="true">
                      <span className="lt-bars__fill" style={{ width: `${percentOf(b.count, total)}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </main>
      </IonContent>
    </IonPage>
  );
};

export default Summary;
