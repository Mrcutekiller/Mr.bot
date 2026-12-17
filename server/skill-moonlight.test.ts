import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBundledSkills, selectBundledSkills } from "./skill-library.ts";

describe("moonlight skill", () => {
  const skills = loadBundledSkills(join(process.cwd(), "skills"));
  const guide = skills.find((skill) => skill.manifest.id === "moonlight")?.instructions ?? "";
  const ids = (text: string, capabilities: string[]) =>
    selectBundledSkills(text, capabilities, skills).map((skill) => skill.manifest.id);

  it("ships with a manifest, so the loader offers it at all", () => {
    expect(guide).toContain("MOONLIGHT");
    expect(guide).toContain("desktop_<command>");
  });

  it("mounts for desktop work only while the moonlight capability is on", () => {
    for (const text of [
      "open the desktop app and click the button it shows",
      "use moonlight to type my name into the form",
      "read the accessibility tree of the running window",
      "operate the app: click File then Save",
    ]) {
      expect(ids(text, ["moonlight"]), text).toContain("moonlight");
      expect(ids(text, []), text).not.toContain("moonlight");
    }
  });

  it("stays out of ordinary chat even with the capability on", () => {
    for (const text of [
      "write a poem about the sea",
      "summarize this PDF for me",
      "what is the weather tomorrow",
    ]) {
      expect(ids(text, ["moonlight"]), text).not.toContain("moonlight");
    }
  });
});
