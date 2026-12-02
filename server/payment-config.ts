/**
 * Centralized receiving account & subscription plan configuration for CBE & Telebirr payments.
 * Never trust frontend-submitted prices or account numbers — all server routes read from here.
 */

export type PaymentProvider = "cbe" | "telebirr";
export type BillingCycle = "monthly" | "yearly";

export interface ReceivingAccountConfig {
  provider: PaymentProvider;
  label: string;
  bankOrProviderName: string;
  accountNumber: string;
  accountHolder: string;
  acceptedBeneficiaryAliases: readonly string[];
}

export interface SubscriptionPlanCatalogEntry {
  id: string;
  name: string;
  currency: "ETB";
  monthlyAmount: number;
  yearlyAmount: number;
  monthlyDurationDays: number;
  yearlyDurationDays: number;
}

export const PAYMENT_INTENT_TTL_MS = 30 * 60 * 1000;
export const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
export const ALLOWED_RECEIPT_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "application/pdf",
]);

export function getReceivingAccounts(env: NodeJS.ProcessEnv = process.env): Record<PaymentProvider, ReceivingAccountConfig> {
  const holder = (env.MRBOT_PAYMENT_ACCOUNT_HOLDER ?? "Biruk").trim() || "Biruk";
  const cbeNumber = (env.MRBOT_CBE_ACCOUNT_NUMBER ?? "1000724852177").trim() || "1000724852177";
  const telebirrNumber = (env.MRBOT_TELEBIRR_ACCOUNT_NUMBER ?? "0991721895").trim() || "0991721895";
  const aliases = (env.MRBOT_PAYMENT_HOLDER_ALIASES ?? `${holder},Biruk Fikru`)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    cbe: {
      provider: "cbe",
      label: "CBE",
      bankOrProviderName: "Commercial Bank of Ethiopia",
      accountNumber: cbeNumber,
      accountHolder: holder,
      acceptedBeneficiaryAliases: aliases,
    },
    telebirr: {
      provider: "telebirr",
      label: "Telebirr",
      bankOrProviderName: "Telebirr",
      accountNumber: telebirrNumber,
      accountHolder: holder,
      acceptedBeneficiaryAliases: aliases,
    },
  };
}

export const SUBSCRIPTION_PLANS: readonly SubscriptionPlanCatalogEntry[] = [
  {
    id: "pro_autopilot",
    name: "Pro Autopilot",
    currency: "ETB",
    monthlyAmount: 5500,
    yearlyAmount: 52800,
    monthlyDurationDays: 30,
    yearlyDurationDays: 365,
  },
  {
    id: "business_team",
    name: "Business Team",
    currency: "ETB",
    monthlyAmount: 16500,
    yearlyAmount: 158400,
    monthlyDurationDays: 30,
    yearlyDurationDays: 365,
  },
];

export function resolveSubscriptionPlan(
  planIdOrName: string,
  billingCycle: BillingCycle,
): { plan: SubscriptionPlanCatalogEntry; expectedAmount: number; durationDays: number } | null {
  const needle = planIdOrName.trim().toLowerCase();
  const plan = SUBSCRIPTION_PLANS.find(
    (entry) => entry.id.toLowerCase() === needle || entry.name.toLowerCase() === needle,
  );
  if (!plan) return null;
  return {
    plan,
    expectedAmount: billingCycle === "yearly" ? plan.yearlyAmount : plan.monthlyAmount,
    durationDays: billingCycle === "yearly" ? plan.yearlyDurationDays : plan.monthlyDurationDays,
  };
}

export const TRUSTED_CBE_HOSTS = [
  "cbe.com.et",
  "mbreciept.cbe.com.et",
  "mbreceipt.cbe.com.et",
  "apps.cbe.com.et",
] as const;

export const TRUSTED_TELEBIRR_HOSTS = [
  "transactioninfo.ethiotelecom.et",
] as const;
