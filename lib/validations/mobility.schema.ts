import { z } from "zod";
import {
  LEGACY_VEHICLE_TYPES,
  PORTAL_COMMISSION_RATE,
  VEHICLE_CATEGORY_IDS,
} from "@/types/mobility";

const isoDate = z.string().datetime({ offset: true });
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");
const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/\D/g, ""))
  .pipe(z.string().min(7).max(15));

/** Documento privado: solo rutas `mobility-docs/{drivers|companies}/{uid}/{archivo}`. */
export const mobilityDocumentRefSchema = z.object({
  storagePath: z
    .string()
    .trim()
    .min(1, "Ruta de documento inválida")
    .max(300)
    .refine((value) => !value.includes(".."), "Ruta de documento inválida"),
  resourceType: z.enum(["raw", "image"]),
  format: z.string().trim().min(1).max(20),
  publicUrl: z.string().trim().url().max(500).optional(),
});

export const vehicleCategorySchema = z.enum(VEHICLE_CATEGORY_IDS);
export const vehicleTypeSchema = z.enum([...VEHICLE_CATEGORY_IDS, ...LEGACY_VEHICLE_TYPES]);

export const transportCompanySchema = z.object({
  id: z.string().trim().min(1).max(128),
  owner_uid: z.string().trim().min(1).max(128),
  legal_name: z.string().trim().min(3).max(160),
  nit: z
    .string()
    .trim()
    .regex(/^\d{6,12}(-?\d)?$/, "NIT inválido"),
  representative_name: z.string().trim().min(3).max(120),
  phone,
  email: z.string().trim().toLowerCase().email().max(160),
  address: z.string().trim().max(160).optional(),
  status: z.enum(["pending_approval", "active", "suspended", "rejected"]),
  documents: z.object({
    rut: mobilityDocumentRefSchema,
    chamber_of_commerce: mobilityDocumentRefSchema,
    rep_id: mobilityDocumentRefSchema,
    policy: mobilityDocumentRefSchema.optional(),
  }),
  wallet_balance: z.number().int().min(0),
  accepted_terms_at: isoDate,
  created_at: isoDate,
  updated_at: isoDate,
});

export const fleetVehicleSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    owner_type: z.enum(["company", "independent"]),
    company_id: z.string().trim().min(1).max(128).optional(),
    driver_uid: z.string().trim().min(1).max(128).optional(),
    category: vehicleCategorySchema,
    brand_model: z.string().trim().min(2).max(80),
    color: z.string().trim().min(2).max(40),
    plate_or_serial: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{3,20}$/, "Placa o serial inválido"),
    capacity: z.number().int().min(1).max(60),
    photo: mobilityDocumentRefSchema,
    documents: z.object({
      property_card: mobilityDocumentRefSchema.optional(),
      soat: mobilityDocumentRefSchema.optional(),
      tech_inspection: mobilityDocumentRefSchema.optional(),
    }),
    soat_expires_at: dateOnly.optional(),
    verification_status: z.enum(["pending", "approved", "rejected"]),
    is_available: z.boolean(),
  })
  .superRefine((vehicle, ctx) => {
    if (vehicle.owner_type === "company" && !vehicle.company_id) {
      ctx.addIssue({ code: "custom", path: ["company_id"], message: "Falta la empresa" });
    }
    if (vehicle.owner_type === "independent" && !vehicle.driver_uid) {
      ctx.addIssue({ code: "custom", path: ["driver_uid"], message: "Falta el conductor" });
    }
  });

export const leaseContractSchema = z.object({
  ride_id: z.string().trim().min(1).max(128),
  contract_type: z.enum(["arrendamiento_con_conductor", "alquiler_vehiculo"]),
  lessor_type: z.enum(["independent", "company"]),
  lessor_name: z.string().trim().min(2).max(160),
  lessor_id: z.string().trim().min(1).max(128),
  lessee_uid: z.string().trim().min(1).max(128),
  lessee_name: z.string().trim().min(2).max(120),
  vehicle_category: vehicleCategorySchema,
  vehicle_plate_or_serial: z.string().trim().min(3).max(20),
  agreed_fare: z.number().int().positive(),
  commission_rate: z.literal(PORTAL_COMMISSION_RATE),
  accepted_by_client_at: isoDate,
  accepted_by_driver_at: isoDate.optional(),
});

const nit = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s.]/g, ""))
  .pipe(
    z
      .string()
      .regex(/^\d{6,12}(-?\d)?$/, "NIT inválido. Usa números y guion opcional (ej: 901859977-6).")
      .transform((value) => value.replace(/\D/g, "")),
  );

/** Cuerpo de `POST /api/fleet/companies/register`. */
export const companyRegistrationSchema = z.object({
  legal_name: z.string().trim().min(3).max(160),
  nit,
  representative_name: z.string().trim().min(3).max(120),
  phone,
  email: z.string().trim().toLowerCase().email().max(160),
  documents: z.object({
    rut: mobilityDocumentRefSchema,
    chamber_of_commerce: mobilityDocumentRefSchema,
    rep_id: mobilityDocumentRefSchema,
    policy: mobilityDocumentRefSchema.optional(),
  }),
  accepted_terms_at: z.literal(true),
});

/** Alta de una unidad de flota (Server Action). */
export const fleetVehicleInputSchema = z.object({
  company_id: z.string().trim().min(1).max(128),
  category: vehicleCategorySchema,
  brand_model: z.string().trim().min(2).max(80),
  color: z.string().trim().min(2).max(40),
  plate_or_serial: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, "Placa o serial inválido"),
  capacity: z.number().int().min(1).max(60),
  photo: mobilityDocumentRefSchema,
  documents: z.object({
    property_card: mobilityDocumentRefSchema.optional(),
    soat: mobilityDocumentRefSchema.optional(),
    tech_inspection: mobilityDocumentRefSchema.optional(),
  }),
  soat_expires_at: dateOnly.optional(),
});

/** Vinculación de un conductor a la flota (Server Action). */
export const fleetDriverInputSchema = z.object({
  company_id: z.string().trim().min(1).max(128),
  full_name: z.string().trim().min(3).max(120),
  document_id: z.string().trim().regex(/^\d{5,15}$/, "Cédula inválida"),
  phone,
  email: z.string().trim().toLowerCase().email().max(160),
  address: z.string().trim().max(160).optional(),
  documents: z.object({
    driver_license: mobilityDocumentRefSchema,
    id_document: mobilityDocumentRefSchema,
    soat: mobilityDocumentRefSchema,
    tech_inspection: mobilityDocumentRefSchema,
    selfie: mobilityDocumentRefSchema,
  }),
});

/** Acreditación manual de billetera (solo administradores). */
export const manualTopupSchema = z.object({
  targetType: z.enum(["driver", "company"]),
  targetId: z.string().trim().min(1).max(128),
  amount: z.number().int().min(1000).max(5_000_000),
  reference: z.string().trim().min(3).max(120),
});

export type CompanyRegistrationInput = z.infer<typeof companyRegistrationSchema>;
export type FleetVehicleInput = z.infer<typeof fleetVehicleInputSchema>;
export type FleetDriverInput = z.infer<typeof fleetDriverInputSchema>;
export type ManualTopupInput = z.infer<typeof manualTopupSchema>;
