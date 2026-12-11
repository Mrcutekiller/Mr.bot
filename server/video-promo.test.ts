import { describe, expect, it } from "vitest";

import { buildStillSceneArgs, referenceTimestamps, renderProductPromo } from "./video-promo.ts";

describe("product promo scenes", () => {
  it("animates real screenshots into the selected short-form frame", () => {
    const args = buildStillSceneArgs("screen.png", "scene.mp4", 4, "9:16");

    expect(args).toContain("-loop");
    expect(args).toContain("1");
    expect(args).toContain("screen.png");
    expect(args).toContain("-t");
    expect(args).toContain("4");
    expect(args.join(" ")).toContain("scale=1080:1920");
    expect(args.join(" ")).toContain("zoompan=");
    expect(args.at(-1)).toBe("scene.mp4");
  });

  it("supports landscape and square captures without changing the source", () => {
    expect(buildStillSceneArgs("site.webp", "site.mp4", 5, "16:9").join(" ")).toContain("scale=1920:1080");
    expect(buildStillSceneArgs("site.webp", "site.mp4", 5, "1:1").join(" ")).toContain("scale=1080:1080");
  });

  it("samples reference videos near the beginning, middle, and end", () => {
    referenceTimestamps(38).forEach((time, index) => {
      expect(time).toBeCloseTo([6.84, 19, 31.16][index]!, 8);
    });
    expect(referenceTimestamps(1)).toEqual([0.18, 0.5, 0.82]);
  });

  it("rejects promos without enough real product scenes before invoking ffmpeg", async () => {
    await expect(renderProductPromo({
      scenes: [
        { path: "one.png", durationSeconds: 5 },
        { path: "two.png", durationSeconds: 5 },
      ],
      outDir: "out",
      hook: "A real product benefit",
      callToAction: "Try it today",
    })).rejects.toThrow("3 to 8 real product screens");
  });
});
