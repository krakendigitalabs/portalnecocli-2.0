import { getFirestore } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerAuthSession } from "@/lib/auth/server";
import { sendEmail } from "@/lib/email/resend";
import { getFirebaseAdminApp, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { createDriverIfAbsent, describeExistingDriver } from "@/lib/rides/driver-registration";
import { escapeHtml } from "@/lib/security/html";
import { enforceRateLimit, rateLimitPolicies } from "@/lib/security/rate-limit";
import { VEHICLE_TYPES } from "@/types/driver";
import { getVehicleCategory } from "@/types/mobility";

const storedDocumentSchema = z.object({
  storagePath: z.string().trim().min(1).max(300),
  resourceType: z.enum(["raw", "image"]),
  format: z.string().trim().min(1).max(20),
});

const driverRegistrationSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(30),
  whatsapp: z.string().trim().min(7).max(30),
  vehicle_type: z.enum(VEHICLE_TYPES),
  vehicle_plate: z.string().trim().min(2).max(20),
  nequi_number: z.string().trim().min(5).max(30),
  document_id: z
    .string()
    .trim()
    .regex(/^\d{5,15}$/),
  vehicle_description: z.string().trim().max(500).optional(),
  cooperative: z.string().trim().max(120).optional(),
  documents: z.record(z.string(), storedDocumentSchema),
  soat_expires_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  accepted_lease_model_at: z.literal(true),
});

function getRequiredDocumentIds(vehicleType: (typeof VEHICLE_TYPES)[number]): string[] {
  if (getVehicleCategory(vehicleType).group === "micromovilidad") {
    return ["document_front", "document_back", "selfie", "vehicle_photo_serial"];
  }
  return [
    "document_front",
    "document_back",
    "driver_license",
    "property_card",
    "soat",
    "vehicle_photo",
    "selfie",
  ];
}

/**
 * POST /api/drivers/register
 * Registra un nuevo conductor en el sistema Neco-Dispatch.
 *
 * Exige que el usuario esté autenticado. Usa su UID como ID de documento y nunca
 * sobrescribe un conductor existente (409). Si Firestore falla, responde error.
 */
export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, rateLimitPolicies.driverRegistration);
  if (limited) {
    return limited;
  }

  try {
    const session = await getServerAuthSession();
    if (!session) {
      return NextResponse.json(
        { error: "No autorizado. Debes iniciar sesión primero." },
        { status: 401 },
      );
    }

    const body: unknown = await request.json();
    const parsedBody = driverRegistrationSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: "Los datos del conductor no son válidos." },
        { status: 400 },
      );
    }
    const data = parsedBody.data;
    const requiredDocumentIds = getRequiredDocumentIds(data.vehicle_type);
    const driverDocumentPrefix = `mobility-docs/drivers/${session.user.uid}/`;
    const hasValidDocuments = requiredDocumentIds.every((documentId) => {
      const document = data.documents[documentId];
      return document?.storagePath.startsWith(driverDocumentPrefix);
    });
    if (!hasValidDocuments) {
      return NextResponse.json(
        { error: "Faltan documentos válidos cargados desde tu cuenta." },
        { status: 400 },
      );
    }
    if (requiredDocumentIds.includes("soat") && !data.soat_expires_at) {
      return NextResponse.json(
        { error: "Debes indicar la fecha de vencimiento del SOAT." },
        { status: 400 },
      );
    }

    if (!hasFirebaseAdminConfig()) {
      console.error("[NECO-DISPATCH] Firebase Admin no configurado; registro rechazado.");
      return NextResponse.json(
        { error: "El servicio de registro no está disponible. Inténtalo más tarde." },
        { status: 503 },
      );
    }

    const now = new Date().toISOString();
    const driverData = {
      full_name: data.full_name,
      email: data.email,
      phone: data.phone,
      whatsapp: data.whatsapp,
      vehicle_type: data.vehicle_type,
      vehicle_plate: data.vehicle_plate.toUpperCase(),
      vehicle_description: data.vehicle_description || "",
      cooperative: data.cooperative || "",
      documents: data.documents,
      soat_expires_at: data.soat_expires_at || "",
      accepted_lease_model_at: now,
      commission_rate: 0.1,
      status: "pending_approval",
      availability: "offline",
      wallet_balance: 0,
      payout_method: {
        type: "NEQUI" as const,
        account_number: data.nequi_number,
        account_holder_name: data.full_name,
        document_id: data.document_id,
      },
      total_rides_completed: 0,
      average_rating: 5.0,
      created_at: now,
      updated_at: now,
      user_id: session.user.uid,
    };

    const db = getFirestore(getFirebaseAdminApp());
    const result = await createDriverIfAbsent(db, session.user.uid, driverData);
    if (!result.created) {
      return NextResponse.json({ error: describeExistingDriver(result.status) }, { status: 409 });
    }
    console.log(`[NECO-DISPATCH] Conductor registrado en Firestore con UID: ${session.user.uid}`);

    // El correo es informativo: si falla, el registro ya quedó guardado.
    const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-w: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 10px;">
          <h2 style="color: #0f2e21;">¡Hola, ${escapeHtml(driverData.full_name)}!</h2>
          <div style="background-color: #f9fafb; padding: 15px; border-radius: 8px; margin: 20px 0; color: #111827; line-height: 1.6;">
            <p style="font-size: 16px; color: #059669; font-weight: bold;">Hemos recibido tu solicitud de registro como Conductor.</p>
            <p>Tus datos están actualmente bajo revisión por nuestro equipo de logística. Una vez aprobada tu cuenta, te enviaremos una notificación para que puedas empezar a recibir solicitudes de viajes.</p>
          </div>
          <p style="margin-top: 30px; font-size: 12px; color: #6b7280;">
            El equipo de Neco-Dispatch / Portal Necoclí
          </p>
        </div>
      `;

    await sendEmail({
      to: driverData.email,
      subject: "⏳ Tu solicitud de Conductor está en revisión",
      html: emailHtml,
    });

    return NextResponse.json({
      success: true,
      message: "Registro exitoso. Tu solicitud está siendo revisada.",
      driver_id: session.user.uid,
    });
  } catch (error: unknown) {
    console.error("[NECO-DISPATCH] ❌ Error en registro de conductor:", error);
    return NextResponse.json({ error: "Error interno al procesar el registro." }, { status: 500 });
  }
}
