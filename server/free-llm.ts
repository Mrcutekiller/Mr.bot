/**
 * Shared Free LLM (https://github.com/tashfeenahmed/freellmapi) & platform AI quota helpers.
 * New accounts can select any configured platform AI model (FreeLLMAPI, Groq, Gemini, OpenRouter)
 * within daily and weekly limits, or bring their own API keys / upgrade for unlimited usage.
 */

export const DEFAULT_FREE_DAILY_LIMIT = 15;
export const DEFAULT_FREE_WEEKLY_LIMIT = 50;
export const DEFAULT_PRO_DAILY_LIMIT = 200;
export const DEFAULT_PRO_WEEKLY_LIMIT = 1000;
export const DEFAULT_FREEMODEL_API_URL = "https://api.freemodel.dev/v1";
export const DEFAULT_INFERWAY_API_URL = "https://api.inferway.ai/v1";
export const DEFAULT_SUBQ_API_URL = "https://api.subq.ai/v1";
/** Pirouter's free tier, OpenAI-compatible, used as one of the shared free-LLM sources. */
export const DEFAULT_PIROUTER_API_URL = "https://api.pirouter.ai/v1";
export const FREE_LLM_REPO_URL = "https://github.com/tashfeenahmed/freellmapi";

export interface FreeQuotaStatus {
  unlimited: boolean;
  reason: "owner" | "paid_plan" | "own_key" | "free_tier";
  dayKey: string;
  dayUsed: number;
  dailyLimit: number;
  weekKey: string;
  weekUsed: number;
  weeklyLimit: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function freeQuotaLimits(env: NodeJS.ProcessEnv = process.env): { dailyLimit: number; weeklyLimit: number } {
  return {
    dailyLimit: parsePositiveInt(env.MRBOT_FREE_DAILY_LIMIT, DEFAULT_FREE_DAILY_LIMIT),
    weeklyLimit: parsePositiveInt(env.MRBOT_FREE_WEEKLY_LIMIT, DEFAULT_FREE_WEEKLY_LIMIT),
  };
}

export function proQuotaLimits(env: NodeJS.ProcessEnv = process.env): { dailyLimit: number; weeklyLimit: number } {
  return {
    dailyLimit: parsePositiveInt(env.MRBOT_PRO_DAILY_LIMIT, DEFAULT_PRO_DAILY_LIMIT),
    weeklyLimit: parsePositiveInt(env.MRBOT_PRO_WEEKLY_LIMIT, DEFAULT_PRO_WEEKLY_LIMIT),
  };
}

export function currentDayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function currentWeekKey(now = Date.now()): string {
  const date = new Date(now);
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function freeLlmDefaultsFromEnv(env: NodeJS.ProcessEnv = process.env): {
  openaiCompatUrl: string;
  openaiCompatConfigured: boolean;
  groqConfigured: boolean;
  geminiConfigured: boolean;
  openrouterConfigured: boolean;
  pirouterConfigured: boolean;
} {
  const freemodelKey = (env.FREEMODEL_API_KEY ?? "").trim();
  const freemodelUrl = (env.FREEMODEL_API_URL ?? "").trim() || (freemodelKey ? DEFAULT_FREEMODEL_API_URL : "");
  const inferwayKey = (env.INFERWAY_API_KEY ?? "").trim();
  const inferwayUrl = (env.INFERWAY_API_URL ?? "").trim() || (inferwayKey ? DEFAULT_INFERWAY_API_URL : "");
  const subqKey = (env.SUBQ_API_KEY ?? "").trim();
  const subqUrl = (env.SUBQ_API_URL ?? "").trim() || (subqKey ? DEFAULT_SUBQ_API_URL : "");
  const openaiCompatUrl = (env.FREE_LLM_API_URL ?? env.OPENAI_COMPAT_URL ?? inferwayUrl ?? subqUrl ?? freemodelUrl).trim();
  const openaiCompatKey = (env.FREE_LLM_API_KEY ?? env.OPENAI_COMPAT_API_KEY ?? inferwayKey ?? subqKey ?? freemodelKey).trim();
  return {
    openaiCompatUrl,
    openaiCompatConfigured: Boolean(openaiCompatUrl || openaiCompatKey),
    groqConfigured: Boolean(env.GROQ_API_KEY?.trim()),
    geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
    openrouterConfigured: Boolean(env.OPENROUTER_API_KEY?.trim()),
    pirouterConfigured: Boolean(env.PIROUTER_API_KEY?.trim() ?? env.OMB_PIROUTER_API_KEY?.trim()),
  };
}
