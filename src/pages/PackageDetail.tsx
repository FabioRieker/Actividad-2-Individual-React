import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { useFocusHeading } from '../hooks/useFocusHeading';
import { usePageEnter } from '../hooks/usePageEnter';
import type { PackageStatus } from '../models/package.model';
import {
  addNote,
  reroutePackage,
  updateStatus,
  useActivity,
  useHubs,
  useNotes,
  usePackages,
} from '../services/packageStore';
import { formatDateTime, PRIORITY_LABEL, STATUS_LABEL } from '../utils/labels';
import './PageShell.css';
import './PackageDetail.css';

const STATUS_CLASS: Record<PackageStatus, string> = {
  IN_TRANSIT: 'transit',
  INSPECTED: 'inspected',
  REJECTED: 'rejected',
};

const weightFormat = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

const PackageDetail: React.FC = () => {
  const headingRef = useFocusHeading();
  const mainRef = usePageEnter<HTMLElement>();
  const { id } = useParams<{ id: string }>();
  const packages = usePackages();
  const hubs = useHubs();
  const activity = useActivity();
  const allNotes = useNotes();
  const [announcement, setAnnouncement] = useState('');
  const [noteText, setNoteText] = useState('');
  const [copied, setCopied] = useState(false);

  const pkg = packages.find((p) => p.id === id);
  const history = activity.filter((entry) => entry.packageId === id);
  const pkgNotes = allNotes.filter((n) => n.packageId === id);

  const change = (newStatus: PackageStatus): void => {
    if (!pkg || pkg.status === newStatus) return;
    updateStatus(pkg.id, newStatus);
    setAnnouncement(`${pkg.trackingCode} marcado como ${STATUS_LABEL[newStatus].toLowerCase()}`);
  };

  const handleReroute = (hubName: string): void => {
    if (!pkg) return;
    reroutePackage(pkg.id, hubName);
    setAnnouncement(`${pkg.trackingCode} desviado a ${hubName}`);
  };

  const handleCopy = (): void => {
    if (!pkg) return;
    void navigator.clipboard?.writeText(pkg.trackingCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleNoteSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!pkg || !noteText.trim()) return;
    addNote(pkg.id, noteText);
    setNoteText('');
    setAnnouncement('Nota de inspección añadida');
  };

  return (
    <IonPage className="lt-page">
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/paquetes" text="Paquetes" />
          </IonButtons>
          <IonTitle>
            <h1 className={`lt-page__title${pkg ? ' lt-page__title--code' : ''}`} ref={headingRef} tabIndex={-1}>
              {pkg ? pkg.trackingCode : 'Paquete no encontrado'}
            </h1>
          </IonTitle>
          {pkg && (
            <div slot="end">
              <button type="button" className="lt-btn lt-det-copy" onClick={handleCopy}>
                {copied ? 'Copiado' : 'Copiar código'}
              </button>
            </div>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent className="lt-page__content">
        <main className="lt-page__main" ref={mainRef}>
          {pkg ? (
            <>
              <div className="lt-det-badges">
                <span className={`lt-tag lt-tag--status-${STATUS_CLASS[pkg.status]}`}>{STATUS_LABEL[pkg.status]}</span>
                <span className="lt-det-sep" aria-hidden="true">
                  /
                </span>
                <span className="lt-tag lt-tag--plain">{PRIORITY_LABEL[pkg.priority]}</span>
              </div>

              <section className="lt-panel" aria-labelledby="det-data">
                <h2 className="lt-panel__title" id="det-data">
                  Datos del paquete
                </h2>
                <dl className="lt-det-fields">
                  <dt>Identificador</dt>
                  <dd className="lt-det-fields__mono">{pkg.id}</dd>
                  <dt>Código</dt>
                  <dd className="lt-mono">{pkg.trackingCode}</dd>
                  <dt>Destino</dt>
                  <dd>{pkg.destinationHub}</dd>
                  <dt>Peso</dt>
                  <dd className="lt-mono">{weightFormat.format(pkg.weightKg)} kg</dd>
                  <dt>Prioridad</dt>
                  <dd>{PRIORITY_LABEL[pkg.priority]}</dd>
                  <dt>Estado</dt>
                  <dd>{STATUS_LABEL[pkg.status]}</dd>
                  <dt>Registrado</dt>
                  <dd>
                    <time dateTime={pkg.timestamp.toISOString()}>{formatDateTime(pkg.timestamp)}</time>
                  </dd>
                </dl>
              </section>

              <section className="lt-panel" aria-labelledby="det-actions">
                <h2 className="lt-panel__title" id="det-actions">
                  Acciones y desvío
                </h2>
                <div className="lt-det-actions">
                  <button
                    type="button"
                    className="lt-btn lt-btn--primary"
                    aria-disabled={pkg.status === 'INSPECTED'}
                    onClick={() => change('INSPECTED')}
                  >
                    Inspeccionar
                  </button>
                  <button
                    type="button"
                    className="lt-btn"
                    aria-disabled={pkg.status === 'REJECTED'}
                    onClick={() => change('REJECTED')}
                  >
                    Rechazar
                  </button>
                  <button
                    type="button"
                    className="lt-btn"
                    aria-disabled={pkg.status === 'IN_TRANSIT'}
                    onClick={() => change('IN_TRANSIT')}
                  >
                    Devolver a tránsito
                  </button>
                </div>
                <label className="lt-det-reroute">
                  <span className="lt-det-reroute__label">Reasignar hub de destino</span>
                  <select
                    className="lt-det-reroute__select"
                    value={pkg.destinationHub}
                    onChange={(e) => handleReroute(e.target.value)}
                  >
                    {hubs.map((hub) => (
                      <option key={hub.id} value={hub.name}>
                        {hub.short} · {hub.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div role="status" className="lt-sr-only">
                  {announcement}
                </div>
              </section>

              <section className="lt-panel" aria-labelledby="det-notes">
                <h2 className="lt-panel__title" id="det-notes">
                  Notas de inspección
                </h2>
                <form className="lt-det-note-form" onSubmit={handleNoteSubmit}>
                  <input
                    type="text"
                    className="lt-det-note-input"
                    aria-label="Nueva nota de inspección"
                    placeholder="Ej.: Precinto intacto, listo para carga en muelle 02"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                  />
                  <button type="submit" className="lt-btn" disabled={!noteText.trim()}>
                    Añadir nota
                  </button>
                </form>
                {pkgNotes.length === 0 ? (
                  <p className="lt-muted lt-det-empty-notes">Sin notas registradas para este envío.</p>
                ) : (
                  <ul className="lt-det-notes-list">
                    {pkgNotes.map((note) => (
                      <li key={note.id} className="lt-det-note">
                        <p>{note.text}</p>
                        <time className="lt-mono" dateTime={note.at.toISOString()}>
                          {formatDateTime(note.at)}
                        </time>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="lt-panel" aria-labelledby="det-timeline">
                <h2 className="lt-panel__title" id="det-timeline">
                  Línea de tiempo
                </h2>
                <ol className="lt-timeline" aria-label="Historial del paquete">
                  <li className="lt-timeline__item" data-status={history[0]?.from ?? pkg.status}>
                    Registrado como {STATUS_LABEL[history[0]?.from ?? pkg.status].toLowerCase()}
                    <time className="lt-timeline__time" dateTime={pkg.timestamp.toISOString()}>
                      {formatDateTime(pkg.timestamp)}
                    </time>
                  </li>
                  {history.map((entry) => (
                    <li className="lt-timeline__item" key={entry.id} data-status={entry.to}>
                      {STATUS_LABEL[entry.from]} → {STATUS_LABEL[entry.to]}
                      <time className="lt-timeline__time" dateTime={entry.at.toISOString()}>
                        {formatDateTime(entry.at)}
                      </time>
                    </li>
                  ))}
                </ol>
                {history.length === 0 ? <p className="lt-muted">Sin cambios de estado registrados.</p> : null}
              </section>
            </>
          ) : (
            <div className="lt-det-missing">
              <h2 className="lt-panel__title">No encontramos este paquete</h2>
              <p className="lt-muted">
                El identificador no corresponde a ningún paquete. Puede que el enlace sea antiguo o esté incompleto.
              </p>
              <IonButton routerLink="/paquetes" routerDirection="back">
                Volver a Paquetes
              </IonButton>
            </div>
          )}
        </main>
      </IonContent>
    </IonPage>
  );
};

export default PackageDetail;
