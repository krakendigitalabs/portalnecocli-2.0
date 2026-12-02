import { z } from "zod";
import { VEHICLE_TYPES } from "@/types/driver";

const coordsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const phoneSchema = z
  .string()
  .trim()
  .max(30)
  .transform((value) => value.replace(/\D/g, ""))
  .pipe(z.string().min(7, "Teléfono inválido").max(15, "Teléfono inválido"));

export const createRideInputSchema = z.object({
  origin: z.string().trim().min(2).max(200),
  destination: z.string().trim().min(2).max(200),
  vehicleType: z.enum(VEHICLE_TYPES),
  clientName: z.string().trim().min(2).max(120),
  clientPhone: phoneSchema,
  passengerCount: z.number().int().min(1).max(10),
  notes: z.string().trim().max(500).optional(),
  source: z.enum(["chatbot", "web_form"]),
  originCoords: coordsSchema.optional(),
  destinationCoords: coordsSchema.optional(),
});

export type CreateRideInput = z.infer<typeof createRideInputSchema>;
export type CreateRideRequest = z.input<typeof createRideInputSchema>;

export const rideIdSchema = z.string().trim().min(1).max(128);

export const updateRideFareInputSchema = z.object({
  rideId: rideIdSchema,
  newBasePrice: z.number().int().finite(),
});

export const cancelRideInputSchema = z.object({
  rideId: rideIdSchema,
  reason: z.string().trim().min(1, "Indica un motivo").max(300),
});
