import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import { cn } from "@/lib/cn";
import { intlLocale, t } from "@/lib/i18n";
import { formatUsd } from "@/lib/usage";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { api } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

import { ActivitySection } from "../ActivitySection";
import { Card, Segmented } from "../SettingsPrimitives";
import { TOOL_PAGE_TITLE, ToolPage, ToolPageActions, ToolPageHeader } from "../ToolPageShell";
import type { BudgetState } from "../UsageBudget";

interface MonthUsage {
  total?: { turns?: number; costUsd?: number | null };
  budget?: BudgetState | null;
}

interface EditionStatus {
  edition: "oss" | "enterprise";
  customer?: string;
  expiresInDays?: number;
  notice?: string;
}

interface SessionList {
  sessions?: unknown[];
}

export interface PaymentRow {
  at: string;
  email: string;
  plan: string;
  billingCycle: "monthly" | "yearly";
  amount: number;
  tin: string;
  approved: boolean;
  reason: string;
}

interface Payments {
  rows: PaymentRow[];
  totals: { approvedCount: number; approvedAmount: number; rejectedCount: number };
  currency: string;
}

interface AdminIntent {
  id: string;
  reference: string;
  userEmail: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  provider: "cbe" | "telebirr";
  expectedAmount: number;
  status: "PENDING" | "PROCESSING" | "VERIFIED" | "REJECTED" | "INCONCLUSIVE";
  createdAt: string;
  latestVerification: {
    transactionId: string;
    senderName: string;
    receiverName: string;
    detectedAmount: number | null;
    transactionDate: string;
    verificationMessage: string;
    mismatches: string[];
  } | null;
}

interface AdminAuditLog {
  id: string;
  action: string;
  actorEmail: string;
  createdAt: string;
  detail: Record<string, unknown>;
}

interface AdminVerificationData {
  intents: AdminIntent[];
  duplicateAttempts: AdminAuditLog[];
  auditLogs: AdminAuditLog[];
}

interface Overview {
  usage: MonthUsage;
  edition: EditionStatus | null;
  signedIn: number;
  payments: Payments | null;
  adminPayments: AdminVerificationData | null;
}

type Tab = "overview" | "payments";

function Row({ label, value, tone }: { label: string; value: string; tone?: "warning" | "danger" }) {
  return (
    <div className="flex min-h-7 items-baseline justify-between gap-3 py-0.5 text-[13px]">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className={cn("min-w-0 truncate text-right tabular-nums", tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : "text-ink")}>{value}</dd>
    </div>
  );
}

function monthRange(): { from: string; to: string } {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return { from: `${now.getFullYear()}-${month}-01`, to: `${now.getFullYear()}-${month}-${day}` };
}

const money = (amount: number, currency: string) => `${new Intl.NumberFormat(intlLocale()).format(amount)} ${currency}`;

/** Every bill the landing page's CBE checkout produced, newest first: who paid, which plan, how much, and the
 * receipt check's verdict. The list shows refused attempts; the revenue on Overview counts approved ones only. */
function PaymentsList({ payments }: { payments: Payments }) {
  if (payments.rows.length === 0) return <p className="py-6 text-center text-[13px] text-ink-secondary">{t("admin.payments.empty")}</p>;
  return (
    <ul className="flex flex-col">
      {payments.rows.map((row, index) => (
        <li key={`${row.at}-${row.tin}-${index}`} className="border-b border-hairline/20 py-2.5 text-[13px] last:border-b-0" data-payment-status={row.approved ? "approved" : "rejected"}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate font-medium text-ink">{row.email}</span>
            <span className="shrink-0 tabular-nums text-ink">{money(row.amount, payments.currency)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12px]">
            <time dateTime={row.at} className="tabular-nums text-ink-tertiary">{new Date(row.at).toLocaleDateString(intlLocale())}</time>
            <span className="min-w-0 truncate text-ink-secondary">{row.plan} · {t(`admin.payments.cycle.${row.billingCycle}`)}</span>
            <span className={row.approved ? "text-success" : "text-danger"}>{row.approved ? t("admin.payments.approved") : t("admin.payments.rejected")}</span>
          </div>
          {!row.approved && row.reason && <p className="mt-0.5 break-words text-[12px] text-ink-secondary">{row.reason}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Everything an admin needs on one page: what the AI fleet and the month look like, the money plans made, who is
 * signed in, the license state, the bills, and the activity log underneath. */
export function AdminPage() {
  const dispatch = useStoreDispatch();
  const instances = useStoreSelector((s) => s.instances);
  const ownerOrAdmin = useOwnerOrAdmin();
  const back = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (ownerOrAdmin === false) dispatch({ type: "showChat" }); }, [ownerOrAdmin, dispatch]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    const { from, to } = monthRange();
    void Promise.all([
      api<MonthUsage>(`/api/usage?from=${from}&to=${to}&groupBy=day`),
      api<EditionStatus>("/api/edition"),
      api<SessionList>("/api/auth/sessions"),
      api<Payments>("/api/payments"),
      api<AdminVerificationData>("/api/admin/payments").catch(() => null),
    ]).then(
      ([usage, edition, sessions, payments, adminPayments]) => {
        if (live) setOverview({ usage, edition, signedIn: sessions.sessions?.length ?? 0, payments, adminPayments });
      },
      (cause: unknown) => {
        if (live) setError(cause instanceof Error ? cause.message : String(cause));
      },
    ).finally(() => {
      if (live) setLoading(false);
    });
    return () => { live = false; };
  }, [attempt]);

  if (ownerOrAdmin === false) return null;

  const ready = instances.filter((instance) => instance.snapshot.state === "available").length;
  const total = instances.length;
  const turns = overview?.usage.total?.turns ?? 0;
  const cost = overview?.usage.total?.costUsd ?? null;
  const budget = overview?.usage.budget ?? null;
  const payments = overview?.payments ?? null;
  const checking = loading && overview === null ? t("common.checking") : null;
  const monthValue = checking
    ?? (cost === null && turns === 0 ? t("admin.row.monthEmpty")
      : cost === null ? t("admin.row.monthTurns", { turns: String(turns) })
        : t("admin.row.monthValue", { spent: formatUsd(cost), turns: String(turns) }));
  const edition = overview?.edition ?? null;
  const editionValue = edition?.edition === "enterprise"
    ? edition.customer ? `${t("admin.edition.enterprise")} · ${edition.customer}` : t("admin.edition.enterprise")
    : t("admin.edition.oss");
  const notice = edition?.notice
    ?? (edition?.expiresInDays !== undefined && edition.expiresInDays <= 30 ? t("admin.licenseDays", { days: String(edition.expiresInDays) }) : null);

  return (
    <ToolPage label={t("admin.title")}>
      <ToolPageHeader backLabel={t("automations.back")} onBack={() => dispatch({ type: "showChat" })} backRef={back}>
        <h1 className={TOOL_PAGE_TITLE}>{t("admin.title")}</h1>
        <ToolPageActions>
          <Segmented
            value={tab}
            onChange={setTab}
            label={t("admin.sections")}
            options={[
              { value: "overview", label: t("admin.tab.overview") },
              { value: "payments", label: t("admin.tab.payments") },
            ]}
          />
          <button
            type="button"
            onClick={() => setAttempt((count) => count + 1)}
            disabled={loading}
            aria-label={t("admin.refresh")}
            title={t("admin.refresh")}
            className="cursor-pointer rounded-md p-2 text-ink-secondary hover:bg-control hover:text-ink disabled:opacity-50"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          </button>
        </ToolPageActions>
      </ToolPageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 sm:p-6">
          {notice && <p role="status" className="text-[13px] leading-relaxed text-warning">{notice}</p>}
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {t("admin.error", { message: error })}
              <button type="button" onClick={() => setAttempt((count) => count + 1)} className="ms-2 cursor-pointer text-accent hover:underline">{t("admin.refresh")}</button>
            </p>
          )}
          {tab === "overview" ? (
            <>
              <Card title={t("settings.overview.glance")}>
                <dl>
                  <Row
                    label={t("admin.row.ai")}
                    value={checking ?? (ready > 0 ? t("admin.row.aiReady", { count: String(ready), total: String(total) }) : t("admin.row.aiNone"))}
                    tone={ready > 0 ? undefined : "warning"}
                  />
                  <Row label={t("admin.row.month")} value={monthValue} />
                  <Row
                    label={t("admin.row.revenue")}
                    value={checking ?? (payments ? t("admin.row.revenueValue", { amount: new Intl.NumberFormat(intlLocale()).format(payments.totals.approvedAmount), currency: payments.currency }) : "—")}
                  />
                  {budget && <Row label={t("admin.row.budget")} value={t("admin.row.budgetValue", { spent: formatUsd(budget.spentUsd), cap: formatUsd(budget.monthlyUsd) })} tone={budget.exceeded ? "danger" : budget.warn ? "warning" : undefined} />}
                  <Row label={t("admin.row.sessions")} value={checking ?? t("admin.row.sessionsValue", { count: String(overview?.signedIn ?? 0) })} />
                  <Row label={t("admin.row.edition")} value={checking ?? editionValue} />
                </dl>
              </Card>
              <ActivitySection />
            </>
          ) : (
            <div className="flex flex-col gap-4">
              <Card
                title={t("admin.payments.title")}
                subtitle={payments ? t("admin.payments.subtitle", {
                  approved: String(payments.totals.approvedCount),
                  rejected: String(payments.totals.rejectedCount),
                }) : undefined}
              >
                {!payments && !error && <p className="py-4 text-[13px] text-ink-secondary">{checking ?? t("admin.payments.empty")}</p>}
                {payments && <PaymentsList payments={payments} />}
              </Card>
              {overview?.adminPayments && overview.adminPayments.intents.length > 0 && (
                <Card title="CBE & Telebirr Verification Queue" subtitle={`${overview.adminPayments.intents.length} intents · ${overview.adminPayments.duplicateAttempts.length} duplicate alerts`}>
                  <ul className="flex flex-col">
                    {overview.adminPayments.intents.map((intent) => (
                      <li key={intent.id} className="border-b border-hairline/20 py-3 text-[13px] last:border-b-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-medium text-ink">
                            {intent.userEmail} · {intent.provider.toUpperCase()} ({intent.reference})
                          </span>
                          <span className="tabular-nums text-ink">{money(intent.expectedAmount, "ETB")}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-secondary">
                          <span>{intent.planName}</span>
                          <span>Status: <strong className="text-ink">{intent.status}</strong></span>
                          {intent.latestVerification?.transactionId && <span>Txn: {intent.latestVerification.transactionId}</span>}
                          {intent.latestVerification?.receiverName && <span>To: {intent.latestVerification.receiverName}</span>}
                          <a
                            href={`/api/admin/payments/receipt?intentId=${encodeURIComponent(intent.id)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-accent hover:underline"
                          >
                            View receipt
                          </a>
                        </div>
                        {intent.latestVerification?.verificationMessage && (
                          <p className="mt-1 text-[12px] text-ink-secondary">{intent.latestVerification.verificationMessage}</p>
                        )}
                        {(intent.status === "INCONCLUSIVE" || intent.status === "PROCESSING") && (
                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                void api("/api/admin/payments/review", {
                                  method: "POST",
                                  body: JSON.stringify({ intentId: intent.id, decision: "approve" }),
                                }).then(() => setAttempt((c) => c + 1));
                              }}
                              className="cursor-pointer rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-ink"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void api("/api/admin/payments/review", {
                                  method: "POST",
                                  body: JSON.stringify({ intentId: intent.id, decision: "reject" }),
                                }).then(() => setAttempt((c) => c + 1));
                              }}
                              className="cursor-pointer rounded border border-hairline/40 px-2.5 py-1 text-[11px] text-danger"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              {overview?.adminPayments && overview.adminPayments.auditLogs.length > 0 && (
                <Card title="Payment Audit Log">
                  <ul className="flex flex-col gap-1.5 text-[12px] text-ink-secondary">
                    {overview.adminPayments.auditLogs.slice(0, 15).map((log) => (
                      <li key={log.id} className="flex items-baseline justify-between gap-2">
                        <span className="truncate"><strong className="text-ink">{log.action}</strong> · {log.actorEmail}</span>
                        <time className="shrink-0 tabular-nums text-ink-tertiary">{new Date(log.createdAt).toLocaleString(intlLocale())}</time>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolPage>
  );
}
