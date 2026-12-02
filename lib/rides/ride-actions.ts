"use server";

import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getFirebaseAdminApp, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { isRateLimited, rateLimitPolicies } from "@/lib/security/rate-limit";
import { type CreateRideRequest, createRideInputSchema } from "@/lib/validations/ride.schema";
import type { DriverProfile } from "@/types/driver";
import { getVehicleCategory, toCategoryId } from "@/types/mobility";
import type { Ride, RideStatus } from "@/types/ride";
import {
  buildCommissionTransaction,
  calculateRidePricing,
  isNightRate,
  resolveBaseFare,
  validateDriverCanAccept,
  validateDriverCanComplete,
} from "./ride-service";
import { requireSessionUser, toErrorMessage } from "./session";

/** Devuelve el uid del conductor autenticado en el servidor; nunca confía en IDs del cliente. */
async function requireDriverUid(): Promise<string> {
  const user = await requireSessionUser();
  if (!user.roles.includes("driver")) {
    throw new Error("No autorizado");
  }
  return user.uid;
}

/**
 * Server Action: Un conductor acepta una carrera en estado OPEN.
 * Usa una transacción atómica para asegurar que no haya race conditions.
 */
// _driverId se conserva por compatibilidad y se ignora: el conductor sale de la sesión.
export async function acceptRideAction(rideId: string, _driverId?: string) {
  if (!hasFirebaseAdminConfig()) throw new Error("Firebase Admin no configurado");
  let driverId: string;
  try {
    driverId = await requireDriverUid();
  } catch (error: unknown) {
    return { success: false, error: toErrorMessage(error) };
  }
  const db = getFirestore(getFirebaseAdminApp());

  const rideRef = db.collection("rides").doc(rideId);
  const driverRef = db.collection("drivers").doc(driverId);

  try {
    await db.runTransaction(async (t) => {
      const rideDoc = await t.get(rideRef);
      const driverDoc = await t.get(driverRef);

      if (!rideDoc.exists) throw new Error("La carrera no existe");
      if (!driverDoc.exists) throw new Error("El conductor no existe");

      const ride = { id: rideDoc.id, ...rideDoc.data() } as Ride;
      const driver = { id: driverDoc.id, ...driverDoc.data() } as DriverProfile;

      // 1. Validar reglas de negocio puras
      const validationError = validateDriverCanAccept(driver, ride);
      if (validationError) throw new Error(validationError);

      // 2. Modificar el estado de la carrera
      t.update(rideRef, {
        status: "ACCEPTED",
        driver_id: driver.id,
        driver_name: driver.full_name,
        driver_vehicle: `${driver.vehicle_type} - ${driver.vehicle_plate}`,
        driver_phone: driver.phone,
        vehicle_plate: driver.vehicle_plate,
        ...((driver.driver_photo_url ?? driver.photo_url)
          ? { driver_photo_url: driver.driver_photo_url ?? driver.photo_url }
          : {}),
        ...(driver.average_rating ? { driver_rating: driver.average_rating } : {}),
        accepted_at: new Date().toISOString(),
      });

      // 3. Modificar estado del conductor
      t.update(driverRef, {
        availability: "on_ride",
      });
    });

    return { success: true };
  } catch (error: unknown) {
    console.error(`[NECO-DISPATCH] Error al aceptar carrera ${rideId}:`, error);
    return { success: false, error: toErrorMessage(error) };
  }
}

/**
 * Server Action: El conductor recoge al pasajero e inicia el viaje.
 * Cambia el estado a IN_PROGRESS.
 */
// _driverId se conserva por compatibilidad y se ignora: el conductor sale de la sesión.
export async function startRideAction(rideId: string, _driverId?: string) {
  if (!hasFirebaseAdminConfig()) throw new Error("Firebase Admin no configurado");
  let driverId: string;
  try {
    driverId = await requireDriverUid();
  } catch (error: unknown) {
    return { success: false, error: toErrorMessage(error) };
  }
  const db = getFirestore(getFirebaseAdminApp());

  const rideRef = db.collection("rides").doc(rideId);

  try {
    await db.runTransaction(async (t) => {
      const rideDoc = await t.get(rideRef);
      if (!rideDoc.exists) throw new Error("La carrera no existe");

      const ride = rideDoc.data() as Ride;
      if (ride.driver_id !== driverId) throw new Error("No eres el conductor de esta carrera");
      if (ride.status !== "ACCEPTED")
        throw new Error("Solo las carreras aceptadas se pueden iniciar");

      t.update(rideRef, {
        status: "IN_PROGRESS",
        started_at: new Date().toISOString(),
      });
    });

    return { success: true };
  } catch (error: unknown) {
    console.error(`[NECO-DISPATCH] Error al iniciar carrera ${rideId}:`, error);
    return { success: false, error: toErrorMessage(error) };
  }
}

/**
 * Server Action: Un conductor completa una carrera en curso.
 * Ejecuta el cobro de la comisión (10%) de forma atómica.
 */
// _driverId se conserva por compatibilidad y se ignora: el conductor sale de la sesión.
export async function completeRideAction(rideId: string, _driverId?: string) {
  if (!hasFirebaseAdminConfig()) throw new Error("Firebase Admin no configurado");
  let driverId: string;
  try {
    driverId = await requireDriverUid();
  } catch (error: unknown) {
    return { success: false, error: toErrorMessage(error) };
  }
  const db = getFirestore(getFirebaseAdminApp());

  const rideRef = db.collection("rides").doc(rideId);
  const driverRef = db.collection("drivers").doc(driverId);
  const walletTxRef = db.collection("wallet_transactions").doc(); // Genera nuevo ID

  try {
    await db.runTransaction(async (t) => {
      const rideDoc = await t.get(rideRef);
      const driverDoc = await t.get(driverRef);

      if (!rideDoc.exists) throw new Error("La carrera no existe");
      if (!driverDoc.exists) throw new Error("El conductor no existe");

      const ride = { id: rideDoc.id, ...rideDoc.data() } as Ride;
      const driver = { id: driverDoc.id, ...driverDoc.data() } as DriverProfile;

      // 1. Validar reglas puras
      const validationError = validateDriverCanComplete(driver, ride);
      if (validationError) throw new Error(validationError);

      // 2. Cobro de comisión y validación final de saldo (10% fijo)
      const commission = ride.portal_commission; // Ya está calculada al crear la carrera (10%)
      if (driver.wallet_balance < commission) {
        throw new Error("No tienes saldo suficiente para pagar la comisión de esta carrera.");
      }

      const balanceAfter = driver.wallet_balance - commission;

      // 3. Crear transacción de billetera
      const tx = buildCommissionTransaction(driver.id, ride, balanceAfter);
      t.set(walletTxRef, tx);

      // 4. Actualizar carrera a COMPLETED
      t.update(rideRef, {
        status: "COMPLETED",
        completed_at: new Date().toISOString(),
      });

      // 5. Descontar saldo y liberar al conductor
      t.update(driverRef, {
        wallet_balance: FieldValue.increment(-commission),
        availability: "online",
        total_rides_completed: FieldValue.increment(1),
      });
    });

    return { success: true };
  } catch (error: unknown) {
    console.error(`[NECO-DISPATCH] Error al completar carrera ${rideId}:`, error);
    return { success: false, error: toErrorMessage(error) };
  }
}

/**
 * Server Action: el usuario autenticado solicita una carrera.
 * El UID sale de la sesión y la tarifa se calcula siempre en el servidor.
 */
export async function createRideAction(
  input: CreateRideRequest,
): Promise<{ success: true; id: string } | { success: false; error: string }> {
  try {
    const user = await requireSessionUser();

    const parsed = createRideInputSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Revisa los datos de la solicitud e inténtalo de nuevo." };
    }
    const data = parsed.data;

    if (await isRateLimited(user.uid, rateLimitPolicies.rideCreation)) {
      return { success: false, error: "Has solicitado demasiadas carreras. Espera unos minutos." };
    }

    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const db = getFirestore(getFirebaseAdminApp());

    const category = getVehicleCategory(data.vehicleType);
    if (toCategoryId(data.vehicleType) && data.passengerCount > category.suggestedCapacity) {
      return {
        success: false,
        error: `${category.label} admite hasta ${category.suggestedCapacity} pasajeros.`,
      };
    }

    const fare = resolveBaseFare(data);
    const isRental = category.group === "micromovilidad";
    const acceptedAt = new Date().toISOString();
    const ride: Omit<Ride, "id"> = {
      origin: data.origin,
      destination: data.destination,
      route_key: fare.routeKey,
      ...calculateRidePricing(
        fare.basePrice,
        !isRental && isNightRate(),
        data.vehicleType,
        fare.routeKey === "urbano" || fare.routeKey.includes("urbanas"),
      ),
      client_name: data.clientName,
      client_phone: data.clientPhone,
      client_uid: user.uid,
      status: "OPEN" as RideStatus,
      source: data.source,
      created_at: acceptedAt,
      passenger_count: data.passengerCount,
      vehicle_type_requested: data.vehicleType,
      notes: data.notes ?? "",
      ...(isRental ? { rental_hours: data.rentalHours ?? 1 } : {}),
      ...(data.leaseAccepted
        ? { lease_contract_type: category.contractModel, lease_accepted_by_client_at: acceptedAt }
        : {}),
    };

    const docRef = db.collection("rides").doc();
    await docRef.set(ride);
    return { success: true, id: docRef.id };
  } catch (error: unknown) {
    console.error("[NECO-DISPATCH] Error al crear carrera:", error);
    return { success: false, error: toErrorMessage(error) };
  }
}
