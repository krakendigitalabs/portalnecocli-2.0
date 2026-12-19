import type { MerchantPlanDefinition, MerchantVisibilityPlanId } from "@/types/merchant";

export const MERCHANT_PLANS: Record<MerchantVisibilityPlanId, MerchantPlanDefinition> = {
  basic: {
    id: "basic",
    name: "Básico",
    tagline: "Presencia inicial gratuita en el directorio de Necoclí",
    priceMonthlyCOP: 0,
    priorityWeight: 1,
    supportsEscrow: false,
    hasVerifiedBadge: false,
    features: [
      "Ficha pública en el directorio",
      "Enlace directo a WhatsApp (Caso B)",
      "Acceso al panel básico de comercio",
    ],
  },
  featured: {
    id: "featured",
    name: "Destacado",
    tagline: "Mayor visibilidad y prioridad en resultados de búsqueda",
    priceMonthlyCOP: 89000,
    priorityWeight: 2,
    supportsEscrow: false,
    hasVerifiedBadge: false,
    badgeLabel: "Destacado",
    features: [
      "Prioridad en ordenamiento de búsquedas y categorías",
      "Ubicación preferente en fichas recomendadas",
      "Estadísticas de clics y contactos",
    ],
  },
  premium: {
    id: "premium",
    name: "Premium",
    tagline: "Máxima conversión con Ticket Escrow oficial y sello verificado",
    priceMonthlyCOP: 179000,
    priorityWeight: 3,
    supportsEscrow: true,
    hasVerifiedBadge: true,
    badgeLabel: "Aliado Verificado",
    features: [
      "Prioridad máxima en ordenamiento de búsquedas",
      "Recaudo protegido con Ticket Escrow (Nequi / Efectivo / Wompi)",
      "Badge oficial de Comercio Verificado Portal Necoclí",
      "Panel financiero con saldos retenidos y liberados",
    ],
  },
} as const;

export const MERCHANT_PLAN_LIST: readonly MerchantPlanDefinition[] = [
  MERCHANT_PLANS.basic,
  MERCHANT_PLANS.featured,
  MERCHANT_PLANS.premium,
];

export function getMerchantPlan(
  planId: MerchantVisibilityPlanId = "basic",
): MerchantPlanDefinition {
  return MERCHANT_PLANS[planId] ?? MERCHANT_PLANS.basic;
}

export function sortByVisibilityPlan<T extends { plan?: MerchantVisibilityPlanId }>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => {
    const weightA = getMerchantPlan(a.plan).priorityWeight;
    const weightB = getMerchantPlan(b.plan).priorityWeight;
    return weightB - weightA;
  });
}
