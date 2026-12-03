"use server";

import { getFirestore } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { getDriverProfile } from "@/data/driverService";
import { requireAuth } from "@/lib/auth/server";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";

export interface UpdateDriverProfileInput {
  fullName: string;
  phoneNumber: string;
  address: string;
  vehiclePlate: string;
  vehicleDescription: string;
}

export async function updateDriverProfileAction(
  input: UpdateDriverProfileInput,
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const session = await requireAuth({ nextPath: "/driver/perfil" });
    const driverProfile = await getDriverProfile(session.user.uid);

    if (!driverProfile) {
      return { success: false, error: "No encontramos tu perfil de conductor." };
    }

    const fullName = input.fullName.trim();
    const cleanPhone = input.phoneNumber.replace(/\D/g, "");
    const address = input.address.trim().slice(0, 140);
    const vehiclePlate = input.vehiclePlate.trim().toUpperCase().slice(0, 12);
    const vehicleDescription = input.vehicleDescription.trim().slice(0, 120);

    if (fullName.length < 3) {
      return { success: false, error: "Ingresa tu nombre completo (mínimo 3 caracteres)." };
    }
    if (cleanPhone.length < 10 || cleanPhone.length > 12) {
      return { success: false, error: "Ingresa un número de celular válido de 10 dígitos." };
    }
    if (vehiclePlate.length < 4) {
      return { success: false, error: "Ingresa una placa válida." };
    }

    const db = getFirestore(getFirebaseAdminApp());
    const updatedAt = new Date().toISOString();

    await db
      .collection("drivers")
      .doc(driverProfile.id)
      .set(
        {
          full_name: fullName,
          phone_number: cleanPhone,
          address,
          vehicle_plate: vehiclePlate,
          vehicle_description: vehicleDescription,
          updated_at: updatedAt,
        },
        { merge: true },
      );

    await db
      .collection("users")
      .doc(session.user.uid)
      .set(
        {
          name: fullName,
          phone: cleanPhone,
          ...(address ? { address } : {}),
          ...(session.user.email ? { email: session.user.email } : {}),
          updatedAt,
        },
        { merge: true },
      )
      .catch(() => {});

    revalidatePath("/driver/perfil");
    revalidatePath("/driver");
    revalidatePath("/customer/pedir");

    return { success: true };
  } catch (error: unknown) {
    console.error("[DriverProfile] Error actualizando datos básicos:", error);
    return {
      success: false,
      error: "No se pudieron guardar los cambios. Intenta de nuevo.",
    };
  }
}
