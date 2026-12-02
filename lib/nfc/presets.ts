import { SALES_WHATSAPP_PHONE } from "@/lib/constants/contact";
import { createWhatsAppHref } from "@/lib/utils/business-links";
import { NFC_HUB_ACTION_IDS, type NfcHubActionId, type NfcPreset } from "@/types/nfc";

export const NFC_BASE_URL = "https://tours.portalnecocli.com";

export type NfcHubActionConfig = {
  id: NfcHubActionId;
  label: string;
  subtitle: string;
  href: string;
};

export function buildNfcPermanentUrl(code: string): string {
  return `${NFC_BASE_URL}/go/${code}`;
}

export function buildAlejandroWhatsAppHref(code?: string): string {
  const source = code ? ` (código ${code.toUpperCase()})` : "";

  return createWhatsAppHref(
    SALES_WHATSAPP_PHONE,
    `¡Hola Alejandro! Llego desde la tarjeta/llavero NFC de Portal Necoclí${source} y quiero ayuda de un guía local.`,
  );
}

export function getNfcHubActionConfig(code?: string): Record<NfcHubActionId, NfcHubActionConfig> {
  return {
    dia_sol_islas: {
      id: "dia_sol_islas",
      label: "Día de Sol Islas",
      subtitle: "Tiquetes marítimos y paseos a las islas",
      href: "/reservas-maritimas",
    },
    motocarro: {
      id: "motocarro",
      label: "Pedir Motocarro",
      subtitle: "Transporte local seguro y rápido",
      href: "/turismo-local",
    },
    cuatrimoto: {
      id: "cuatrimoto",
      label: "Pedir Cuatrimoto",
      subtitle: "Rutas de aventura con póliza incluida",
      href: "/tours/cuatrimoto",
    },
    alojamiento: {
      id: "alojamiento",
      label: "Pedir Alojamiento",
      subtitle: "Hoteles y hospedajes verificados",
      href: "/turistas",
    },
    alejandro_guia: {
      id: "alejandro_guia",
      label: "Hablar con Alejandro — Guía Local",
      subtitle: "Respuesta directa por WhatsApp",
      href: buildAlejandroWhatsAppHref(code),
    },
  };
}

export const NFC_PRESET_LABELS: Record<NfcPreset, string> = {
  dia_sol_islas: "Día de Sol Islas",
  motocarro: "Pedir Motocarro",
  cuatrimoto: "Pedir Cuatrimoto",
  alojamiento: "Pedir Alojamiento",
  alejandro_guia: "Hablar con Alejandro (WhatsApp)",
  hub_completo: "Menú rápido completo (/tap)",
  custom: "URL personalizada",
};

export const NFC_DEFAULT_HUB_ACTIONS: NfcHubActionId[] = [...NFC_HUB_ACTION_IDS];
