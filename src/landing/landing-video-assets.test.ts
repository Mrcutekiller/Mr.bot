import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL("../../", import.meta.url);
const landing = readFileSync(new URL("src/landing/LandingPage.tsx", root), "utf8");

describe("landing page demo videos", () => {
  it("ships valid MP4 files for each referenced video", () => {
    const sources = [...landing.matchAll(/src="(\/landing\/[^"]+\.mp4)"/g)].map((match) => match[1]);
    expect(sources).toHaveLength(2);

    for (const source of sources) {
      const video = readFileSync(new URL(`public${source}`, root));
      expect(video.toString("ascii", 4, 8)).toBe("ftyp");
    }
  });
});
