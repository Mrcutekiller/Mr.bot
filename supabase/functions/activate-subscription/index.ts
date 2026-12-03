import { createServiceClient, jsonResponse, requireUser, resolvePlan } from "../_shared/payment-core.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const user = await requireUser(req);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const intentId = typeof body?.intentId === "string" ? body.intentId.trim() : "";
  if (!intentId) return jsonResponse({ error: "intentId is required" }, 400);

  const db = createServiceClient();
  const { data: intent } = await db
    .from("payment_intents")
    .select("*")
    .eq("id", intentId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!intent) return jsonResponse({ error: "Payment intent not found" }, 404);
  if (intent.status !== "VERIFIED") return jsonResponse({ error: `Cannot activate payment in status ${intent.status}` }, 409);

  const { data: latest } = await db
    .from("payment_verifications")
    .select("transaction_id")
    .eq("payment_intent_id", intent.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const plan = resolvePlan(intent.plan_id, intent.billing_cycle);
  const { data, error } = await db.rpc("activate_verified_payment", {
    p_payment_intent_id: intent.id,
    p_transaction_id: latest?.transaction_id ?? intent.reference,
    p_duration_days: plan?.durationDays ?? 30,
    p_actor_role: "system",
    p_actor_user_id: user.id,
  });

  if (error) return jsonResponse({ error: error.message }, 409);
  return jsonResponse({ result: data?.[0] ?? null });
});
