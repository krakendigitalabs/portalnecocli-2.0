"use server";

import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { getFirebaseAdminApp, getFirebaseAdminAuth, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { requireSessionUser, toErrorMessage } from "@/lib/rides/session";
import {
  fleetDriverInputSchema,
  fleetVehicleInputSchema,
} from "@/lib/validations/mobility.schema";
import { getVehicleCategory, type FleetVehicle, type TransportCompany } from "@/types/mobility";
import {
  areDocumentPathsOwned,
  canManageCompany,
  canToggleAvailability,
  resolveVehiclePhotoUrl,
  validateDriverAssignment,
  validateVehicleDocuments,
} from "./fleet-service";

export type FleetActionResult = { success: true; id?: string } | { success: false; error: string };

const INVALID_INPUT = "Revisa los datos del formulario e inténtalo de nuevo.";

function db() {
  return getFirestore(getFirebaseAdminApp());
}

async function loadManagedCompany(
  companyId: string,
): Promise<{ company: TransportCompany } | { error: string }> {
  const user = await requireSessionUser();
  const snapshot = await db().collection("transport_companies").doc(companyId).get();
  if (!snapshot.exists) return { error: "La empresa no existe." };

  const company = { ...snapshot.data(), id: snapshot.id } as TransportCompany;
  if (!canManageCompany(company, user.uid, user.roles)) {
    return { error: "No tienes permisos sobre esta empresa." };
  }
  return { company };
}

/** Registra una unidad de flota. Nace `pending` y no disponible hasta que un admin la apruebe. */
export async function registerFleetVehicleAction(input: unknown): Promise<FleetActionResult> {
  try {
    const parsed = fleetVehicleInputSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: INVALID_INPUT };
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };

    const user = await requireSessionUser();
    const data = parsed.data;
    const loaded = await loadManagedCompany(data.company_id);
    if ("error" in loaded) return { success: false, error: loaded.error };
    if (loaded.company.status !== "active") {
      return { success: false, error: "Tu empresa aún no está aprobada." };
    }

    const category = getVehicleCategory(data.category);
    if (data.capacity > category.suggestedCapacity) {
      return {
        success: false,
        error: `${category.label} admite hasta ${category.suggestedCapacity} pasajeros.`,
      };
    }

    const documentsError = validateVehicleDocuments(data, user.uid);
    if (documentsError) return { success: false, error: documentsError };

    const vehicles = db().collection("vehicles");
    const duplicate = await vehicles.where("plate_or_serial", "==", data.plate_or_serial).limit(1).get();
    if (!duplicate.empty) {
      return { success: false, error: "Ya existe un vehículo con esa placa o serial." };
    }

    const photoUrl = resolveVehiclePhotoUrl(data.photo);
    const now = new Date().toISOString();
    const ref = vehicles.doc();
    const vehicle: Omit<FleetVehicle, "id"> = {
      owner_type: "company",
      company_id: data.company_id,
      category: data.category,
      brand_model: data.brand_model,
      color: data.color,
      plate_or_serial: data.plate_or_serial,
      capacity: data.capacity,
      photo: data.photo,
      ...(photoUrl ? { photo_url: photoUrl } : {}),
      documents: data.documents,
      ...(data.soat_expires_at ? { soat_expires_at: data.soat_expires_at } : {}),
      verification_status: "pending",
      is_available: false,
      created_at: now,
      updated_at: now,
    };
    await ref.set(vehicle);

    revalidatePath("/fleet");
    return { success: true, id: ref.id };
  } catch (error: unknown) {
    console.error("[FLEET] Error registrando vehículo:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo registrar el vehículo.") };
  }
}

/** Activa o desactiva una unidad; solo es posible cuando ya está aprobada. */
export async function toggleVehicleAvailabilityAction(
  vehicleId: string,
  isAvailable: boolean,
): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const ref = db().collection("vehicles").doc(vehicleId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "El vehículo no existe." };

    const vehicle = snapshot.data() as FleetVehicle;
    if (!vehicle.company_id) return { success: false, error: "El vehículo no pertenece a una flota." };
    const loaded = await loadManagedCompany(vehicle.company_id);
    if ("error" in loaded) return { success: false, error: loaded.error };
    if (!canToggleAvailability(vehicle)) {
      return { success: false, error: "Solo puedes activar vehículos aprobados." };
    }

    await ref.update({ is_available: Boolean(isAvailable), updated_at: new Date().toISOString() });
    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error cambiando disponibilidad:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo actualizar el vehículo.") };
  }
}

/** Vincula un conductor a la flota; queda pendiente de aprobación administrativa. */
export async function linkFleetDriverAction(input: unknown): Promise<FleetActionResult> {
  try {
    const parsed = fleetDriverInputSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: INVALID_INPUT };
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };

    const user = await requireSessionUser();
    const data = parsed.data;
    const loaded = await loadManagedCompany(data.company_id);
    if ("error" in loaded) return { success: false, error: loaded.error };
    if (loaded.company.status !== "active") {
      return { success: false, error: "Tu empresa aún no está aprobada." };
    }
    if (!areDocumentPathsOwned(Object.values(data.documents), user.uid)) {
      return { success: false, error: "Los documentos deben haberse cargado desde tu cuenta." };
    }

    const drivers = db().collection("drivers");
    const duplicate = await drivers
      .where("company_id", "==", data.company_id)
      .where("document_id", "==", data.document_id)
      .limit(1)
      .get();
    if (!duplicate.empty) {
      return { success: false, error: "Ese conductor ya está vinculado a tu flota." };
    }

    const now = new Date().toISOString();
    let uid: string;
    try {
      uid = (await getFirebaseAdminAuth().getUserByEmail(data.email)).uid;
    } catch (error: unknown) {
      if ((error as { code?: string }).code === "auth/user-not-found") {
        return {
          success: false,
          error:
            "El conductor debe crear primero su cuenta en /ingresar con este correo antes de vincularlo a tu flota.",
        };
      }
      throw error;
    }

    // Documento bajo el uid real para que las acciones de carrera (drivers/{session.uid}) lo encuentren.
    const ref = drivers.doc(uid);
    const created = await db().runTransaction(async (t) => {
      if ((await t.get(ref)).exists) return false;
      t.create(ref, {
        full_name: data.full_name,
        document_id: data.document_id,
        phone: data.phone,
        whatsapp: data.phone,
        email: data.email,
        auth_uid: uid,
        affiliation_type: "company_driver",
        company_id: loaded.company.id,
        company_name: loaded.company.legal_name,
        documents: data.documents,
        status: "pending_approval",
        availability: "offline",
        wallet_balance: 0,
        total_rides_completed: 0,
        average_rating: 5.0,
        commission_rate: 0.1,
        created_at: now,
        updated_at: now,
      });
      return true;
    });
    if (!created) {
      return {
        success: false,
        error: "Este conductor ya tiene un perfil registrado (propio o de otra flota). No se sobrescribió.",
      };
    }

    revalidatePath("/fleet");
    return { success: true, id: ref.id };
  } catch (error: unknown) {
    console.error("[FLEET] Error vinculando conductor:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo vincular el conductor.") };
  }
}

/** Asigna, reasigna (`vehicleId` nuevo) o desvincula (`null`) un conductor de una unidad aprobada. */
export async function assignFleetDriverAction(
  driverId: string,
  vehicleId: string | null,
): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const user = await requireSessionUser();
    const firestore = db();
    const driverRef = firestore.collection("drivers").doc(driverId);

    const driverSnapshot = await driverRef.get();
    if (!driverSnapshot.exists) return { success: false, error: "El conductor no existe." };
    const companyId = String(driverSnapshot.data()?.company_id ?? "");
    const loaded = await loadManagedCompany(companyId);
    if ("error" in loaded) return { success: false, error: loaded.error };
    const { company } = loaded;

    const result = await firestore.runTransaction(async (t): Promise<string | null> => {
      const driver = (await t.get(driverRef)).data() ?? {};
      if (driver.affiliation_type !== "company_driver" || driver.company_id !== company.id) {
        return "El conductor no pertenece a esta flota.";
      }

      if (vehicleId === null) {
        t.update(driverRef, {
          assigned_vehicle_id: FieldValue.delete(),
          availability: "offline",
          updated_at: new Date().toISOString(),
        });
        return null;
      }

      const vehicleSnapshot = await t.get(firestore.collection("vehicles").doc(vehicleId));
      const occupant = await t.get(
        firestore.collection("drivers").where("assigned_vehicle_id", "==", vehicleId).limit(1),
      );
      const vehicle = vehicleSnapshot.exists ? (vehicleSnapshot.data() as FleetVehicle) : null;

      const error = validateDriverAssignment({
        company,
        vehicle,
        driver: { company_id: driver.company_id, affiliation_type: driver.affiliation_type },
        driverId,
        occupantId: occupant.empty ? null : occupant.docs[0].id,
        uid: user.uid,
        roles: user.roles,
      });
      if (error || !vehicle) return error ?? "El vehículo no existe.";

      t.update(driverRef, {
        assigned_vehicle_id: vehicleId,
        vehicle_type: vehicle.category,
        vehicle_types: [vehicle.category],
        vehicle_plate: vehicle.plate_or_serial,
        updated_at: new Date().toISOString(),
      });
      return null;
    });

    if (result) return { success: false, error: result };
    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error asignando conductor:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo asignar el conductor.") };
  }
}
