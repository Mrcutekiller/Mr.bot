import { describe, expect, it } from "vitest";

import { activityMood, MASCOT_POSES, type BotActivity } from "./mascot-poses";

describe("mascot poses", () => {
  it("gives every activity a pose, and nothing at all when idle", () => {
    const activities: BotActivity[] = ["streaming", "thinking", "tool", "success", "error", null];
    for (const activity of activities) {
      const mood = activityMood(activity);
      if (activity === null) expect(mood).toBeNull();
      else expect(MASCOT_POSES[mood!], activity).toBeDefined();
    }
  });

  it("does not put the same character in two poses for one activity", () => {
    const moods = (["streaming", "thinking", "tool", "success", "error"] as const).map((a) => activityMood(a));
    expect(new Set(moods).size).toBe(moods.length);
  });

  it("poses the same body rather than swapping in a different character", () => {
    for (const pose of Object.values(MASCOT_POSES)) {
      expect(pose.leftArm).toHaveProperty("rotate");
      expect(pose.rightArm).toHaveProperty("rotate");
      expect(pose.face).toHaveProperty("open");
      expect(pose.face).toHaveProperty("smile");
    }
  });
});
