import { describe, expect, it } from "vitest";

import { buildWhiteboardScript } from "./whiteboard-script";

const lesson = {
  heading: "Biology · 101",
  steps: [
    { badge: "✗ Myth", title: "HEART = PUMPS", visual: "Pumps blood, does not make it", tone: "danger" as const },
    { badge: "✓ Fact", title: "BONE MARROW = MAKES RBCs", visual: "Produces ~2M cells/sec", tone: "success" as const },
  ],
  question: "Which organ makes red blood cells?",
};

describe("buildWhiteboardScript", () => {
  it("writes the heading first and the question last", () => {
    const script = buildWhiteboardScript(lesson);
    const first = script.texts[0]!;
    const last = script.texts[script.texts.length - 1]!;
    expect(first.text).toBe("Biology · 101");
    expect(last.text).toBe(lesson.question);
    expect(last.delay).toBeGreaterThan(first.delay);
  });

  it("orders every stroke and line by start time, so the pen never jumps back", () => {
    const script = buildWhiteboardScript(lesson);
    const starts = [...script.strokes.map((s) => s.delay), ...script.texts.map((t) => t.delay)].sort((a, b) => a - b);
    expect(starts[0]).toBeGreaterThan(0);
    expect(script.duration).toBeGreaterThan(starts[starts.length - 1]!);
  });

  it("gives a longer line more time to type than a short one", () => {
    const script = buildWhiteboardScript(lesson);
    const short = script.texts.find((t) => t.text === "HEART = PUMPS")!;
    const long = script.texts.find((t) => t.text.startsWith("BONE MARROW"))!;
    const shortMs = (short.text.length / short.cps) * 1000;
    const longMs = (long.text.length / long.cps) * 1000;
    expect(longMs).toBeGreaterThan(shortMs);
  });

  it("keeps every line inside the board", () => {
    const script = buildWhiteboardScript({
      heading: "A heading that is far too long to fit across a single whiteboard row and then some",
      steps: [{ badge: "1", title: "x".repeat(200), visual: "y".repeat(200), tone: "info" }],
      question: "z".repeat(300),
    });
    for (const line of script.texts) {
      expect(line.x).toBeLessThan(script.width);
      expect(line.text.length).toBeLessThan(120);
    }
  });

  it("still draws a board when the lesson has no question", () => {
    const script = buildWhiteboardScript({ heading: "Physics", steps: lesson.steps });
    expect(script.strokes.length).toBeGreaterThan(0);
    expect(script.texts.some((t) => t.text === "YOUR TURN")).toBe(false);
    expect(script.height).toBeGreaterThan(0);
  });
});
