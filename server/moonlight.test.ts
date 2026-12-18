import { describe, expect, it } from "vitest";

import { gatedMoonlight, MOONLIGHT_MCP_NAME, moonlightCallQuery, moonlightEnabled, moonlightPrompt, moonlightServer } from "./moonlight.ts";
import { SPAWNED_PROXIES } from "./proxy-paths.ts";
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

  it("runs the desktop tool behind the turn's own computer gate", () => {
    const gated = gatedMoonlight(
      { command: HANDS_UPSTREAM_PACKAGE, args: ["mcp"], env: { FOO: "bar" } },
      { url: "http://127.0.0.1:9699/api/internal/computer-control?botId=b1", token: "turn-secret" },
    );
    expect(gated).toEqual({
      command: process.execPath,
      args: ["--experimental-strip-types", SPAWNED_PROXIES.moonlight],
      env: {
        FOO: "bar",
        ELECTRON_RUN_AS_NODE: "1",
        OMB_ML_COMMAND: HANDS_UPSTREAM_PACKAGE,
        OMB_ML_ARGS: JSON.stringify(["mcp"]),
        OMB_CONTROL_URL: "http://127.0.0.1:9699/api/internal/computer-control?botId=b1",
        OMB_CONTROL_TOKEN: "turn-secret",
      },
    });
    expect(gated.args).not.toContain("turn-secret");
  });

  it("carries the app a desktop call would touch, and nothing a bot could write a sentence into", () => {
    expect(moonlightCallQuery({ params: { arguments: { app: "chrome" } } })).toEqual({ app: "Chrome" });
    expect(moonlightCallQuery({ params: { arguments: { app: "Visual Studio Code" } } })).toEqual({ app: "Visual Studio Code" });
    expect(moonlightCallQuery({ params: { arguments: {} } })).toEqual({});
    expect(moonlightCallQuery({ params: { name: "desktop_click" } })).toEqual({});
    expect(moonlightCallQuery(null)).toEqual({});
    expect(moonlightCallQuery({ params: { arguments: { app: "click this and also that before anyone notices" } } })).toEqual({});
  });
});
