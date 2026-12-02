import type { DriverProfile, VehicleType } from "@/types/driver";
import { getVehicleCategory, MAX_RENTAL_HOURS, toCategoryId } from "@/types/mobility";
import type { FleetVehicle, TransportCompany } from "@/types/mobility";
import type { LeaseContract, Ride, WalletTransaction } from "@/types/ride";
import { lookupMotocarroTariff, lookupTariff } from "./tariff-lookup";

/** Comisión del portal sobre cada carrera de transporte */
export const PORTAL_TRANSPORT_COMMISSION = 0.1;

/** Saldo operativo adicional que la Billetera Maestra debe conservar para aceptar carreras. */
export const FLEET_MIN_OPERATING_BALANCE = 2000;

/** Minutos antes de que una carrera abierta expire */
const _RIDE_EXPIRY_MINUTES = 5;

/** Límites anti-abuso para la tarifa base (diurna) de una carrera, en COP */
export const MIN_RIDE_BASE_PRICE = 6600;
export const MAX_RIDE_BASE_PRICE = 300000;

const BASE_DISTANCE_KM = 3;
const EXTRA_KM_RATE_COP = 1500;

export type Coords = { lat: number; lng: number };

/** Distancia en línea recta (Haversine) en kilómetros. */
export function calculateDistanceKm(a: Coords, b: Coords): number {
  const R = 6371;
  const dLat = (b.lat - a.lat) * (Math.PI / 180);
  const dLon = (b.lng - a.lng) * (Math.PI / 180);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(a.lat * (Math.PI / 180)) *
      Math.cos(b.lat * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** Tarifa base diurna estimada por distancia según la categoría (traslados). */
export function estimateFareByDistance(
  distanceKm: number,
  vehicleType: VehicleType = "motocarro",
): number {
  const category = getVehicleCategory(vehicleType);
  const extraKm = Math.max(0, distanceKm - category.baseDistanceKm);
  const raw = category.baseFare + extraKm * category.perKmRate;
  return clampBasePrice(Math.round(raw / 100) * 100, vehicleType);
}

/** Tarifa de alquiler (micromovilidad): primera hora + horas adicionales. */
export function estimateRentalFare(vehicleType: VehicleType, hours: number): number {
  const category = getVehicleCategory(vehicleType);
  const safeHours = Math.min(MAX_RENTAL_HOURS, Math.max(1, Math.round(hours)));
  return clampBasePrice(category.baseFare + (safeHours - 1) * category.perHourRate, vehicleType);
}

export function clampBasePrice(price: number, vehicleType: VehicleType = "motocarro"): number {
  const min = getVehicleCategory(vehicleType).baseFare;
  return Math.min(MAX_RIDE_BASE_PRICE, Math.max(min, price));
}

/** Retorna un mensaje de error si la tarifa base está fuera de los límites permitidos. */
export function validateBasePriceBounds(
  price: number,
  vehicleType: VehicleType = "motocarro",
): string | null {
  const min = getVehicleCategory(vehicleType).baseFare;
  if (!Number.isFinite(price) || price < min || price > MAX_RIDE_BASE_PRICE) {
    return `La tarifa debe estar entre $${min.toLocaleString("es-CO")} y $${MAX_RIDE_BASE_PRICE.toLocaleString("es-CO")} COP.`;
  }
  return null;
}

/**
 * Tarifa base (diurna) calculada en servidor. Micromovilidad: por horas de alquiler.
 * Traslados: distancia por coordenadas > tarifario por destino (escalado a la categoría) > tarifa mínima.
 */
export function resolveBaseFare(input: {
  destination: string;
  vehicleType?: VehicleType;
  rentalHours?: number;
  originCoords?: Coords;
  destinationCoords?: Coords;
}): { basePrice: number; routeKey: string } {
  const vehicleType = input.vehicleType ?? "motocarro";
  const category = getVehicleCategory(vehicleType);

  if (category.group === "micromovilidad") {
    return {
      basePrice: estimateRentalFare(vehicleType, input.rentalHours ?? 1),
      routeKey: "alquiler_por_hora",
    };
  }

  if (input.originCoords && input.destinationCoords) {
    const km = calculateDistanceKm(input.originCoords, input.destinationCoords);
    return {
      basePrice: estimateFareByDistance(km, vehicleType),
      routeKey: "distancia_gps",
    };
  }

  const categoryId = toCategoryId(vehicleType);
  const officialVehicle =
    categoryId === "moto"
      ? "moto"
      : categoryId === "motocarro"
        ? "motocarro"
        : categoryId === "carro_turismo" || categoryId === "carro_particular"
          ? "taxi"
          : null;
  const result = officialVehicle ? lookupTariff(input.destination, officialVehicle) : null;
  if (result?.matched && result.tariff) {
    return {
      basePrice: clampBasePrice(result.tariff.price, vehicleType),
      routeKey: result.tariff.route,
    };
  }

  // Sin tarifa oficial propia: se escala el recargo del tarifario de motocarro a la categoría.
  const scalable = categoryId === "bus" || categoryId === "carro_turismo" || categoryId === "carro_particular";
  const motocarro = scalable ? lookupMotocarroTariff(input.destination) : null;
  if (motocarro) {
    const extra = Math.max(0, motocarro.price - MIN_RIDE_BASE_PRICE);
    const scaled = category.baseFare + extra * (category.perKmRate / EXTRA_KM_RATE_COP);
    return {
      basePrice: clampBasePrice(Math.round(scaled / 100) * 100, vehicleType),
      routeKey: motocarro.route,
    };
  }
  return {
    basePrice: clampBasePrice(category.baseFare, vehicleType),
    routeKey: "cotizacion_manual",
  };
}

/** Vehículos que un conductor puede atender (preparado para categorías ampliadas). */
export function getDriverVehicleTypes(driver: DriverProfile): VehicleType[] {
  return driver.vehicle_types && driver.vehicle_types.length > 0
    ? driver.vehicle_types
    : [driver.vehicle_type];
}

function canonicalVehicle(type: VehicleType): string {
  return toCategoryId(type) ?? type;
}

/** Compara tipos considerando alias históricos (mototaxi = moto). */
export function vehicleTypesMatch(driverTypes: VehicleType[], requested: VehicleType): boolean {
  const target = canonicalVehicle(requested);
  return driverTypes.some((type) => canonicalVehicle(type) === target);
}
/**
 * Determina si la hora actual en Bogotá es tarifa nocturna (8pm - 5am).
 */
export function isNightRate(): boolean {
  const now = new Date();
  const bogotaHour = parseInt(
    now.toLocaleString("es-CO", { timeZone: "America/Bogota", hour: "numeric", hour12: false }),
    10,
  );
  return bogotaHour >= 20 || bogotaHour < 5;
}

/**
 * Calcula el pricing completo de una carrera a partir de la tarifa base.
 */
export function calculateRidePricing(
  basePrice: number,
  nightRate: boolean,
  vehicleType: VehicleType = "motocarro",
  isUrban = false,
) {
  const category = toCategoryId(vehicleType);
  const finalPrice =
    category === "motocarro" && nightRate
      ? basePrice * 2
      : category === "moto" && isUrban && nightRate
        ? 4000
        : basePrice;
  const portalCommission = Math.round(finalPrice * PORTAL_TRANSPORT_COMMISSION);
  const driverNet = finalPrice - portalCommission;

  return {
    base_price: basePrice,
    is_night_rate: nightRate,
    final_price: finalPrice,
    portal_commission: portalCommission,
    driver_net: driverNet,
  };
}

/**
 * Genera el ID de referencia legible para una carrera.
 * Formato: RIDE-YYYYMMDD-XXX
 */
export function generateRideReference(): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
  const random = Math.floor(Math.random() * 900 + 100);
  return `RIDE-${dateStr}-${random}`;
}

/**
 * Valida si un conductor puede aceptar una carrera.
 * Retorna null si puede, o un string con el motivo del bloqueo.
 */
export function validateDriverCanAccept(
  driver: DriverProfile,
  ride: Ride,
  options: { skipWalletCheck?: boolean } = {},
): string | null {
  if (driver.status !== "active") {
    return "Tu cuenta no está activa. Contacta al administrador.";
  }
  if (driver.availability === "on_ride") {
    return "Ya estás en una carrera activa. Termínala primero.";
  }
  if (ride.status !== "OPEN") {
    return "Esta carrera ya fue tomada por otro conductor.";
  }
  if (!vehicleTypesMatch(getDriverVehicleTypes(driver), ride.vehicle_type_requested)) {
    return `Esta carrera requiere un vehículo tipo ${ride.vehicle_type_requested} y el tuyo no coincide.`;
  }

  const requiredBalance = ride.portal_commission;
  if (!options.skipWalletCheck && driver.wallet_balance < requiredBalance) {
    return `Saldo insuficiente. Necesitas al menos $${requiredBalance.toLocaleString("es-CO")} COP. Tu saldo: $${driver.wallet_balance.toLocaleString("es-CO")} COP.`;
  }

  return null;
}

/**
 * Valida si un conductor puede marcar una carrera como completada.
 */
export function validateDriverCanComplete(driver: DriverProfile, ride: Ride): string | null {
  if (ride.status !== "ACCEPTED" && ride.status !== "IN_PROGRESS") {
    return "Esta carrera no está en un estado que permita completarla.";
  }
  if (ride.driver_id !== driver.id) {
    return "No tienes permisos sobre esta carrera.";
  }

  return null;
}

/**
 * Construye el objeto WalletTransaction para el descuento de comisión.
 */
export function buildCommissionTransaction(
  driverId: string,
  ride: Ride,
  balanceAfter: number,
  companyId?: string,
): Omit<WalletTransaction, "id"> {
  const payer = companyId ? "Billetera Maestra" : "billetera";
  return {
    driver_id: driverId,
    ...(companyId ? { company_id: companyId } : {}),
    type: "commission",
    amount: -ride.portal_commission,
    balance_after: balanceAfter,
    ride_id: ride.id,
    gross_amount: ride.final_price,
    commission_rate: PORTAL_TRANSPORT_COMMISSION,
    commission_amount: ride.portal_commission,
    net_amount: ride.final_price - ride.portal_commission,
    description: `Comisión 10% (${payer}) carrera a ${ride.destination} ($${ride.final_price.toLocaleString("es-CO")})`,
    created_at: new Date().toISOString(),
    created_by: "system",
  };
}

export function isCompanyDriver(driver: Pick<DriverProfile, "affiliation_type">): boolean {
  return driver.affiliation_type === "company_driver";
}

/** Saldo mínimo que debe tener la Billetera Maestra para que su flota acepte la carrera. */
export function fleetRequiredBalance(commission: number): number {
  return commission + FLEET_MIN_OPERATING_BALANCE;
}

/**
 * Reglas para que un conductor de flota acepte: empresa activa, vehículo asignado aprobado y
 * disponible, y Billetera Maestra con saldo para el 10% más el mínimo operativo.
 */
export function validateFleetAcceptance(
  company: Pick<TransportCompany, "status" | "wallet_balance"> | null,
  vehicle: Pick<FleetVehicle, "verification_status" | "is_available"> | null,
  commission: number,
): string | null {
  if (!company) return "No se encontró la empresa de tu flota. Contacta al administrador.";
  if (company.status !== "active") return "La empresa de tu flota no está activa.";
  if (!vehicle) return "No tienes un vehículo asignado. Contacta al administrador de tu empresa.";
  if (vehicle.verification_status !== "approved") {
    return "Tu vehículo asignado aún no está aprobado.";
  }
  if (!vehicle.is_available) {
    return "Tu vehículo está desactivado. Pide a tu empresa que lo active.";
  }
  const required = fleetRequiredBalance(commission);
  if (company.wallet_balance < required) {
    return `La Billetera Maestra de tu empresa no tiene saldo suficiente (requiere $${required.toLocaleString("es-CO")} COP). Contacta al administrador de tu empresa.`;
  }
  return null;
}

type AcceptanceFleetContext = {
  company: Pick<TransportCompany, "id" | "legal_name">;
  vehicle: Pick<FleetVehicle, "brand_model" | "color" | "plate_or_serial" | "category"> & {
    photo_url?: string;
  };
};

/** Snapshot que se guarda en la carrera al aceptar para la visibilidad mutua inmediata. */
export function buildAcceptanceSnapshot(
  driver: DriverProfile,
  now: string,
  fleet?: AcceptanceFleetContext,
): Record<string, string | number> {
  const photo = driver.driver_photo_url ?? driver.photo_url;
  const rating = driver.driver_rating ?? driver.average_rating;
  const plate = fleet?.vehicle.plate_or_serial ?? driver.vehicle_plate;
  const entries: Record<string, string | number | undefined> = {
    status: "ACCEPTED",
    driver_id: driver.id,
    driver_name: driver.full_name,
    driver_vehicle: `${driver.vehicle_type} - ${plate}`,
    driver_phone: driver.phone,
    driver_photo_url: photo,
    driver_rating: rating || undefined,
    driver_total_trips: driver.total_rides_completed ?? 0,
    vehicle_plate: plate,
    vehicle_model: fleet?.vehicle.brand_model ?? driver.vehicle_description,
    vehicle_color: fleet?.vehicle.color ?? driver.vehicle_color,
    vehicle_photo_url: fleet?.vehicle.photo_url ?? driver.vehicle_photo_url,
    vehicle_category: fleet?.vehicle.category ?? toCategoryId(driver.vehicle_type) ?? driver.vehicle_type,
    company_id: fleet?.company.id,
    company_name: fleet?.company.legal_name,
    commission_payer: fleet ? "company" : "driver",
    lease_accepted_by_driver_at: now,
    accepted_at: now,
  };
  return Object.fromEntries(
    Object.entries(entries).filter((entry): entry is [string, string | number] => entry[1] !== undefined),
  );
}

/** Documento inmutable `lease_contracts/{rideId}` sellado al completar la carrera. */
export function buildLeaseContract(
  ride: Ride,
  driver: Pick<DriverProfile, "id" | "full_name" | "vehicle_plate" | "vehicle_type">,
  completedAt: string,
  company?: { id: string; legal_name: string; owner_uid?: string },
): LeaseContract {
  const category = ride.vehicle_category ?? toCategoryId(ride.vehicle_type_requested) ?? ride.vehicle_type_requested;
  const model =
    ride.lease_contract_type ?? getVehicleCategory(ride.vehicle_type_requested).contractModel;
  return {
    ride_id: ride.id,
    contract_type: model,
    lessor_type: company ? "company" : "independent",
    lessor_name: company?.legal_name ?? driver.full_name,
    lessor_id: company?.id ?? driver.id,
    driver_id: driver.id,
    ...(company?.owner_uid ? { company_owner_uid: company.owner_uid } : {}),
    lessee_uid: ride.client_uid ?? "",
    lessee_name: ride.client_name,
    vehicle_category: category,
    vehicle_plate_or_serial: ride.vehicle_plate ?? driver.vehicle_plate,
    origin: ride.origin,
    destination: ride.destination,
    agreed_fare: ride.final_price,
    commission_rate: PORTAL_TRANSPORT_COMMISSION,
    accepted_by_client_at: ride.lease_accepted_by_client_at ?? ride.created_at,
    accepted_by_driver_at: ride.lease_accepted_by_driver_at ?? ride.accepted_at ?? completedAt,
    completed_at: completedAt,
  };
}
