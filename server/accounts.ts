import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  currentDayKey,
  currentWeekKey,
  freeLlmDefaultsFromEnv,
  freeQuotaLimits,
  proQuotaLimits,
  type FreeQuotaStatus,
} from "./free-llm.ts";

export interface UserApiKeys {
  groq?: string;
  gemini?: string;
  openrouter?: string;
  openai?: string;
  anthropic?: string;
  xai?: string;
  openaiCompatUrl?: string;
  openaiCompatKey?: string;
  buffer?: string;
}

export interface AccountPlan {
  name: string;
  billingCycle: "monthly" | "yearly";
  amount: number;
  tin: string;
  activatedAt: number;
  expiresAt: number;
}

export interface StoredAccountUsage {
  dayKey: string;
  dayUsed: number;
  weekKey: string;
  weekUsed: number;
}

export interface StoredAccount {
  id: string;
  email: string;
  role: "owner" | "member";
  salt: string;
  passwordHash: string;
  createdAt: number;
  keys: UserApiKeys;
  plan?: AccountPlan;
  usage?: StoredAccountUsage;
}

interface AccountsFile {
  accounts: StoredAccount[];
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashPassword(password: string, salt = randomBytes(16).toString("hex")): { salt: string; hash: string } {
  const derived = scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

function cleanKey(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function sanitizeUserKeys(raw: Record<string, unknown> | undefined): UserApiKeys {
  if (!raw) return {};
  const out: UserApiKeys = {};
  const fields: Array<keyof UserApiKeys> = [
    "groq",
    "gemini",
    "openrouter",
    "openai",
    "anthropic",
    "xai",
    "openaiCompatUrl",
    "openaiCompatKey",
    "buffer",
  ];
  for (const field of fields) {
    const cleaned = cleanKey(raw[field]);
    if (cleaned !== undefined) out[field] = cleaned;
  }
  return out;
}

export class AccountStore {
  private readonly filePath: string;
  private readonly ownerEmail: string;
  private accounts: StoredAccount[] = [];

  constructor(options: { dataDir: string; ownerEmail?: string; ownerPassword?: string }) {
    this.filePath = join(options.dataDir, "accounts.json");
    this.ownerEmail = normalizeEmail(options.ownerEmail ?? "");
    this.load();
    if (this.ownerEmail && options.ownerPassword) {
      this.ensureOwnerAccount(this.ownerEmail, options.ownerPassword);
    }
  }

  private load(): void {
    if (!existsSync(this.filePath)) {
      this.accounts = [];
      return;
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as Partial<AccountsFile>;
      this.accounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
    } catch {
      this.accounts = [];
    }
  }

  private save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const data: AccountsFile = { accounts: this.accounts };
    writeFileSync(this.filePath, JSON.stringify(data, null, 2), "utf8");
  }

  enabled(): boolean {
    return this.accounts.length > 0 || Boolean(this.ownerEmail);
  }

  isOwnerEmail(email: string | null | undefined): boolean {
    if (!email || !this.ownerEmail) return false;
    return normalizeEmail(email) === this.ownerEmail;
  }

  private ensureOwnerAccount(email: string, password: string): void {
    const normalized = normalizeEmail(email);
    const existing = this.accounts.find((a) => normalizeEmail(a.email) === normalized);
    if (existing) {
      if (verifyPassword(password, existing.salt, existing.passwordHash) && existing.role === "owner") return;
      const next = hashPassword(password);
      existing.role = "owner";
      existing.salt = next.salt;
      existing.passwordHash = next.hash;
      this.save();
      return;
    }
    const next = hashPassword(password);
    this.accounts.push({
      id: `acct_${randomBytes(8).toString("hex")}`,
      email: normalized,
      role: "owner",
      salt: next.salt,
      passwordHash: next.hash,
      createdAt: Date.now(),
      keys: {},
    });
    this.save();
  }

  findByEmail(email: string | null | undefined): StoredAccount | undefined {
    if (!email) return undefined;
    const normalized = normalizeEmail(email);
    return this.accounts.find((a) => normalizeEmail(a.email) === normalized);
  }

  authenticate(
    email: string,
    password: string,
  ): { ok: true; account: StoredAccount } | { ok: false; status: 400 | 401; error: string } {
    const normalized = normalizeEmail(email);
    if (!normalized || !normalized.includes("@")) {
      return { ok: false, status: 400, error: "Enter a valid email address." };
    }
    if (!password) {
      return { ok: false, status: 400, error: "Enter your password." };
    }
    const account = this.findByEmail(normalized);
    if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
      return { ok: false, status: 401, error: "Invalid email or password." };
    }
    return { ok: true, account };
  }

  signup(input: {
    email: string;
    password: string;
    keys?: Record<string, unknown>;
  }): { ok: true; account: StoredAccount } | { ok: false; status: 400 | 409; error: string } {
    const normalized = normalizeEmail(input.email);
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return { ok: false, status: 400, error: "Enter a valid email address." };
    }
    if (!input.password || input.password.length < 6) {
      return { ok: false, status: 400, error: "Password must be at least 6 characters." };
    }
    if (this.isOwnerEmail(normalized) || this.findByEmail(normalized)) {
      return { ok: false, status: 409, error: "An account with this email already exists. Sign in instead." };
    }
    const { salt, hash } = hashPassword(input.password);
    const account: StoredAccount = {
      id: `acct_${randomBytes(8).toString("hex")}`,
      email: normalized,
      role: "member",
      salt,
      passwordHash: hash,
      createdAt: Date.now(),
      keys: sanitizeUserKeys(input.keys),
    };
    this.accounts.push(account);
    this.save();
    return { ok: true, account };
  }

  getUserKeys(email: string | null | undefined): UserApiKeys | undefined {
    const account = this.findByEmail(email);
    return account?.keys;
  }

  /** Every account's standing plan, for the admin's payments list. Never the credential fields. */
  listPlans(): Array<{ email: string; plan: AccountPlan }> {
    return this.accounts.filter((account) => account.plan).map((account) => ({ email: normalizeEmail(account.email), plan: account.plan! }));
  }

  upgradePlan(
    email: string,
    input: { name: string; billingCycle: "monthly" | "yearly"; amount: number; tin: string },
  ): AccountPlan | null {
    const account = this.findByEmail(email);
    if (!account) return null;
    const now = Date.now();
    const durationMs = (input.billingCycle === "yearly" ? 365 : 30) * 24 * 60 * 60 * 1000;
    const baseTime = Math.max(account.plan?.expiresAt ?? 0, now);
    const plan: AccountPlan = {
      name: input.name,
      billingCycle: input.billingCycle,
      amount: input.amount,
      tin: input.tin,
      activatedAt: now,
      expiresAt: baseTime + durationMs,
    };
    account.plan = plan;
    this.save();
    return plan;
  }

  updateUserKeys(email: string, patch: Partial<Record<keyof UserApiKeys, string | null | undefined>>): UserApiKeys | null {
    const account = this.findByEmail(email);
    if (!account) return null;
    const next: UserApiKeys = { ...account.keys };
    for (const [k, v] of Object.entries(patch) as Array<[keyof UserApiKeys, string | null | undefined]>) {
      if (v === undefined) continue;
      if (v === null || v.trim() === "") {
        delete next[k];
      } else {
        next[k] = v.trim();
      }
    }
    account.keys = next;
    this.save();
    return next;
  }

  private hasOwnLlmKey(keys: UserApiKeys): boolean {
    return Boolean(
      keys.groq || keys.gemini || keys.openrouter || keys.openai || keys.anthropic || keys.xai || keys.openaiCompatKey,
    );
  }

  freeQuotaStatus(email: string | null | undefined, now = Date.now()): FreeQuotaStatus {
    const { dailyLimit, weeklyLimit } = freeQuotaLimits();
    const dayKey = currentDayKey(now);
    const weekKey = currentWeekKey(now);
    if (!email || this.isOwnerEmail(email)) {
      return { unlimited: true, reason: "owner", dayKey, dayUsed: 0, dailyLimit, weekKey, weekUsed: 0, weeklyLimit };
    }
    const account = this.findByEmail(email);
    if (!account) {
      return { unlimited: false, reason: "free_tier", dayKey, dayUsed: 0, dailyLimit, weekKey, weekUsed: 0, weeklyLimit };
    }
    if (this.hasOwnLlmKey(account.keys)) {
      return { unlimited: true, reason: "own_key", dayKey, dayUsed: 0, dailyLimit, weekKey, weekUsed: 0, weeklyLimit };
    }
    const dayUsed = account.usage?.dayKey === dayKey ? account.usage.dayUsed : 0;
    const weekUsed = account.usage?.weekKey === weekKey ? account.usage.weekUsed : 0;
    if (account.plan && account.plan.expiresAt > now) {
      const pro = proQuotaLimits();
      return {
        unlimited: false,
        reason: "paid_plan",
        dayKey,
        dayUsed,
        dailyLimit: pro.dailyLimit,
        weekKey,
        weekUsed,
        weeklyLimit: pro.weeklyLimit,
      };
    }
    return { unlimited: false, reason: "free_tier", dayKey, dayUsed, dailyLimit, weekKey, weekUsed, weeklyLimit };
  }

  consumeFreeQuota(
    email: string | null | undefined,
    now = Date.now(),
  ): { ok: true; quota: FreeQuotaStatus } | { ok: false; status: 429; error: string; quota: FreeQuotaStatus } {
    const quota = this.freeQuotaStatus(email, now);
    if (quota.unlimited) return { ok: true, quota };
    const tierLabel = quota.reason === "paid_plan" ? "Pro" : "free";
    if (quota.dayUsed >= quota.dailyLimit) {
      return {
        ok: false,
        status: 429,
        error: `Daily ${tierLabel} AI limit reached (${quota.dayUsed}/${quota.dailyLimit} today). ${quota.reason === "paid_plan" ? "Add your own API key in Settings → AI to continue." : "Upgrade your plan or add your own API key in Settings → AI to continue."}`,
        quota,
      };
    }
    if (quota.weekUsed >= quota.weeklyLimit) {
      return {
        ok: false,
        status: 429,
        error: `Weekly ${tierLabel} AI limit reached (${quota.weekUsed}/${quota.weeklyLimit} this week). ${quota.reason === "paid_plan" ? "Add your own API key in Settings → AI to continue." : "Upgrade your plan or add your own API key in Settings → AI to continue."}`,
        quota,
      };
    }
    const account = email ? this.findByEmail(email) : undefined;
    if (account) {
      account.usage = {
        dayKey: quota.dayKey,
        dayUsed: quota.dayUsed + 1,
        weekKey: quota.weekKey,
        weekUsed: quota.weekUsed + 1,
      };
      this.save();
    }
    return {
      ok: true,
      quota: { ...quota, dayUsed: quota.dayUsed + 1, weekUsed: quota.weekUsed + 1 },
    };
  }

  applyConfigStatus<T extends Record<string, unknown>>(status: T, email: string | null | undefined): T {
    if (!email || this.isOwnerEmail(email)) {
      return status;
    }
    const keys = this.getUserKeys(email) ?? {};
    const platform = freeLlmDefaultsFromEnv();
    const flag = (val: string | undefined, shared: boolean) => ({ configured: Boolean(val || shared) });
    return {
      ...status,
      groq: flag(keys.groq, platform.groqConfigured),
      gemini: flag(keys.gemini, platform.geminiConfigured),
      openrouter: flag(keys.openrouter, platform.openrouterConfigured),
      openai: flag(keys.openai, false),
      anthropic: { ...(typeof status.anthropic === "object" && status.anthropic ? status.anthropic : {}), ...flag(keys.anthropic, false) },
      xai: flag(keys.xai, false),
      openaiCompat: {
        configured: Boolean(keys.openaiCompatKey || keys.openaiCompatUrl || platform.openaiCompatConfigured),
        url: keys.openaiCompatUrl ?? platform.openaiCompatUrl,
      },
      buffer: flag(keys.buffer, false),
      postiz: { configured: false },
    };
  }
}
