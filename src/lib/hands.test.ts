import { describe, expect, it } from "vitest";

import {
  HANDS_INSTALL_COMMAND,
  HANDS_MCP_ARGS,
  HANDS_PRODUCT_NAME,
  HANDS_UPSTREAM_PACKAGE,
  HANDS_UPSTREAM_URL,
  handsServerDraft,
  handsSetup,
  handsSupportFor,
} from "./hands";

describe("Mr.bot Hands", () => {
  it("is offered on the three platforms the upstream tool supports, and refused nowhere else", () => {
    for (const platform of ["win32", "darwin", "linux"]) expect(handsSupportFor(platform).supported, platform).toBe(true);
    const refused = handsSupportFor("freebsd");
    expect(refused.supported).toBe(false);
    expect(refused.reason).toContain("freebsd");
  });

  it("starts the upstream MCP server over stdio under a name that is Mr.bot's own", () => {
    const draft = handsServerDraft();
    expect(draft.name).toBe(HANDS_PRODUCT_NAME);
    expect(draft.name).toContain("Mr.bot");
    expect(draft.transport).toBe("stdio");
    expect(draft.command).toBe(HANDS_UPSTREAM_PACKAGE);
    expect(draft.args).toBe(HANDS_MCP_ARGS.join(" "));
  });

  it("names the upstream project, so the licence and the source are traceable", () => {
    const setup = handsSetup();
    expect(setup.upstreamUrl).toBe(HANDS_UPSTREAM_URL);
    expect(setup.command).toBe(HANDS_UPSTREAM_PACKAGE);
    expect(setup.args).toEqual([...HANDS_MCP_ARGS]);
    expect(setup.install).toBe(HANDS_INSTALL_COMMAND);
  });

  it("says plainly that what it reads can contain private desktop content", () => {
    expect(handsSetup().privacy).toMatch(/private desktop content/);
  });
});
