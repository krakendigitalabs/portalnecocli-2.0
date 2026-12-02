"use server";

import { getFirestore } from "firebase-admin/firestore";
import { getFirebaseAdminApp, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { cancelRideInputSchema, updateRideFareInputSchema } from "@/lib/validations/ride.schema";
import type { Ride } from "@/types/ride";
import { validateCancellation, validateFareUpdate } from "./ride-authz";
import { calculateRidePricing, validateBasePriceBounds } from "./ride-service";
import { requireSessionUser, toErrorMessage } from "./session";

type ActionResult = { success: true } | { success: false; error: string };

/**
 * Server Action: el conductor asignado (o un admin) ajusta la tarifa de una carrera activa.
 * Recalcula comisión (10%) y neto del conductor conservando la tarifa nocturna original.
 */
export async function updateRideFareAction(
  rideId: string,
  newBasePrice: number,
): Promise<ActionResult> {
  try {
    const user = await requireSessionUser();
    const parsed = updateRideFareInputSchema.safeParse({ rideId, newBasePrice });
    if (!parsed.success) return { success: false, error: "Datos de tarifa inválidos." };

    const boundsError = validateBasePriceBounds(parsed.data.newBasePrice);
    if (boundsError) return { success: false, error: boundsError };

    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const db = getFirestore(getFirebaseAdminApp());
    const rideRef = db.collection("rides").doc(parsed.data.rideId);

    await db.runTransaction(async (t) => {
      const rideDoc = await t.get(rideRef);
      if (!rideDoc.exists) throw new Error("La carrera no existe");

      const ride = rideDoc.data() as Ride;
      const authError = validateFareUpdate(ride, user.uid, user.roles);
      if (authError) throw new Error(authError);

      t.update(rideRef, {
        ...calculateRidePricing(parsed.data.newBasePrice, ride.is_night_rate),
        updated_at: new Date().toISOString(),
      });
    });
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: toErrorMessage(error) };
  }
}

/**
 * Server Action: cancela una carrera. Solo el cliente dueño, el conductor asignado o un admin.
 * `cancelled_by` se deriva en el servidor según la relación real del usuario con la carrera.
 */
export async function cancelRideAction(rideId: string, reason: string): Promise<ActionResult> {
  try {
    const user = await requireSessionUser();
    const parsed = cancelRideInputSchema.safeParse({ rideId, reason });
    if (!parsed.success) {
      return { success: false, error: "Indica un motivo de cancelación válido." };
    }

    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const db = getFirestore(getFirebaseAdminApp());
    const rideRef = db.collection("rides").doc(parsed.data.rideId);

    await db.runTransaction(async (t) => {
      const rideDoc = await t.get(rideRef);
      if (!rideDoc.exists) throw new Error("La carrera no existe");

      const ride = rideDoc.data() as Ride;
      const check = validateCancellation(ride, user.uid, user.roles);
      if (check.error !== null) throw new Error(check.error);

      t.update(rideRef, {
        status: "CANCELLED",
        cancellation_reason: parsed.data.reason,
        cancelled_at: new Date().toISOString(),
        cancelled_by: check.actor,
      });

      // Si tenía conductor asignado, liberarlo
      if (ride.driver_id) {
        t.update(db.collection("drivers").doc(ride.driver_id), { availability: "online" });
      }
    });
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: toErrorMessage(error) };
  }
}
