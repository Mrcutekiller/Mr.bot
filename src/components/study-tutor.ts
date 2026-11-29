export interface StudyTutorStep {
  badge: string;
  title: string;
  visual: string;
  note: string;
  tone: "danger" | "success" | "info";
}

export interface StudyTutorLesson {
  spoken: string;
  isCorrect: boolean | null;
  steps: StudyTutorStep[];
}

export interface StudyTutorMessage {
  id: string;
  role: "user" | "bot";
  kind: string;
  text?: string;
  parentId?: string | null;
  sendId?: string;
  turnTerminal?: boolean;
  turnCompletedAt?: number;
}

export const STUDY_TUTOR_BOT_NAME = "Study Tutor";
export const STUDY_TUTOR_BOT_DESCRIPTION =
  "Mr.bot Interactive Study Tutor — lessons and uploaded study material from the landing-page tutor.";

export function studyTutorPrompt(question: string, notes: string, language: "en" | "am" = "en"): string {
  const prompt = [
    "You are Mr.bot's warm, expressive study tutor. Teach the learner interactively.",
    language === "am" ? "Reply in Amharic." : "Reply in English.",
    "Use any attached PDF or text and the pasted notes as the primary source. Ground claims in that material, cite its page or heading when available, and say plainly when it does not contain the answer. Never pretend to have read an attachment that is unavailable.",
    "If the learner included an attempted answer, say whether it is correct. If it is wrong, correct it with a short, funny, kind reaction; never shame the learner. If no attempt was included, set isCorrect to null.",
    "Keep the spoken response natural and concise. Make the whiteboard steps clear, useful, and faithful to the source.",
    "Return only a JSON object with this shape:",
    '{"spoken":"...","isCorrect":null,"steps":[{"badge":"...","title":"...","visual":"...","note":"...","tone":"info"}]}',
    'Use isCorrect true, false, or null; use tone "danger", "success", or "info"; return 1 to 5 steps.',
    `Learner question or task: ${question.trim() || "Teach me the key ideas in the attached study material."}`,
    ...(notes.trim() ? [`Pasted study notes:\n${notes.trim()}`] : []),
  ];
  return prompt.join("\n\n");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function fallbackSteps(value: string): StudyTutorStep[] {
  const lines = value
    .split(/\n+|(?<=[.!?])\s+/u)
    .map((line) => line.replace(/^[-*#\d.)\s]+/u, "").trim())
    .filter(Boolean)
    .slice(0, 5);
  return lines.map((line, index) => ({
    badge: `Step ${index + 1}`,
    title: index === 0 ? "Key idea" : `Step ${index + 1}`,
    visual: line,
    note: "",
    tone: "info",
  }));
}

export function parseStudyTutorLesson(raw: string): StudyTutorLesson {
  const trimmed = raw.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  let parsed: unknown;
  if (start >= 0 && end > start) {
    try {
      parsed = JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      parsed = undefined;
    }
  }

  if (!isRecord(parsed)) {
    return { spoken: trimmed, isCorrect: null, steps: fallbackSteps(trimmed) };
  }

  const spoken = text(parsed.spoken) || trimmed;
  const steps = Array.isArray(parsed.steps)
    ? parsed.steps
      .filter(isRecord)
      .map((step, index): StudyTutorStep | null => {
        const title = text(step.title);
        const visual = text(step.visual);
        if (!title && !visual) return null;
        const tone = step.tone === "danger" || step.tone === "success" ? step.tone : "info";
        return {
          badge: text(step.badge) || `Step ${index + 1}`,
          title: title || `Step ${index + 1}`,
          visual: visual || title,
          note: text(step.note),
          tone,
        };
      })
      .filter((step): step is StudyTutorStep => step !== null)
      .slice(0, 5)
    : [];

  return {
    spoken,
    isCorrect: typeof parsed.isCorrect === "boolean" ? parsed.isCorrect : null,
    steps: steps.length ? steps : fallbackSteps(spoken),
  };
}

export function completedStudyTutorReply(messages: readonly StudyTutorMessage[], userMessageId: string): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (
      message.role === "bot"
      && message.kind === "text"
      && message.parentId === userMessageId
      && (message.turnTerminal === true || typeof message.turnCompletedAt === "number")
      && message.text?.trim()
    ) {
      return message.text.trim();
    }
  }
  return null;
}
