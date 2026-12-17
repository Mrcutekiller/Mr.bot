import { describe, expect, it } from "vitest";

import { MOONLIGHT_MCP_NAME, moonlightEnabled, moonlightPrompt, moonlightServer } from "./moonlight.ts";
import { HANDS_UPSTREAM_PACKAGE } from "../src/lib/hands.ts";

describe("MOONLIGHT", () => {
  it("is off unless the person switched it on", () => {
    expect(moonlightEnabled(undefined)).toBe(false);
    expect(moonlightEnabled({})).toBe(false);
    expect(moonlightEnabled({ moonlight: false })).toBe(false);
    expect(moonlightEnabled({ moonlight: true })).toBe(true);
  });

  it("gives the bots the desktop tool, and nothing at all when it is off", () => {
    expect(moonlightServer({ moonlight: true }, "win32")).toEqual({
      command: HANDS_UPSTREAM_PACKAGE,
      args: ["mcp"],
      env: {},
    });
    expect(moonlightServer({}, "win32")).toBeNull();
  });

  it("offers a read-only mode for someone who wants sight without hands", () => {
    const server = moonlightServer({ moonlight: true }, "win32", true);
    expect(server?.args).toEqual(["mcp", "--read-only"]);
  });

  it("is not offered where the OS accessibility tree cannot be reached", () => {
    expect(moonlightServer({ moonlight: true }, "freebsd")).toBeNull();
  });

  it("tells the bot to observe, act, verify, and never retry blindly", () => {
    const prompt = moonlightPrompt({ moonlight: true })!;
    expect(prompt).toContain("desktop_snapshot");
    expect(prompt).toMatch(/verify|read the result back/i);
    expect(prompt).toMatch(/disposition\.retry/);
  });

  it("says nothing when it is off, so no bot is told about a tool it cannot use", () => {
    expect(moonlightPrompt({})).toBeNull();
    expect(moonlightPrompt(undefined)).toBeNull();
  });

  it("names the server the same way everywhere", () => {
    expect(MOONLIGHT_MCP_NAME).toBe("moonlight");
  });
});
