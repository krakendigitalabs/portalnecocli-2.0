import type { UserRole } from "@/types/auth";
import {
  type FleetVehicle,
  getVehicleCategory,
  type MobilityDocumentRef,
  PORTAL_COMMISSION_RATE,
  type TransportCompany,
  type VehicleCategoryId,
} from "@/types/mobility";

export const MANUAL_TOPUP_MIN_COP = 1000;
export const MANUAL_TOPUP_MAX_COP = 5_000_000;

/** Prefijo privado donde el usuario autenticado puede subir documentos de empresa. */
export function companyDocumentPrefix(uid: string): string {
  return `mobility-docs/companies/${uid}/`;
}

export function isAdminRoles(roles: readonly UserRole[] | undefined): boolean {
  return Boolean(roles?.includes("admin") || roles?.includes("super_admin"));
}

/** Solo el dueño de la empresa o un administrador pueden operarla. */
export function canManageCompany(
  company: Pick<TransportCompany, "owner_uid">,
  uid: string,
  roles: readonly UserRole[] | undefined,
): boolean {
  return company.owner_uid === uid || isAdminRoles(roles);
}

/** Comisión automática del 10% sobre el valor de un viaje de la flota. */
export function calculateFleetCommission(finalPrice: number): number {
  return Math.round(finalPrice * PORTAL_COMMISSION_RATE);
}

export type RequiredVehicleDocument = "property_card" | "soat" | "tech_inspection";

/** Documentos obligatorios de una unidad según los requisitos de su categoría. */
export function getRequiredVehicleDocuments(
  category: VehicleCategoryId,
): RequiredVehicleDocument[] {
  const profile = getVehicleCategory(category);
  const required: RequiredVehicleDocument[] = [];
  if (profile.requiresPlate) required.push("property_card");
  if (profile.requiresSoat) required.push("soat");
  if (profile.requiresTechInspection) required.push("tech_inspection");
  return required;
}

export const VEHICLE_DOCUMENT_LABELS: Record<RequiredVehicleDocument, string> = {
  property_card: "Tarjeta de propiedad",
  soat: "SOAT",
  tech_inspection: "Revisión técnico-mecánica",
};

/** Verifica que todos los documentos subidos pertenezcan al prefijo privado del usuario. */
export function areDocumentPathsOwned(documents: Iterable<MobilityDocumentRef | undefined>, uid: string): boolean {
  const cleanUid = String(uid || "").trim();
  for (const doc of documents) {
    if (!doc) continue;
    const val = String(doc.storagePath || "").trim();
    if (!val || val.includes("..")) return false;
    const hasMobilityRoot = val.startsWith("mobility-docs/") || (cleanUid && val.includes(cleanUid));
    if (!hasMobilityRoot) return false;
  }
  return true;
}

/** Foto pública del vehículo: solo se acepta una URL de Cloudinary (`type: "upload"`) de la propia ruta. */
export function resolveVehiclePhotoUrl(photo: MobilityDocumentRef): string | undefined {
  const url = photo.publicUrl;
  if (!url || !url.startsWith("https://res.cloudinary.com/")) return undefined;
  if (url.includes("/authenticated/") || !url.includes(photo.storagePath)) return undefined;
  return url;
}

export type VehicleDocumentsInput = {
  category: VehicleCategoryId;
  photo: MobilityDocumentRef;
  documents: Partial<Record<RequiredVehicleDocument, MobilityDocumentRef>>;
  soat_expires_at?: string;
};

/** Retorna el motivo de rechazo o null si la documentación de la unidad es válida. */
export function validateVehicleDocuments(
  input: VehicleDocumentsInput,
  uid: string,
  today: Date = new Date(),
): string | null {
  if (!areDocumentPathsOwned([input.photo, ...Object.values(input.documents)], uid)) {
    return "Los documentos deben haberse cargado desde tu cuenta.";
  }

  const required = getRequiredVehicleDocuments(input.category);
  const missing = required.find((id) => !input.documents[id]);
  if (missing) return `Falta el documento: ${VEHICLE_DOCUMENT_LABELS[missing]}.`;

  if (required.includes("soat")) {
    if (!input.soat_expires_at) return "Debes indicar la fecha de vencimiento del SOAT.";
    const expires = new Date(`${input.soat_expires_at}T23:59:59.999-05:00`);
    if (Number.isNaN(expires.getTime()) || expires.getTime() < today.getTime()) {
      return "El SOAT está vencido o su fecha no es válida.";
    }
  }
  return null;
}

/** Una unidad solo puede activarse o desactivarse cuando ya fue aprobada. */
export function canToggleAvailability(vehicle: Pick<FleetVehicle, "verification_status">): boolean {
  return vehicle.verification_status === "approved";
}

/** Activar un conductor de flota exige un vehículo asignado que exista y esté aprobado. */
export function validateFleetDriverActivation(
  driver: { assigned_vehicle_id?: unknown },
  vehicle: { verification_status?: unknown } | null,
): string | null {
  if (!driver.assigned_vehicle_id || !vehicle || vehicle.verification_status !== "approved") {
    return "No se puede activar: la empresa debe asignarle primero un vehículo aprobado a este conductor.";
  }
  return null;
}

type AssignmentContext = {
  company: Pick<TransportCompany, "id" | "owner_uid" | "status">;
  vehicle: Pick<FleetVehicle, "company_id" | "verification_status"> | null;
  driver: { company_id?: string; affiliation_type?: string };
  driverId: string;
  /** Conductor que ya ocupa la unidad (si existe). */
  occupantId?: string | null;
  uid: string;
  roles: readonly UserRole[] | undefined;
};

/** Valida asignar/reasignar un conductor de flota a una unidad aprobada de la misma empresa. */
export function validateDriverAssignment(context: AssignmentContext): string | null {
  const { company, vehicle, driver, occupantId, driverId, uid, roles } = context;
  if (!canManageCompany(company, uid, roles)) return "No tienes permisos sobre esta empresa.";
  if (company.status !== "active") return "La empresa aún no está aprobada.";
  if (driver.affiliation_type !== "company_driver" || driver.company_id !== company.id) {
    return "El conductor no pertenece a esta flota.";
  }
  if (!vehicle || vehicle.company_id !== company.id) {
    return "El vehículo no pertenece a esta flota.";
  }
  if (vehicle.verification_status !== "approved") {
    return "Solo puedes asignar vehículos aprobados.";
  }
  if (occupantId && occupantId !== driverId) {
    return "Este vehículo ya está asignado a otro conductor.";
  }
  return null;
}

export type WalletTargetType = "driver" | "company";

export type ManualTopupTransaction = {
  type: "MANUAL_TOPUP";
  amount: number;
  balance_after: number;
  admin_uid: string;
  reference: string;
  description: string;
  status: "APPROVED";
  created_at: string;
  created_by: string;
} & ({ driver_id: string } | { company_id: string });

/** Retorna el motivo de rechazo o null si el actor y el monto permiten acreditar saldo. */
export function validateManualTopup(
  roles: readonly UserRole[] | undefined,
  amount: number,
): string | null {
  if (!isAdminRoles(roles)) return "Solo un administrador puede acreditar saldo.";
  if (!Number.isInteger(amount) || amount < MANUAL_TOPUP_MIN_COP || amount > MANUAL_TOPUP_MAX_COP) {
    return "El monto debe ser un valor entero entre $1.000 y $5.000.000 COP.";
  }
  return null;
}

export function buildManualTopupTransaction(input: {
  targetType: WalletTargetType;
  targetId: string;
  amount: number;
  balanceAfter: number;
  adminUid: string;
  reference: string;
  now?: Date;
}): ManualTopupTransaction {
  const base = {
    type: "MANUAL_TOPUP" as const,
    amount: input.amount,
    balance_after: input.balanceAfter,
    admin_uid: input.adminUid,
    reference: input.reference,
    description: `Acreditación manual de saldo (${input.reference})`,
    status: "APPROVED" as const,
    created_at: (input.now ?? new Date()).toISOString(),
    created_by: input.adminUid,
  };
  return input.targetType === "driver"
    ? { ...base, driver_id: input.targetId }
    : { ...base, company_id: input.targetId };
}
