import { z } from "zod";
import { NFC_FORMATS, NFC_HUB_ACTION_IDS, NFC_MODES, NFC_PRESETS } from "@/types/nfc";

export const NFC_CODE_REGEX = /^[a-z0-9_-]{3,24}$/;

export function isSafeNfcTargetUrl(value: string): boolean {
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.includes("\\");
  }

  try {
    const url = new URL(value);

    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

export const nfcCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(NFC_CODE_REGEX, "Código inválido: usa 3-24 caracteres a-z, 0-9, _ o -.");

export const nfcTargetUrlSchema = z
  .string()
  .trim()
  .max(2048, "URL demasiado larga.")
  .refine(isSafeNfcTargetUrl, "Usa una ruta interna (/...) o una URL https:// segura.");

const nfcTagFieldsSchema = z.object({
  label: z.string().trim().min(2, "Ingresa un nombre.").max(80),
  format: z.enum(NFC_FORMATS),
  ownerName: z.string().trim().min(2, "Ingresa el dueño o ubicación.").max(80),
  mode: z.enum(NFC_MODES),
  preset: z.enum(NFC_PRESETS),
  targetUrl: nfcTargetUrlSchema,
  hubActions: z.array(z.enum(NFC_HUB_ACTION_IDS)).max(NFC_HUB_ACTION_IDS.length).default([]),
  active: z.boolean().default(true),
});

export const createNfcTagSchema = nfcTagFieldsSchema.extend({ code: nfcCodeSchema });
export const updateNfcTagSchema = nfcTagFieldsSchema.extend({ code: nfcCodeSchema });

export type CreateNfcTagInput = z.input<typeof createNfcTagSchema>;
export type UpdateNfcTagInput = z.input<typeof updateNfcTagSchema>;
