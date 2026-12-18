import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const landing = readFileSync(fileURLToPath(new URL("../../public/landing/index.html", import.meta.url)), "utf8");

describe("landing page downloads", () => {
  it("uses this repo's Windows installer and APK release assets", () => {
    expect(landing.match(/https:\/\/github\.com\/Mrcutekiller\/Mr\.bot\/releases\/latest\/download\/Mr\.bot\.exe/g)).toHaveLength(6);
    expect(landing.match(/https:\/\/github\.com\/Mrcutekiller\/Mr\.bot\/raw\/[^"]*\/public\/landing\/Mr\.bot\.apk/g)).toHaveLength(2);
    expect(landing).not.toContain("releases/latest/download/Mr.bot.apk");
    expect(existsSync(fileURLToPath(new URL("../../public/landing/Mr.bot.apk", import.meta.url)))).toBe(true);
    expect(landing).not.toContain("instabox.tech/downloads/Mr.bot.exe");
    expect(landing).not.toContain("milind-soni/OpenMausBot/releases/latest/download/OpenMausBot-setup.exe");
  });
});
