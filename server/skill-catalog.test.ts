import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBundledSkills, selectBundledSkills } from "./skill-library.ts";

describe("bundled skill catalog", () => {
  const root = join(process.cwd(), "skills");
  const skillDirs = readdirSync(root).filter((name) => existsSync(join(root, name, "SKILL.md")));
  const skills = loadBundledSkills(root);

  it("loads every skill folder, so no folder is silently dead", () => {
    const missing = skillDirs.filter((dir) => !existsSync(join(root, dir, "manifest.json")));
    expect(missing).toEqual([]);
    expect(skills.map((skill) => skill.manifest.id).sort()).toEqual([...skillDirs].sort());
  });

  it("mounts each skill for a turn containing its own trigger phrase", () => {
    for (const skill of skills) {
      const text = skill.manifest.triggerTerms.join(" ");
      const ids = selectBundledSkills(text, skill.manifest.requiredCapabilities, skills)
        .map((selected) => selected.manifest.id);
      expect(ids, skill.manifest.id).toContain(skill.manifest.id);
    }
  });

  it("stays out of ordinary chat even with every capability on", () => {
    const everyCapability = skills.flatMap((skill) => skill.manifest.requiredCapabilities);
    for (const text of [
      "write a poem about the sea",
      "summarize this PDF for me",
      "what is the weather tomorrow",
      "book a call for Friday",
    ]) {
      expect(selectBundledSkills(text, everyCapability, skills).map((skill) => skill.manifest.id), text).toEqual([]);
    }
  });
});
