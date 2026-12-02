import { createServiceClient, getReceivingAccount, jsonResponse, requireUser, resolvePlan } from "../_shared/payment-core.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const user = await requireUser(req);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const provider = body?.provider === "telebirr" ? "telebirr" : body?.provider === "cbe" ? "cbe" : null;
  const billingCycle = body?.billingCycle === "yearly" ? "yearly" : "monthly";
  const planInput = typeof body?.planId === "string" ? body.planId : typeof body?.planName === "string" ? body.planName : "";
  if (!provider) return jsonResponse({ error: "Invalid provider" }, 400);

  const resolved = resolvePlan(planInput, billingCycle);
  if (!resolved) return jsonResponse({ error: "Unknown subscription plan" }, 400);

  const reference = `MRB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  const db = createServiceClient();
  const { data: intent, error } = await db
    .from("payment_intents")
    .insert({
      reference,
      user_id: user.id,
      plan_id: resolved.planId,
      plan_name: resolved.planName,
      billing_cycle: billingCycle,
      provider,
      expected_amount: resolved.expectedAmount,
      currency: "ETB",
      status: "PENDING",
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (error) return jsonResponse({ error: error.message }, 500);
  await db.from("payment_audit_logs").insert({
    payment_intent_id: intent.id,
    actor_user_id: user.id,
    actor_role: "user",
    action: "intent_created",
    detail: { provider, plan_id: resolved.planId, expected_amount: resolved.expectedAmount },
  });

  return jsonResponse({ intent, receivingAccount: getReceivingAccount(provider) }, 201);
});
