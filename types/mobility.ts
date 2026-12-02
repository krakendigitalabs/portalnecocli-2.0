/**
 * Catálogo central de movilidad de Neco-Dispatch 2.0.
 * Fuente única de verdad: categorías, tarifas, capacidad, modalidad contractual y requisitos documentales.
 * No importar `types/driver.ts` aquí (evita ciclos); `driver.ts` deriva `VehicleType` de este módulo.
 */

export const VEHICLE_CATEGORY_IDS = [
  "motocarro",
  "moto",
  "carro_particular",
  "carro_turismo",
  "bus",
  "bicicleta",
  "patineta_electrica",
] as const;
export type VehicleCategoryId = (typeof VEHICLE_CATEGORY_IDS)[number];

/** Valores históricos guardados en Firestore que deben seguir siendo válidos. */
export const LEGACY_VEHICLE_TYPES = ["mototaxi", "taxi", "lancha"] as const;
export type LegacyVehicleType = (typeof LEGACY_VEHICLE_TYPES)[number];

export type VehicleGroup = "traslados" | "micromovilidad";
export type ContractModel = "arrendamiento_con_conductor" | "alquiler_vehiculo";

export interface VehicleCategory {
  id: VehicleCategoryId;
  label: string;
  description: string;
  group: VehicleGroup;
  /** Capacidad máxima de pasajeros aceptada para la categoría. */
  suggestedCapacity: number;
  contractModel: ContractModel;
  /** Tarifa base diurna en COP (mínima de la categoría). */
  baseFare: number;
  /** Kilómetros incluidos en la tarifa base (solo traslados). */
  baseDistanceKm: number;
  /** COP por km adicional (solo traslados). */
  perKmRate: number;
  /** COP por hora adicional de alquiler (solo micromovilidad). */
  perHourRate: number;
  requiresLicense: boolean;
  requiresSoat: boolean;
  requiresPlate: boolean;
  requiresTechInspection: boolean;
}

export const VEHICLE_CATEGORIES: Record<VehicleCategoryId, VehicleCategory> = {
  motocarro: {
    id: "motocarro",
    label: "Motocarro",
    description: "El clásico de Necoclí: cómodo para 2 a 3 personas con equipaje.",
    group: "traslados",
    suggestedCapacity: 3,
    contractModel: "arrendamiento_con_conductor",
    baseFare: 6600,
    baseDistanceKm: 3,
    perKmRate: 1500,
    perHourRate: 0,
    requiresLicense: true,
    requiresSoat: true,
    requiresPlate: true,
    requiresTechInspection: true,
  },
  moto: {
    id: "moto",
    label: "Moto / Mototaxi",
    description: "Rápida y económica para una persona.",
    group: "traslados",
    suggestedCapacity: 2,
    contractModel: "arrendamiento_con_conductor",
    baseFare: 3000,
    baseDistanceKm: 3,
    perKmRate: 1500,
    perHourRate: 0,
    requiresLicense: true,
    requiresSoat: true,
    requiresPlate: true,
    requiresTechInspection: true,
  },
  carro_particular: {
    id: "carro_particular",
    label: "Carro particular",
    description: "Carro en arrendamiento con conductor para tu familia o pareja.",
    group: "traslados",
    suggestedCapacity: 4,
    contractModel: "arrendamiento_con_conductor",
    baseFare: 25000,
    baseDistanceKm: 3,
    perKmRate: 4000,
    perHourRate: 0,
    requiresLicense: true,
    requiresSoat: true,
    requiresPlate: true,
    requiresTechInspection: true,
  },
  carro_turismo: {
    id: "carro_turismo",
    label: "Carro / Campero / Van",
    description: "Ideal para grupos y trayectos largos por la región.",
    group: "traslados",
    suggestedCapacity: 8,
    contractModel: "arrendamiento_con_conductor",
    baseFare: 30000,
    baseDistanceKm: 3,
    perKmRate: 5000,
    perHourRate: 0,
    requiresLicense: true,
    requiresSoat: true,
    requiresPlate: true,
    requiresTechInspection: true,
  },
  bus: {
    id: "bus",
    label: "Bus / Buseta",
    description: "Traslados para grupos grandes, eventos y excursiones.",
    group: "traslados",
    suggestedCapacity: 40,
    contractModel: "arrendamiento_con_conductor",
    baseFare: 60000,
    baseDistanceKm: 3,
    perKmRate: 8000,
    perHourRate: 0,
    requiresLicense: true,
    requiresSoat: true,
    requiresPlate: true,
    requiresTechInspection: true,
  },
  bicicleta: {
    id: "bicicleta",
    label: "Bicicleta en alquiler",
    description: "Recorre la costa a tu ritmo. Tarifa por hora.",
    group: "micromovilidad",
    suggestedCapacity: 1,
    contractModel: "alquiler_vehiculo",
    baseFare: 8000,
    baseDistanceKm: 0,
    perKmRate: 0,
    perHourRate: 8000,
    requiresLicense: false,
    requiresSoat: false,
    requiresPlate: false,
    requiresTechInspection: false,
  },
  patineta_electrica: {
    id: "patineta_electrica",
    label: "Patineta eléctrica en alquiler",
    description: "Movilidad ligera y divertida. Tarifa por hora.",
    group: "micromovilidad",
    suggestedCapacity: 1,
    contractModel: "alquiler_vehiculo",
    baseFare: 12000,
    baseDistanceKm: 0,
    perKmRate: 0,
    perHourRate: 12000,
    requiresLicense: false,
    requiresSoat: false,
    requiresPlate: false,
    requiresTechInspection: false,
  },
};

export const VEHICLE_GROUP_LABELS: Record<VehicleGroup, string> = {
  traslados: "Traslados y grupos",
  micromovilidad: "Micromovilidad",
};

export const CONTRACT_MODEL_LABELS: Record<ContractModel, string> = {
  arrendamiento_con_conductor: "Contrato digital de arrendamiento de vehículo con conductor",
  alquiler_vehiculo: "Contrato digital de alquiler de vehículo",
};

export const MAX_RENTAL_HOURS = 12;

/** Comisión del portal por servicio (10%). */
export const PORTAL_COMMISSION_RATE = 0.1;

export function isVehicleCategoryId(value: string): value is VehicleCategoryId {
  return (VEHICLE_CATEGORY_IDS as readonly string[]).includes(value);
}

/** Categoría canónica de un valor (incluye alias históricos). `lancha` no tiene categoría. */
export function toCategoryId(vehicleType: string): VehicleCategoryId | null {
  if (isVehicleCategoryId(vehicleType)) return vehicleType;
  if (vehicleType === "mototaxi") return "moto";
  if (vehicleType === "taxi") return "carro_turismo";
  return null;
}

/** Perfil operativo/tarifario; los valores históricos sin categoría usan el perfil de motocarro. */
export function getVehicleCategory(vehicleType: string): VehicleCategory {
  const id = toCategoryId(vehicleType);
  return VEHICLE_CATEGORIES[id ?? "motocarro"];
}

// --- Empresas de transporte y flotas (Fase 2B) ---

export type CompanyStatus = "pending_approval" | "active" | "suspended" | "rejected";

/** Referencia a un documento privado almacenado en Cloudinary (nunca una URL pública). */
export interface MobilityDocumentRef {
  storagePath: string;
  resourceType: "raw" | "image";
  format: string;
  /** Solo en fotos de vehículo (`type: "upload"`). */
  publicUrl?: string;
}

export interface TransportCompanyDocuments {
  rut: MobilityDocumentRef;
  chamber_of_commerce: MobilityDocumentRef;
  rep_id: MobilityDocumentRef;
  policy?: MobilityDocumentRef;
}

/** Colección `transport_companies` */
export interface TransportCompany {
  id: string;
  owner_uid: string;
  legal_name: string;
  nit: string;
  representative_name: string;
  phone: string;
  email: string;
  status: CompanyStatus;
  documents: TransportCompanyDocuments;
  wallet_balance: number;
  accepted_terms_at: string;
  rejection_reason?: string;
  created_at: string;
  updated_at: string;
}

export type VehicleOwnerType = "company" | "independent";
export type VehicleVerificationStatus = "pending" | "approved" | "rejected";

export interface FleetVehicleDocuments {
  property_card?: MobilityDocumentRef;
  soat?: MobilityDocumentRef;
  tech_inspection?: MobilityDocumentRef;
}

/** Colección `vehicles` */
export interface FleetVehicle {
  id: string;
  owner_type: VehicleOwnerType;
  company_id?: string;
  driver_uid?: string;
  category: VehicleCategoryId;
  brand_model: string;
  color: string;
  plate_or_serial: string;
  capacity: number;
  photo: MobilityDocumentRef;
  /** URL pública (solo la foto del vehículo; los documentos legales siguen privados). */
  photo_url?: string;
  documents: FleetVehicleDocuments;
  soat_expires_at?: string;
  verification_status: VehicleVerificationStatus;
  is_available: boolean;
  rejection_reason?: string;
  created_at?: string;
  updated_at?: string;
}

export type LessorType = "independent" | "company";

/** Colección `lease_contracts` */
export interface LeaseContract {
  ride_id: string;
  contract_type: ContractModel;
  lessor_type: LessorType;
  lessor_name: string;
  lessor_id: string;
  lessee_uid: string;
  lessee_name: string;
  vehicle_category: VehicleCategoryId;
  vehicle_plate_or_serial: string;
  agreed_fare: number;
  commission_rate: number;
  accepted_by_client_at: string;
  accepted_by_driver_at?: string;
}
