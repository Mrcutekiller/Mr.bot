// Payment workflow routes for CBE & Telebirr: config, intent creation, private receipt upload,
// independent verification, atomic subscription activation, status polling, and admin review.
import type { IncomingMessage, ServerResponse } from "node:http";

import type { AccountStore } from "../accounts.ts";
import { verifyCbeBirrPayment } from "../cbe-verify.ts";
import { json, readBody } from "../harness/http.ts";
import { appendPayment } from "../payments.ts";
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  MAX_RECEIPT_BYTES,
  SUBSCRIPTION_PLANS,
  getReceivingAccounts,
  type BillingCycle,
  type PaymentProvider,
} from "../payment-config.ts";
import { PaymentVerificationStore } from "../payment-store.ts";
import {
  STATUS_MESSAGES,
  verifyPaymentReceipt,
  type ExtractedScreenshotData,
} from "../payment-verification.ts";
import { resolveRequestAuth, type ResolveOptions } from "../request-auth.ts";

export interface CbePaymentDeps {
  sessions: ResolveOptions["sessions"];
  cookieName: string;
  loopbackTrust: ResolveOptions["loopbackTrust"];
  trustLocalBrowser: ResolveOptions["trustLocalBrowser"];
  loopbackMutationToken(): string | undefined;
  companionMutationToken(): string | undefined;
  cliOwnerToken(): string | undefined;
  sharedComputers(): boolean;
  ownerEmail(): string | undefined;
  geminiKey(): string | undefined;
  dataDir: string;
  accounts: Pick<AccountStore, "upgradePlan">;
}

function resolveAuthContext(deps: CbePaymentDeps, req: IncomingMessage, url: URL) {
  const gate = resolveRequestAuth(req, {
    sessions: deps.sessions,
    cookieName: deps.cookieName,
    streamPath: "/api/events",
    url,
    loopbackMutationToken: deps.loopbackMutationToken(),
    companionMutationToken: deps.companionMutationToken(),
    features: { sharedComputers: deps.sharedComputers() },
    loopbackTrust: deps.loopbackTrust,
    cliOwnerToken: deps.cliOwnerToken(),
    trustLocalBrowser: deps.trustLocalBrowser,
  });
  const accountEmail =
    gate.auth?.kind === "session"
      ? gate.auth.session.email
      : gate.auth?.kind === "loopback"
        ? deps.ownerEmail()
        : undefined;
  const isAdmin =
    gate.auth?.kind === "loopback" ||
    (gate.auth?.kind === "session" &&
      (gate.auth.scopes.includes("admin") ||
        Boolean(deps.ownerEmail() && gate.auth.session.email?.toLowerCase() === deps.ownerEmail()?.toLowerCase())));
  return { gate, accountEmail, isAdmin };
}

function extensionForMime(mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime === "application/pdf") return "pdf";
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg" || mime === "image/jpg") return "jpg";
  return "bin";
}

async function extractReceiptWithGeminiOcr(
  apiKey: string,
  input: { imageBase64?: string; mimeType: string; pdfText?: string },
): Promise<Partial<ExtractedScreenshotData>> {
  const prompt = `Extract candidate receipt fields as JSON only (no markdown). Do NOT decide approval.
{
  "qrUrl": "printed receipt URL if visible, else empty string",
  "transactionId": "transaction ID / FT code / receipt number",
  "amount": number or null,
  "senderName": "payer/sender name",
  "receiverName": "receiver/credited party name",
  "transactionDate": "date/time string"
}`;
  const parts: Array<Record<string, unknown>> = [{ text: input.pdfText ? `${prompt}\n\nPDF text:\n${input.pdfText.slice(0, 4000)}` : prompt }];
  if (input.imageBase64 && input.mimeType.startsWith("image/")) {
    parts.push({
      inline_data: {
        mime_type: input.mimeType === "image/jpg" ? "image/jpeg" : input.mimeType,
        data: input.imageBase64.replace(/^data:[^;]+;base64,/, ""),
      },
    });
  }
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return {};
  const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(cleaned) as Partial<ExtractedScreenshotData>;
  return {
    qrUrl: typeof parsed.qrUrl === "string" ? parsed.qrUrl.trim() : "",
    transactionId: typeof parsed.transactionId === "string" ? parsed.transactionId.trim() : "",
    amount: typeof parsed.amount === "number" && Number.isFinite(parsed.amount) ? parsed.amount : null,
    senderName: typeof parsed.senderName === "string" ? parsed.senderName.trim() : "",
    receiverName: typeof parsed.receiverName === "string" ? parsed.receiverName.trim() : "",
    transactionDate: typeof parsed.transactionDate === "string" ? parsed.transactionDate.trim() : "",
  };
}

export async function cbePaymentRoute(
  deps: CbePaymentDeps,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  path: string,
  method: string,
): Promise<boolean> {
  const isPaymentPath = path.startsWith("/api/payments/") || path.startsWith("/api/admin/payments");
  if (!isPaymentPath) return false;

  const store = new PaymentVerificationStore(deps.dataDir);

  if (method === "GET" && path === "/api/payments/config") {
    const accounts = getReceivingAccounts();
    json(res, 200, {
      receivingAccounts: {
        cbe: {
          bankOrProviderName: accounts.cbe.bankOrProviderName,
          accountNumber: accounts.cbe.accountNumber,
          accountHolder: accounts.cbe.accountHolder,
        },
        telebirr: {
          bankOrProviderName: accounts.telebirr.bankOrProviderName,
          accountNumber: accounts.telebirr.accountNumber,
          accountHolder: accounts.telebirr.accountHolder,
        },
      },
      plans: SUBSCRIPTION_PLANS,
    });
    return true;
  }

  const { gate, accountEmail, isAdmin } = resolveAuthContext(deps, req, url);
  if (!gate.auth || !accountEmail) {
    json(res, 401, {
      approved: false,
      status: "REJECTED",
      reason: "Please sign in or create an account first before paying so we can upgrade your account.",
      mismatches: [],
    });
    return true;
  }

  // ── Create payment intent (server-authoritative plan price) ──
  if (method === "POST" && path === "/api/payments/intents") {
    const body = await readBody(req, 64 * 1024);
    const planIdOrName = typeof body?.planId === "string" ? body.planId : typeof body?.planName === "string" ? body.planName : "";
    const billingCycle: BillingCycle = body?.billingCycle === "yearly" ? "yearly" : "monthly";
    const provider: PaymentProvider | null = body?.provider === "telebirr" ? "telebirr" : body?.provider === "cbe" ? "cbe" : null;
    if (!provider) {
      json(res, 400, { error: "Select a valid payment provider: cbe or telebirr." });
      return true;
    }
    const intent = store.createIntent({ userEmail: accountEmail, planIdOrName, billingCycle, provider });
    if (!intent) {
      json(res, 400, { error: "Unknown subscription plan selected." });
      return true;
    }
    const receivingAccount = getReceivingAccounts()[provider];
    json(res, 201, {
      intent,
      receivingAccount: {
        bankOrProviderName: receivingAccount.bankOrProviderName,
        accountNumber: receivingAccount.accountNumber,
        accountHolder: receivingAccount.accountHolder,
      },
      message: STATUS_MESSAGES.PENDING,
    });
    return true;
  }

  // ── Upload receipt screenshot / PDF into private storage ──
  if (method === "POST" && path === "/api/payments/receipts") {
    const body = await readBody(req, 12 * 1024 * 1024);
    const intentId = typeof body?.intentId === "string" ? body.intentId.trim() : "";
    const fileBase64 = typeof body?.fileBase64 === "string" ? body.fileBase64 : typeof body?.imageBase64 === "string" ? body.imageBase64 : "";
    const mimeType = typeof body?.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "";
    if (!intentId || !fileBase64) {
      json(res, 400, { error: "intentId and fileBase64 are required." });
      return true;
    }
    if (!ALLOWED_RECEIPT_MIME_TYPES.has(mimeType)) {
      json(res, 400, { error: "Unsupported file type. Upload JPG, JPEG, PNG, or PDF." });
      return true;
    }
    const rawBase64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
    const buffer = Buffer.from(rawBase64, "base64");
    if (buffer.byteLength <= 0 || buffer.byteLength > MAX_RECEIPT_BYTES) {
      json(res, 400, { error: `Receipt file must be between 1 byte and ${MAX_RECEIPT_BYTES / (1024 * 1024)} MB.` });
      return true;
    }
    const intent = store.saveReceiptUpload({
      intentId,
      userEmail: accountEmail,
      fileBuffer: buffer,
      mimeType,
      extension: extensionForMime(mimeType),
    });
    if (!intent) {
      json(res, 404, { error: "Payment intent not found for this account." });
      return true;
    }
    json(res, 200, { intent, message: STATUS_MESSAGES.PROCESSING });
    return true;
  }

  // ── Verify payment & automatically activate subscription if VERIFIED ──
  if (method === "POST" && path === "/api/payments/verify") {
    if (!store.checkRateLimit(`verify:${accountEmail.toLowerCase()}`)) {
      json(res, 429, { error: "Too many verification attempts. Please wait a minute and try again." });
      return true;
    }
    const body = await readBody(req, 12 * 1024 * 1024);
    const intentId = typeof body?.intentId === "string" ? body.intentId.trim() : "";
    const qrUrl = typeof body?.qrUrl === "string" ? body.qrUrl.trim() : undefined;
    const transactionIdHint = typeof body?.transactionId === "string" ? body.transactionId.trim() : undefined;
    const inlineBase64 = typeof body?.fileBase64 === "string" ? body.fileBase64 : typeof body?.imageBase64 === "string" ? body.imageBase64 : undefined;
    const inlineMime = typeof body?.mimeType === "string" ? body.mimeType.trim().toLowerCase() : undefined;

    if (!intentId) {
      json(res, 400, { error: "intentId is required." });
      return true;
    }

    const lockResult = await store.withIntentLock(intentId, async () => {
      let intent = store.getIntentForUser(intentId, accountEmail);
      if (!intent) return { statusCode: 404, payload: { error: "Payment intent not found." } };

      if (intent.status === "VERIFIED" && intent.activatedAt) {
        return {
          statusCode: 200,
          payload: {
            status: "VERIFIED",
            approved: true,
            message: STATUS_MESSAGES.VERIFIED,
            intent,
            verification: store.getLatestVerification(intent.id),
          },
        };
      }

      if (inlineBase64 && inlineMime) {
        if (!ALLOWED_RECEIPT_MIME_TYPES.has(inlineMime)) {
          return { statusCode: 400, payload: { error: "Unsupported file type. Upload JPG, JPEG, PNG, or PDF." } };
        }
        const buf = Buffer.from(inlineBase64.replace(/^data:[^;]+;base64,/, ""), "base64");
        if (buf.byteLength <= 0 || buf.byteLength > MAX_RECEIPT_BYTES) {
          return { statusCode: 400, payload: { error: "Receipt file exceeds size limit (8 MB)." } };
        }
        const saved = store.saveReceiptUpload({
          intentId: intent.id,
          userEmail: accountEmail,
          fileBuffer: buf,
          mimeType: inlineMime,
          extension: extensionForMime(inlineMime),
        });
        if (saved) intent = saved;
      }

      if (!intent.screenshotPath || !intent.fileMimeType || !intent.fileSizeBytes) {
        return { statusCode: 400, payload: { error: "Please upload your payment receipt before verifying." } };
      }

      const fileBuffer = store.readReceiptFile(intent.screenshotPath) ?? undefined;
      const geminiKey = (deps.geminiKey() ?? process.env.OMB_GEMINI_CHAT_API_KEY ?? process.env.GEMINI_API_KEY ?? "").trim();

      const outcome = await verifyPaymentReceipt({
        provider: intent.provider,
        expectedAmount: intent.expectedAmount,
        expiresAt: intent.expiresAt,
        fileMimeType: intent.fileMimeType,
        fileSizeBytes: intent.fileSizeBytes,
        fileBuffer,
        imageBase64: fileBuffer ? fileBuffer.toString("base64") : undefined,
        qrUrl,
        transactionIdHint,
        isTransactionUsed: async (provider, normTxn) => store.isTransactionUsed(provider, normTxn),
        extractWithAi: geminiKey ? (input) => extractReceiptWithGeminiOcr(geminiKey, input) : undefined,
      });

      const recorded = store.recordVerification({
        intentId: intent.id,
        actorEmail: accountEmail,
        actorRole: "system",
        verification: {
          screenshotPath: intent.screenshotPath,
          fileMimeType: intent.fileMimeType,
          fileSizeBytes: intent.fileSizeBytes,
          detectedProvider: outcome.detectedProvider,
          receiptFormat: outcome.receiptFormat,
          qrUrl: outcome.qrUrl,
          transactionId: outcome.transactionId,
          senderName: outcome.senderName,
          receiverName: outcome.receiverName,
          detectedAmount: outcome.detectedAmount,
          transactionDate: outcome.transactionDate,
          verificationStatus: outcome.status,
          verificationMessage: outcome.message,
          mismatches: outcome.mismatches,
        },
      });

      let upgradedPlan = null;
      if (outcome.status === "VERIFIED") {
        const activation = store.markTransactionUsedAndActivated({
          intentId: intent.id,
          transactionId: outcome.transactionId,
          actorEmail: accountEmail,
          actorRole: "system",
        });
        if (!activation.ok) {
          return {
            statusCode: 409,
            payload: {
              status: "REJECTED",
              approved: false,
              message: activation.error,
              mismatches: [activation.error],
              intent: recorded?.intent ?? intent,
              verification: recorded?.verification ?? null,
            },
          };
        }
        if (!activation.alreadyActivated) {
          upgradedPlan = deps.accounts.upgradePlan(accountEmail, {
            name: intent.planName,
            billingCycle: intent.billingCycle,
            amount: intent.expectedAmount,
            tin: outcome.transactionId,
          });
          appendPayment(deps.dataDir, {
            email: accountEmail,
            plan: `${intent.planName} (${intent.provider.toUpperCase()})`,
            billingCycle: intent.billingCycle,
            amount: intent.expectedAmount,
            tin: outcome.transactionId,
            approved: true,
            reason: STATUS_MESSAGES.VERIFIED,
          });
        }
      } else {
        appendPayment(deps.dataDir, {
          email: accountEmail,
          plan: `${intent.planName} (${intent.provider.toUpperCase()})`,
          billingCycle: intent.billingCycle,
          amount: outcome.detectedAmount ?? intent.expectedAmount,
          tin: outcome.transactionId,
          approved: false,
          reason: outcome.message,
        });
      }

      return {
        statusCode: 200,
        payload: {
          status: outcome.status,
          approved: outcome.status === "VERIFIED",
          message: outcome.status === "VERIFIED" ? STATUS_MESSAGES.VERIFIED : outcome.message,
          mismatches: outcome.mismatches,
          intent: store.getIntentById(intent.id),
          verification: recorded?.verification ?? null,
          ...(upgradedPlan ? { plan: upgradedPlan } : {}),
        },
      };
    });

    if (lockResult.busy) {
      json(res, 409, { status: "PROCESSING", message: STATUS_MESSAGES.PROCESSING });
      return true;
    }
    json(res, lockResult.value.statusCode, lockResult.value.payload);
    return true;
  }

  // ── Idempotent subscription activation endpoint (verified server-side only) ──
  if (method === "POST" && path === "/api/payments/activate") {
    const body = await readBody(req, 64 * 1024);
    const intentId = typeof body?.intentId === "string" ? body.intentId.trim() : "";
    const intent = store.getIntentForUser(intentId, accountEmail);
    if (!intent) {
      json(res, 404, { error: "Payment intent not found." });
      return true;
    }
    const latest = store.getLatestVerification(intent.id);
    if (intent.status !== "VERIFIED" || !latest?.transactionId) {
      json(res, 409, { error: `Payment intent is in status ${intent.status} and cannot be activated.` });
      return true;
    }
    const activation = store.markTransactionUsedAndActivated({
      intentId: intent.id,
      transactionId: latest.transactionId,
      actorEmail: accountEmail,
      actorRole: "system",
    });
    if (!activation.ok) {
      json(res, 409, { error: activation.error });
      return true;
    }
    const plan = activation.alreadyActivated
      ? null
      : deps.accounts.upgradePlan(accountEmail, {
          name: intent.planName,
          billingCycle: intent.billingCycle,
          amount: intent.expectedAmount,
          tin: latest.transactionId,
        });
    json(res, 200, {
      activated: true,
      alreadyActivated: activation.alreadyActivated,
      intent: activation.intent,
      ...(plan ? { plan } : {}),
      message: STATUS_MESSAGES.VERIFIED,
    });
    return true;
  }

  // ── Get payment status for authenticated user ──
  if (method === "GET" && path === "/api/payments/status") {
    const intentId = url.searchParams.get("intentId")?.trim() ?? "";
    if (!intentId) {
      json(res, 400, { error: "intentId query parameter is required." });
      return true;
    }
    const intent = store.getIntentForUser(intentId, accountEmail);
    if (!intent) {
      json(res, 404, { error: "Payment intent not found." });
      return true;
    }
    json(res, 200, {
      intent,
      verification: store.getLatestVerification(intent.id),
      message: STATUS_MESSAGES[intent.status],
    });
    return true;
  }

  // ── Admin payment management endpoints ──
  if (path.startsWith("/api/admin/payments")) {
    if (!isAdmin) {
      json(res, 403, { error: "Admin permission required." });
      return true;
    }
    if (method === "GET" && path === "/api/admin/payments") {
      json(res, 200, store.listAdminRecords());
      return true;
    }
    if (method === "GET" && path === "/api/admin/payments/receipt") {
      const intentId = url.searchParams.get("intentId")?.trim() ?? "";
      const intent = store.getIntentById(intentId);
      if (!intent?.screenshotPath) {
        json(res, 404, { error: "Receipt not found." });
        return true;
      }
      const buf = store.readReceiptFile(intent.screenshotPath);
      if (!buf) {
        json(res, 404, { error: "Receipt file missing from storage." });
        return true;
      }
      res.writeHead(200, {
        "content-type": intent.fileMimeType ?? "application/octet-stream",
        "cache-control": "private, no-store",
      });
      res.end(buf);
      return true;
    }
    if (method === "POST" && path === "/api/admin/payments/review") {
      const body = await readBody(req, 64 * 1024);
      const intentId = typeof body?.intentId === "string" ? body.intentId.trim() : "";
      const decision = body?.decision === "approve" ? "approve" : body?.decision === "reject" ? "reject" : null;
      const note = typeof body?.note === "string" ? body.note.trim() : "";
      if (!intentId || !decision) {
        json(res, 400, { error: "intentId and decision ('approve' | 'reject') are required." });
        return true;
      }
      const intent = store.getIntentById(intentId);
      if (!intent) {
        json(res, 404, { error: "Payment intent not found." });
        return true;
      }
      const latest = store.getLatestVerification(intent.id);
      const txnId = (typeof body?.transactionId === "string" && body.transactionId.trim()) || latest?.transactionId || intent.reference;

      if (decision === "reject") {
        const updated = store.recordVerification({
          intentId: intent.id,
          actorEmail: accountEmail,
          actorRole: "admin",
          verification: {
            screenshotPath: intent.screenshotPath ?? "",
            fileMimeType: intent.fileMimeType ?? "image/png",
            fileSizeBytes: intent.fileSizeBytes ?? 1,
            detectedProvider: latest?.detectedProvider ?? intent.provider,
            receiptFormat: latest?.receiptFormat ?? "image",
            qrUrl: latest?.qrUrl ?? null,
            transactionId: txnId,
            senderName: latest?.senderName ?? "",
            receiverName: latest?.receiverName ?? "",
            detectedAmount: latest?.detectedAmount ?? null,
            transactionDate: latest?.transactionDate ?? "",
            verificationStatus: "REJECTED",
            verificationMessage: note || "Manually rejected by admin after independent review.",
            mismatches: note ? [note] : latest?.mismatches ?? [],
          },
        });
        json(res, 200, { ok: true, intent: updated?.intent, verification: updated?.verification });
        return true;
      }

      // Admin manual approval after independent review
      store.recordVerification({
        intentId: intent.id,
        actorEmail: accountEmail,
        actorRole: "admin",
        verification: {
          screenshotPath: intent.screenshotPath ?? "",
          fileMimeType: intent.fileMimeType ?? "image/png",
          fileSizeBytes: intent.fileSizeBytes ?? 1,
          detectedProvider: latest?.detectedProvider ?? intent.provider,
          receiptFormat: latest?.receiptFormat ?? "image",
          qrUrl: latest?.qrUrl ?? null,
          transactionId: txnId,
          senderName: latest?.senderName ?? "",
          receiverName: latest?.receiverName ?? getReceivingAccounts()[intent.provider].accountHolder,
          detectedAmount: latest?.detectedAmount ?? intent.expectedAmount,
          transactionDate: latest?.transactionDate ?? new Date().toISOString().slice(0, 10),
          verificationStatus: "VERIFIED",
          verificationMessage: note || "Manually approved by admin after independent review.",
          mismatches: [],
        },
      });
      const activation = store.markTransactionUsedAndActivated({
        intentId: intent.id,
        transactionId: txnId,
        actorEmail: accountEmail,
        actorRole: "admin",
      });
      if (!activation.ok) {
        json(res, 409, { error: activation.error });
        return true;
      }
      if (!activation.alreadyActivated) {
        deps.accounts.upgradePlan(intent.userEmail, {
          name: intent.planName,
          billingCycle: intent.billingCycle,
          amount: intent.expectedAmount,
          tin: txnId,
        });
        appendPayment(deps.dataDir, {
          email: intent.userEmail,
          plan: `${intent.planName} (${intent.provider.toUpperCase()})`,
          billingCycle: intent.billingCycle,
          amount: intent.expectedAmount,
          tin: txnId,
          approved: true,
          reason: note || "Manually approved by admin.",
        });
      }
      json(res, 200, { ok: true, intent: activation.intent });
      return true;
    }
    return false;
  }

  // ── Backward-compatible legacy endpoint: POST /api/payments/cbe-verify ──
  if (method !== "POST" || path !== "/api/payments/cbe-verify") return false;
  if (!/^application\/json\b/i.test(String(req.headers["content-type"] ?? ""))) {
    json(res, 415, { error: "Send payment verification as JSON (content-type: application/json)." });
    return true;
  }
  const body = await readBody(req, 8 * 1024 * 1024);
  const imageBase64 = typeof body?.imageBase64 === "string" ? body.imageBase64 : "";
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType : "image/png";
  const qrUrl = typeof body?.qrUrl === "string" ? body.qrUrl : undefined;
  const expectedAmount = typeof body?.expectedAmount === "number" ? body.expectedAmount : undefined;
  const planName = typeof body?.planName === "string" ? body.planName : "Pro Autopilot";
  const billingCycle = body?.billingCycle === "yearly" ? "yearly" : "monthly";
  if (!imageBase64) {
    json(res, 400, { error: "Please upload your CBE Birr payment screenshot." });
    return true;
  }
  try {
    const result = await verifyCbeBirrPayment({
      imageBase64,
      mimeType,
      qrUrl,
      expectedAmount,
      planName,
      dataDir: deps.dataDir,
      geminiApiKey: deps.geminiKey(),
    });
    const amount = result.receipt.amount ?? expectedAmount ?? 0;
    const upgradedPlan = result.approved
      ? deps.accounts.upgradePlan(accountEmail, { name: planName, billingCycle, amount, tin: result.receipt.tin })
      : null;
    appendPayment(deps.dataDir, {
      email: accountEmail,
      plan: planName,
      billingCycle,
      amount,
      tin: result.receipt.tin,
      approved: result.approved,
      reason: result.reason,
    });
    json(res, 200, { ...result, accountEmail, ...(upgradedPlan ? { plan: upgradedPlan } : {}) });
  } catch (error) {
    json(res, 500, { approved: false, reason: error instanceof Error ? error.message : String(error), mismatches: [] });
  }
  return true;
}
