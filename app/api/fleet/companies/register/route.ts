import { getFirestore } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getServerAuthSession } from "@/lib/auth/server";
import { getFirebaseAdminApp, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { areDocumentPathsOwned } from "@/lib/fleet/fleet-service";
import { sendAccountCreatedEmails } from "@/lib/notifications/account-emails";
import { enforceRateLimit, rateLimitPolicies } from "@/lib/security/rate-limit";
import { companyRegistrationSchema } from "@/lib/validations/mobility.schema";

/**
 * POST /api/fleet/companies/register
 * Registra una empresa de transporte en estado `pending_approval`. Una empresa por usuario y un
 * NIT por empresa; nunca sobrescribe una empresa existente ni su saldo.
 */
export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, rateLimitPolicies.companyRegistration);
  if (limited) return limited;

  try {
    const session = await getServerAuthSession();
    if (!session) {
      return NextResponse.json(
        { error: "No autorizado. Debes iniciar sesión primero." },
        { status: 401 },
      );
    }

    const body: unknown = await request.json();
    const parsed = companyRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      return NextResponse.json(
        { error: firstIssue || "Los datos de la empresa no son válidos." },
        { status: 400 },
      );
    }
    const data = parsed.data;
    const uid = session.user.uid;

    const { rut, chamber_of_commerce, rep_id, policy } = data.documents;
    if (!areDocumentPathsOwned([rut, chamber_of_commerce, rep_id, policy], uid)) {
      return NextResponse.json(
        { error: "Los documentos deben haberse cargado desde tu cuenta." },
        { status: 400 },
      );
    }

    if (!hasFirebaseAdminConfig()) {
      console.error("[FLEET] Firebase Admin no configurado; registro rechazado.");
      return NextResponse.json(
        { error: "El servicio de registro no está disponible. Inténtalo más tarde." },
        { status: 503 },
      );
    }

    const db = getFirestore(getFirebaseAdminApp());
    const companies = db.collection("transport_companies");
    const companyRef = companies.doc();
    const now = new Date().toISOString();

    const created = await db.runTransaction(async (t) => {
      const [byOwner, byNit] = await Promise.all([
        t.get(companies.where("owner_uid", "==", uid).limit(1)),
        t.get(companies.where("nit", "==", data.nit).limit(1)),
      ]);
      if (!byOwner.empty) return "owner" as const;
      if (!byNit.empty) return "nit" as const;

      t.create(companyRef, {
        owner_uid: uid,
        legal_name: data.legal_name,
        nit: data.nit,
        representative_name: data.representative_name,
        phone: data.phone,
        email: data.email,
        status: "pending_approval",
        documents: data.documents,
        wallet_balance: 0,
        accepted_terms_at: now,
        created_at: now,
        updated_at: now,
      });
      return "created" as const;
    });

    if (created === "owner") {
      return NextResponse.json({ error: "Ya tienes una empresa registrada." }, { status: 409 });
    }
    if (created === "nit") {
      return NextResponse.json(
        { error: "Ya existe una empresa registrada con este NIT." },
        { status: 409 },
      );
    }

    await sendAccountCreatedEmails({
      email: data.email,
      name: data.representative_name,
      type: "Empresa",
    });

    return NextResponse.json({
      success: true,
      company_id: companyRef.id,
      message: "Registro recibido. Tu empresa quedó pendiente de aprobación.",
    });
  } catch (error: unknown) {
    console.error("[FLEET] Error registrando empresa:", error);
    return NextResponse.json({ error: "Error interno al procesar el registro." }, { status: 500 });
  }
}
