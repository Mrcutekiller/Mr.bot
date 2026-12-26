import { describe, expect, it } from "vitest";

import { handsProbe } from "./hands.ts";

const status = (data: object) => Promise.resolve({ stdout: JSON.stringify({ version: "2.7", ok: true, data }) });

describe("handsProbe", () => {
  it("is not offered where the OS accessibility tree cannot be reached", async () => {
    const probe = await handsProbe({ platform: "freebsd" });
    expect(probe.supported).toBe(false);
    expect(probe.installed).toBe(false);
  });

  it("reports what the machine actually has installed, with its version and permission", async () => {
    const probe = await handsProbe({
      platform: "win32",
      run: () => status({ version: "1.4.1", permissions: { accessibility: { state: "granted" } } }),
    });
    expect(probe.supported).toBe(true);
    expect(probe.installed).toBe(true);
    expect(probe.version).toBe("1.4.1");
    expect(probe.accessibility).toBe("granted");
  });

  it("says what to install when the tool is not on PATH, rather than failing quietly", async () => {
    const probe = await handsProbe({ platform: "darwin", run: () => Promise.reject(new Error("ENOENT")) });
    expect(probe.supported).toBe(true);
    expect(probe.installed).toBe(false);
    expect(probe.reason).toContain("npm install -g agent-desktop");
  });

  it("does not treat a garbled answer as installed", async () => {
    const probe = await handsProbe({ platform: "linux", run: () => Promise.resolve({ stdout: "not json" }) });
    expect(probe.installed).toBe(false);
    expect(probe.reason).toBeTruthy();
  });
});
