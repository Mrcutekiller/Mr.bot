import { createServiceClient, jsonResponse, requireUser } from "../_shared/payment-core.ts";

const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "application/pdf"]);
const MAX_BYTES = 8 * 1024 * 1024;

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const user = await requireUser(req);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const intentId = typeof body?.intentId === "string" ? body.intentId.trim() : "";
  const fileBase64 = typeof body?.fileBase64 === "string" ? body.fileBase64 : "";
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "";
  if (!intentId || !fileBase64 || !ALLOWED_MIME.has(mimeType)) {
    return jsonResponse({ error: "Valid intentId, fileBase64, and supported mimeType (JPG/PNG/PDF) are required." }, 400);
  }

  const raw = fileBase64.replace(/^data:[^;]+;base64,/, "");
  const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  if (bytes.byteLength <= 0 || bytes.byteLength > MAX_BYTES) {
    return jsonResponse({ error: "File size exceeds 8 MB limit." }, 400);
  }

  const db = createServiceClient();
  const { data: intent } = await db
    .from("payment_intents")
    .select("*")
    .eq("id", intentId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!intent) return jsonResponse({ error: "Payment intent not found" }, 404);

  const ext = mimeType === "application/pdf" ? "pdf" : mimeType === "image/png" ? "png" : "jpg";
  const path = `${user.id}/${intent.id}.${ext}`;
  const { error: uploadErr } = await db.storage
    .from("payment-receipts")
    .upload(path, bytes, { contentType: mimeType, upsert: true });
  if (uploadErr) return jsonResponse({ error: uploadErr.message }, 500);

  await db
    .from("payment_intents")
    .update({ status: "PROCESSING", updated_at: new Date().toISOString() })
    .eq("id", intent.id);

  await db.from("payment_audit_logs").insert({
    payment_intent_id: intent.id,
    actor_user_id: user.id,
    actor_role: "user",
    action: "receipt_uploaded",
    detail: { path, mimeType, bytes: bytes.byteLength },
  });

  return jsonResponse({ screenshotPath: path, status: "PROCESSING" });
});
