export const NFC_FORMATS = ["card", "keychain"] as const;
export type NfcFormat = (typeof NFC_FORMATS)[number];

export const NFC_MODES = ["redirect", "hub"] as const;
export type NfcMode = (typeof NFC_MODES)[number];

export const NFC_HUB_ACTION_IDS = [
  "dia_sol_islas",
  "motocarro",
  "cuatrimoto",
  "alojamiento",
  "alejandro_guia",
] as const;
export type NfcHubActionId = (typeof NFC_HUB_ACTION_IDS)[number];

export const NFC_PRESETS = [...NFC_HUB_ACTION_IDS, "hub_completo", "custom"] as const;
export type NfcPreset = (typeof NFC_PRESETS)[number];

export type NfcTag = {
  code: string;
  label: string;
  format: NfcFormat;
  ownerName: string;
  mode: NfcMode;
  preset: NfcPreset;
  targetUrl: string;
  hubActions: NfcHubActionId[];
  active: boolean;
  scans: number;
  lastScannedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
