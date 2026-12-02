import { z } from "zod";
import {
  LEGACY_VEHICLE_TYPES,
  PORTAL_COMMISSION_RATE,
  VEHICLE_CATEGORY_IDS,
} from "@/types/mobility";

const httpsUrl = z
  .string()
  .trim()
  .url()
  .max(2048)
  .refine((value) => value.startsWith("https://"), "La URL debe usar https");

const isoDate = z.string().datetime({ offset: true });
const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/\D/g, ""))
  .pipe(z.string().min(7).max(15));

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
  status: z.enum(["pending_approval", "active", "suspended", "rejected"]),
  documents: z.object({
    rut_url: httpsUrl,
    chamber_of_commerce_url: httpsUrl,
    rep_id_url: httpsUrl,
    policy_url: httpsUrl.optional(),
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
    photo_url: httpsUrl,
    documents: z.object({
      property_card_url: httpsUrl.optional(),
      soat_url: httpsUrl.optional(),
      soat_expires_at: isoDate.optional(),
      tech_inspection_url: httpsUrl.optional(),
    }),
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
