import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonPage,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { addOutline, arrowUndoOutline } from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { PackageCard } from '../components/PackageCard';
import { useDebouncedSearchTerm } from '../hooks/useDebouncedSearchTerm';
import { useFocusHeading } from '../hooks/useFocusHeading';
import { usePageEnter } from '../hooks/usePageEnter';
import type { PackagePriority, PackageStatus, PriorityFilter, StatusChangeEvent } from '../models/package.model';
import { addPackage, undoLast, updateStatus, useDataSource, useHubs, usePackages } from '../services/packageStore';
import type { DataSource } from '../services/packageStore';
import './Home.css';

type StatusFilter = 'ALL' | PackageStatus;
type SortKey = 'code' | 'weight' | 'priority' | 'recent';

const PRIORITY_OPTIONS: readonly { readonly value: PriorityFilter; readonly label: string }[] = [
  { value: 'ALL', label: 'Todas' },
  { value: 'CRITICAL', label: 'Alta' },
  { value: 'STANDARD', label: 'Media' },
  { value: 'LOW', label: 'Baja' },
];

const STATUS_FILTERS: readonly { readonly value: StatusFilter; readonly label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'IN_TRANSIT', label: 'En tránsito' },
  { value: 'INSPECTED', label: 'Inspeccionados' },
  { value: 'REJECTED', label: 'Rechazados' },
];

const PRIORITY_RANK: Record<PackagePriority, number> = {
  CRITICAL: 0,
  STANDARD: 1,
  LOW: 2,
};

function isPriorityFilter(value: unknown): value is PriorityFilter {
  return PRIORITY_OPTIONS.some((option) => option.value === value);
}

const STATUS_ANNOUNCEMENT: Record<PackageStatus, string> = {
  IN_TRANSIT: 'en tránsito',
  INSPECTED: 'inspeccionado',
  REJECTED: 'rechazado',
};

const SEARCH_LABEL = 'Buscar código o destino';

/** Mensaje de la lista vacía según el estado de la conexión con la base de datos. */
const EMPTY_SOURCE: Record<DataSource, { readonly title: string; readonly text: string }> = {
  none: {
    title: 'Sin base de datos',
    text: 'La aplicación no tiene configurada la conexión con Supabase, así que no hay paquetes que mostrar.',
  },
  loading: { title: 'Cargando paquetes…', text: 'Leyendo el turno desde la base de datos de Supabase.' },
  remote: { title: 'Sin paquetes en el turno', text: 'La base de datos no tiene paquetes registrados todavía.' },
  error: {
    title: 'Sin conexión con la base de datos',
    text: 'No se han podido cargar los paquetes desde Supabase. Comprueba la conexión y recarga la página.',
  },
};

function runWithViewTransition(update: () => void): void {
  const reduceMotion =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !('startViewTransition' in document)) {
    update();
    return;
  }
  document.startViewTransition(() => {
    flushSync(update);
  });
}

function KpiValue({ value }: { readonly value: number }) {
  const [shown, setShown] = useState(value);
  const [changed, setChanged] = useState(false);
  if (shown !== value) {
    setShown(value);
    setChanged(true);
  }
  return (
    <span key={value} className={`lt-kpi__value${changed ? ' is-tick' : ''}`}>
      {value}
    </span>
  );
}

const Home: React.FC = () => {
  const searchbarRef = useRef<HTMLIonSearchbarElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useFocusHeading();
  const mainRef = usePageEnter<HTMLElement>();
  const packages = usePackages();
  const hubs = useHubs();
  const dataSource = useDataSource();
  const [query, setQuery] = useState('');
  const [term, setSearchInput] = useDebouncedSearchTerm();
  const [priority, setPriority] = useState<PriorityFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('code');
  const [announcement, setAnnouncement] = useState('');
  const [lastAction, setLastAction] = useState<string | null>(null);

  // Estado del formulario de alta de paquete (<dialog>)
  const [newHubChoice, setNewHub] = useState('');
  // Hasta que el operario elija, se propone el primer hub que no es el central
  const newHub = newHubChoice || (hubs.find((h) => !h.isCenter) ?? hubs[0])?.name || '';
  const [newWeight, setNewWeight] = useState('5.5');
  const [newPriority, setNewPriority] = useState<PackagePriority>('STANDARD');

  const visible = useMemo(() => {
    const filtered = packages.filter(
      (p) =>
        (priority === 'ALL' || p.priority === priority) &&
        (statusFilter === 'ALL' || p.status === statusFilter) &&
        (term === '' || p.trackingCode.toLowerCase().includes(term) || p.destinationHub.toLowerCase().includes(term)),
    );
    if (sortBy === 'code') return filtered;
    const copy = [...filtered];
    if (sortBy === 'weight') copy.sort((a, b) => b.weightKg - a.weightKg);
    else if (sortBy === 'priority') copy.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
    else if (sortBy === 'recent') copy.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    return copy;
  }, [packages, term, priority, statusFilter, sortBy]);

  const kpis = useMemo(
    () => ({
      transit: packages.filter((p) => p.status === 'IN_TRANSIT').length,
      inspected: packages.filter((p) => p.status === 'INSPECTED').length,
      rejected: packages.filter((p) => p.status === 'REJECTED').length,
    }),
    [packages],
  );

  // Atajo de teclado '/' para enfocar el buscador rapidamente
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      void searchbarRef.current?.setFocus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const clearFilters = useCallback((): void => {
    setQuery('');
    setSearchInput('');
    setPriority('ALL');
    setStatusFilter('ALL');
    setSortBy('code');
  }, [setSearchInput]);

  useEffect(() => {
    let active = true;
    void customElements
      .whenDefined('ion-searchbar')
      .then(() => searchbarRef.current?.getInputElement())
      .then((input) => {
        if (active) input?.setAttribute('aria-label', SEARCH_LABEL);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleStatusChange = useCallback(
    (e: StatusChangeEvent): void => {
      const target = packages.find((p) => p.id === e.id);
      runWithViewTransition(() => {
        updateStatus(e.id, e.newStatus);
        if (target && target.status !== e.newStatus) {
          const msg = `${target.trackingCode} marcado como ${STATUS_ANNOUNCEMENT[e.newStatus]}`;
          setAnnouncement(msg);
          setLastAction(msg);
        }
      });
    },
    [packages],
  );

  const handleUndoBanner = useCallback((): void => {
    const undone = undoLast();
    if (undone) {
      setAnnouncement(`Cambio deshecho: ${undone.trackingCode}`);
    }
    setLastAction(null);
  }, []);

  const openNewDialog = (): void => {
    dialogRef.current?.showModal();
  };

  const closeNewDialog = (): void => {
    dialogRef.current?.close();
  };

  const handleCreateSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const parsedWeight = Number.parseFloat(newWeight.replace(',', '.'));
    if (Number.isNaN(parsedWeight) || parsedWeight <= 0 || !newHub) return;
    const created = addPackage({
      destinationHub: newHub,
      weightKg: parsedWeight,
      priority: newPriority,
    });
    setAnnouncement(`Nuevo envío ${created.trackingCode} registrado para ${created.destinationHub}`);
    setNewWeight('5.5');
    setNewPriority('STANDARD');
    closeNewDialog();
  };

  const total = packages.length;
  const kpiCells: readonly { readonly key: string; readonly label: string; readonly value: number }[] = [
    { key: 'total', label: 'Total', value: total },
    { key: 'transit', label: 'En tránsito', value: kpis.transit },
    { key: 'inspected', label: 'Inspeccionados', value: kpis.inspected },
    { key: 'rejected', label: 'Rechazados', value: kpis.rejected },
  ];
  const countLabel =
    visible.length === total
      ? total === 1
        ? '1 paquete'
        : `${total} paquetes`
      : `${visible.length} de ${total} ${total === 1 ? 'paquete' : 'paquetes'}`;

  const hasFilters = query !== '' || priority !== 'ALL' || statusFilter !== 'ALL' || sortBy !== 'code';

  return (
    <IonPage className="lt-home-page">
      <IonHeader className="lt-home-header">
        <IonToolbar>
          <IonTitle>
            <span className="lt-brand">
              <span className="lt-brand__mark" aria-hidden="true" />
              <span className="lt-brand__name">LogiTrack Express</span>
            </span>
          </IonTitle>
          <div slot="end" className="lt-home-actions">
            <span className="lt-dock">
              <span className="lt-dock__label">Muelle</span>
              <span className="lt-dock__no">02</span>
            </span>
            <button type="button" className="lt-new-btn" onClick={openNewDialog}>
              <IonIcon icon={addOutline} aria-hidden="true" />
              <span>Nuevo envío</span>
            </button>
          </div>
        </IonToolbar>
      </IonHeader>
      <IonContent className="lt-content">
        <div className="lt-controls" role="search">
          <IonSearchbar
            ref={searchbarRef}
            debounce={0}
            aria-label={SEARCH_LABEL}
            placeholder="Buscar código o destino"
            value={query}
            onIonInput={(e) => {
              const value = e.detail.value ?? '';
              setQuery(value);
              setSearchInput(value);
            }}
          />
          <IonSegment
            aria-label="Filtrar por prioridad"
            value={priority}
            onIonChange={(e) => {
              const value = e.detail.value;
              if (isPriorityFilter(value)) setPriority(value);
            }}
          >
            {PRIORITY_OPTIONS.map((option) => (
              <IonSegmentButton key={option.value} value={option.value}>
                <IonLabel>{option.label}</IonLabel>
              </IonSegmentButton>
            ))}
          </IonSegment>
        </div>
        <main className="lt-main" ref={mainRef}>
          <h1 className="lt-sr-only" ref={headingRef} tabIndex={-1}>
            Listado de paquetes
          </h1>

          {/* Franja editorial abierta (reglas horizontales 1 px, sin caja externa) */}
          <div className="lt-overview">
            <ul className="lt-kpis" aria-label="Resumen por estado">
              {kpiCells.map((cell) => (
                <li key={cell.key} className={`lt-kpi lt-kpi--${cell.key}`}>
                  <span className="lt-kpi__label">{cell.label}</span>
                  <KpiValue value={cell.value} />
                </li>
              ))}
            </ul>
            <span className="lt-meter" aria-hidden="true">
              {kpis.transit > 0 && (
                <span className="lt-meter__seg lt-meter__seg--transit" style={{ flexGrow: kpis.transit }} />
              )}
              {kpis.inspected > 0 && (
                <span className="lt-meter__seg lt-meter__seg--inspected" style={{ flexGrow: kpis.inspected }} />
              )}
              {kpis.rejected > 0 && (
                <span className="lt-meter__seg lt-meter__seg--rejected" style={{ flexGrow: kpis.rejected }} />
              )}
            </span>
          </div>

          <div role="status" className="lt-sr-only">
            {announcement}
          </div>

          {/* Filtros de estado + ordenacion + contador */}
          <div className="lt-subbar">
            <div className="lt-status-tabs" role="group" aria-label="Filtrar por estado">
              {STATUS_FILTERS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`lt-status-tab${statusFilter === opt.value ? ' is-active' : ''}`}
                  aria-pressed={statusFilter === opt.value}
                  onClick={() => setStatusFilter(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="lt-subbar__right">
              <p className="lt-result-count" role="status" aria-live="polite">
                {countLabel}
              </p>
              <label className="lt-sort">
                <span className="lt-sr-only">Ordenar paquetes</span>
                <select
                  className="lt-sort__select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                >
                  <option value="code">Orden: Código</option>
                  <option value="weight">Mayor peso</option>
                  <option value="priority">Mayor prioridad</option>
                  <option value="recent">Más reciente</option>
                </select>
              </label>
              {hasFilters && (
                <button type="button" className="lt-clear-inline" onClick={clearFilters}>
                  Limpiar
                </button>
              )}
            </div>
          </div>

          {lastAction && (
            <div className="lt-undo-bar">
              <span>{lastAction}</span>
              <div className="lt-undo-bar__actions">
                <button type="button" className="lt-undo-btn" onClick={handleUndoBanner}>
                  <IonIcon icon={arrowUndoOutline} aria-hidden="true" />
                  <span>Deshacer</span>
                </button>
                <button
                  type="button"
                  className="lt-undo-dismiss"
                  aria-label="Cerrar aviso"
                  onClick={() => setLastAction(null)}
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {packages.length === 0 ? (
            <div className="lt-empty" role="status">
              <h2 className="lt-empty__title">{EMPTY_SOURCE[dataSource].title}</h2>
              <p className="lt-empty__text">{EMPTY_SOURCE[dataSource].text}</p>
            </div>
          ) : visible.length === 0 ? (
            <div className="lt-empty">
              <h2 className="lt-empty__title">Sin paquetes</h2>
              <p className="lt-empty__text">
                Ningún paquete coincide con la búsqueda o los filtros activos. Prueba con otro término o restablece los
                filtros.
              </p>
              <IonButton fill="outline" className="lt-btn-outline" onClick={clearFilters}>
                Limpiar filtros
              </IonButton>
            </div>
          ) : (
            <IonList className="lt-grid" lines="none" role="list" aria-label="Paquetes">
              {visible.map((pkg) => (
                <IonItemSliding key={pkg.id}>
                  <IonItem lines="none" className="lt-item">
                    <PackageCard pkg={pkg} onStatusChange={handleStatusChange} />
                  </IonItem>
                  <IonItemOptions side="end">
                    <IonItemOption
                      className="lt-option-inspect"
                      onClick={() => handleStatusChange({ id: pkg.id, newStatus: 'INSPECTED' })}
                    >
                      Inspeccionar
                    </IonItemOption>
                    <IonItemOption
                      className="lt-option-reject"
                      onClick={() => handleStatusChange({ id: pkg.id, newStatus: 'REJECTED' })}
                    >
                      Rechazar
                    </IonItemOption>
                  </IonItemOptions>
                </IonItemSliding>
              ))}
            </IonList>
          )}
        </main>
      </IonContent>

      {/* Dialogo modal nativo para registrar nuevos paquetes en el turno */}
      <dialog ref={dialogRef} className="lt-dialog" aria-labelledby="new-pkg-title">
        <div className="lt-dialog__head">
          <h2 id="new-pkg-title" className="lt-dialog__title">
            Registrar nuevo envío
          </h2>
          <button type="button" className="lt-dialog__close" aria-label="Cerrar formulario" onClick={closeNewDialog}>
            ×
          </button>
        </div>
        <form className="lt-dialog__form" onSubmit={handleCreateSubmit}>
          <label className="lt-field">
            <span className="lt-field__label">Hub de destino</span>
            <select className="lt-field__input" value={newHub} onChange={(e) => setNewHub(e.target.value)}>
              {hubs.map((hub) => (
                <option key={hub.id} value={hub.name}>
                  {hub.short} · {hub.name}
                </option>
              ))}
            </select>
          </label>
          <div className="lt-field-row">
            <label className="lt-field">
              <span className="lt-field__label">Peso (kg)</span>
              <input
                className="lt-field__input lt-mono"
                type="number"
                step="0.1"
                min="0.1"
                max="500"
                required
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
              />
            </label>
            <label className="lt-field">
              <span className="lt-field__label">Prioridad</span>
              <select
                className="lt-field__input"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as PackagePriority)}
              >
                <option value="CRITICAL">Alta</option>
                <option value="STANDARD">Media</option>
                <option value="LOW">Baja</option>
              </select>
            </label>
          </div>
          <div className="lt-dialog__foot">
            <button type="button" className="lt-btn" onClick={closeNewDialog}>
              Cancelar
            </button>
            <button type="submit" className="lt-btn lt-btn--primary">
              Registrar y despachar
            </button>
          </div>
        </form>
      </dialog>
    </IonPage>
  );
};

export default Home;
