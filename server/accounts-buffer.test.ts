import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AccountStore } from "./accounts.ts";
import { createBufferPost, listBufferChannels } from "./buffer-tools.ts";

describe("AccountStore & key isolation", () => {
  const dirs: string[] = [];

  afterEach(() => {
    while (dirs.length) {
      const dir = dirs.pop()!;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("seeds the owner account from env and restricts owner keys to the owner email", () => {
    const dir = mkdtempSync(join(tmpdir(), "mrbot-accounts-"));
    dirs.push(dir);
    const store = new AccountStore({
      dataDir: dir,
      ownerEmail: "birukf37@gmail.com",
      ownerPassword: "test-password-123",
    });

    expect(store.isOwnerEmail("birukf37@gmail.com")).toBe(true);
    expect(store.isOwnerEmail("BIRUKF37@GMAIL.COM")).toBe(true);
    expect(store.isOwnerEmail("other@example.com")).toBe(false);

    const ownerAuth = store.authenticate("birukf37@gmail.com", "test-password-123");
    expect(ownerAuth.ok).toBe(true);
    if (ownerAuth.ok) expect(ownerAuth.account.role).toBe("owner");

    const badAuth = store.authenticate("birukf37@gmail.com", "wrong");
    expect(badAuth.ok).toBe(false);

    const signup = store.signup({
      email: "friend@example.com",
      password: "friend-password",
      keys: { groq: "gsk_friend" },
    });
    expect(signup.ok).toBe(true);

    const ownerStatus = {
      groq: { configured: true },
      gemini: { configured: true },
      openrouter: { configured: true },
      buffer: { configured: true },
      openaiCompat: { configured: true, url: "https://ollama.com/v1" },
    };

    expect(store.applyConfigStatus(ownerStatus, "birukf37@gmail.com")).toEqual(ownerStatus);
    expect(store.applyConfigStatus(ownerStatus, "friend@example.com")).toEqual({
      groq: { configured: true },
      gemini: { configured: false },
      openrouter: { configured: false },
      openai: { configured: false },
      anthropic: { configured: false },
      xai: { configured: false },
      openaiCompat: { configured: false, url: "" },
      buffer: { configured: false },
      postiz: { configured: false },
    });

    const upgraded = store.upgradePlan("friend@example.com", {
      name: "Pro Autopilot",
      billingCycle: "yearly",
      amount: 14400,
      tin: "FT26330ABC12",
    });
    expect(upgraded?.name).toBe("Pro Autopilot");
    expect(upgraded?.billingCycle).toBe("yearly");
    expect(upgraded!.expiresAt).toBeGreaterThan(upgraded!.activatedAt + 360 * 24 * 60 * 60 * 1000);
  });
});

describe("buffer-tools", () => {
  it("lists Buffer channels and creates posts via REST API", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes("profiles.json")) {
        return new Response(
          JSON.stringify([
            { id: "ch_1", service: "tiktok", formatted_username: "@mrbot_tok" },
            { id: "ch_2", service: "instagram", formatted_username: "@mrbot_ig" },
          ]),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          message: "One update queued.",
          updates: [{ id: "upd_1", profile_id: "ch_1", status: "buffer" }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const channels = await listBufferChannels({ token: "tok_test", fetchImpl });
    expect(channels).toHaveLength(2);
    expect(channels[0]?.service).toBe("tiktok");

    const post = await createBufferPost({
      token: "tok_test",
      channelIds: ["ch_1", "ch_2"],
      text: "New AI clip!",
      fetchImpl,
    });
    expect(post.ok).toBe(true);
    expect(post.updates?.[0]?.id).toBe("upd_1");
  });
});
