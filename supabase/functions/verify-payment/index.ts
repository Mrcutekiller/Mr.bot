import {
  createServiceClient,
  getReceivingAccount,
  isTrustedHost,
  jsonResponse,
  requireUser,
  resolvePlan,
} from "../_shared/payment-core.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const user = await requireUser(req);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const intentId = typeof body?.intentId === "string" ? body.intentId.trim() : "";
  const qrUrl = typeof body?.qrUrl === "string" ? body.qrUrl.trim() : "";
  const transactionId = typeof body?.transactionId === "string" ? body.transactionId.trim() : "";
  const screenshotPath = typeof body?.screenshotPath === "string" ? body.screenshotPath.trim() : "";
  if (!intentId) return jsonResponse({ error: "intentId is required" }, 400);

  const db = createServiceClient();
  const { data: intent } = await db
    .from("payment_intents")
    .select("*")
    .eq("id", intentId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!intent) return jsonResponse({ error: "Payment intent not found" }, 404);
  if (Date.now() > Date.parse(intent.expires_at)) {
    return jsonResponse({ status: "REJECTED", message: "Payment intent has expired." }, 200);
  }
  if (qrUrl && !isTrustedHost(qrUrl, intent.provider)) {
    return jsonResponse({ status: "REJECTED", message: "Untrusted provider receipt URL." }, 200);
  }

  let status: "VERIFIED" | "REJECTED" | "INCONCLUSIVE" = "INCONCLUSIVE";
  let message = "We received your receipt, but some information could not be confirmed. Your payment is awaiting further verification.";
  let parsedAmount: number | null = null;
  let receiverName = "";
  let senderName = "";
  let txnDate = "";
  let resolvedTxn = transactionId;

  if (intent.provider === "telebirr" && (qrUrl || transactionId)) {
    const url = qrUrl || `https://transactioninfo.ethiotelecom.et/receipt/${encodeURIComponent(transactionId)}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) {
        const html = await res.text();
        senderName = html.match(/Payer\s*Name[^<]*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*([^<]+)/i)?.[1]?.trim() ?? "";
        receiverName = html.match(/Credited\s*Party\s*name[^<]*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*([^<]+)/i)?.[1]?.trim() ?? "";
        const rawAmt = html.match(/(?:Settled\s*Amount|Total\s*Paid\s*Amount|Amount)[^<]*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*(?:ETB|Birr)?\s*([0-9][0-9,]*\.?\d*)/i)?.[1]?.replaceAll(",", "");
        parsedAmount = rawAmt ? Number(rawAmt) : null;
        txnDate = html.match(/(?:Payment\s*Date|Transaction\s*(?:Date|Time))[^<]*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*([^<]{4,40})/i)?.[1]?.trim() ?? "";
        const account = getReceivingAccount("telebirr");
        const holderOk = account.aliases.some((a) => receiverName.toLowerCase().includes(a));
        const amountOk = parsedAmount !== null && Math.abs(parsedAmount - Number(intent.expected_amount)) <= 0.01;
        if (resolvedTxn && amountOk && holderOk && txnDate) {
          status = "VERIFIED";
          message = "Payment successfully verified. Your subscription is now active.";
        } else if (parsedAmount !== null && !amountOk || (receiverName && !holderOk)) {
          status = "REJECTED";
          message = "Payment verification failed. Please check your receipt and payment details.";
        }
      }
    } catch {
      status = "INCONCLUSIVE";
    }
  } else if (intent.provider === "cbe" && qrUrl) {
    // CBE's new receipt page is a client-side Nuxt SPA; call configured browser worker if present.
    const workerUrl = Deno.env.get("MRBOT_CBE_BROWSER_RENDER_URL") ?? "";
    if (workerUrl) {
      const workerRes = await fetch(workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: qrUrl }),
        signal: AbortSignal.timeout(25_000),
      }).catch(() => null);
      if (workerRes?.ok) {
        const { text = "" } = await workerRes.json().catch(() => ({}));
        resolvedTxn = text.match(/transaction\s*ID[:\s]*([A-Z0-9]{6,})/i)?.[1] ?? resolvedTxn;
        const rawAmt = text.match(/ETB\s+([0-9][0-9,]*\.?\d*)\s+has\s+been\s+debited/i)?.[1]?.replaceAll(",", "");
        parsedAmount = rawAmt ? Number(rawAmt) : null;
        senderName = text.match(/debited\s+from\s+(.+?)\s+ETB-\d+/i)?.[1]?.trim() ?? "";
        receiverName = text.match(/\bfor\s+(.+?)\s+ETB-\d+/i)?.[1]?.trim() ?? "";
        txnDate = text.match(/\bon\s+(.+?)\s+with\s+transaction/i)?.[1]?.trim() ?? "";
        const account = getReceivingAccount("cbe");
        const holderOk = account.aliases.some((a) => receiverName.toLowerCase().includes(a));
        const amountOk = parsedAmount !== null && Math.abs(parsedAmount - Number(intent.expected_amount)) <= 0.01;
        if (resolvedTxn && amountOk && holderOk && txnDate) {
          status = "VERIFIED";
          message = "Payment successfully verified. Your subscription is now active.";
        } else if ((parsedAmount !== null && !amountOk) || (receiverName && !holderOk)) {
          status = "REJECTED";
          message = "Payment verification failed. Please check your receipt and payment details.";
        }
      }
    }
  }

  const normTxn = resolvedTxn.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (status === "VERIFIED" && normTxn) {
    const { data: existingUsed } = await db
      .from("used_payment_transactions")
      .select("id")
      .eq("provider", intent.provider)
      .eq("normalized_transaction_id", normTxn)
      .maybeSingle();
    if (existingUsed) {
      status = "REJECTED";
      message = "This transaction ID has already been used.";
    }
  }

  await db.from("payment_verifications").insert({
    payment_intent_id: intent.id,
    screenshot_path: screenshotPath || `${user.id}/${intent.id}`,
    file_mime_type: "image/png",
    file_size_bytes: 1,
    detected_provider: intent.provider,
    qr_url: qrUrl || null,
    transaction_id: resolvedTxn || null,
    sender_name: senderName || null,
    receiver_name: receiverName || null,
    detected_amount: parsedAmount,
    transaction_date: txnDate || null,
    verification_status: status,
    verification_message: message,
  });

  await db.from("payment_intents").update({ status, updated_at: new Date().toISOString() }).eq("id", intent.id);

  if (status === "VERIFIED" && normTxn) {
    const plan = resolvePlan(intent.plan_id, intent.billing_cycle);
    await db.rpc("activate_verified_payment", {
      p_payment_intent_id: intent.id,
      p_transaction_id: resolvedTxn,
      p_duration_days: plan?.durationDays ?? 30,
      p_actor_role: "system",
      p_actor_user_id: user.id,
    });
  }

  return jsonResponse({ status, message, transactionId: resolvedTxn, detectedAmount: parsedAmount, receiverName });
});
