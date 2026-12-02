import type { DriverProfile, VehicleType } from "@/types/driver";
import type { Ride, WalletTransaction } from "@/types/ride";
import { lookupMotocarroTariff } from "./tariff-lookup";

/** Comisión del portal sobre cada carrera de transporte */
const PORTAL_TRANSPORT_COMMISSION = 0.1;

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

/** Tarifa base diurna estimada por distancia: base de 3 km + recargo por km extra. */
export function estimateFareByDistance(distanceKm: number): number {
  const extraKm = Math.max(0, distanceKm - BASE_DISTANCE_KM);
  const raw = MIN_RIDE_BASE_PRICE + extraKm * EXTRA_KM_RATE_COP;
  return clampBasePrice(Math.round(raw / 100) * 100);
}

export function clampBasePrice(price: number): number {
  return Math.min(MAX_RIDE_BASE_PRICE, Math.max(MIN_RIDE_BASE_PRICE, price));
}

/** Retorna un mensaje de error si la tarifa base está fuera de los límites permitidos. */
export function validateBasePriceBounds(price: number): string | null {
  if (!Number.isFinite(price) || price < MIN_RIDE_BASE_PRICE || price > MAX_RIDE_BASE_PRICE) {
    return `La tarifa debe estar entre $${MIN_RIDE_BASE_PRICE.toLocaleString("es-CO")} y $${MAX_RIDE_BASE_PRICE.toLocaleString("es-CO")} COP.`;
  }
  return null;
}

/**
 * Tarifa base (diurna) calculada en servidor. Prioridad: distancia por coordenadas
 * (lo que ve el usuario en el mapa) > tarifario por destino > tarifa urbana mínima.
 */
export function resolveBaseFare(input: {
  destination: string;
  originCoords?: Coords;
  destinationCoords?: Coords;
}): { basePrice: number; routeKey: string } {
  if (input.originCoords && input.destinationCoords) {
    const km = calculateDistanceKm(input.originCoords, input.destinationCoords);
    return { basePrice: estimateFareByDistance(km), routeKey: "distancia_gps" };
  }

  const tariff = lookupMotocarroTariff(input.destination);
  if (tariff) {
    return { basePrice: clampBasePrice(tariff.price), routeKey: tariff.route };
  }
  return { basePrice: MIN_RIDE_BASE_PRICE, routeKey: "urbano" };
}

/** Vehículos que un conductor puede atender (preparado para categorías ampliadas). */
export function getDriverVehicleTypes(driver: DriverProfile): VehicleType[] {
  return driver.vehicle_types && driver.vehicle_types.length > 0
    ? driver.vehicle_types
    : [driver.vehicle_type];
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
export function calculateRidePricing(basePrice: number, nightRate: boolean) {
  const finalPrice = nightRate ? basePrice * 2 : basePrice;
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
export function validateDriverCanAccept(driver: DriverProfile, ride: Ride): string | null {
  if (driver.status !== "active") {
    return "Tu cuenta no está activa. Contacta al administrador.";
  }
  if (driver.availability === "on_ride") {
    return "Ya estás en una carrera activa. Termínala primero.";
  }
  if (ride.status !== "OPEN") {
    return "Esta carrera ya fue tomada por otro conductor.";
  }
  if (!getDriverVehicleTypes(driver).includes(ride.vehicle_type_requested)) {
    return `Esta carrera requiere un vehículo tipo ${ride.vehicle_type_requested} y el tuyo no coincide.`;
  }

  const requiredBalance = ride.portal_commission;
  if (driver.wallet_balance < requiredBalance) {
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
): Omit<WalletTransaction, "id"> {
  return {
    driver_id: driverId,
    type: "commission",
    amount: -ride.portal_commission,
    balance_after: balanceAfter,
    ride_id: ride.id,
    description: `Comisión carrera a ${ride.destination} ($${ride.final_price.toLocaleString("es-CO")})`,
    created_at: new Date().toISOString(),
    created_by: "system",
  };
}
