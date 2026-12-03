import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { normalizeTin } from "./cbe-verify.ts";
import {
  PAYMENT_INTENT_TTL_MS,
  resolveSubscriptionPlan,
  type BillingCycle,
  type PaymentProvider,
} from "./payment-config.ts";
import type { VerificationStatus } from "./payment-verification.ts";
import { writeFileAtomic } from "./atomic.ts";
import { randomUUID } from "node:crypto";

export interface PaymentIntentRecord {
  id: string;
  reference: string;
  userEmail: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  provider: PaymentProvider;
  expectedAmount: number;
  currency: "ETB";
  durationDays: number;
  status: VerificationStatus;
  screenshotPath?: string;
  fileMimeType?: string;
  fileSizeBytes?: number;
  expiresAt: string;
  activatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentVerificationRecord {
  id: string;
  paymentIntentId: string;
  screenshotPath: string;
  fileMimeType: string;
  fileSizeBytes: number;
  detectedProvider: PaymentProvider | null;
  receiptFormat: "image" | "pdf" | "html";
  qrUrl: string | null;
  transactionId: string;
  senderName: string;
  receiverName: string;
  detectedAmount: number | null;
  transactionDate: string;
  verificationStatus: VerificationStatus;
  verificationMessage: string;
  mismatches: string[];
  createdAt: string;
}

export interface UsedTransactionRecord {
  provider: PaymentProvider;
  transactionId: string;
  normalizedTransactionId: string;
  paymentIntentId: string;
  createdAt: string;
}

export interface PaymentAuditLogRecord {
  id: string;
  paymentIntentId: string | null;
  actorEmail: string;
  actorRole: "user" | "system" | "admin";
  action: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

interface PaymentStoreState {
  intents: PaymentIntentRecord[];
  verifications: PaymentVerificationRecord[];
  usedTransactions: UsedTransactionRecord[];
  auditLogs: PaymentAuditLogRecord[];
}

const STORE_FILE = "payment-verification-store.json";

export class PaymentVerificationStore {
  private readonly dataDir: string;
  private readonly filePath: string;
  private readonly receiptsDir: string;
  private readonly activeLocks = new Set<string>();
  private readonly rateHits = new Map<string, number[]>();

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.filePath = join(dataDir, STORE_FILE);
    this.receiptsDir = join(dataDir, "payment-receipts");
  }

  private load(): PaymentStoreState {
    if (!existsSync(this.filePath)) {
      return { intents: [], verifications: [], usedTransactions: [], auditLogs: [] };
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as Partial<PaymentStoreState>;
      return {
        intents: Array.isArray(parsed.intents) ? parsed.intents : [],
        verifications: Array.isArray(parsed.verifications) ? parsed.verifications : [],
        usedTransactions: Array.isArray(parsed.usedTransactions) ? parsed.usedTransactions : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      };
    } catch {
      return { intents: [], verifications: [], usedTransactions: [], auditLogs: [] };
    }
  }

  private save(state: PaymentStoreState): void {
    mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    writeFileAtomic(this.filePath, JSON.stringify(state, null, 2));
  }

  checkRateLimit(key: string, maxPerWindow = 12, windowMs = 60_000): boolean {
    const now = Date.now();
    const recent = (this.rateHits.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxPerWindow) {
      this.rateHits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.rateHits.set(key, recent);
    return true;
  }

  async withIntentLock<T>(intentId: string, fn: () => Promise<T>): Promise<{ busy: true } | { busy: false; value: T }> {
    if (this.activeLocks.has(intentId)) {
      return { busy: true };
    }
    this.activeLocks.add(intentId);
    try {
      return { busy: false, value: await fn() };
    } finally {
      this.activeLocks.delete(intentId);
    }
  }

  createIntent(input: {
    userEmail: string;
    planIdOrName: string;
    billingCycle: BillingCycle;
    provider: PaymentProvider;
  }): PaymentIntentRecord | null {
    const resolved = resolveSubscriptionPlan(input.planIdOrName, input.billingCycle);
    if (!resolved) return null;
    const state = this.load();
    const now = Date.now();
    const record: PaymentIntentRecord = {
      id: randomUUID(),
      reference: `MRB-${randomUUID().slice(0, 8).toUpperCase()}`,
      userEmail: input.userEmail.trim().toLowerCase(),
      planId: resolved.plan.id,
      planName: resolved.plan.name,
      billingCycle: input.billingCycle,
      provider: input.provider,
      expectedAmount: resolved.expectedAmount,
      currency: "ETB",
      durationDays: resolved.durationDays,
      status: "PENDING",
      expiresAt: new Date(now + PAYMENT_INTENT_TTL_MS).toISOString(),
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
    state.intents.unshift(record);
    state.auditLogs.unshift({
      id: randomUUID(),
      paymentIntentId: record.id,
      actorEmail: record.userEmail,
      actorRole: "user",
      action: "intent_created",
      detail: {
        provider: record.provider,
        planId: record.planId,
        expectedAmount: record.expectedAmount,
        billingCycle: record.billingCycle,
      },
      createdAt: record.createdAt,
    });
    this.save(state);
    return record;
  }

  getIntentForUser(intentId: string, userEmail: string): PaymentIntentRecord | null {
    const state = this.load();
    const norm = userEmail.trim().toLowerCase();
    return state.intents.find((i) => i.id === intentId && i.userEmail === norm) ?? null;
  }

  getIntentById(intentId: string): PaymentIntentRecord | null {
    const state = this.load();
    return state.intents.find((i) => i.id === intentId) ?? null;
  }

  saveReceiptUpload(input: {
    intentId: string;
    userEmail: string;
    fileBuffer: Buffer;
    mimeType: string;
    extension: string;
  }): PaymentIntentRecord | null {
    const state = this.load();
    const norm = input.userEmail.trim().toLowerCase();
    const intent = state.intents.find((i) => i.id === input.intentId && i.userEmail === norm);
    if (!intent) return null;

    const safeUserDir = norm.replace(/[^a-z0-9._-]/g, "_");
    const userFolder = join(this.receiptsDir, safeUserDir);
    mkdirSync(userFolder, { recursive: true, mode: 0o700 });
    const fileName = `${intent.id}.${input.extension.replace(/[^a-z0-9]/gi, "") || "bin"}`;
    const fullPath = join(userFolder, fileName);
    writeFileSync(fullPath, input.fileBuffer, { mode: 0o600 });

    const relativePath = `${safeUserDir}/${basename(fullPath)}`;
    intent.screenshotPath = relativePath;
    intent.fileMimeType = input.mimeType;
    intent.fileSizeBytes = input.fileBuffer.byteLength;
    intent.status = "PROCESSING";
    intent.updatedAt = new Date().toISOString();

    state.auditLogs.unshift({
      id: randomUUID(),
      paymentIntentId: intent.id,
      actorEmail: norm,
      actorRole: "user",
      action: "receipt_uploaded",
      detail: { screenshotPath: relativePath, mimeType: input.mimeType, bytes: input.fileBuffer.byteLength },
      createdAt: intent.updatedAt,
    });
    this.save(state);
    return intent;
  }

  readReceiptFile(relativePath: string): Buffer | null {
    const normalized = relativePath.replace(/\\/g, "/");
    if (normalized.includes("..")) return null;
    const fullPath = join(this.receiptsDir, normalized);
    if (!existsSync(fullPath)) return null;
    return readFileSync(fullPath);
  }

  isTransactionUsed(provider: PaymentProvider, normalizedTxnId: string): boolean {
    if (!normalizedTxnId) return false;
    const state = this.load();
    return state.usedTransactions.some(
      (entry) => entry.provider === provider && entry.normalizedTransactionId === normalizedTxnId,
    );
  }

  recordVerification(input: {
    intentId: string;
    verification: Omit<PaymentVerificationRecord, "id" | "createdAt" | "paymentIntentId">;
    actorEmail: string;
    actorRole: "user" | "system" | "admin";
  }): { intent: PaymentIntentRecord; verification: PaymentVerificationRecord } | null {
    const state = this.load();
    const intent = state.intents.find((i) => i.id === input.intentId);
    if (!intent) return null;

    const now = new Date().toISOString();
    const verification: PaymentVerificationRecord = {
      id: randomUUID(),
      paymentIntentId: intent.id,
      ...input.verification,
      createdAt: now,
    };
    state.verifications.unshift(verification);
    intent.status = verification.verificationStatus;
    intent.updatedAt = now;

    state.auditLogs.unshift({
      id: randomUUID(),
      paymentIntentId: intent.id,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      action: `verification_${verification.verificationStatus.toLowerCase()}`,
      detail: {
        transactionId: verification.transactionId,
        detectedAmount: verification.detectedAmount,
        receiverName: verification.receiverName,
        mismatches: verification.mismatches,
      },
      createdAt: now,
    });

    this.save(state);
    return { intent, verification };
  }

  markTransactionUsedAndActivated(input: {
    intentId: string;
    transactionId: string;
    actorEmail: string;
    actorRole: "system" | "admin";
  }): { ok: true; alreadyActivated: boolean; intent: PaymentIntentRecord } | { ok: false; error: string } {
    const state = this.load();
    const intent = state.intents.find((i) => i.id === input.intentId);
    if (!intent) return { ok: false, error: "Payment intent not found." };
    if (intent.status !== "VERIFIED") {
      return { ok: false, error: `Cannot activate subscription for payment in status ${intent.status}.` };
    }
    if (intent.activatedAt) {
      return { ok: true, alreadyActivated: true, intent };
    }

    const normTxn = normalizeTin(input.transactionId);
    if (!normTxn) return { ok: false, error: "Missing verified transaction ID." };

    const duplicate = state.usedTransactions.some(
      (t) => t.provider === intent.provider && t.normalizedTransactionId === normTxn,
    );
    if (duplicate) {
      state.auditLogs.unshift({
        id: randomUUID(),
        paymentIntentId: intent.id,
        actorEmail: input.actorEmail,
        actorRole: input.actorRole,
        action: "duplicate_transaction_blocked",
        detail: { provider: intent.provider, normalizedTransactionId: normTxn },
        createdAt: new Date().toISOString(),
      });
      this.save(state);
      return { ok: false, error: `Transaction ID "${input.transactionId}" has already been used.` };
    }

    const now = new Date().toISOString();
    state.usedTransactions.push({
      provider: intent.provider,
      transactionId: input.transactionId,
      normalizedTransactionId: normTxn,
      paymentIntentId: intent.id,
      createdAt: now,
    });
    intent.activatedAt = now;
    intent.updatedAt = now;

    state.auditLogs.unshift({
      id: randomUUID(),
      paymentIntentId: intent.id,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      action: "subscription_activated",
      detail: {
        provider: intent.provider,
        normalizedTransactionId: normTxn,
        planName: intent.planName,
        billingCycle: intent.billingCycle,
      },
      createdAt: now,
    });

    this.save(state);
    return { ok: true, alreadyActivated: false, intent };
  }

  getLatestVerification(intentId: string): PaymentVerificationRecord | null {
    const state = this.load();
    return state.verifications.find((v) => v.paymentIntentId === intentId) ?? null;
  }

  listAdminRecords(): {
    intents: Array<PaymentIntentRecord & { latestVerification: PaymentVerificationRecord | null }>;
    duplicateAttempts: PaymentAuditLogRecord[];
    auditLogs: PaymentAuditLogRecord[];
  } {
    const state = this.load();
    const intents = state.intents.map((intent) => ({
      ...intent,
      latestVerification: state.verifications.find((v) => v.paymentIntentId === intent.id) ?? null,
    }));
    const duplicateAttempts = state.auditLogs.filter(
      (log) => log.action === "duplicate_transaction_blocked" || JSON.stringify(log.detail).includes("already been used"),
    );
    return {
      intents,
      duplicateAttempts: duplicateAttempts.slice(0, 50),
      auditLogs: state.auditLogs.slice(0, 100),
    };
  }
}
