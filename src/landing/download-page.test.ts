import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL("../../", import.meta.url);
const view = readFileSync(new URL("src/landing/DownloadPageView.tsx", root), "utf8");
const landing = readFileSync(new URL("src/landing/LandingPage.tsx", root), "utf8");

describe("download page", () => {
  it("renders a real download anchor whenever the installer resolves", () => {
    expect(view).toContain("href={href}");
    expect(view).toContain("download={filename}");
    expect(view).toContain("bg-[#3ecf8e]");
  });

  it("never leaves the page without a way to reach the installer", () => {
    expect(view).toContain("GITHUB_RELEASES");
    expect(view).toContain("https://github.com/Mrcutekiller/Mr.bot/releases/latest");
  });

  it("passes the android entry through to both download surfaces", () => {
    const androidProps = landing.match(/android=\{status\?\.android\}/g) ?? [];
    expect(androidProps).toHaveLength(2);
  });

  it("offers a download path in the hero, not only further down the page", () => {
    expect(landing).toContain('href={windowsHref ?? "/download"}');
  });
});
