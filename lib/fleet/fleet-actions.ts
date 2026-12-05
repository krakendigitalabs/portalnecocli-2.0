"use server";

import { hasRequiredRole } from "@/lib/auth/roles";

import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { getFirebaseAdminApp, getFirebaseAdminAuth, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { requireSessionUser, toErrorMessage } from "@/lib/rides/session";
import { sendAccountDecisionEmail, sendFleetDriverLinkedEmails, sendFleetVehicleDecisionEmail, sendFleetVehicleSubmittedEmails } from "@/lib/notifications/account-emails";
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


async function grantDriverRole(uid: string) {
  const now = new Date().toISOString();
  await db()
    .collection("users")
    .doc(uid)
    .set({ roles: FieldValue.arrayUnion("driver"), updated_at: now }, { merge: true });

  const auth = getFirebaseAdminAuth();
  const userRecord = await auth.getUser(uid);
  const currentClaims = (userRecord.customClaims ?? {}) as Record<string, unknown>;
  const existingRoles = Array.isArray(currentClaims.roles)
    ? (currentClaims.roles as string[])
    : typeof currentClaims.role === "string"
      ? [currentClaims.role]
      : [];
  const nextRoles = Array.from(new Set([...existingRoles, "driver"]));
  await auth.setCustomUserClaims(uid, { ...currentClaims, roles: nextRoles });
}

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
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path?.join(".") || "campo";
      return { success: false, error: `${field}: ${issue?.message || INVALID_INPUT}` };
    }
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

    await sendFleetVehicleSubmittedEmails({
      companyEmail: loaded.company.email || user.email || undefined,
      companyName: loaded.company.legal_name,
      plate: data.plate_or_serial,
      categoryLabel: category.label,
    });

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
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path?.join(".") || "campo";
      return { success: false, error: `${field}: ${issue?.message || INVALID_INPUT}` };
    }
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
    const adminAuth = getFirebaseAdminAuth();
    let uid: string;
    let createdAuthAccount = false;
    let signInLink: string | undefined;

    try {
      uid = (await adminAuth.getUserByEmail(data.email)).uid;
    } catch (error: unknown) {
      if ((error as { code?: string }).code === "auth/user-not-found") {
        const digits = data.phone.replace(/\D/g, "");
        const e164Phone =
          digits.startsWith("57") && digits.length === 12
            ? `+${digits}`
            : digits.length === 10
              ? `+57${digits}`
              : undefined;

        let createdUser;
        try {
          createdUser = await adminAuth.createUser({
            email: data.email,
            displayName: data.full_name,
            ...(e164Phone ? { phoneNumber: e164Phone } : {}),
          });
        } catch (createErr: unknown) {
          if ((createErr as { code?: string }).code === "auth/phone-number-already-exists") {
            createdUser = await adminAuth.createUser({
              email: data.email,
              displayName: data.full_name,
            });
          } else {
            throw createErr;
          }
        }

        uid = createdUser.uid;
        createdAuthAccount = true;

        try {
          const origin = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
          signInLink = await adminAuth.generateSignInWithEmailLink(data.email, {
            url: `${origin}/ingresar?next=/driver`,
            handleCodeInApp: true,
          });
        } catch {
          // Si no hay actionCodeSettings configurados, la cuenta ya quedó creada y activa
        }
      } else {
        throw error;
      }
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
        address: data.address ?? "",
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

    await db()
      .collection("users")
      .doc(uid)
      .set(
        {
          email: data.email,
          full_name: data.full_name,
          phone: data.phone,
          created_via_fleet: createdAuthAccount,
          ...(signInLink ? { onboarding_sign_in_link: signInLink } : {}),
          updated_at: now,
        },
        { merge: true },
      );
    await grantDriverRole(uid);

    await sendFleetDriverLinkedEmails({
      driverEmail: data.email,
      driverName: data.full_name,
      companyName: loaded.company.legal_name,
      documentId: data.document_id,
    });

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

/** Edita datos básicos de un vehículo de la flota. */
export async function updateFleetVehicleAction(
  vehicleId: string,
  updates: { brand_model: string; color: string; capacity: number },
): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const ref = db().collection("vehicles").doc(vehicleId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "El vehículo no existe." };

    const vehicle = snapshot.data() as FleetVehicle;
    if (!vehicle.company_id) return { success: false, error: "Este vehículo no pertenece a una flota." };
    const loaded = await loadManagedCompany(vehicle.company_id);
    if ("error" in loaded) return { success: false, error: loaded.error };

    const brandModel = updates.brand_model.trim();
    const color = updates.color.trim();
    const capacity = Number(updates.capacity);
    const category = getVehicleCategory(vehicle.category);

    if (!brandModel || !color) {
      return { success: false, error: "Marca/modelo y color son obligatorios." };
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > category.suggestedCapacity) {
      return {
        success: false,
        error: `${category.label} admite entre 1 y ${category.suggestedCapacity} pasajeros.`,
      };
    }

    await ref.update({
      brand_model: brandModel,
      color,
      capacity,
      updated_at: new Date().toISOString(),
    });
    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error editando vehículo:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo actualizar el vehículo.") };
  }
}

/** Elimina un vehículo de la flota y lo desasigna de conductores vinculados. */
export async function deleteFleetVehicleAction(vehicleId: string): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const ref = db().collection("vehicles").doc(vehicleId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "El vehículo no existe." };

    const vehicle = snapshot.data() as FleetVehicle;
    if (!vehicle.company_id) return { success: false, error: "Este vehículo no pertenece a una flota." };
    const loaded = await loadManagedCompany(vehicle.company_id);
    if ("error" in loaded) return { success: false, error: loaded.error };

    const assignedDrivers = await db()
      .collection("drivers")
      .where("assigned_vehicle_id", "==", vehicleId)
      .get();

    const now = new Date().toISOString();
    const batch = db().batch();
    assignedDrivers.forEach((doc) => {
      batch.update(doc.ref, {
        assigned_vehicle_id: FieldValue.delete(),
        updated_at: now,
      });
    });
    batch.update(ref, {
      status: "archived",
      verification_status: "archived",
      is_available: false,
      archived_at: now,
      updated_at: now,
    });
    await batch.commit();

    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error eliminando vehículo:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo eliminar el vehículo.") };
  }
}

/** Edita nombre y teléfono de un conductor vinculado a la flota. */
export async function updateFleetDriverAction(
  driverId: string,
  updates: { full_name: string; phone: string; address?: string },
): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const ref = db().collection("drivers").doc(driverId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "El conductor no existe." };

    const driver = snapshot.data() ?? {};
    if (!driver.company_id) return { success: false, error: "Este conductor no pertenece a una flota." };
    const loaded = await loadManagedCompany(String(driver.company_id));
    if ("error" in loaded) return { success: false, error: loaded.error };

    const fullName = updates.full_name.trim();
    const phone = updates.phone.trim();
    if (!fullName || !phone) {
      return { success: false, error: "Nombre completo y teléfono son obligatorios." };
    }

    await ref.update({
      full_name: fullName,
      phone,
      whatsapp: phone,
      address: (updates.address ?? "").trim(),
      updated_at: new Date().toISOString(),
    });
    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error editando conductor:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo actualizar el conductor.") };
  }
}

/** Suspende o reactiva a un conductor de la flota. */
export async function toggleFleetDriverStatusAction(
  driverId: string,
  suspend: boolean,
): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const ref = db().collection("drivers").doc(driverId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "El conductor no existe." };

    const driver = snapshot.data() ?? {};
    if (!driver.company_id) return { success: false, error: "Este conductor no pertenece a una flota." };
    const loaded = await loadManagedCompany(String(driver.company_id));
    if ("error" in loaded) return { success: false, error: loaded.error };

    const currentStatus = String(driver.status ?? "");
    if (!suspend && currentStatus !== "suspended" && currentStatus !== "inactive") {
      return { success: false, error: "Solo se pueden reactivar conductores suspendidos o inactivos." };
    }

    await ref.update({
      status: suspend ? "suspended" : "active",
      ...(suspend ? { availability: "offline" } : {}),
      updated_at: new Date().toISOString(),
    });
    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error cambiando estado de conductor:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo actualizar el estado del conductor.") };
  }
}

/** Elimina (desvincula) un conductor de la flota. */
export async function deleteFleetDriverAction(driverId: string): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const ref = db().collection("drivers").doc(driverId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "El conductor no existe." };

    const driver = snapshot.data() ?? {};
    if (!driver.company_id) return { success: false, error: "Este conductor no pertenece a una flota." };
    const loaded = await loadManagedCompany(String(driver.company_id));
    if ("error" in loaded) return { success: false, error: loaded.error };

    await ref.update({
      status: "archived",
      availability: "offline",
      assigned_vehicle_id: FieldValue.delete(),
      archived_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error eliminando conductor:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo eliminar el conductor.") };
  }
}

/** Aprueba o rechaza un vehículo directamente desde el panel de la empresa. */
export async function reviewFleetVehicleFromPanelAction(
  vehicleId: string,
  decision: "approve" | "reject",
  reason?: string,
): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const ref = db().collection("vehicles").doc(vehicleId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "El vehículo no existe." };

    const vehicle = snapshot.data() as FleetVehicle;
    if (!vehicle.company_id) return { success: false, error: "Este vehículo no pertenece a una flota." };
    const loaded = await loadManagedCompany(vehicle.company_id);
    if ("error" in loaded) return { success: false, error: loaded.error };
    const sessionUser = await requireSessionUser();
    if (!hasRequiredRole(sessionUser.roles, ["super_admin", "admin", "operator"])) {
      return {
        success: false,
        error: "La aprobación documental de vehículos se gestiona desde /admin.",
      };
    }


    const approved = decision === "approve";
    const safeReason = reason?.trim().slice(0, 300) ?? "";
    await ref.update({
      verification_status: approved ? "approved" : "rejected",
      is_available: approved,
      rejection_reason: approved ? "" : safeReason,
      updated_at: new Date().toISOString(),
    });

    if (loaded.company.email) {
      await sendFleetVehicleDecisionEmail({
        companyEmail: loaded.company.email,
        companyName: loaded.company.legal_name,
        plate: vehicle.plate_or_serial,
        approved,
        reason: safeReason,
      });
    }

    revalidatePath("/fleet");
    revalidatePath("/admin");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error revisando vehículo:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo actualizar el vehículo.") };
  }
}

/** Aprueba o rechaza un conductor vinculado directamente desde el panel de la empresa. */
export async function reviewFleetDriverFromPanelAction(
  driverId: string,
  decision: "approve" | "reject",
  reason?: string,
): Promise<FleetActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };
    const ref = db().collection("drivers").doc(driverId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "El conductor no existe." };

    const driver = snapshot.data() ?? {};
    if (!driver.company_id) return { success: false, error: "Este conductor no pertenece a una flota." };
    const loaded = await loadManagedCompany(String(driver.company_id));
    if ("error" in loaded) return { success: false, error: loaded.error };
    const sessionUser = await requireSessionUser();
    if (!hasRequiredRole(sessionUser.roles, ["super_admin", "admin", "operator"])) {
      return {
        success: false,
        error: "La aprobación documental de conductores se gestiona desde /admin.",
      };
    }


    const approved = decision === "approve";
    const safeReason = reason?.trim().slice(0, 300) ?? "";
    await ref.update({
      status: approved ? "active" : "rejected",
      ...(approved ? {} : { availability: "offline" }),
      rejection_reason: approved ? "" : safeReason,
      updated_at: new Date().toISOString(),
    });

    if (approved) {
      await grantDriverRole(driverId);
    }

    if (driver.email) {
      await sendAccountDecisionEmail({
        email: String(driver.email),
        name: String(driver.full_name ?? "Conductor"),
        type: "Conductor",
        approved,
        reason: safeReason,
      });
    }

    revalidatePath("/fleet");
    revalidatePath("/admin");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET] Error revisando conductor:", error);
    return { success: false, error: toErrorMessage(error, "No se pudo actualizar el conductor.") };
  }
}
