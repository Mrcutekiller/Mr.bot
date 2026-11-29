import { appendFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { appendPayment, paymentsFile, paymentsTotals, readPayments, withAccountPlans, type PaymentRow } from "./payments.ts";
import { removeTempDir } from "./testing/cleanup.ts";

const dirs: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "omb-payments-"));
  dirs.push(dir);
  return dir;
};

afterEach(async () => {
  for (const dir of dirs.splice(0)) await removeTempDir(dir);
});

const paid = (over: Partial<PaymentRow> = {}): Omit<PaymentRow, "at"> & { at?: string } => ({
  email: "buyer@example.test",
  plan: "Pro Autopilot",
  billingCycle: "monthly",
  amount: 4500,
  tin: "FT1234567890",
  approved: true,
  reason: "Verified CBE Birr payment of 4500 ETB.",
  ...over,
});

describe("the payments ledger", () => {
  it("keeps every verified attempt, newest first", () => {
    const dir = tempDir();
    appendPayment(dir, paid({ at: "2026-11-01T10:00:00.000Z" }));
    appendPayment(dir, paid({ at: "2026-11-03T10:00:00.000Z", email: "later@example.test" }));
    const rows = readPayments(dir);
    expect(rows.map((row) => row.email)).toEqual(["later@example.test", "buyer@example.test"]);
  });

  it("skips a half-written line instead of losing the payments before it", () => {
    const dir = tempDir();
    appendPayment(dir, paid({ at: "2026-11-01T10:00:00.000Z" }));
    appendFileSync(paymentsFile(dir), '{"at":"2026-11-02T10:00:00.000Z","em', "utf8");
    expect(readPayments(dir)).toHaveLength(1);
  });

  it("counts revenue from approved payments only", () => {
    const rows: PaymentRow[] = [
      { ...paid({ at: "2026-11-01T10:00:00.000Z" }), at: "2026-11-01T10:00:00.000Z" },
      { ...paid({ amount: 1500, approved: false, reason: "Amount does not match." }), at: "2026-11-02T10:00:00.000Z" },
      { ...paid({ amount: 14400, billingCycle: "yearly" }), at: "2026-11-03T10:00:00.000Z" },
    ];
    expect(paymentsTotals(rows)).toEqual({ approvedCount: 2, approvedAmount: 18900, rejectedCount: 1 });
  });
});

describe("plans made before the ledger", () => {
  it("carries an account's plan in as an approved row, once per transaction", () => {
    const dir = tempDir();
    const plan = { name: "Pro Autopilot", billingCycle: "yearly" as const, amount: 43200, tin: "ft-99887766", activatedAt: Date.parse("2026-10-05T09:00:00.000Z"), expiresAt: Date.parse("2027-10-05T09:00:00.000Z") };
    const once = withAccountPlans([], [{ email: "early@example.test", plan }]);
    expect(once).toEqual([{ at: "2026-10-05T09:00:00.000Z", email: "early@example.test", plan: "Pro Autopilot", billingCycle: "yearly", amount: 43200, tin: "ft-99887766", approved: true, reason: "" }]);
    appendPayment(dir, paid({ email: "early@example.test", tin: "FT-99887766" }));
    const merged = withAccountPlans(readPayments(dir), [{ email: "early@example.test", plan }]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.email).toBe("early@example.test");
  });
});
