// Plan purchases from the landing page's CBE Birr checkout: every verified attempt, approved or refused, in one
// append-only NDJSON file under <data>. These rows are money records, so nothing prunes them.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { AccountPlan } from "./accounts.ts";
import { normalizeTin } from "./cbe-verify.ts";

export interface PaymentRow {
  at: string;
  email: string;
  plan: string;
  billingCycle: "monthly" | "yearly";
  /** ETB as paid on the receipt. */
  amount: number;
  tin: string;
  approved: boolean;
  /** Why the receipt check refused the payment; a success sentence for an approved one. */
  reason: string;
}

const FILE = "payments.ndjson";

export function paymentsFile(dataDir: string): string {
  return join(dataDir, FILE);
}

export function appendPayment(dataDir: string, row: Omit<PaymentRow, "at"> & { at?: string }): void {
  const file = paymentsFile(dataDir);
  const record: PaymentRow = { at: row.at ?? new Date().toISOString(), email: row.email, plan: row.plan, billingCycle: row.billingCycle, amount: row.amount, tin: row.tin, approved: row.approved, reason: row.reason };
  mkdirSync(join(file, ".."), { recursive: true, mode: 0o700 });
  appendFileSync(file, JSON.stringify(record) + "\n", { mode: 0o600 });
}

function isPaymentRow(value: unknown): value is PaymentRow {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<PaymentRow>;
  return typeof row.at === "string" && typeof row.email === "string" && typeof row.plan === "string"
    && (row.billingCycle === "monthly" || row.billingCycle === "yearly")
    && typeof row.amount === "number" && Number.isFinite(row.amount)
    && typeof row.tin === "string" && typeof row.approved === "boolean" && typeof row.reason === "string";
}

export function readPayments(dataDir: string): PaymentRow[] {
  const file = paymentsFile(dataDir);
  if (!existsSync(file)) return [];
  const rows: PaymentRow[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const row: unknown = JSON.parse(line);
      if (isPaymentRow(row)) rows.push(row);
    } catch {
      // A half-written last line must not hide the payments before it.
    }
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

/** Before the ledger existed, an approved payment only set `account.plan`; carry those forward as approved rows,
 * once per transaction. */
export function withAccountPlans(rows: PaymentRow[], plans: Array<{ email: string; plan: AccountPlan }>): PaymentRow[] {
  const known = new Set(rows.filter((row) => row.approved && row.tin).map((row) => normalizeTin(row.tin)));
  const carried = plans.flatMap(({ email, plan }) => {
    const tin = normalizeTin(plan.tin);
    if (tin && known.has(tin)) return [];
    return [{ at: new Date(plan.activatedAt).toISOString(), email, plan: plan.name, billingCycle: plan.billingCycle, amount: plan.amount, tin: plan.tin, approved: true, reason: "" }];
  });
  return [...rows, ...carried].sort((a, b) => b.at.localeCompare(a.at));
}

/** Revenue counts approved payments only; a refused attempt is never money made. */
export function paymentsTotals(rows: PaymentRow[]): { approvedCount: number; approvedAmount: number; rejectedCount: number } {
  let approvedCount = 0;
  let approvedAmount = 0;
  let rejectedCount = 0;
  for (const row of rows) {
    if (row.approved) {
      approvedCount += 1;
      approvedAmount += row.amount;
    } else {
      rejectedCount += 1;
    }
  }
  return { approvedCount, approvedAmount, rejectedCount };
}
