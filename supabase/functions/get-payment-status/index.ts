import { createServiceClient, jsonResponse, requireUser } from "../_shared/payment-core.ts";

Deno.serve(async (req) => {
  if (req.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  const user = await requireUser(req);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  const url = new URL(req.url);
  const intentId = url.searchParams.get("intentId")?.trim() ?? "";
  if (!intentId) return jsonResponse({ error: "intentId is required" }, 400);

  const db = createServiceClient();
  const { data: intent } = await db
    .from("payment_intents")
    .select("*")
    .eq("id", intentId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!intent) return jsonResponse({ error: "Payment intent not found" }, 404);

  const { data: verification } = await db
    .from("payment_verifications")
    .select("*")
    .eq("payment_intent_id", intent.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return jsonResponse({ intent, verification });
});
