import { describe, expect, it } from "vitest";

import { spokenDoneLine } from "./spoken-done";

describe("spokenDoneLine", () => {
  it("is short enough to say before the person moves on", () => {
    for (const outcome of ["success", "error"] as const) {
      const line = spokenDoneLine(outcome, 3);
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(12);
      expect(line.length).toBeLessThan(90);
    }
  });

  it("never answers with corporate filler", () => {
    for (const seed of [0, 1, 2, 7, 11]) {
      const line = spokenDoneLine("success", seed).toLowerCase();
      expect(line).not.toMatch(/as an ai|i'm here to help|how can i assist|please note/);
    }
  });

  it("says a different thing when it fails than when it worked", () => {
    const success = spokenDoneLine("success", 0);
    const failure = spokenDoneLine("error", 0);
    expect(success).not.toBe(failure);
  });

  it("varies between turns rather than repeating one line", () => {
    const lines = new Set([0, 1, 2, 3, 4, 5].map((seed) => spokenDoneLine("success", seed)));
    expect(lines.size).toBeGreaterThan(1);
  });
});
