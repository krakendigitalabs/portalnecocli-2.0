"use server";

import { getFirestore } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerAuthSession } from "@/lib/auth/server";
import { sendEmail } from "@/lib/email/resend";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";
import { validateFleetDriverActivation } from "@/lib/fleet/fleet-service";
import { escapeHtml } from "@/lib/security/html";
import type { DriverStatus } from "@/types/driver";

/** Resend admite hasta 50 destinatarios por envío (to + cc + bcc). */
const BCC_CHUNK_SIZE = 45;

const bulkEmailSchema = z.object({
  emails: z.array(z.string().trim().email().max(254)).min(1).max(500),
  subject: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(5000),
});

async function isAdminSession(): Promise<boolean> {
  const session = await getServerAuthSession();
  return Boolean(
    session && (session.user.roles.includes("super_admin") || session.user.roles.includes("admin")),
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export async function updateDriverStatusAction(
  driverId: string,
  newStatus: Extract<DriverStatus, "active" | "rejected">,
  reason?: string,
) {
  try {
    if (!(await isAdminSession())) {
      return { success: false, error: "No autorizado" };
    }

    const db = getFirestore(getFirebaseAdminApp());
    const driverRef = db.collection("drivers").doc(driverId);
    const driverDoc = await driverRef.get();

    if (!driverDoc.exists) {
      return { success: false, error: "Conductor no encontrado" };
    }

    const driverData = driverDoc.data() ?? {};

    // Un conductor de flota solo se activa con un vehículo aprobado asignado por su empresa.
    if (newStatus === "active" && driverData.affiliation_type === "company_driver") {
      const vehicleId = driverData.assigned_vehicle_id;
      const vehicleDoc = vehicleId
        ? await db.collection("vehicles").doc(String(vehicleId)).get()
        : null;
      const activationError = validateFleetDriverActivation(
        driverData,
        vehicleDoc?.exists ? (vehicleDoc.data() ?? null) : null,
      );
      if (activationError) return { success: false, error: activationError };
    }

    // 1. Actualizar estado en Firestore
    await driverRef.update({
      status: newStatus,
      updated_at: new Date().toISOString(),
    });

    // 2. Enviar correo de notificación
    if (driverData.email) {
      const isAccepted = newStatus === "active";
      const subject = isAccepted
        ? "✅ ¡Bienvenido! Tu cuenta de Conductor ha sido activada"
        : "❌ Actualización sobre tu solicitud de Conductor";

      const safeReason = escapeHtml(
        (reason ?? "").trim().slice(0, 300) ||
          "No cumples con los requisitos actuales de la plataforma.",
      );
      const statusMessage = isAccepted
        ? `<p style="font-size: 16px; color: #059669; font-weight: bold;">¡Felicidades! Tu cuenta ha sido APROBADA y está activa.</p>
           <p>Ya puedes ingresar a tu tablero y empezar a recibir carreras inmediatamente.</p>`
        : `<p style="font-size: 16px; color: #DC2626; font-weight: bold;">Tu solicitud ha sido DENEGADA.</p>
           <p>Motivo: ${safeReason}</p>`;

      const html = `
        <div style="font-family: Arial, sans-serif; max-w: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 10px;">
          <h2 style="color: #0f2e21;">Hola ${escapeHtml(String(driverData.full_name ?? ""))},</h2>
          <p>Te escribimos desde el equipo de <strong>Neco-Dispatch / Portal Necoclí</strong>.</p>
          <div style="background-color: #f9fafb; padding: 15px; border-radius: 8px; margin: 20px 0;">
            ${statusMessage}
          </div>
          ${
            isAccepted
              ? `
            <a href="https://tours.portalnecocli.com/driver" style="display: inline-block; background-color: #0f2e21; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Ir a mi Tablero de Conductor
            </a>
          `
              : ""
          }
          <p style="margin-top: 30px; font-size: 12px; color: #6b7280;">
            Si tienes dudas, por favor contáctanos respondiendo a este correo.
          </p>
        </div>
      `;

      await sendEmail({
        to: String(driverData.email),
        subject,
        html,
      });
    }

    revalidatePath("/admin");
    return { success: true };
  } catch (error: unknown) {
    console.error("[NECO-DISPATCH] Error actualizando conductor:", error);
    return { success: false, error: errorMessage(error, "Error interno al actualizar estado") };
  }
}

/**
 * Envía un aviso a varios conductores. El mensaje se trata como texto plano (se escapa el HTML)
 * y los destinatarios van en copia oculta para no exponer correos entre conductores.
 */
export async function sendCustomEmailAction(
  driverEmails: string[],
  subject: string,
  messageHtml: string,
) {
  try {
    if (!(await isAdminSession())) {
      return { success: false, error: "No autorizado" };
    }

    const parsed = bulkEmailSchema.safeParse({
      emails: driverEmails,
      subject,
      message: messageHtml,
    });
    if (!parsed.success) {
      return { success: false, error: "Revisa destinatarios, asunto y mensaje." };
    }

    const recipients = Array.from(new Set(parsed.data.emails.map((e) => e.toLowerCase())));
    const safeMessage = escapeHtml(parsed.data.message).replace(/\r?\n/g, "<br />");

    const html = `
      <div style="font-family: Arial, sans-serif; max-w: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 10px;">
        <h2 style="color: #0f2e21;">Aviso Importante - Portal Necoclí</h2>
        <div style="background-color: #f9fafb; padding: 15px; border-radius: 8px; margin: 20px 0; color: #111827; line-height: 1.6;">
          ${safeMessage}
        </div>
        <p style="margin-top: 30px; font-size: 12px; color: #6b7280;">
          Este es un mensaje administrativo enviado a la flota de Neco-Dispatch.
        </p>
      </div>
    `;

    for (let i = 0; i < recipients.length; i += BCC_CHUNK_SIZE) {
      const sent = await sendEmail({
        subject: parsed.data.subject,
        html,
        bcc: recipients.slice(i, i + BCC_CHUNK_SIZE),
      });
      if (!sent) {
        return { success: false, error: "No se pudo enviar el correo. Inténtalo de nuevo." };
      }
    }

    return { success: true, count: recipients.length };
  } catch (error: unknown) {
    console.error("[NECO-DISPATCH] Error enviando correo masivo:", error);
    return { success: false, error: errorMessage(error, "Error interno al enviar correo") };
  }
}
