import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AccountStore } from "./accounts.ts";

describe("free LLM access and daily/weekly quota for new users", () => {
  const dirs: string[] = [];

  function tempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "mrbot-free-llm-"));
    dirs.push(dir);
    return dir;
  }

  afterEach(() => {
    delete process.env.MRBOT_FREE_DAILY_LIMIT;
    delete process.env.MRBOT_FREE_WEEKLY_LIMIT;
    delete process.env.MRBOT_PRO_DAILY_LIMIT;
    delete process.env.MRBOT_PRO_WEEKLY_LIMIT;
    delete process.env.FREE_LLM_API_URL;
    delete process.env.FREEMODEL_API_KEY;
    delete process.env.FREEMODEL_API_URL;
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it("exposes configured FreeModel, FreeLLMAPI, Groq, Gemini, and OpenRouter models to Free and Pro users", () => {
    process.env.FREEMODEL_API_KEY = "fm_test_key";
    process.env.GROQ_API_KEY = "gsk_shared_test";
    process.env.GEMINI_API_KEY = "AIza_shared_test";
    process.env.OPENROUTER_API_KEY = "sk-or_shared_test";
    const store = new AccountStore({ dataDir: tempDir() });
    const created = store.signup({ email: "newbie@example.test", password: "password123" });
    expect(created.ok).toBe(true);

    const status = store.applyConfigStatus(
      {
        groq: { configured: false },
        gemini: { configured: true },
        openrouter: { configured: true },
        openai: { configured: true },
        anthropic: { configured: true },
        xai: { configured: true },
        openaiCompat: { configured: false, url: "" },
        buffer: { configured: true },
        postiz: { configured: true },
      },
      "newbie@example.test",
    );

    expect(status.groq).toEqual({ configured: true });
    expect(status.gemini).toEqual({ configured: true });
    expect(status.openrouter).toEqual({ configured: true });
    expect(status.openaiCompat).toEqual({ configured: true, url: "https://api.freemodel.app/v1" });
    // Private owner-only providers stay hidden unless the user brings their own key
    expect(status.openai).toEqual({ configured: false });
    expect(store.freeQuotaStatus("newbie@example.test")).toMatchObject({ unlimited: false, reason: "free_tier", dayUsed: 0, weekUsed: 0 });
  });

  it("enforces daily and weekly limits on free-tier accounts and resets on new day/week", () => {
    process.env.MRBOT_FREE_DAILY_LIMIT = "2";
    process.env.MRBOT_FREE_WEEKLY_LIMIT = "3";
    const store = new AccountStore({ dataDir: tempDir() });
    store.signup({ email: "free@example.test", password: "password123" });

    const day1 = Date.UTC(2026, 10, 30, 10, 0, 0); // Monday
    expect(store.consumeFreeQuota("free@example.test", day1).ok).toBe(true);
    expect(store.consumeFreeQuota("free@example.test", day1).ok).toBe(true);
    const day1Third = store.consumeFreeQuota("free@example.test", day1);
    expect(day1Third.ok).toBe(false);
    if (!day1Third.ok) {
      expect(day1Third.status).toBe(429);
      expect(day1Third.error).toContain("Daily free AI limit reached");
    }

    const day2 = Date.UTC(2026, 11, 1, 10, 0, 0); // Tuesday (same week)
    expect(store.consumeFreeQuota("free@example.test", day2).ok).toBe(true); // 3rd in week
    const day2Second = store.consumeFreeQuota("free@example.test", day2);
    expect(day2Second.ok).toBe(false);
    if (!day2Second.ok) {
      expect(day2Second.status).toBe(429);
      expect(day2Second.error).toContain("Weekly free AI limit reached");
    }

    const nextWeek = Date.UTC(2026, 11, 7, 10, 0, 0); // Next Monday
    expect(store.consumeFreeQuota("free@example.test", nextWeek).ok).toBe(true);
  });

  it("grants unlimited turns for BYOK and enforces Pro limits on paid plans using platform AI", () => {
    process.env.MRBOT_FREE_DAILY_LIMIT = "1";
    process.env.MRBOT_PRO_DAILY_LIMIT = "2";
    process.env.MRBOT_PRO_WEEKLY_LIMIT = "3";
    const store = new AccountStore({ dataDir: tempDir() });
    store.signup({ email: "byok@example.test", password: "password123", keys: { groq: "gsk_own" } });
    expect(store.freeQuotaStatus("byok@example.test")).toMatchObject({ unlimited: true, reason: "own_key" });
    expect(store.consumeFreeQuota("byok@example.test").ok).toBe(true);
    expect(store.consumeFreeQuota("byok@example.test").ok).toBe(true);

    store.signup({ email: "pro@example.test", password: "password123" });
    store.upgradePlan("pro@example.test", { name: "Creator", billingCycle: "monthly", amount: 990, tin: "1234" });
    const day1 = Date.UTC(2026, 10, 30, 10, 0, 0);
    expect(store.freeQuotaStatus("pro@example.test", day1)).toMatchObject({
      unlimited: false,
      reason: "paid_plan",
      dailyLimit: 2,
      weeklyLimit: 3,
    });
    expect(store.consumeFreeQuota("pro@example.test", day1).ok).toBe(true);
    expect(store.consumeFreeQuota("pro@example.test", day1).ok).toBe(true);
    const proBlocked = store.consumeFreeQuota("pro@example.test", day1);
    expect(proBlocked.ok).toBe(false);
    if (!proBlocked.ok) {
      expect(proBlocked.status).toBe(429);
      expect(proBlocked.error).toContain("Daily Pro AI limit reached");
    }
  });
});
