// The landing page's CBE Birr checkout runs before the auth gate: a buyer who has not signed in yet reads this
// flow's own sentence instead of the gate's bare refusal.
import type { IncomingMessage, ServerResponse } from "node:http";

import type { AccountStore } from "../accounts.ts";
import { verifyCbeBirrPayment } from "../cbe-verify.ts";
import { json, readBody } from "../harness/http.ts";
import { appendPayment } from "../payments.ts";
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

export async function cbePaymentRoute(
  deps: CbePaymentDeps,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  path: string,
  method: string,
): Promise<boolean> {
  if (method !== "POST" || path !== "/api/payments/cbe-verify") return false;
  if (!/^application\/json\b/i.test(String(req.headers["content-type"] ?? ""))) {
    json(res, 415, { error: "Send payment verification as JSON (content-type: application/json)." });
    return true;
  }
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
  const accountEmail = gate.auth?.kind === "session" ? gate.auth.session.email : gate.auth?.kind === "loopback" ? deps.ownerEmail() : undefined;
  if (!gate.auth || !accountEmail) {
    json(res, 401, {
      approved: false,
      reason: "Please sign in or create an account first before paying so we can upgrade your account.",
      mismatches: [],
    });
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
