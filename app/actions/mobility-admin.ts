"use server";

import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { getServerAuthSession } from "@/lib/auth/server";
import { sendEmail } from "@/lib/email/resend";
import { getFirebaseAdminApp, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { sendAccountDecisionEmail } from "@/lib/notifications/account-emails";
import { isAdminRoles } from "@/lib/fleet/fleet-service";
import { applyManualTopup } from "@/lib/fleet/wallet-topup";
import { escapeHtml } from "@/lib/security/html";
import { manualTopupSchema } from "@/lib/validations/mobility.schema";

type AdminResult = { success: true; message?: string } | { success: false; error: string };

async function requireAdmin() {
  const session = await getServerAuthSession();
  if (!session || !isAdminRoles(session.user.roles)) return null;
  return session.user;
}

function notificationHtml(name: string, approved: boolean, subject: string, reason: string) {
  const verdict = approved
    ? '<p style="font-size:16px;color:#059669;font-weight:bold;">¡Felicidades! Quedó APROBADO.</p>'
    : `<p style="font-size:16px;color:#DC2626;font-weight:bold;">No fue aprobado.</p><p>Motivo: ${escapeHtml(reason)}</p>`;
  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:10px;">
      <h2 style="color:#0f2e21;">Hola ${escapeHtml(name)},</h2>
      <p>Revisión de <strong>${escapeHtml(subject)}</strong> en Neco-Dispatch / Portal Necoclí.</p>
      <div style="background:#f9fafb;padding:15px;border-radius:8px;margin:20px 0;">${verdict}</div>
    </div>`;
}

function cleanReason(reason?: string): string {
  return (
    (reason ?? "").trim().slice(0, 300) || "No cumple con los requisitos actuales de la plataforma."
  );
}

/** Aprueba o rechaza una empresa de transporte y notifica al representante. */
export async function reviewCompanyAction(
  companyId: string,
  decision: "approve" | "reject",
  reason?: string,
): Promise<AdminResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) return { success: false, error: "No autorizado" };
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };

    const ref = getFirestore(getFirebaseAdminApp()).collection("transport_companies").doc(companyId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "Empresa no encontrada" };
    const company = snapshot.data() ?? {};

    const approved = decision === "approve";
    const safeReason = cleanReason(reason);
    await ref.update({
      status: approved ? "active" : "rejected",
      rejection_reason: approved ? "" : safeReason,
      updated_at: new Date().toISOString(),
      ...(approved
        ? {
            approved_by: admin.uid,
            approved_at: new Date().toISOString(),
          }
        : {}),
    });

    if (approved && company.owner_uid) {
      await getFirestore(getFirebaseAdminApp())
        .collection("users")
        .doc(String(company.owner_uid))
        .set({ roles: FieldValue.arrayUnion("fleet_owner") }, { merge: true });
    }

    if (company.email) {
      await sendAccountDecisionEmail({
        email: String(company.email),
        name: String(company.representative_name ?? ""),
        type: "Empresa",
        approved,
        reason: safeReason,
      });
    }

    revalidatePath("/admin");
    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET-ADMIN] Error revisando empresa:", error);
    return { success: false, error: "Error interno al revisar la empresa." };
  }
}

/** Aprueba o rechaza un vehículo de flota pendiente. */
export async function reviewVehicleAction(
  vehicleId: string,
  decision: "approve" | "reject",
  reason?: string,
): Promise<AdminResult> {
  try {
    if (!(await requireAdmin())) return { success: false, error: "No autorizado" };
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };

    const db = getFirestore(getFirebaseAdminApp());
    const ref = db.collection("vehicles").doc(vehicleId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return { success: false, error: "Vehículo no encontrado" };
    const vehicle = snapshot.data() ?? {};

    const approved = decision === "approve";
    const safeReason = cleanReason(reason);
    await ref.update({
      verification_status: approved ? "approved" : "rejected",
      is_available: false,
      rejection_reason: approved ? "" : safeReason,
      updated_at: new Date().toISOString(),
    });

    const company = vehicle.company_id
      ? (await db.collection("transport_companies").doc(String(vehicle.company_id)).get()).data()
      : undefined;
    if (company?.email) {
      await sendEmail({
        to: String(company.email),
        subject: approved
          ? "✅ Vehículo aprobado en Portal Necoclí"
          : "❌ Actualización sobre un vehículo de tu flota",
        html: notificationHtml(
          String(company.representative_name ?? ""),
          approved,
          `el vehículo ${String(vehicle.plate_or_serial ?? "")}`,
          safeReason,
        ),
      });
    }

    revalidatePath("/admin");
    revalidatePath("/fleet");
    return { success: true };
  } catch (error: unknown) {
    console.error("[FLEET-ADMIN] Error revisando vehículo:", error);
    return { success: false, error: "Error interno al revisar el vehículo." };
  }
}

/** Acreditación manual de saldo a un conductor independiente o a una empresa (solo admin). */
export async function manualWalletTopupAction(input: unknown): Promise<AdminResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) return { success: false, error: "No autorizado" };

    const parsed = manualTopupSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Revisa el destino, el monto y la referencia." };
    }
    if (!hasFirebaseAdminConfig()) return { success: false, error: "Servicio no disponible." };

    const result = await applyManualTopup(getFirestore(getFirebaseAdminApp()), parsed.data, {
      uid: admin.uid,
      roles: admin.roles,
    });
    if (!result.ok) return { success: false, error: result.error };

    revalidatePath("/admin");
    revalidatePath("/fleet");
    return {
      success: true,
      message: `Saldo acreditado. Nuevo saldo: $${result.balanceAfter.toLocaleString("es-CO")} COP.`,
    };
  } catch (error: unknown) {
    console.error("[FLEET-ADMIN] Error acreditando saldo:", error);
    return { success: false, error: "Error interno al acreditar saldo." };
  }
}
