import { getNfcHubActionConfig } from "@/lib/nfc/presets";
import type { NfcHubActionId, NfcMode, NfcPreset, NfcTag } from "@/types/nfc";
import { NFC_HUB_ACTION_IDS } from "@/types/nfc";

type ResolvableTag = Pick<NfcTag, "code" | "format" | "mode" | "targetUrl" | "active">;

export function resolveNfcDestination(tag: ResolvableTag | null, origin: string): string {
  const tapUrl = new URL("/tap", origin);

  if (!tag?.active) {
    return tapUrl.toString();
  }

  if (tag.mode === "hub") {
    tapUrl.searchParams.set("tag", tag.code);

    return tapUrl.toString();
  }

  if (tag.targetUrl.startsWith("/")) {
    const internalUrl = new URL(tag.targetUrl, origin);

    if (internalUrl.origin !== new URL(origin).origin) {
      return tapUrl.toString();
    }

    internalUrl.searchParams.set("utm_source", "nfc_qr");
    internalUrl.searchParams.set("utm_medium", tag.format);
    internalUrl.searchParams.set("utm_campaign", tag.code);

    return internalUrl.toString();
  }

  return tag.targetUrl;
}

type PresetInput = { preset: NfcPreset; mode: NfcMode; targetUrl: string };

/** Deriva mode y targetUrl coherentes con el preset elegido en el admin. */
export function applyNfcPreset(input: PresetInput): { mode: NfcMode; targetUrl: string } {
  if (input.preset === "custom") {
    return { mode: "redirect", targetUrl: input.targetUrl };
  }

  if (input.preset === "hub_completo") {
    return { mode: "hub", targetUrl: "/tap" };
  }

  return {
    mode: "redirect",
    targetUrl: getNfcHubActionConfig()[input.preset].href,
  };
}

export function filterHubActions(hubActions: readonly NfcHubActionId[] | undefined) {
  const allowed = hubActions?.length ? hubActions : NFC_HUB_ACTION_IDS;

  return NFC_HUB_ACTION_IDS.filter((id) => allowed.includes(id));
}
