import { describe, expect, it } from "vitest";

import {
  buildLandingDemoLesson,
  completedStudyTutorReply,
  parseStudyTutorLesson,
  studyTutorPrompt,
  type StudyTutorMessage,
} from "./study-tutor";

describe("study tutor lesson parsing", () => {
  it("parses a structured lesson and preserves only supported whiteboard fields", () => {
    expect(parseStudyTutorLesson('```json\n{"spoken":"Nice work!","isCorrect":true,"steps":[{"badge":"Fact","title":"Photosynthesis","visual":"Light becomes chemical energy","note":"In the source","tone":"success"}]}\n```')).toEqual({
      spoken: "Nice work!",
      isCorrect: true,
      steps: [{
        badge: "Fact",
        title: "Photosynthesis",
        visual: "Light becomes chemical energy",
        note: "In the source",
        tone: "success",
      }],
    });
  });

  it("keeps a plain-text model reply visible on the whiteboard when JSON is malformed", () => {
    expect(parseStudyTutorLesson("First, find the derivative.\nThen substitute x = 2.")).toMatchObject({
      spoken: "First, find the derivative.\nThen substitute x = 2.",
      isCorrect: null,
      steps: [
        { visual: "First, find the derivative." },
        { visual: "Then substitute x = 2." },
      ],
    });
  });

  it("asks the configured tutor to stay grounded in the uploaded material", () => {
    const prompt = studyTutorPrompt("Check my answer: 42", "The answer is 24.");
    expect(prompt).toContain("attached PDF or text");
    expect(prompt).toContain("never shame the learner");
    expect(prompt).toContain("Check my answer: 42");
    expect(prompt).toContain("The answer is 24.");
  });
});

describe("completed study tutor reply", () => {
  const message = (fields: Partial<StudyTutorMessage>): StudyTutorMessage => ({
    id: "reply",
    role: "bot",
    kind: "text",
    text: "Ready.",
    parentId: "question",
    ...fields,
  });

  it("waits for the terminal reply to the submitted question", () => {
    const messages = [
      message({ id: "partial", text: "Thinking", turnTerminal: false }),
      message({ id: "wrong-parent", parentId: "older-question", turnTerminal: true }),
      message({ id: "done", text: "Here's the answer.", turnTerminal: true }),
    ];
    expect(completedStudyTutorReply(messages, "question")).toBe("Here's the answer.");
  });

  it("does not mistake an unfinished or empty reply for completion", () => {
    expect(completedStudyTutorReply([
      message({ text: "Still streaming", turnTerminal: false }),
      message({ text: " ", turnTerminal: true }),
    ], "question")).toBeNull();
  });
});

describe("landing demo lesson fallback", () => {
  it("asks a different follow-up question on each turn and flags wrong attempts reactively", () => {
    const first = buildLandingDemoLesson({
      question: "Explain Newton's 2nd Law",
      notes: "Force equals mass times acceleration. F = m * a.",
      fileName: "physics.pdf",
      turnSeed: 0,
    });
    const second = buildLandingDemoLesson({
      question: "Explain Newton's 2nd Law",
      notes: "Force equals mass times acceleration. F = m * a.",
      fileName: "physics.pdf",
      turnSeed: 1,
    });
    expect(first.followUpQuestion).toBeTruthy();
    expect(second.followUpQuestion).toBeTruthy();
    expect(first.followUpQuestion).not.toBe(second.followUpQuestion);

    const wrong = buildLandingDemoLesson({
      question: "Maybe the heart makes blood?",
      notes: "",
      turnSeed: 0,
    });
    expect(wrong.isCorrect).toBe(false);
    expect(wrong.steps.some((s) => s.tone === "danger")).toBe(true);
  });
});
