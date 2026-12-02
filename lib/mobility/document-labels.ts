import type { MobilityDocumentRef } from "@/types/mobility";

export const MOBILITY_DOCUMENT_LABELS: Record<string, string> = {
  document_front: "Cédula — frente",
  document_back: "Cédula — reverso",
  driver_license: "Licencia de conducción",
  property_card: "Tarjeta de propiedad",
  soat: "SOAT",
  tech_inspection: "Técnico-mecánica",
  vehicle_photo: "Foto del vehículo",
  vehicle_photo_serial: "Foto con serial",
  selfie: "Selfie",
  rut: "RUT",
  chamber_of_commerce: "Cámara de Comercio",
  rep_id: "Cédula del representante",
  policy: "Póliza RCE/RCC",
  photo: "Foto del vehículo",
};

export type ViewerDocument = { id: string; label: string; document: MobilityDocumentRef };

function isDocumentRef(value: unknown): value is MobilityDocumentRef {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.storagePath === "string" &&
    typeof candidate.format === "string" &&
    (candidate.resourceType === "raw" || candidate.resourceType === "image")
  );
}

/** Convierte un mapa `{ id: documento }` (o undefined) en la lista que muestra el visor. */
export function toViewerDocuments(source: unknown): ViewerDocument[] {
  if (typeof source !== "object" || source === null) return [];
  return Object.entries(source as Record<string, unknown>)
    .filter((entry): entry is [string, MobilityDocumentRef] => isDocumentRef(entry[1]))
    .map(([id, document]) => ({ id, label: MOBILITY_DOCUMENT_LABELS[id] ?? id, document }));
}
