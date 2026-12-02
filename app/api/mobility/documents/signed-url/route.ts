import { NextResponse } from "next/server";
import { getServerAuthSession } from "@/lib/auth/server";
import { getSignedMobilityDocumentUrl } from "@/lib/mobility/document-storage";

const PATH_PATTERN = /^mobility-docs\/(drivers|companies)\/([^/]+)\/([^/]+)$/;

export async function GET(request: Request) {
  const session = await getServerAuthSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const searchParams = new URL(request.url).searchParams;
  const path = searchParams.get("path") ?? "";
  const resourceType = searchParams.get("resourceType");
  const format = searchParams.get("format");
  const match = PATH_PATTERN.exec(path);

  if (
    path.includes("..") ||
    !match ||
    (resourceType !== "raw" && resourceType !== "image") ||
    !format ||
    !/^[a-z0-9]+$/i.test(format)
  ) {
    return NextResponse.json({ error: "Ruta o parámetros inválidos." }, { status: 400 });
  }

  const roles = session.user.roles ?? [];
  const isAdmin = roles.includes("admin") || roles.includes("super_admin");
  const [, ownerType, ownerUid] = match;
  const ownsDocument =
    (ownerType === "drivers" || ownerType === "companies") && ownerUid === session.user.uid;
  if (!isAdmin && !ownsDocument) {
    return NextResponse.json({ error: "No tienes permiso para ver este documento." }, { status: 403 });
  }

  try {
    return NextResponse.json({
      url: getSignedMobilityDocumentUrl({
        publicId: path,
        resourceType,
        format,
        expiresInSeconds: 900,
      }),
    });
  } catch (error: unknown) {
    console.error("[MOBILITY-DOCUMENTS] Error al firmar documento:", error);
    return NextResponse.json({ error: "No se pudo generar el enlace temporal." }, { status: 500 });
  }
}
