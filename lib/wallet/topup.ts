/** Límites de la recarga libre ("Otro valor") por Wompi, en COP. */
export const TOPUP_MIN_COP = 10_000;
export const TOPUP_MAX_COP = 2_000_000;

export type TopupTarget = { kind: "driver" | "company"; id: string };

export function isValidTopupAmount(amountCop: number): boolean {
  return Number.isInteger(amountCop) && amountCop >= TOPUP_MIN_COP && amountCop <= TOPUP_MAX_COP;
}

/** `TOPUP_{uid}_{ts}` para conductores independientes, `TOPUP_COMPANY_{companyId}_{ts}` para flotas. */
export function buildTopupReference(target: TopupTarget, timestamp: number): string {
  return target.kind === "company"
    ? `TOPUP_COMPANY_${target.id}_${timestamp}`
    : `TOPUP_${target.id}_${timestamp}`;
}

/** Devuelve el destino de una referencia de recarga o null si no es una referencia TOPUP válida. */
export function parseTopupReference(reference: string): TopupTarget | null {
  if (reference.startsWith("TOPUP_COMPANY_")) {
    const id = reference.split("_")[2];
    return id ? { kind: "company", id } : null;
  }
  if (reference.startsWith("TOPUP_")) {
    const id = reference.split("_")[1];
    return id ? { kind: "driver", id } : null;
  }
  return null;
}
