import { NextResponse } from "next/server";
import { getServerAuthSession } from "@/lib/auth/server";
import { uploadPrivateMobilityDocument } from "@/lib/mobility/document-storage";
import { isRateLimited, rateLimitPolicies } from "@/lib/security/rate-limit";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const MAX_FILE_SIZE = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const session = await getServerAuthSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  if (await isRateLimited(session.user.uid, rateLimitPolicies.mobilityDocumentUpload)) {
    return NextResponse.json(
      { error: "Has superado el límite de cargas. Inténtalo más tarde." },
      { status: 429 },
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const scope = formData.get("scope");
    const docType = formData.get("docType");

    if (!(file instanceof File) || typeof scope !== "string" || typeof docType !== "string") {
      return NextResponse.json({ error: "Faltan los datos del documento." }, { status: 400 });
    }
    if (scope !== "driver" && scope !== "company") {
      return NextResponse.json({ error: "El alcance del documento no es válido." }, { status: 400 });
    }
    if (!/^[a-z0-9_-]{2,50}$/i.test(docType)) {
      return NextResponse.json({ error: "El tipo de documento no es válido." }, { status: 400 });
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json({ error: "El formato del documento no está permitido." }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "El documento debe pesar máximo 5 MB." }, { status: 400 });
    }

    const folder = `mobility-docs/${scope}s/${session.user.uid}`;
    const stored = await uploadPrivateMobilityDocument({
      buffer: Buffer.from(await file.arrayBuffer()),
      mimeType: file.type,
      folder,
      publicId: `${docType}-${Date.now()}`,
      isPublic: docType === "vehicle_photo" && !file.type.includes("pdf"),
    });

    return NextResponse.json(stored);
  } catch (error: unknown) {
    console.error("[MOBILITY-DOCUMENTS] Error al cargar documento:", error);
    return NextResponse.json({ error: "No se pudo guardar el documento." }, { status: 500 });
  }
}
