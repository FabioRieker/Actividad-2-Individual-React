import { IonButton, IonIcon } from '@ionic/react';
import {
  arrowDownOutline,
  arrowUpOutline,
  checkmarkCircleOutline,
  closeCircleOutline,
  removeOutline,
} from 'ionicons/icons';
import { memo, useEffect, useMemo, useRef, useState } from 'react';

import type { PackagePriority, PackageStatus, StatusChangeEvent, WarehousePackage } from '../models/package.model';

import { PackageLink } from './PackageLink';
import './PackageCard.css';

interface PackageCardProps {
  readonly pkg: WarehousePackage;
  readonly onStatusChange: (event: StatusChangeEvent) => void;
}

interface BadgeInfo {
  readonly label: string;
  readonly modifier: string;
}

const STATUS_INFO: Record<PackageStatus, BadgeInfo & { readonly dataStatus: string }> = {
  IN_TRANSIT: { label: 'En tránsito', modifier: 'transit', dataStatus: 'transit' },
  INSPECTED: { label: 'Inspeccionado', modifier: 'inspected', dataStatus: 'inspected' },
  REJECTED: { label: 'Rechazado', modifier: 'rejected', dataStatus: 'rejected' },
};

const PRIORITY_INFO: Record<PackagePriority, BadgeInfo & { readonly icon: string }> = {
  CRITICAL: { label: 'Alta', modifier: 'high', icon: arrowUpOutline },
  STANDARD: { label: 'Media', modifier: 'medium', icon: removeOutline },
  LOW: { label: 'Baja', modifier: 'low', icon: arrowDownOutline },
};

const CITY_CODES: Record<string, string> = {
  madrid: 'MAD',
  barcelona: 'BCN',
  valencia: 'VLC',
  sevilla: 'SVQ',
  bilbao: 'BIO',
  zaragoza: 'ZAZ',
  málaga: 'AGP',
  malaga: 'AGP',
  'a coruña': 'LCG',
  coruña: 'LCG',
};

function hubCode(destination: string): string {
  const city = (destination.split(' - ')[0] ?? destination).trim().toLowerCase();
  const known = CITY_CODES[city];
  if (known) return known;
  return city
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'X');
}

/**
 * Genera un código de barras determinista tipo etiqueta térmica a partir del código de seguimiento.
 * Devuelve un único trazado SVG (una barra por subtrazado) para no crear un nodo por barra.
 */
function barcodePath(code: string): string {
  let d = '';
  let cursor = 0;
  for (let i = 0; i < 14; i += 1) {
    const ch = code.charCodeAt(i % code.length) || 65;
    const w = (ch + i) % 3 === 0 ? 2.2 : 1.1;
    d += `M${cursor.toFixed(1)} 0h${w}v14h-${w}z`;
    cursor += w + ((ch + i) % 2 === 0 ? 1.6 : 2.3);
  }
  return d;
}

const weightFormat = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * ion-button copia los atributos aria-* al botón nativo solo al cargar y su render los restablece al cambiar
 * el estado. Se mantiene aria-disabled del botón nativo sincronizado para que lo anuncien los lectores de pantalla.
 */
function syncAriaDisabled(host: HTMLIonButtonElement | null, disabled: boolean): () => void {
  const expected = String(disabled);
  let observer: MutationObserver | undefined;
  let frame = 0;
  let attempts = 0;
  const attach = (): void => {
    const native = host?.shadowRoot?.querySelector('button');
    if (!native) {
      if (attempts++ < 120) frame = requestAnimationFrame(attach);
      return;
    }
    const apply = (): void => {
      if (native.getAttribute('aria-disabled') !== expected) native.setAttribute('aria-disabled', expected);
    };
    apply();
    observer = new MutationObserver(apply);
    observer.observe(native, { attributes: true, attributeFilter: ['aria-disabled'] });
  };
  attach();
  return () => {
    cancelAnimationFrame(frame);
    observer?.disconnect();
  };
}

function PackageCardComponent({ pkg, onStatusChange }: PackageCardProps) {
  const inspectRef = useRef<HTMLIonButtonElement>(null);
  const rejectRef = useRef<HTMLIonButtonElement>(null);
  const inspected = pkg.status === 'INSPECTED';
  const rejected = pkg.status === 'REJECTED';
  useEffect(() => syncAriaDisabled(inspectRef.current, inspected), [inspected]);
  useEffect(() => syncAriaDisabled(rejectRef.current, rejected), [rejected]);

  // Sello animado al cambiar de estado en tiempo real
  const [shownStatus, setShownStatus] = useState(pkg.status);
  const [stamping, setStamping] = useState(false);
  if (shownStatus !== pkg.status) {
    setShownStatus(pkg.status);
    setStamping(true);
  }

  const status = STATUS_INFO[pkg.status];
  const priority = PRIORITY_INFO[pkg.priority];
  const monogram = useMemo(() => hubCode(pkg.destinationHub), [pkg.destinationHub]);
  const barcode = useMemo(() => barcodePath(pkg.trackingCode), [pkg.trackingCode]);
  const emit = (newStatus: PackageStatus): void => {
    if (pkg.status !== newStatus) onStatusChange({ id: pkg.id, newStatus });
  };
  const titleId = `code-${pkg.id}`;

  return (
    <div className="lt-card-host">
      <article
        className={`lt-card lt-card--${status.modifier}${stamping ? ' is-stamping' : ''}`}
        onAnimationEnd={() => setStamping(false)}
        data-status={status.dataStatus}
        aria-labelledby={titleId}
      >
        <header className="lt-card__head">
          <div className="lt-card__ident">
            <svg className="lt-card__barcode" viewBox="0 0 46 14" aria-hidden="true">
              <path d={barcode} />
            </svg>
            <h2 className="lt-card__code" id={titleId}>
              <PackageLink id={pkg.id} trackingCode={pkg.trackingCode} />
            </h2>
          </div>
          <span className={`lt-tag lt-tag--status-${status.modifier}`}>{status.label}</span>
        </header>

        <dl className="lt-card__meta">
          <div className="lt-card__dest">
            <dt>Destino</dt>
            <dd className="lt-card__dest-row">
              <span className="lt-card__monogram lt-mono" aria-hidden="true">
                {monogram}
              </span>
              <span>{pkg.destinationHub}</span>
            </dd>
          </div>
          <div className="lt-card__spec">
            <dt>Peso</dt>
            <dd className="lt-mono">{weightFormat.format(pkg.weightKg)} kg</dd>
          </div>
          <div className="lt-card__spec">
            <dt>Registrado</dt>
            <dd>
              <time dateTime={pkg.timestamp.toISOString()}>{dateFormat.format(pkg.timestamp)}</time>
            </dd>
          </div>
          <div className="lt-card__spec">
            <dt>Prioridad</dt>
            <dd className={`lt-priority lt-priority--${priority.modifier}`}>
              <IonIcon icon={priority.icon} aria-hidden="true" />
              <span>{priority.label}</span>
            </dd>
          </div>
        </dl>

        <footer className="lt-card__actions">
          <IonButton
            ref={inspectRef}
            className={`lt-btn-inspect${inspected ? ' is-inactive' : ''}`}
            aria-label={`Inspeccionar ${pkg.trackingCode}`}
            aria-disabled={inspected ? 'true' : 'false'}
            onClick={() => emit('INSPECTED')}
          >
            <IonIcon slot="start" icon={checkmarkCircleOutline} aria-hidden="true" />
            Inspeccionar
          </IonButton>
          <IonButton
            ref={rejectRef}
            className={`lt-btn-reject${rejected ? ' is-inactive' : ''}`}
            fill="clear"
            aria-label={`Rechazar ${pkg.trackingCode}`}
            aria-disabled={rejected ? 'true' : 'false'}
            onClick={() => emit('REJECTED')}
          >
            <IonIcon slot="start" icon={closeCircleOutline} aria-hidden="true" />
            Rechazar
          </IonButton>
        </footer>
      </article>
    </div>
  );
}

export const PackageCard = memo(PackageCardComponent);
