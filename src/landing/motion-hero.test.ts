import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const root = new URL("../../", import.meta.url);
const page = readFileSync(new URL("public/landing/index.html", root), "utf8");
const icon = readFileSync(new URL("build/icon.svg", root), "utf8");

describe("motion hero", () => {
  it("never scrolls: the page is pinned to the viewport", () => {
    expect(page).toContain("html,body{height:100%;overflow:hidden}");
  });

  it("captures every way a person can move through it", () => {
    expect(page).toContain('"wheel"');
    expect(page).toContain('"touchstart"');
    expect(page).toContain('"touchend"');
    expect(page).toContain('"keydown"');
    expect(page).toContain("{ passive: false }");
  });

  it("shows the real before/after pair, not stock footage", () => {
    expect(page).toContain("tiktok-before.mp4");
    expect(page).toContain("tiktok-after.mp4");
    expect(page).not.toContain("vell-lookbook.mp4");
    expect(page).not.toContain("vasari-vhs-hero.mp4");
    expect(page).not.toContain("living-portrait-hero.mp4");
  });

  it("pauses the clip whenever the case layer is not showing", () => {
    expect(page).toContain("function pauseVideos()");
    expect(page).toContain('if (name !== "case"){ pauseVideos(); wbLiveStop(); setWide(false); }');
  });

  it("honours reduced motion instead of animating anyway", () => {
    expect(page).toContain("prefers-reduced-motion: reduce");
    expect(page).toContain("var RM = window.matchMedia");
    expect(page).toContain("var D = function(ms){ return RM ? 0 : ms; };");
  });

  it("keeps content visible when motion is reduced", () => {
    // Anything that only becomes visible through an animation disappears for these
    // users, so every animated block must also have a visible resting state.
    expect(page).toContain("@keyframes fill{from{opacity:0}to{opacity:1}}");
    expect(page).toContain("@keyframes draw{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}");
    expect(page).not.toContain("border-radius:5px;opacity:0}");
  });

  it("sizes itself from the layout viewport, not device pixels", () => {
    // innerWidth reports device pixels under emulation, which broke the phone layout.
    expect(page).toContain("document.documentElement.clientWidth || window.innerWidth");
  });

  it("draws the app's real mascot, not a stock photo", () => {
    // The body silhouette is the brand vector from build/icon.svg, shared by <use>.
    expect(page).toContain('id="mascot-body"');
    expect(page).toContain('href="#mascot-body"');
    expect(page).toContain("M 855.02 307.86");
    expect(icon).toContain("M 855.02 307.86");
    // The icon's own silver ramp and green accent.
    expect(page).toContain("#E6E8EB");
    expect(page).toContain("#3ECF8E");
  });

  it("carries the Mr.bot copy, not the placeholder brand", () => {
    expect(page).toContain("MR.BOT");
    expect(page).toContain("does the work");
    expect(page).toContain("scroll into the work");
    expect(page).not.toContain("HALDOREN");
    expect(page).not.toContain("motion-design");
  });

  it("sends people to the real installer", () => {
    expect(page).toContain("github.com/Mrcutekiller/Mr.bot/releases/latest");
    expect(page).toContain("download .exe");
  });

  it("offers the phone app next to the PC installer", () => {
    expect(page).toContain("download .apk");
    expect(page).toMatch(/github\.com\/Mrcutekiller\/Mr\.bot\/raw\/[^"']*\/public\/landing\/Mr\.bot\.apk/);
    expect(page).not.toContain("releases/latest/download/Mr.bot.apk");
    expect(page).toContain('id="t6"');
  });

  it("keeps the two before/after clips locked to the same moment", () => {
    expect(page).toContain("function syncVideos()");
    expect(page).toContain('vA.addEventListener("timeupdate", function(){ syncVideos(); trackProgress(); });');
  });

  it("says what the product actually does", () => {
    expect(page).toContain("WHAT IT<br>ACTUALLY DOES");
    expect(page).toContain("Edits video");
    expect(page).toContain("Builds live");
    expect(page).toContain("Talks back");
  });

  it("has five pages, each reachable from the nav", () => {
    expect(page).toContain('id="t5"');
    expect(page).toContain("what you need");
    expect(page).toContain('var STEP = ["hero", "case", "caps", "pricing", "needs"]');
    expect(page).toContain('id="t7"');
    expect(page).toContain("WHAT YOU NEED");
  });

  it("shows the four plans with their real prices", () => {
    expect(page).toContain("FOUR PLANS.<br>PAY IN BIRR.");
    expect((page.match(/class="plan[ "]/g) || []).length).toBe(4);
    expect(page).toContain("600 ETB");
    expect(page).toContain("950 ETB");
    expect(page).toContain("2,400 ETB");
    expect(page).toContain("yearly: 480 ETB/mo · 5,760/yr");
    expect(page).toContain("MOST POPULAR");
  });

  it("covers what someone needs before they download", () => {
    expect(page).toContain("Windows / Android");
    expect(page).toContain("PHONE APP");
    expect(page).toContain("No credit card");
    expect(page).toContain("only touches what you approve");
  });

  it("teaches a real topic on the whiteboard instead of doodling", () => {
    expect(page).toContain("PHOTOSYNTHESIS");
    expect(page).toContain("Chlorophyll catches the sunlight");
    expect(page).toContain("QUICK CHECK");
  });

  it("is a single file with no build step and no framework", () => {
    expect(page).not.toContain("<script src=");
    expect(page).not.toContain('from "react"');
    expect(page).not.toContain("ReactDOM");
    expect(page).toContain("<style>");
  });
});
