// Shared Deno-compatible payment verification helpers for Supabase Edge Functions.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export type PaymentProvider = "cbe" | "telebirr";
export type BillingCycle = "monthly" | "yearly";

export const PLAN_CATALOG = {
  pro_autopilot: { name: "Pro Autopilot", monthlyAmount: 5500, yearlyAmount: 52800, monthlyDays: 30, yearlyDays: 365 },
  business_team: { name: "Business Team", monthlyAmount: 16500, yearlyAmount: 158400, monthlyDays: 30, yearlyDays: 365 },
} as const;

export function getReceivingAccount(provider: PaymentProvider) {
  const holder = Deno.env.get("MRBOT_PAYMENT_ACCOUNT_HOLDER") ?? "Biruk";
  const aliases = (Deno.env.get("MRBOT_PAYMENT_HOLDER_ALIASES") ?? `${holder},Biruk Fikru`)
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (provider === "cbe") {
    return {
      provider,
      accountNumber: Deno.env.get("MRBOT_CBE_ACCOUNT_NUMBER") ?? "1000724852177",
      accountHolder: holder,
      aliases,
    };
  }
  return {
    provider,
    accountNumber: Deno.env.get("MRBOT_TELEBIRR_ACCOUNT_NUMBER") ?? "0991721895",
    accountHolder: holder,
    aliases,
  };
}

export function resolvePlan(planIdOrName: string, billingCycle: BillingCycle) {
  const needle = planIdOrName.trim().toLowerCase();
  const entry = Object.entries(PLAN_CATALOG).find(
    ([id, p]) => id === needle || p.name.toLowerCase() === needle,
  );
  if (!entry) return null;
  const [planId, plan] = entry;
  return {
    planId,
    planName: plan.name,
    expectedAmount: billingCycle === "yearly" ? plan.yearlyAmount : plan.monthlyAmount,
    durationDays: billingCycle === "yearly" ? plan.yearlyDays : plan.monthlyDays,
  };
}

export function createServiceClient() {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

export async function requireUser(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

export function isTrustedHost(rawUrl: string, provider: PaymentProvider): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    const allowed = provider === "cbe"
      ? ["cbe.com.et", "mbreciept.cbe.com.et", "mbreceipt.cbe.com.et", "apps.cbe.com.et"]
      : ["transactioninfo.ethiotelecom.et"];
    return allowed.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

export function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
