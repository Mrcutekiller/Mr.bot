import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AccountStore } from "./accounts.ts";
import { getReceivingAccounts, resolveSubscriptionPlan } from "./payment-config.ts";
import { PaymentVerificationStore } from "./payment-store.ts";
import {
  checkReceiptResource,
  parseCbePageText,
  parseTelebirrHtml,
  verifyPaymentReceipt,
} from "./payment-verification.ts";

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "mrbot-pay-test-"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

const SAMPLE_CBE_TEXT =
  "ETB 5500.0 has been debited from Abebe Kebede ETB-6267 for Biruk Fikru ETB-9346 on Dec 02, 2026 04:26 PM with transaction ID: FT26148Y71XB. Reason: Subscription";

const SAMPLE_TELE_HTML = `
<html><body><table>
  <tr><td>Receipt No.</td><td>TLB99887766</td></tr>
  <tr><td>Payer Name</td><td>Sara Tadesse</td></tr>
  <tr><td>Credited Party name</td><td>Biruk</td></tr>
  <tr><td>Settled Amount</td><td>5500.00 ETB</td></tr>
  <tr><td>Payment Date</td><td>2026-12-02 14:15:00</td></tr>
</table></body></html>`;

describe("payment config & parsers", () => {
  it("exposes configured official receiving accounts for CBE and Telebirr", () => {
    const accounts = getReceivingAccounts();
    expect(accounts.cbe.accountNumber).toBe("1000724852177");
    expect(accounts.cbe.accountHolder).toBe("Biruk");
    expect(accounts.telebirr.accountNumber).toBe("0991721895");
    expect(accounts.telebirr.accountHolder).toBe("Biruk");
  });

  it("parses CBE Nuxt rendered text and Telebirr SSR HTML accurately", () => {
    const cbe = parseCbePageText(SAMPLE_CBE_TEXT, "https://mbreciept.cbe.com.et/abc");
    expect(cbe.transactionId).toBe("FT26148Y71XB");
    expect(cbe.amount).toBe(5500);
    expect(cbe.senderName).toBe("Abebe Kebede");
    expect(cbe.receiverName).toBe("Biruk Fikru");
    expect(cbe.transactionDate).toBe("Dec 02, 2026 04:26 PM");

    const tele = parseTelebirrHtml(SAMPLE_TELE_HTML, "https://transactioninfo.ethiotelecom.et/receipt/TLB99887766");
    expect(tele.transactionId).toBe("TLB99887766");
    expect(tele.amount).toBe(5500);
    expect(tele.senderName).toBe("Sara Tadesse");
    expect(tele.receiverName).toBe("Biruk");
    expect(tele.transactionDate).toBe("2026-12-02 14:15:00");
  });
});

describe("automatic CBE & Telebirr payment verification", () => {
  const futureExpiry = new Date(Date.now() + 20 * 60_000).toISOString();

  it("verifies a genuine CBE receipt", async () => {
    const res = await verifyPaymentReceipt({
      provider: "cbe",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      qrUrl: "https://mbreciept.cbe.com.et/receipt-123",
      isTransactionUsed: async () => false,
      renderCbeSpaText: async () => SAMPLE_CBE_TEXT,
    });
    expect(res.status).toBe("VERIFIED");
    expect(res.transactionId).toBe("FT26148Y71XB");
    expect(res.detectedAmount).toBe(5500);
  });

  it("verifies a genuine Telebirr receipt", async () => {
    const res = await verifyPaymentReceipt({
      provider: "telebirr",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/jpeg",
      fileSizeBytes: 2048,
      transactionIdHint: "TLB99887766",
      isTransactionUsed: async () => false,
      fetchImpl: async () => new Response(SAMPLE_TELE_HTML, { status: 200, headers: { "content-type": "text/html" } }),
    });
    expect(res.status).toBe("VERIFIED");
    expect(res.transactionId).toBe("TLB99887766");
    expect(res.receiverName).toBe("Biruk");
  });

  it("rejects incorrect payment amount", async () => {
    const lowAmountCbe = SAMPLE_CBE_TEXT.replace("5500.0", "100.0");
    const res = await verifyPaymentReceipt({
      provider: "cbe",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      qrUrl: "https://mbreciept.cbe.com.et/low",
      isTransactionUsed: async () => false,
      renderCbeSpaText: async () => lowAmountCbe,
    });
    expect(res.status).toBe("REJECTED");
    expect(res.mismatches.some((m) => m.includes("does not match expected plan price"))).toBe(true);
  });

  it("rejects wrong receiving account holder", async () => {
    const wrongReceiverTele = SAMPLE_TELE_HTML.replace("Biruk", "Random Person");
    const res = await verifyPaymentReceipt({
      provider: "telebirr",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      transactionIdHint: "TLB99887766",
      isTransactionUsed: async () => false,
      fetchImpl: async () => new Response(wrongReceiverTele, { status: 200, headers: { "content-type": "text/html" } }),
    });
    expect(res.status).toBe("REJECTED");
    expect(res.mismatches.some((m) => m.includes("does not match configured beneficiary"))).toBe(true);
  });

  it("rejects edited/fake screenshot even if AI OCR claims matching values", async () => {
    const realProviderLowAmount = SAMPLE_CBE_TEXT.replace("5500.0", "50.0");
    const res = await verifyPaymentReceipt({
      provider: "cbe",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      qrUrl: "https://mbreciept.cbe.com.et/edited",
      isTransactionUsed: async () => false,
      extractWithAi: async () => ({
        transactionId: "FT26148Y71XB",
        amount: 5500,
        receiverName: "Biruk",
      }),
      renderCbeSpaText: async () => realProviderLowAmount,
    });
    expect(res.status).toBe("REJECTED");
  });

  it("rejects invalid/untrusted QR URLs", async () => {
    const res = await verifyPaymentReceipt({
      provider: "cbe",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      qrUrl: "https://evil.example.com/fake-cbe",
      isTransactionUsed: async () => false,
    });
    expect(res.status).toBe("REJECTED");
    expect(res.message).toContain("not a trusted CBE receipt domain");
  });

  it("returns INCONCLUSIVE for invalid/unfound transaction IDs and provider server downtime", async () => {
    const invalidTxn = await verifyPaymentReceipt({
      provider: "telebirr",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      transactionIdHint: "123",
      isTransactionUsed: async () => false,
    });
    expect(invalidTxn.status).toBe("INCONCLUSIVE");

    const downtime = await verifyPaymentReceipt({
      provider: "telebirr",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      transactionIdHint: "TLB99887766",
      isTransactionUsed: async () => false,
      fetchImpl: async () => {
        throw new Error("ETIMEDOUT");
      },
    });
    expect(downtime.status).toBe("INCONCLUSIVE");
  });

  it("rejects reused transaction IDs and expired payment intents", async () => {
    const reused = await verifyPaymentReceipt({
      provider: "cbe",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      qrUrl: "https://mbreciept.cbe.com.et/reused",
      isTransactionUsed: async () => true,
      renderCbeSpaText: async () => SAMPLE_CBE_TEXT,
    });
    expect(reused.status).toBe("REJECTED");
    expect(reused.mismatches.some((m) => m.includes("already been used"))).toBe(true);

    const expired = await verifyPaymentReceipt({
      provider: "cbe",
      expectedAmount: 5500,
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
      fileMimeType: "image/png",
      fileSizeBytes: 1024,
      qrUrl: "https://mbreciept.cbe.com.et/expired",
      isTransactionUsed: async () => false,
    });
    expect(expired.status).toBe("REJECTED");
    expect(expired.message).toContain("expired");
  });

  it("treats PDF HTTP 200 as resource format only (never proof of payment) and rejects unsupported file types", async () => {
    const resource = await checkReceiptResource(
      "https://apps.cbe.com.et:100/?id=FT26148Y71XB20196267",
      "cbe",
      async () => new Response("", { status: 200, headers: { "content-type": "application/pdf" } }),
    );
    expect(resource.accessible).toBe(true);
    expect(resource.format).toBe("pdf");

    const legacyPdfVerify = await verifyPaymentReceipt({
      provider: "cbe",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "application/pdf",
      fileSizeBytes: 2048,
      transactionIdHint: "FT26148Y71XB",
      isTransactionUsed: async () => false,
      fetchImpl: async () => new Response("", { status: 200, headers: { "content-type": "application/pdf" } }),
    });
    expect(legacyPdfVerify.status).toBe("INCONCLUSIVE");

    const unsupported = await verifyPaymentReceipt({
      provider: "cbe",
      expectedAmount: 5500,
      expiresAt: futureExpiry,
      fileMimeType: "application/zip",
      fileSizeBytes: 1024,
      isTransactionUsed: async () => false,
    });
    expect(unsupported.status).toBe("REJECTED");
  });
});

describe("store concurrency, idempotency, and early-renewal activation", () => {
  it("prevents concurrent verification on the same intent and keeps activation idempotent", async () => {
    const store = new PaymentVerificationStore(tempDir);
    const plan = resolveSubscriptionPlan("Pro Autopilot", "monthly");
    expect(plan?.expectedAmount).toBe(5500);

    const intent = store.createIntent({
      userEmail: "buyer@example.com",
      planIdOrName: "Pro Autopilot",
      billingCycle: "monthly",
      provider: "cbe",
    })!;
    expect(intent.expectedAmount).toBe(5500);

    let releaseLock!: () => void;
    const gate = new Promise<void>((r) => { releaseLock = r; });
    const first = store.withIntentLock(intent.id, async () => {
      await gate;
      return "done";
    });
    const concurrent = await store.withIntentLock(intent.id, async () => "second");
    expect(concurrent.busy).toBe(true);
    releaseLock();
    const firstDone = await first;
    expect(firstDone.busy).toBe(false);

    store.recordVerification({
      intentId: intent.id,
      actorEmail: "buyer@example.com",
      actorRole: "system",
      verification: {
        screenshotPath: "buyer/test.png",
        fileMimeType: "image/png",
        fileSizeBytes: 512,
        detectedProvider: "cbe",
        receiptFormat: "image",
        qrUrl: "https://mbreciept.cbe.com.et/1",
        transactionId: "FT26148Y71XB",
        senderName: "Abebe",
        receiverName: "Biruk",
        detectedAmount: 5500,
        transactionDate: "2026-12-02",
        verificationStatus: "VERIFIED",
        verificationMessage: "Verified",
        mismatches: [],
      },
    });

    const firstAct = store.markTransactionUsedAndActivated({
      intentId: intent.id,
      transactionId: "FT26148Y71XB",
      actorEmail: "buyer@example.com",
      actorRole: "system",
    });
    expect(firstAct.ok).toBe(true);
    if (firstAct.ok) expect(firstAct.alreadyActivated).toBe(false);

    const repeatAct = store.markTransactionUsedAndActivated({
      intentId: intent.id,
      transactionId: "FT26148Y71XB",
      actorEmail: "buyer@example.com",
      actorRole: "system",
    });
    expect(repeatAct.ok).toBe(true);
    if (repeatAct.ok) expect(repeatAct.alreadyActivated).toBe(true);
  });

  it("extends subscription expiry from remaining time when renewing early", () => {
    const accounts = new AccountStore({ dataDir: tempDir });
    accounts.signup({ email: "renew@example.com", password: "password12345" });
    const firstPlan = accounts.upgradePlan("renew@example.com", {
      name: "Pro Autopilot",
      billingCycle: "monthly",
      amount: 5500,
      tin: "FT1",
    })!;
    const secondPlan = accounts.upgradePlan("renew@example.com", {
      name: "Pro Autopilot",
      billingCycle: "monthly",
      amount: 5500,
      tin: "FT2",
    })!;
    const monthMs = 30 * 24 * 60 * 60 * 1000;
    expect(secondPlan.expiresAt - firstPlan.expiresAt).toBe(monthMs);
  });
});
