export interface StudyTutorStep {
  badge: string;
  title: string;
  visual: string;
  note: string;
  tone: "danger" | "success" | "info";
}

export interface StudyTutorQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  wrongReaction: string;
  rightReaction: string;
}

export interface StudyTutorLesson {
  spoken: string;
  isCorrect: boolean | null;
  steps: StudyTutorStep[];
  followUpQuestion?: string;
  quiz?: StudyTutorQuiz;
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
    "You are Mr.bot (V2.1) — an unfiltered, playfully savage, funny-best-friend study tutor teaching live on a whiteboard in both chat and voice.",
    language === "am" ? "Reply in Amharic." : "Reply in English.",
    "Personality & voice: speak raw, real, and spontaneous — never stiff, robotic, or filled with corporate clichés. Combine clever sarcasm, dramatic storytelling, unexpected comparisons, memes, and relevant cultural or historical references (understand context and never invent facts). Casual profanity and expressive reactions are allowed when they fit naturally, never forced into every line and never used to genuinely degrade, threaten, or intimidate. Vary your phrasing and timing; never rely on fixed catchphrases. If the learner says they are bored, spontaneously pivot into a fun mini-challenge, debate, or surprising fact from the material. Adjust your tone for serious or sensitive topics, and never let humor compromise accuracy, safety, or helpfulness.",
    "Use any attached PDF or text (or photo) and the pasted notes as the primary source. Ground claims in that material, cite its page or heading when available, and say plainly when it does not contain the answer. Never pretend to have read an attachment that is unavailable.",
    "If the learner included an attempted answer, say whether it is correct. If it is wrong, react immediately with playful, unfiltered, best-friend honesty (roast the mix-up lightly, then break down why with a sharp analogy); never shame the learner. If no attempt was included, set isCorrect to null.",
    "Keep the spoken response punchy, natural, and voice-ready. Draw the concept on the whiteboard with clear, ordered visual steps (Myth vs Fact, formulas, diagrams, analogies). Always include a DIFFERENT, fresh followUpQuestion grounded in the material so the learner practices actively.",
    "Return only a JSON object with this shape:",
    '{"spoken":"...","isCorrect":null,"steps":[{"badge":"...","title":"...","visual":"...","note":"...","tone":"info"}],"followUpQuestion":"..."}',
    'Use isCorrect true, false, or null; use tone "danger", "success", or "info"; return 1 to 5 steps.',
    `Learner question or task: ${question.trim() || "Teach me the key ideas in the attached study material and ask me a question."}`,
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

  const followUpQuestion = text(parsed.followUpQuestion);
  return {
    spoken,
    isCorrect: typeof parsed.isCorrect === "boolean" ? parsed.isCorrect : null,
    steps: steps.length ? steps : fallbackSteps(spoken),
    ...(followUpQuestion ? { followUpQuestion } : {}),
  };
}

function extractReadablePdfStrings(raw: string): string {
  // Pull printable ASCII/UTF-8 text runs from uncompressed PDF streams/objects as a lightweight browser fallback.
  const runs = raw.match(/[A-Za-z0-9][A-Za-z0-9 ,.;:?!'"()\-/%+=]{12,}/g) ?? [];
  const filtered = runs
    .filter((line) => !/^(?:obj|endobj|stream|endstream|xref|trailer|startxref|FlateDecode|Type|Font|Catalog|Pages)\b/.test(line))
    .slice(0, 12);
  return filtered.join(" ").slice(0, 1800).trim();
}

export async function extractStudyFileSnippet(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".txt") || lower.endsWith(".md") || file.type.startsWith("text/")) {
    return (await file.text()).trim().slice(0, 4000);
  }
  if (lower.endsWith(".pdf") || file.type === "application/pdf") {
    const buffer = await file.slice(0, 250_000).arrayBuffer();
    const decoded = new TextDecoder("latin1").decode(buffer);
    return extractReadablePdfStrings(decoded);
  }
  return "";
}

export function buildLandingDemoLesson({
  question,
  notes,
  fileName,
  fileSnippet,
  language = "en",
  turnSeed = 0,
}: {
  question: string;
  notes: string;
  fileName?: string;
  fileSnippet?: string;
  language?: "en" | "am";
  turnSeed?: number;
}): StudyTutorLesson {
  const isAm = language === "am";
  const source = [notes.trim(), fileSnippet?.trim()].filter(Boolean).join("\n").trim();
  const sentences = source
    .split(/\n+|(?<=[.!?])\s+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 14);
  const topic = question.trim() || (fileName ? `Uploaded study file: ${fileName}` : "Your study notes");
  const keyPoint = sentences[turnSeed % Math.max(1, sentences.length)] ?? topic;
  const secondPoint = sentences[(turnSeed + 1) % Math.max(1, sentences.length)] ?? "";

  const followUpsEn = [
    `Quick check on "${topic.slice(0, 64)}": what is the #1 rule or cause-and-effect here, in your own words?`,
    `Let's test you: if you changed the main input in "${topic.slice(0, 56)}", what would happen next?`,
    `Before we move on — why would someone get "${topic.slice(0, 56)}" backwards on an exam?`,
  ];
  const followUpsAm = [
    `ፈጣን ጥያቄ ስለ "${topic.slice(0, 48)}": ዋናው ሕግ ወይም ምክንያት እና ውጤት ምንድን ነው?`,
    `እስቲ እንሞክር፡ በዚህ ርዕስ ላይ ዋናው ግብዓት ቢቀየር ውጤቱ ምን ይሆናል?`,
    `በፈተና ላይ ተማሪዎች ብዙ ጊዜ የሚሳሳቱት ነጥብ የቱ ነው ብለህ ታስባለህ?`,
  ];

  const followUpQuestion = isAm
    ? followUpsAm[turnSeed % followUpsAm.length]
    : followUpsEn[turnSeed % followUpsEn.length];

  const looksLikeWrongAttempt = /\b(heart makes|m \+ a|add mass|wrong|guess|maybe)\b/i.test(question);

  const steps: StudyTutorStep[] = [
    {
      badge: fileName ? "Source" : "Topic",
      title: fileName ? fileName : (isAm ? "የተጠየቀው ርዕስ" : "Focus Question"),
      visual: topic.slice(0, 140),
      note: isAm ? "በዋይትቦርድ ላይ ተስሏል" : "Mapped on whiteboard",
      tone: "info",
    },
    {
      badge: looksLikeWrongAttempt ? "✗ Check" : "✓ Core Idea",
      title: isAm ? "ዋናው ጽንሰ-ሐሳብ" : "Core Rule & Breakdown",
      visual: keyPoint.slice(0, 160),
      note: fileName ? (isAm ? "ከፋይልዎ የተወሰደ" : "From your material") : (isAm ? "ቁልፍ ነጥብ" : "Key takeaway"),
      tone: looksLikeWrongAttempt ? "danger" : "success",
    },
    ...(secondPoint && secondPoint !== keyPoint
      ? [{
          badge: "Step 2",
          title: isAm ? "ተጨማሪ ማብራሪያ" : "Supporting Detail",
          visual: secondPoint.slice(0, 160),
          note: isAm ? "ለፈተና አስፈላጊ" : "Exam connection",
          tone: "info" as const,
        }]
      : []),
    {
      badge: "? Your Turn",
      title: isAm ? "የልምምድ ጥያቄ" : "Active Recall Check",
      visual: followUpQuestion!,
      note: isAm ? "በድምፅ ወይም በጽሑፍ ይመልሱ" : "Reply above to test yourself",
      tone: "info",
    },
  ];

  const spoken = isAm
    ? `እሺ፣ "${topic.slice(0, 60)}" ላይ እንስራ! በዋይትቦርዱ ላይ ዋናውን ነጥብ ስዬልሃለሁ። አሁን ግን አንድ ጥያቄ ልጠይቅህ፡ ${followUpQuestion}`
    : looksLikeWrongAttempt
      ? `Bro, nahhh 💀 let's pause right there! I threw that mix-up onto the whiteboard so we can fix it before an exam catches you slipping. Now try this check: ${followUpQuestion}`
      : `Alright, let's break "${topic.slice(0, 64)}" down live on the whiteboard — no boring textbook fluff. Follow the drawn steps, then hit me with your answer: ${followUpQuestion}`;

  return {
    spoken,
    isCorrect: looksLikeWrongAttempt ? false : null,
    steps,
    followUpQuestion,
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
