import { describe, expect, it } from "vitest";

import { asksToBuildSite, siteTitle } from "./build-intent";
import { buildDocument, BUILD_STEPS } from "./build-page";

describe("a line that asks for a site", () => {
  it("opens the pane for the ways a person asks for one", () => {
    for (const line of [
      "build me a website for my bakery",
      "make a landing page for my app",
      "create a web app that tracks expenses",
      "design a portfolio site",
      "build a website",
      "update my website",
      "redesign the landing page",
      "code me a homepage",
    ]) expect(asksToBuildSite(line), line).toBe(true);
  });

  it("leaves ordinary talk about sites alone", () => {
    for (const line of [
      "what is a website",
      "why is my site slow",
      "fix my DNS",
      "how do websites work",
      "read this page",
      "what does this website do",
      "the website is down",
    ]) expect(asksToBuildSite(line), line).toBe(false);
  });

  it("names the page from the person's own words", () => {
    expect(siteTitle("build me a website for my bakery")).toBe("Bakery");
    expect(siteTitle("make a landing page called Bright Bakery")).toBe("Bright Bakery");
    expect(siteTitle("build a website")).toBe("Your page");
  });
});

describe("the page as it is built", () => {
  it("starts with nothing and ends with a whole page", () => {
    const first = buildDocument(0, "Bakery");
    expect(first).toContain("<body></body>");
    const last = buildDocument(BUILD_STEPS.length, "Bakery");
    expect(last).toContain("<header>");
    expect(last).toContain('class="hero"');
    expect(last).toContain("<section>");
    expect(last).toContain("<footer>");
  });

  it("adds one part at a time, in the order the steps explain", () => {
    const at = (step: number) => buildDocument(step, "Bakery");
    expect(at(0)).not.toContain("<header");
    expect(at(1)).toContain("<header");
    expect(at(1)).not.toContain('class="hero"');
    expect(at(2)).toContain('class="hero"');
    expect(at(2)).not.toContain("<section");
    expect(at(3)).toContain("<section");
    expect(at(3)).not.toContain("<footer");
    expect(at(6)).toContain("<footer");
  });
  it("is a wireframe until the colours and type land, then a styled page", () => {
    expect(buildDocument(4, "Bakery")).toContain("border:1px dashed");
    expect(buildDocument(5, "Bakery")).toContain("font:16px/1.6 system-ui");
    expect(buildDocument(5, "Bakery")).not.toContain("border:1px dashed");
  });

  it("never runs past its last step", () => {
    expect(buildDocument(99, "Bakery")).toBe(buildDocument(BUILD_STEPS.length, "Bakery"));
    expect(buildDocument(-5, "Bakery")).toBe(buildDocument(0, "Bakery"));
  });

  it("puts the person's title in the page, escaped as text", () => {
    expect(buildDocument(2, "Bright Bakery")).toContain("<h1>Bright Bakery</h1>");
  });

  it("explains every step in plain words, with no code in them", () => {
    for (const step of BUILD_STEPS) {
      expect(step.title.length).toBeGreaterThan(3);
      expect(step.body.length).toBeGreaterThan(30);
      expect(step.body).not.toMatch(/[<>{}$]|=>|;\s*$/);
    }
  });
});
