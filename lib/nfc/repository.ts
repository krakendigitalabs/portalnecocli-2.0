import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminFirestore, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { NFC_CODE_REGEX } from "@/lib/validations/nfc.schema";
import { NFC_FORMATS, NFC_HUB_ACTION_IDS, NFC_MODES, NFC_PRESETS, type NfcTag } from "@/types/nfc";

const COLLECTION = "nfc_tags";

function toIso(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }

  if (value && typeof (value as { toDate?: unknown }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }

  return null;
}

function mapNfcTag(code: string, data: Record<string, unknown>): NfcTag | null {
  const format = NFC_FORMATS.find((item) => item === data.format);
  const mode = NFC_MODES.find((item) => item === data.mode);
  const preset = NFC_PRESETS.find((item) => item === data.preset);

  if (!format || !mode || !preset) {
    return null;
  }

  const hubActions = Array.isArray(data.hubActions)
    ? NFC_HUB_ACTION_IDS.filter((id) => (data.hubActions as unknown[]).includes(id))
    : [];

  return {
    code,
    label: typeof data.label === "string" ? data.label : code,
    format,
    ownerName: typeof data.ownerName === "string" ? data.ownerName : "",
    mode,
    preset,
    targetUrl: typeof data.targetUrl === "string" ? data.targetUrl : "/tap",
    hubActions,
    active: data.active !== false,
    scans: typeof data.scans === "number" ? data.scans : 0,
    lastScannedAt: toIso(data.lastScannedAt),
    createdAt: toIso(data.createdAt) ?? new Date(0).toISOString(),
    updatedAt: toIso(data.updatedAt) ?? new Date(0).toISOString(),
  };
}

export async function getNfcTag(code: string): Promise<NfcTag | null> {
  if (!NFC_CODE_REGEX.test(code) || !hasFirebaseAdminConfig()) {
    return null;
  }

  const snapshot = await getFirebaseAdminFirestore().collection(COLLECTION).doc(code).get();
  const data = snapshot.data();

  return snapshot.exists && data ? mapNfcTag(snapshot.id, data) : null;
}

export async function listNfcTags(): Promise<NfcTag[]> {
  if (!hasFirebaseAdminConfig()) {
    return [];
  }

  const snapshot = await getFirebaseAdminFirestore()
    .collection(COLLECTION)
    .orderBy("createdAt", "desc")
    .limit(500)
    .get();

  return snapshot.docs.flatMap((doc) => {
    const tag = mapNfcTag(doc.id, doc.data());

    return tag ? [tag] : [];
  });
}

type NfcWritableFields = Omit<
  NfcTag,
  "code" | "scans" | "lastScannedAt" | "createdAt" | "updatedAt"
>;

/** Falla con ALREADY_EXISTS si el código ya existe (códigos inmutables y únicos). */
export async function createNfcTag(code: string, fields: NfcWritableFields): Promise<void> {
  const now = new Date().toISOString();

  await getFirebaseAdminFirestore()
    .collection(COLLECTION)
    .doc(code)
    .create({ code, ...fields, scans: 0, lastScannedAt: null, createdAt: now, updatedAt: now });
}

export async function updateNfcTag(code: string, fields: NfcWritableFields): Promise<void> {
  await getFirebaseAdminFirestore()
    .collection(COLLECTION)
    .doc(code)
    .update({ ...fields, updatedAt: new Date().toISOString() });
}

export async function recordNfcScan(code: string): Promise<void> {
  await getFirebaseAdminFirestore()
    .collection(COLLECTION)
    .doc(code)
    .update({ scans: FieldValue.increment(1), lastScannedAt: new Date().toISOString() });
}
