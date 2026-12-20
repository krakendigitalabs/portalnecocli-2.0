export type MerchantVisibilityPlanId = "basic" | "featured" | "premium";

export interface MerchantPlanDefinition {
  id: MerchantVisibilityPlanId;
  name: string;
  tagline: string;
  priceMonthlyCOP: number;
  priorityWeight: number;
  supportsEscrow: boolean;
  hasVerifiedBadge: boolean;
  badgeLabel?: string;
  features: readonly string[];
}

export interface MerchantAccount {
  id: string;
  businessId: string;
  name: string;
  plan: MerchantVisibilityPlanId;
  verifiedBadge: boolean;
  escrowEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}
