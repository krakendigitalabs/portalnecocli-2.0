"use server";

import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getFirebaseAdminApp, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { isRateLimited, rateLimitPolicies } from "@/lib/security/rate-limit";
import { type CreateRideRequest, createRideInputSchema } from "@/lib/validations/ride.schema";
import type { DriverProfile } from "@/types/driver";
import { getVehicleCategory, toCategoryId } from "@/types/mobility";
import type { FleetVehicle, TransportCompany } from "@/types/mobility";
import type { Ride, RideStatus } from "@/types/ride";
import {
  buildAcceptanceSnapshot,
  buildCommissionTransaction,
  buildLeaseContract,
  calculateDistanceKm,
  calculateRidePricing,
  isCompanyDriver,
  isNightRate,
  resolveBaseFare,
  validateDriverCanAccept,
  validateDriverCanComplete,
  validateFleetAcceptance,
} from "./ride-service";
import { requireSessionUser, toErrorMessage } from "./session";
import { calculateDynamicOffers } from "./dynamic-offers";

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

      // 1. Billetera que pagará el 10%: la Maestra de la empresa (flota) o la del conductor.
      const fleetDriver = isCompanyDriver(driver);
      let fleet: Parameters<typeof buildAcceptanceSnapshot>[2];
      if (fleetDriver) {
        const companyDoc = driver.company_id
          ? await t.get(db.collection("transport_companies").doc(driver.company_id))
          : null;
        const vehicleDoc = driver.assigned_vehicle_id
          ? await t.get(db.collection("vehicles").doc(driver.assigned_vehicle_id))
          : null;
        const company = companyDoc?.exists
          ? ({ ...companyDoc.data(), id: companyDoc.id } as TransportCompany)
          : null;
        const vehicle = vehicleDoc?.exists
          ? (vehicleDoc.data() as FleetVehicle & { photo_url?: string })
          : null;

        const fleetError = validateFleetAcceptance(company, vehicle, ride.portal_commission);
        if (fleetError) throw new Error(fleetError);
        if (company && vehicle) fleet = { company, vehicle };
      }

      // 2. Reglas de negocio puras (el saldo de flota ya se validó contra la empresa)
      const validationError = validateDriverCanAccept(driver, ride, {
        skipWalletCheck: fleetDriver,
      });
      if (validationError) throw new Error(validationError);

      // 3. Sellar la carrera con el snapshot de visibilidad mutua
      t.update(rideRef, buildAcceptanceSnapshot(driver, new Date().toISOString(), fleet));

      // 4. Modificar estado del conductor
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

      // 2. Billetera que paga el 10%: la Maestra de la empresa si la carrera es de flota
      const commission = ride.portal_commission; // Ya está calculada al crear la carrera (10%)
      const companyRef = ride.company_id
        ? db.collection("transport_companies").doc(ride.company_id)
        : null;
      const companyDoc = companyRef ? await t.get(companyRef) : null;
      if (companyRef && !companyDoc?.exists) {
        throw new Error("No se encontró la empresa de esta carrera.");
      }
      const company = companyDoc?.exists
        ? ({ ...companyDoc.data(), id: companyDoc.id } as TransportCompany)
        : undefined;

      const payerBalance = Number(company ? company.wallet_balance : driver.wallet_balance) || 0;
      if (payerBalance < commission) {
        throw new Error(
          company
            ? "La Billetera Maestra de la empresa no tiene saldo suficiente para la comisión."
            : "No tienes saldo suficiente para pagar la comisión de esta carrera.",
        );
      }

      const balanceAfter = payerBalance - commission;
      const completedAt = new Date().toISOString();

      // 3. Transacción de billetera auditable
      t.set(walletTxRef, buildCommissionTransaction(driver.id, ride, balanceAfter, company?.id));

      // 4. Contrato digital inmutable de la carrera
      t.create(
        db.collection("lease_contracts").doc(rideId),
        buildLeaseContract(
          ride,
          driver,
          completedAt,
          company && { id: company.id, legal_name: company.legal_name, owner_uid: company.owner_uid },
        ),
      );

      // 5. Carrera COMPLETED
      t.update(rideRef, { status: "COMPLETED", completed_at: completedAt });

      // 6. Descontar el 10% de la billetera correspondiente y liberar al conductor
      if (companyRef) {
        t.update(companyRef, {
          wallet_balance: FieldValue.increment(-commission),
          updated_at: completedAt,
        });
      }
      t.update(driverRef, {
        ...(companyRef ? {} : { wallet_balance: FieldValue.increment(-commission) }),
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

    // Auto-expirar carreras OPEN antiguas (> 20 min) y bloquear duplicados activos del mismo pasajero
    const preDb = getFirestore(getFirebaseAdminApp());
    const activeSnap = await preDb
      .collection("rides")
      .where("client_uid", "==", user.uid)
      .where("status", "in", ["OPEN", "ACCEPTED", "IN_PROGRESS"])
      .get();

    const nowMs = Date.now();
    const maxOpenAgeMs = 20 * 60 * 1000;
    let hasActiveRide = false;

    for (const docSnap of activeSnap.docs) {
      const rData = docSnap.data() as Record<string, unknown>;
      const rStatus = String(rData.status ?? "");
      const createdAtMs = Date.parse(String(rData.created_at ?? ""));
      if (rStatus === "OPEN" && Number.isFinite(createdAtMs) && nowMs - createdAtMs > maxOpenAgeMs) {
        await docSnap.ref.update({
          status: "EXPIRED" satisfies RideStatus,
          updated_at: new Date(nowMs).toISOString(),
        });
      } else {
        hasActiveRide = true;
      }
    }

    if (hasActiveRide) {
      return {
        success: false,
        error: "Ya tienes una carrera activa o en curso. Completa o cancélala antes de pedir otra.",
      };
    }
    const db = getFirestore(getFirebaseAdminApp());

    const category = getVehicleCategory(data.vehicleType);
    if (toCategoryId(data.vehicleType) && data.passengerCount > category.suggestedCapacity) {
      return {
        success: false,
        error: `${category.label} admite hasta ${category.suggestedCapacity} pasajeros.`,
      };
    }

    const fare = resolveBaseFare(data);
    let basePrice = fare.basePrice;
    if (data.offerPrice !== undefined) {
      if (!data.originCoords || !data.destinationCoords) {
        return { success: false, error: "La oferta requiere coordenadas válidas de origen y destino." };
      }
      const distanceKm = calculateDistanceKm(data.originCoords, data.destinationCoords);
      const offer = calculateDynamicOffers({
        origin: data.originCoords,
        destination: data.destinationCoords,
        distanceKm,
        destinationName: data.destination,
      }).find((candidate) => candidate.vehicleType === data.vehicleType);
      if (!offer || data.offerPrice < offer.minOffer || data.offerPrice > offer.maxOffer) {
        return {
          success: false,
          error: "La oferta está fuera del rango permitido para esta ruta.",
        };
      }
      basePrice = data.offerPrice;
    }
    const isRental = category.group === "micromovilidad";
    const acceptedAt = new Date().toISOString();
    const ride: Omit<Ride, "id"> = {
      origin: data.origin,
      destination: data.destination,
      route_key: fare.routeKey,
      ...calculateRidePricing(
        basePrice,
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
      ...(data.paymentMethod ? { payment_method: data.paymentMethod } : {}),
      ...(isRental ? { rental_hours: data.rentalHours ?? 1 } : {}),
      ...(data.leaseAccepted
        ? { lease_contract_type: category.contractModel, lease_accepted_by_client_at: acceptedAt }
        : {}),
    };

    const docRef = db.collection("rides").doc();
    await docRef.set(ride);
    await db.collection("users").doc(user.uid).set(
      {
        phone: data.clientPhone,
        name: data.clientName,
        ...(user.email ? { email: user.email } : {}),
        updatedAt: acceptedAt,
      },
      { merge: true },
    ).catch(() => {});
    return { success: true, id: docRef.id };
  } catch (error: unknown) {
    console.error("[NECO-DISPATCH] Error al crear carrera:", error);
    return { success: false, error: toErrorMessage(error) };
  }
}
