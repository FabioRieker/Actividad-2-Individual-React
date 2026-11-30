/** Prioridad logística de un paquete. */
export type PackagePriority = 'CRITICAL' | 'STANDARD' | 'LOW';

/** Estado de inspección de un paquete. */
export type PackageStatus = 'IN_TRANSIT' | 'INSPECTED' | 'REJECTED';

/** Paquete del almacén de LogiTrack Express. */
export interface WarehousePackage {
  /** Identificador UUID. */
  readonly id: string;
  /** Código de seguimiento con formato LTK-XXXX-ES. */
  readonly trackingCode: string;
  readonly destinationHub: string;
  readonly weightKg: number;
  readonly priority: PackagePriority;
  readonly status: PackageStatus;
  readonly timestamp: Date;
}

/** Datos necesarios para registrar un nuevo paquete en el turno. */
export interface NewPackageInput {
  readonly destinationHub: string;
  readonly weightKg: number;
  readonly priority: PackagePriority;
}

/** Nota de inspección añadida por el operario a un paquete. */
export interface PackageNote {
  readonly id: string;
  readonly packageId: string;
  readonly text: string;
  readonly at: Date;
}

/** Evento de cambio de estado emitido por la UI. */
export type StatusChangeEvent = {
  readonly id: string;
  readonly newStatus: PackageStatus;
};

/** Filtro de prioridad de la lista; 'ALL' desactiva el filtro. */
export type PriorityFilter = 'ALL' | PackagePriority;

/** Registro inmutable de un cambio de estado. */
export interface ActivityEntry {
  readonly id: string;
  readonly packageId: string;
  readonly trackingCode: string;
  readonly from: PackageStatus;
  readonly to: PackageStatus;
  readonly at: Date;
}
