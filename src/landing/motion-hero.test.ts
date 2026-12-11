import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const root = new URL("../../", import.meta.url);
const page = readFileSync(new URL("public/landing/index.html", root), "utf8");

describe("motion hero", () => {
  it("never scrolls: the page is pinned to the viewport", () => {
    expect(page).toContain("html,body{height:100%;overflow:hidden}");
  });

  it("captures every way a person can move through it", () => {
    expect(page).toContain('"wheel"');
    expect(page).toContain('"touchstart"');
    expect(page).toContain('"touchend"');
    expect(page).toContain('"keydown"');
    expect(page).toContain('{ passive: false }');
  });

  it("uses the real product's own screens, never invented UI", () => {
    // The three case screens are the product's own recordings, served from the R2 bucket.
    expect(page).toContain("pub-86dc5b5484314368ac5436a674b0d919.r2.dev");
    expect(page).toContain("vell-lookbook.mp4");
    expect(page).toContain("vasari-vhs-hero.mp4");
    expect(page).toContain("living-portrait-hero.mp4");
  });

  it("plays only one screen video at a time", () => {
    expect(page).toContain("function playOnly(");
    expect(page).toContain("if (k !== i){ try { v.pause(); } catch(e){} }");
  });

  it("honours reduced motion instead of animating anyway", () => {
    expect(page).toContain("prefers-reduced-motion: reduce");
    expect(page).toContain("var RM = window.matchMedia");
    expect(page).toContain("var D = function(ms){ return RM ? 0 : ms; };");
  });

  it("sizes itself from the layout viewport, not device pixels", () => {
    // innerWidth reports device pixels under emulation, which broke the phone layout.
    expect(page).toContain("document.documentElement.clientWidth || window.innerWidth");
  });

  it("carries the Mr.bot copy, not the placeholder brand", () => {
    expect(page).toContain("MR.BOT");
    expect(page).toContain("does the work");
    expect(page).toContain("scroll into the work");
    expect(page).not.toContain("HALDOREN");
    expect(page).not.toContain("motion-design");
  });

  it("is a single file with no build step and no framework", () => {
    expect(page).not.toContain("<script src=");
    expect(page).not.toContain("react");
    expect(page).toContain("<style>");
  });
});
