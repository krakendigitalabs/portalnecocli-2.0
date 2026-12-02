"use server";

import { revalidatePath } from "next/cache";
import { authorizeServerAccess } from "@/lib/auth/server";
import { hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { createNfcTag, updateNfcTag } from "@/lib/nfc/repository";
import { applyNfcPreset } from "@/lib/nfc/resolve";
import { createNfcTagSchema, updateNfcTagSchema } from "@/lib/validations/nfc.schema";

export type NfcActionResult = { success: true } | { success: false; error: string };

async function saveNfcTag(input: unknown, intent: "create" | "update"): Promise<NfcActionResult> {
  const authorization = await authorizeServerAccess({ roles: ["super_admin", "admin"] });

  if (!authorization.ok) {
    return { success: false, error: "No autorizado." };
  }

  if (!hasFirebaseAdminConfig()) {
    return { success: false, error: "Firebase Admin no está configurado." };
  }

  const parsed = (intent === "create" ? createNfcTagSchema : updateNfcTagSchema).safeParse(input);

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const { code, ...fields } = parsed.data;
  const resolved = applyNfcPreset(fields);

  try {
    const payload = { ...fields, ...resolved };

    if (intent === "create") {
      await createNfcTag(code, payload);
    } else {
      await updateNfcTag(code, payload);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (/already exists|ALREADY_EXISTS/i.test(message)) {
      return { success: false, error: `El código "${code}" ya existe.` };
    }

    if (/NOT_FOUND|No document/i.test(message)) {
      return { success: false, error: `El código "${code}" no existe.` };
    }

    return { success: false, error: "No se pudo guardar el tag. Intenta de nuevo." };
  }

  revalidatePath("/admin/nfc");

  return { success: true };
}

export async function createNfcTagAction(input: unknown): Promise<NfcActionResult> {
  return saveNfcTag(input, "create");
}

export async function updateNfcTagAction(input: unknown): Promise<NfcActionResult> {
  return saveNfcTag(input, "update");
}
