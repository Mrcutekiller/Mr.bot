import { useEffect, useRef, useState, type FormEvent, type ChangeEvent } from "react";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  FileText,
  Lightbulb,
  LoaderCircle,
  Mic,
  Paperclip,
  PencilRuler,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { api } from "@/state/api";
import { AnimatedBotLogo, type BotMascotMood } from "./AnimatedBotLogo";
import { useSpeech } from "@/lib/tts/useSpeech";
import { speaker } from "@/lib/tts";
import { composeMessage, discardUnsentUpload, fileAttachmentFromFile, type FileAttachment } from "@/lib/composer-attachments";
import { randomUuid } from "@/lib/random-uuid";
import {
  buildLandingDemoLesson,
  completedStudyTutorReply,
  extractStudyFileSnippet,
  parseStudyTutorLesson,
  STUDY_TUTOR_BOT_DESCRIPTION,
  STUDY_TUTOR_BOT_NAME,
  studyTutorPrompt,
  type StudyTutorLesson,
  type StudyTutorMessage,
} from "./study-tutor";

interface WhiteboardStep {
  badge: string;
  title: string;
  titleAm: string;
  visual: string;
  note: string;
  noteAm: string;
  tone: "danger" | "success" | "info";
}

interface StudyPreset {
  id: string;
  subject: string;
  subjectAm: string;
  question: string;
  questionAm: string;
  options: string[];
  optionsAm: string[];
  correctIndex: number;
  wrongReaction: string;
  wrongReactionAm: string;
  rightReaction: string;
  rightReactionAm: string;
  hint: string;
  hintAm: string;
  steps: WhiteboardStep[];
}

interface StudyTutorBot {
  id: string;
  name: string;
  threadId: string;
  description?: string;
}

async function loadOrCreateStudyTutorBot(): Promise<StudyTutorBot> {
  const { bots } = await api<{ bots: StudyTutorBot[] }>("/api/bots?messages=1");
  const existing = bots.find((bot) => bot.description === STUDY_TUTOR_BOT_DESCRIPTION);
  if (existing) return existing;
  const { bot } = await api<{ bot: StudyTutorBot }>("/api/bots", {
    method: "POST",
    body: JSON.stringify({
      name: STUDY_TUTOR_BOT_NAME,
      title: STUDY_TUTOR_BOT_NAME,
      description: STUDY_TUTOR_BOT_DESCRIPTION,
      useDefaults: false,
    }),
  });
  return bot;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function waitForStudyTutorReply(
  threadId: string,
  userMessageId: string,
  signal: AbortSignal,
): Promise<string> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const { messages } = await api<{ messages: StudyTutorMessage[] }>(
      `/api/threads/${encodeURIComponent(threadId)}/messages?limit=80`,
      { signal, timeoutMs: 15_000 },
    );
    const reply = completedStudyTutorReply(messages, userMessageId);
    if (reply) return reply;
    await wait(800, signal);
  }
  throw new Error("The Study Tutor did not finish in time. Please try again.");
}

const PRESETS: StudyPreset[] = [
  {
    id: "rbc",
    subject: "Biology · 101",
    subjectAm: "ባዮሎጂ · 101",
    question: "Where are red blood cells made?",
    questionAm: "ቀይ የደም ሴሎች የት ነው የሚመረቱት?",
    options: ["The heart", "Bone marrow", "The lungs", "The stomach"],
    optionsAm: ["ልብ ውስጥ", "የአጥንት መቅኒ (Bone marrow)", "ሳንባ ውስጥ", "ጨጓራ ውስጥ"],
    correctIndex: 1,
    wrongReaction:
      "Wait — what are you studying?! The heart PUMPS the blood, it doesn't MAKE the blood! Red blood cells are made in your bone marrow. That's like saying a delivery truck manufactures your package just because it brought it to your door!",
    wrongReactionAm:
      "ቆይ ምን እያጠናህ ነው?! ልብ ደምን ይረጫል እንጂ አያመርትም! ቀይ የደም ሴሎች የሚመረቱት በአጥንት መቅኒ (Bone marrow) ውስጥ ነው። ልክ እቃውን ያመጣው መኪና እቃውን ሰራው እንደማለት ነው!",
    rightReaction:
      "Spot on! Your bone marrow is the factory making red blood cells, while the heart is the pump delivering them around your body.",
    rightReactionAm:
      "ትክክል! የአጥንት መቅኒ ቀይ የደም ሴሎችን የሚያመርት ፋብሪካ ሲሆን ልብ ደግሞ በሰውነት ውስጥ የሚያሰራጭ ፓምፕ ነው።",
    hint: "Think about which organ is the delivery pump vs. the factory inside your bones.",
    hintAm: "ደምን የሚረጨው ፓምፕ እና በአጥንት ውስጥ ያለው ፋብሪካ የቱ እንደሆነ አስብ።",
    steps: [
      {
        badge: "✗ Myth",
        title: "HEART = PUMPS",
        titleAm: "ልብ = ይረጫል",
        visual: "❤️  Pumps blood (≠ makes blood)",
        note: "Just the delivery truck",
        noteAm: "አቅራቢው መኪና ብቻ",
        tone: "danger",
      },
      {
        badge: "✓ Fact",
        title: "BONE MARROW = MAKES RBCs",
        titleAm: "የአጥንት መቅኒ = ያመርታል",
        visual: "🦴  Produces ~2M red blood cells/sec",
        note: "The real factory",
        noteAm: "ትክክለኛው ፋብሪካ",
        tone: "success",
      },
      {
        badge: "💡 Analogy",
        title: "Factory vs. Delivery",
        titleAm: "ፋብሪካ እና አቅራቢ",
        visual: "🏭 Factory (Marrow)  →  🚚 Truck (Heart)",
        note: "Never confuse the truck with the factory",
        noteAm: "አቅራቢውን ከፋብሪካው ጋር አታምታታ",
        tone: "info",
      },
    ],
  },
  {
    id: "euee",
    subject: "Grade 12 · EUEE Prep",
    subjectAm: "12ኛ ክፍል · EUEE ዝግጅት",
    question: "EUEE Math: If f(x) = x³ − 6x + 2, what is f'(2)?",
    questionAm: "የ12ኛ ክፍል ፈተና (EUEE): f(x) = x³ − 6x + 2 ከሆነ፣ f'(2) ስንት ነው?",
    options: ["4", "6", "8", "12"],
    optionsAm: ["4", "6", "8", "12"],
    correctIndex: 1,
    wrongReaction:
      "Hold up! You plugged 2 into f(x) instead of taking the derivative f'(x) first! Differentiate x³ − 6x + 2 to get 3x² − 6, then plug in x = 2: 3(4) − 6 = 6. Classic EUEE trap — don't fall for it!",
    wrongReactionAm:
      "ቆይ! መጀመሪያ Derivative (f'(x)) ሳትሰራ 2ን ቀጥታ አስገባህ! የ x³ − 6x + 2 derivative 3x² − 6 ነው። አሁን x = 2 ስታስገባ 3(4) − 6 = 6 ይሆናል። ይህ የተለመደ የEUEE ወጥመድ ነው!",
    rightReaction:
      "Clean EUEE solve! Differentiate to f'(x) = 3x² − 6, plug in x = 2, and you get 3(4) − 6 = 6.",
    rightReactionAm:
      "በጣም ጥሩ! መጀመሪያ f'(x) = 3x² − 6 ካገኘህ በኋላ x = 2 ስታስገባ 3(4) − 6 = 6 ይመጣል።",
    hint: "Apply the power rule first to find f'(x), then substitute x = 2.",
    hintAm: "መጀመሪያ Power Rule ተጠቅመህ f'(x) ን ፈልግ፣ ከዚያ x = 2 አስገባ።",
    steps: [
      {
        badge: "Step 1",
        title: "Differentiate f(x)",
        titleAm: "f(x) ን Differentiate አድርግ",
        visual: "f'(x) = 3x² − 6 + 0 = 3x² − 6",
        note: "Power rule: d/dx(xⁿ) = nxⁿ⁻¹",
        noteAm: "የPower Rule ሕግ",
        tone: "info",
      },
      {
        badge: "Step 2",
        title: "Substitute x = 2",
        titleAm: "x = 2 ን አስገባ",
        visual: "f'(2) = 3(2)² − 6 = 12 − 6 = 6",
        note: "Evaluate after differentiating",
        noteAm: "Derivative ከሰራህ በኋላ አስላ",
        tone: "success",
      },
    ],
  },
  {
    id: "physics",
    subject: "Physics · Mechanics",
    subjectAm: "ፊዚክስ · መካኒክስ",
    question: "If mass is 4 kg and acceleration is 3 m/s², what is the net force?",
    questionAm: "መጠነ ቁስ (mass) 4 kg እና ፍጥነት (acceleration) 3 m/s² ከሆነ፣ ኃይል (Force) ስንት ነው?",
    options: ["1.33 N", "7 N", "12 N", "0.75 N"],
    optionsAm: ["1.33 N", "7 N", "12 N", "0.75 N"],
    correctIndex: 2,
    wrongReaction:
      "Whoa, don't add or divide them! Newton's Second Law is F = m × a, not m + a. Multiply 4 kg × 3 m/s² and you get 12 Newtons!",
    wrongReactionAm:
      "አይሆንም! አትደምራቸው ወይም አታካፍላቸው! የኒውተን ሁለተኛ ሕግ F = m × a ነው። 4 kg × 3 m/s² = 12 Newtons!",
    rightReaction:
      "Yes! F = m × a = 4 × 3 = 12 N. Textbook Newton's Second Law!",
    rightReactionAm:
      "ትክክል! F = m × a = 4 × 3 = 12 N።",
    hint: "Use Newton's Second Law: Force equals mass times acceleration.",
    hintAm: "የኒውተን ሁለተኛ ሕግ ተጠቀም፡ ኃይል = መጠነ ቁስ × ፍጥነት።",
    steps: [
      {
        badge: "Formula",
        title: "Newton's 2nd Law",
        titleAm: "የኒውተን 2ኛ ሕግ",
        visual: "F = m × a",
        note: "Force (N) = Mass (kg) × Accel (m/s²)",
        noteAm: "ኃይል (N) = መጠነ ቁስ × ፍጥነት",
        tone: "info",
      },
      {
        badge: "Plug in",
        title: "Multiply the values",
        titleAm: "ቁጥሮቹን አባዛ",
        visual: "F = 4 kg × 3 m/s² = 12 N",
        note: "Never add mass and acceleration",
        noteAm: "በፍጹም አትደምራቸው",
        tone: "success",
      },
    ],
  },
];

export function StudyTutorDemo({ lang = "en" }: { lang?: "en" | "am" }) {
  const [localLang, setLocalLang] = useState<"en" | "am">(lang);
  const [presetIndex, setPresetIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [tutorMode, setTutorMode] = useState<"direct" | "socratic">("direct");
  const [voiceOn, setVoiceOn] = useState(true);
  const [visibleSteps, setVisibleSteps] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [studyNotes, setStudyNotes] = useState("");
  const [studyFile, setStudyFile] = useState<File | null>(null);
  const [tutorLesson, setTutorLesson] = useState<StudyTutorLesson | null>(null);
  const [tutorBotId, setTutorBotId] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");
  const [demoPreviewMode, setDemoPreviewMode] = useState(false);
  const [turnSeed, setTurnSeed] = useState(0);
  const [drawCycle, setDrawCycle] = useState(0);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const speech = useSpeech();
  const stepTimersRef = useRef<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const askAbortRef = useRef<AbortController | null>(null);
  const activeSpeechIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    setLocalLang(lang);
  }, [lang]);

  const isAm = localLang === "am";
  const preset = PRESETS[presetIndex];
  const isAnswered = selected !== null;
  const isCorrect = selected === preset.correctIndex;
  const speaking = (speech.messageId === activeSpeechIdRef.current && speech.status !== "idle") || localSpeaking;
  const mascotMood: BotMascotMood = asking
    ? "thinking"
    : tutorLesson?.isCorrect === false || (!tutorLesson && isAnswered && !isCorrect)
      ? "wrong"
      : tutorLesson?.isCorrect === true || (!tutorLesson && isAnswered && isCorrect)
        ? "right"
        : speaking
          ? "speaking"
          : "idle";

  const defaultCaption = isAm
    ? "በግራ በኩል መልስ ይምረጡ — ወዲያውኑ ምላሽ ሰጥቼ በዋይትቦርድ ላይ አሳያችኋለሁ!"
    : "Pick an answer on the left — I'll react live and draw it on the whiteboard!";
  const [caption, setCaption] = useState(defaultCaption);

  useEffect(() => {
    if (!isAnswered && !tutorLesson) setCaption(defaultCaption);
  }, [isAm, isAnswered, tutorLesson, defaultCaption]);

  useEffect(() => {
    if (isAnswered) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isAnswered, presetIndex]);

  useEffect(() => {
    return () => {
      stepTimersRef.current.forEach((t) => window.clearTimeout(t));
      askAbortRef.current?.abort();
      const activeSpeechId = activeSpeechIdRef.current;
      if (activeSpeechId && speaker.state.messageId === activeSpeechId) speaker.stop();
    };
  }, []);

  const stopTutorSpeech = () => {
    const activeSpeechId = activeSpeechIdRef.current;
    if (activeSpeechId && speaker.state.messageId === activeSpeechId) speaker.stop();
    activeSpeechIdRef.current = undefined;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setLocalSpeaking(false);
  };

  const speak = (text: string, botId = tutorBotId) => {
    if (!voiceOn || !text.trim()) return;
    stopTutorSpeech();
    if (botId) {
      const messageId = `study-tutor-${randomUuid()}`;
      activeSpeechIdRef.current = messageId;
      void speaker.speak(text, { botId, messageId });
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.04;
        utterance.onstart = () => setLocalSpeaking(true);
        utterance.onend = () => setLocalSpeaking(false);
        utterance.onerror = () => setLocalSpeaking(false);
        setLocalSpeaking(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setLocalSpeaking(false);
      }
    }
  };

  const revealStepsProgressively = (count: number) => {
    stepTimersRef.current.forEach((t) => window.clearTimeout(t));
    stepTimersRef.current = [];
    setVisibleSteps(0);
    setDrawCycle((c) => c + 1);
    for (let idx = 0; idx < count; idx += 1) {
      const id = window.setTimeout(() => setVisibleSteps(idx + 1), 320 + idx * 480);
      stepTimersRef.current.push(id);
    }
  };

  const triggerAnswer = (index: number) => {
    stopTutorSpeech();
    setSelected(index);
    setTutorLesson(null);
    setAskError("");

    const right = index === preset.correctIndex;
    const reply = right
      ? (isAm ? preset.rightReactionAm : preset.rightReaction)
      : tutorMode === "socratic"
        ? (isAm ? `ትክክል አይደለም! ${preset.hintAm} ዋይትቦርዱን ተመልከት እና እንደገና ሞክር!` : `Not quite! ${preset.hint} Look at the whiteboard — try again!`)
        : (isAm ? preset.wrongReactionAm : preset.wrongReaction);

    setCaption(reply);
    speak(reply);
    revealStepsProgressively(preset.steps.length);
  };

  const submitTutorRequest = async (questionText: string) => {
    if (!questionText.trim() && !studyNotes.trim() && !studyFile) {
      setAskError(isAm ? "ጥያቄ፣ ማስታወሻ ወይም ፋይል ያስገቡ።" : "Enter a question, paste notes, or choose a PDF, image, or text file.");
      return;
    }
    if (studyNotes.length > 30_000) {
      setAskError(isAm ? "ማስታወሻዎ ከ30,000 ቁምፊዎች መብለጥ የለበትም።" : "Pasted notes must be 30,000 characters or fewer.");
      return;
    }

    askAbortRef.current?.abort();
    const controller = new AbortController();
    askAbortRef.current = controller;
    setAsking(true);
    setAskError("");
    setSelected(null);
    setTutorLesson(null);
    setDemoPreviewMode(false);
    setCaption(isAm ? "ጥያቄዎን ለአስተማሪው እያዘጋጀሁ ነው…" : "Reading your material & sketching on the whiteboard…");
    setVisibleSteps(0);
    stopTutorSpeech();
    stepTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    stepTimersRef.current = [];

    let uploadedFile: FileAttachment | null = null;
    let messageSubmitted = false;
    try {
      const bot = await loadOrCreateStudyTutorBot();
      setTutorBotId(bot.id);

      if (studyFile) {
        uploadedFile = await fileAttachmentFromFile(studyFile);
        if (!uploadedFile) {
          throw new Error("Choose a supported PDF, image, text, or Markdown file.");
        }
      }

      const prompt = studyTutorPrompt(questionText, studyNotes, localLang);
      const text = uploadedFile ? composeMessage(prompt, [uploadedFile]) : prompt;
      const sendId = randomUuid();
      messageSubmitted = true;
      const sent = await api<{ message?: StudyTutorMessage }>(
        `/api/bots/${encodeURIComponent(bot.id)}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ text, threadId: bot.threadId, sendId }),
          signal: controller.signal,
        },
      );
      let userMessageId = sent.message?.id;
      if (!userMessageId) {
        const { messages } = await api<{ messages: StudyTutorMessage[] }>(
          `/api/threads/${encodeURIComponent(bot.threadId)}/messages?limit=80`,
          { signal: controller.signal, timeoutMs: 15_000 },
        );
        userMessageId = [...messages].reverse().find((message) => message.role === "user" && message.sendId === sendId)?.id;
      }
      if (!userMessageId) throw new Error("The Study Tutor accepted the request but its reply could not be tracked.");

      const rawReply = await waitForStudyTutorReply(bot.threadId, userMessageId, controller.signal);
      const lesson = parseStudyTutorLesson(rawReply);
      setTutorLesson(lesson);
      setCaption(lesson.spoken);
      speak(lesson.spoken, bot.id);
      revealStepsProgressively(lesson.steps.length);
      setTurnSeed((s) => s + 1);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (uploadedFile && !messageSubmitted) discardUnsentUpload(uploadedFile);
      // On the public landing page (not signed in / no active bot session), run an instant interactive whiteboard lesson from the uploaded file/question.
      try {
        const fileSnippet = studyFile ? await extractStudyFileSnippet(studyFile) : "";
        const nextSeed = turnSeed + 1;
        setTurnSeed(nextSeed);
        const lesson = buildLandingDemoLesson({
          question: questionText,
          notes: studyNotes,
          fileName: studyFile?.name,
          fileSnippet,
          language: localLang,
          turnSeed: nextSeed,
        });
        setDemoPreviewMode(true);
        setTutorLesson(lesson);
        setCaption(lesson.spoken);
        speak(lesson.spoken);
        revealStepsProgressively(lesson.steps.length);
      } catch (fallbackErr) {
        setAskError(fallbackErr instanceof Error ? fallbackErr.message : String(error));
        setCaption(isAm ? "ምላሹ ሲዘጋጅ ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።" : "I couldn't finish that lesson. Please try again.");
      }
    } finally {
      if (askAbortRef.current === controller) askAbortRef.current = null;
      setAsking(false);
    }
  };

  const handleAskTutor = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await submitTutorRequest(tutorQuestion);
  };

  const handleStudyFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setStudyFile(event.currentTarget.files?.[0] ?? null);
    setAskError("");
  };

  const removeStudyFile = () => {
    setStudyFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const reset = (nextIdx = presetIndex) => {
    stepTimersRef.current.forEach((t) => window.clearTimeout(t));
    stepTimersRef.current = [];
    stopTutorSpeech();
    setPresetIndex(nextIdx);
    setSelected(null);
    setTutorLesson(null);
    setVisibleSteps(0);
    setSeconds(0);
    setCaption(defaultCaption);
  };

  const formatTimer = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const options = isAm ? preset.optionsAm : preset.options;
  const activeLessonSteps = tutorLesson?.steps ?? preset.steps;
  const activeStep = visibleSteps > 0 ? activeLessonSteps[Math.min(activeLessonSteps.length - 1, visibleSteps - 1)] : undefined;

  return (
    <section id="study-tutor" className="mt-16 sm:mt-20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3ecf8e]/30 bg-[#3ecf8e]/10 px-3 py-1 text-[11px] font-medium text-[#3ecf8e]">
            <Sparkles size={12} />
            {isAm ? "የMr.bot ስማርት የጥናት ዋይትቦርድ" : "Mr.bot Interactive Study Mode"}
          </span>
          <h2 className="mt-3 text-[26px] font-semibold tracking-tight text-white sm:text-[32px]">
            {isAm ? "ስማርት AI ዋይትቦርድ እና የድምፅ አስተማሪ" : "Interactive Whiteboard & Reactive Voice Tutor"}
          </h2>
          <p className="mt-1.5 max-w-2xl text-[14px] text-[#a1a1aa]">
            {isAm
              ? "በስልክም ሆነ በኮምፒውተር ይሠራል፡ የቤት ሥራ ፎቶ ይጫኑ ወይም ጥያቄ ይጠይቁ — በድምፅ ምላሽ፣ በዋይትቦርድ ማብራሪያ፣ በEUEE ዝግጅት እና በፍላሽካርድ ያጠናሉ።"
              : "Works on both phone and PC: upload homework photos or ask any question for reactive voice explanations, step-by-step whiteboard analogies, Grade 12 EUEE prep, and flashcards."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLocalLang((l) => (l === "en" ? "am" : "en"))}
            className="rounded-full border border-white/15 bg-[#12151a] px-3.5 py-1.5 text-[12px] font-medium text-[#e4e4e7] transition-colors hover:border-[#3ecf8e]/50"
          >
            {isAm ? "EN | አማ (አማርኛ)" : "EN | አማ"}
          </button>
          <button
            type="button"
            onClick={() => setTutorMode((m) => (m === "direct" ? "socratic" : "direct"))}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#12151a] px-3.5 py-1.5 text-[12px] text-[#e4e4e7] transition-colors hover:border-[#3ecf8e]/50"
          >
            <Brain size={13} className="text-[#3ecf8e]" />
            {isAm ? (tutorMode === "direct" ? "ሁኔታ፡ ፈጣን ማብራሪያ" : "ሁኔታ፡ ፍንጭ ሰጪ") : `Mode: ${tutorMode === "direct" ? "Reactive Explain" : "Socratic Hints"}`}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !voiceOn;
              setVoiceOn(next);
              if (!next) stopTutorSpeech();
            }}
            aria-pressed={voiceOn}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#12151a] px-3.5 py-1.5 text-[12px] text-[#e4e4e7] transition-colors hover:border-[#3ecf8e]/50"
          >
            {voiceOn ? <Volume2 size={13} className="text-[#3ecf8e]" /> : <VolumeX size={13} className="text-[#a1a1aa]" />}
            {isAm ? (voiceOn ? "ድምፅ፡ ክፍት" : "ድምፅ፡ ዝግ") : `Voice: ${voiceOn ? "On" : "Muted"}`}
          </button>
        </div>
      </div>

      {/* Subject tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {PRESETS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={() => reset(idx)}
            className={`rounded-full px-4 py-1.5 text-[12px] font-medium transition-colors ${
              idx === presetIndex
                ? "bg-[#3ecf8e] text-black"
                : "border border-white/10 bg-[#12151a] text-[#a1a1aa] hover:text-white"
            }`}
          >
            {isAm ? item.subjectAm : item.subject}
          </button>
        ))}
      </div>

      <form onSubmit={handleAskTutor} className="mt-5 rounded-2xl border border-[#3ecf8e]/25 bg-[#0d0e11] p-4 sm:p-5">
        <div className="flex flex-col gap-1">
          <h3 className="text-[15px] font-semibold text-white">
            {isAm ? "የራስዎን ጥያቄ ወይም የጥናት ፋይል ያስገቡ" : "Ask about your PDF or notes"}
          </h3>
          <p className="text-[12px] text-[#a1a1aa]">
            {isAm ? "በእውነተኛ ጥያቄዎ እና በተጫነው ጽሑፍ ላይ የተመሰረተ የዋይትቦርድ ትምህርት ያግኙ።" : "Get a live whiteboard lesson from your question and the material you provide."}
          </p>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[12px] font-medium text-[#e4e4e7]">
            {isAm ? "ጥያቄዎ ወይም የሞከሩት መልስ" : "Your question or attempted answer"}
            <textarea
              value={tutorQuestion}
              onChange={(event) => setTutorQuestion(event.currentTarget.value)}
              maxLength={2_000}
              rows={3}
              placeholder={isAm ? "ምን እንዲያብራራልዎ ይፈልጋሉ?" : "What would you like the tutor to explain?"}
              className="resize-y rounded-xl border border-white/10 bg-[#12151a] px-3 py-2.5 text-[13px] font-normal text-white outline-none placeholder:text-[#71717a] focus:border-[#3ecf8e]/60"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] font-medium text-[#e4e4e7]">
            {isAm ? "ማስታወሻዎች (አማራጭ)" : "Paste study notes (optional)"}
            <textarea
              value={studyNotes}
              onChange={(event) => setStudyNotes(event.currentTarget.value)}
              maxLength={30_000}
              rows={3}
              placeholder={isAm ? "የትምህርት ጽሑፍ እዚህ ይለጥፉ…" : "Paste a passage, notes, or an answer attempt…"}
              className="resize-y rounded-xl border border-white/10 bg-[#12151a] px-3 py-2.5 text-[13px] font-normal text-white outline-none placeholder:text-[#71717a] focus:border-[#3ecf8e]/60"
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-[#12151a] px-3 py-2 text-[12px] font-medium text-[#e4e4e7] transition-colors hover:border-[#3ecf8e]/50">
            <Paperclip size={14} className="text-[#3ecf8e]" />
            {isAm ? "PDF፣ ፎቶ ወይም ጽሑፍ ይምረጡ" : "Upload PDF, photo, or text"}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,text/markdown,image/png,image/jpeg,image/webp"
              onChange={handleStudyFileChange}
              className="sr-only"
            />
          </label>
          {studyFile && (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-[#e4e4e7]">
              <FileText size={13} className="shrink-0 text-[#3ecf8e]" />
              <span className="max-w-[220px] truncate">{studyFile.name}</span>
              <button type="button" onClick={removeStudyFile} aria-label="Remove selected file" className="ml-1 text-[#a1a1aa] hover:text-white">
                ×
              </button>
            </span>
          )}
          <button
            type="submit"
            disabled={asking}
            className="ml-auto inline-flex items-center gap-2 rounded-lg bg-[#3ecf8e] px-4 py-2 text-[12px] font-semibold text-black transition-colors hover:bg-[#61dca0] disabled:cursor-wait disabled:opacity-60"
          >
            {asking ? <LoaderCircle size={14} className="animate-spin" /> : <Send size={14} />}
            {asking ? (isAm ? "እያስተማረ ነው…" : "Teaching…") : (isAm ? "አስተማሪውን ጠይቅ" : "Ask Study Tutor")}
          </button>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-[#71717a]">
          {isAm
            ? "የጥናት ጽሑፉ ሲላክ ብቻ ወደ Mr.bot የተዋቀረው AI ይሄዳል። የጥናት አስተማሪው የተለየ የውይይት ታሪክ ይይዛል።"
            : "Your material is sent to Mr.bot's configured AI only when you submit. Lessons stay in a dedicated Study Tutor conversation."}
        </p>
        {askError && <p role="alert" className="mt-2 text-[12px] text-rose-300">{askError}</p>}
      </form>

      {/* Split workspace */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Left: Quiz / Question card */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0d0e11] p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between text-[12px] text-[#a1a1aa]">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen size={13} className="text-[#3ecf8e]" />
                {isAm ? preset.subjectAm : preset.subject}
              </span>
              <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-white">
                {formatTimer(seconds)}
              </span>
            </div>

            <h3 className="mt-4 text-[18px] font-semibold leading-snug text-white">
              {isAm ? preset.questionAm : preset.question}
            </h3>

            <div className="mt-4 space-y-2.5">
              {options.map((option, idx) => {
                const picked = selected === idx;
                const correct = idx === preset.correctIndex;
                let style = "border-white/10 bg-[#12151a] text-[#e4e4e7] hover:border-white/30";
                if (isAnswered) {
                  if (correct) style = "border-[#3ecf8e] bg-[#3ecf8e]/15 text-white";
                  else if (picked) style = "border-rose-500 bg-rose-500/15 text-rose-200";
                  else style = "border-white/5 bg-[#12151a]/60 text-[#71717a]";
                }
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => triggerAnswer(idx)}
                    className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-[13px] font-medium transition-all ${style}`}
                  >
                    <span>{option}</span>
                    {isAnswered && correct && <CheckCircle2 size={16} className="text-[#3ecf8e]" />}
                    {isAnswered && picked && !correct && <XCircle size={16} className="text-rose-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-[12px] text-[#a1a1aa]">
            <span className="inline-flex items-center gap-1.5">
              <Mic size={13} className="text-[#3ecf8e]" />
              {isAm ? "የPDF/ጽሑፍ ትምህርት ወይም ናሙና ጥያቄ" : "Use the material tutor above or try a sample"}
            </span>
            <button
              type="button"
              onClick={() => reset(presetIndex)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-white/5"
            >
              <RotateCcw size={11} />
              {isAm ? "እንደገና" : "Reset"}
            </button>
          </div>
        </div>

        {/* Right: Interactive AI Whiteboard + Reactive 3D Mascot */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#181818] p-5 lg:col-span-7">
          <div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#1F1F1F] p-3">
              <div className="flex items-center gap-3">
                <AnimatedBotLogo size={52} speaking={speaking} mood={mascotMood} teaching={speaking || asking || Boolean(tutorLesson)} interactive className="mrbot-tutor-mascot" />
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white">
                    <PencilRuler size={14} className="text-[#3ecf8e]" />
                    {isAm ? "ዋይትቦርድ አስተማሪ · ቀጥታ ስዕል እና ማብራሪያ" : "Whiteboard Tutor · Live Drawing & Explanation"}
                  </span>
                  <p className="text-[11px] text-[#a1a1aa]">
                    {isAm ? "ቀጥታ ዋይትቦርድ ስዕል · ምሳሌ · ተለዋዋጭ ጥያቄ" : "Live Whiteboard Drawing · Myth vs Fact · Fresh Quiz Every Turn"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {(isAnswered || tutorLesson) && (
                  <button
                    type="button"
                    onClick={() => revealStepsProgressively(tutorLesson ? tutorLesson.steps.length : preset.steps.length)}
                    className="rounded-full border border-white/15 bg-[#181818] px-2.5 py-1 text-[10px] font-medium text-[#e4e4e7] transition-colors hover:border-[#3ecf8e]/50"
                  >
                    {isAm ? "እንደገና ሳል" : "Replay draw"}
                  </button>
                )}
                <span className="shrink-0 rounded-full border border-[#3ecf8e]/30 bg-[#181818] px-2.5 py-1 text-[11px] font-medium text-[#3ecf8e]">
                  {speaking
                    ? (speech.status === "preparing" ? (isAm ? "● ድምፅ እየተዘጋጀ ነው…" : "● Preparing voice…") : (isAm ? "● በድምፅ እያስረዳ ነው…" : "● Speaking live…"))
                    : asking
                      ? (isAm ? "AI እየሳለ ነው…" : "Drawing lesson…")
                      : isAnswered || tutorLesson
                      ? (isAm ? "በዋይትቦርድ ተስሏል" : "Drawn live")
                      : (isAm ? "መልስዎን በመጠበቅ ላይ" : "Waiting for your answer")}
                </span>
              </div>
            </div>

            {/* Live Drawing Whiteboard Canvas */}
            <div className="mrbot-whiteboard-grid mt-4 min-h-[250px] space-y-2.5 rounded-xl border border-white/15 p-4 shadow-inner">
              {!isAnswered && !tutorLesson ? (
                <div className="flex h-[210px] flex-col items-center justify-center text-center text-[#71717a]">
                  <Lightbulb size={26} className="mb-2 text-[#3ecf8e]/70" />
                  <p className="text-[13px] text-[#a1a1aa]">
                    {isAm
                      ? "በግራ በኩል መልስ ይምረጡ ወይም PDF/ጥያቄ ያስገቡ — Mr.bot በዋይትቦርድ ላይ እየሳለ ያስተምራል!"
                      : "Pick an answer on the left or upload a PDF/question above — watch Mr.bot react & draw live on the whiteboard!"}
                  </p>
                </div>
              ) : (
                <>
                  {/* Animated SVG Whiteboard Sketch */}
                  <div key={drawCycle} className="overflow-hidden rounded-lg border border-white/10 bg-black/40 p-2">
                    <svg viewBox="0 0 640 120" className="h-[104px] w-full" role="img" aria-label="Live whiteboard diagram">
                      {(() => {
                        const activeSteps = tutorLesson ? tutorLesson.steps : preset.steps;
                        const shown = activeSteps.slice(0, Math.max(1, visibleSteps));
                        const count = shown.length;
                        const boxW = Math.min(184, Math.floor((600 - (count - 1) * 28) / count));
                        return shown.map((step, i) => {
                          const x = 16 + i * (boxW + 28);
                          const stroke = step.tone === "danger" ? "#fb7185" : step.tone === "success" ? "#3ecf8e" : "#38bdf8";
                          const label = (isAm && "titleAm" in step && typeof step.titleAm === "string" ? step.titleAm : step.title).slice(0, 22);
                          const sub = step.visual.slice(0, 26);
                          return (
                            <g key={`${step.badge}-${i}`}>
                              <rect
                                x={x}
                                y={18}
                                width={boxW}
                                height={82}
                                rx={10}
                                fill="rgba(18, 21, 26, 0.9)"
                                stroke={stroke}
                                strokeWidth="2"
                                className="mrbot-draw-stroke"
                              />
                              <text x={x + 10} y={38} fill={stroke} fontSize="10" fontWeight="700">
                                {step.badge.slice(0, 18)}
                              </text>
                              <text x={x + 10} y={58} fill="#ffffff" fontSize="11" fontWeight="600">
                                {label}
                              </text>
                              <text x={x + 10} y={78} fill="#a1a1aa" fontSize="10">
                                {sub}
                              </text>
                              {i < count - 1 && (
                                <path
                                  d={`M ${x + boxW + 4} 59 L ${x + boxW + 24} 59 M ${x + boxW + 18} 53 L ${x + boxW + 24} 59 L ${x + boxW + 18} 65`}
                                  fill="none"
                                  stroke="#3ecf8e"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  className="mrbot-draw-stroke"
                                />
                              )}
                            </g>
                          );
                        });
                      })()}
                    </svg>
                  </div>

                  {activeStep && (
                    <div
                      data-teaching-stage="true"
                      className="relative overflow-hidden rounded-xl border border-[#3ecf8e]/25 bg-[radial-gradient(circle_at_70%_20%,rgba(62,207,142,0.18),transparent_42%),#101418] p-4 [perspective:900px]"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#3ecf8e]">
                        <span>{isAm ? "የቀጥታ ማስተማሪያ ነጥብ" : "Live teaching stage"}</span>
                        <span className="text-[#a1a1aa]">{activeStep.badge}</span>
                      </div>
                      <div className="mt-3 grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_150px]">
                        <div>
                          <h4 className="text-[15px] font-semibold text-white">{isAm && "titleAm" in activeStep && typeof activeStep.titleAm === "string" ? activeStep.titleAm : activeStep.title}</h4>
                          <p className="mt-1 text-[12px] leading-relaxed text-[#a1a1aa]">{isAm && "noteAm" in activeStep && typeof activeStep.noteAm === "string" ? activeStep.noteAm : activeStep.note}</p>
                        </div>
                        <div className="relative mx-auto h-[96px] w-[140px] [transform:rotateX(12deg)_rotateY(-16deg)] [transform-style:preserve-3d]" aria-label={`3D study object: ${activeStep.visual}`} role="img">
                          <div className="absolute inset-2 translate-x-2 translate-y-2 rounded-2xl border border-sky-300/20 bg-sky-500/10 shadow-[14px_14px_0_rgba(56,189,248,0.12)]" />
                          <div className="relative flex h-full items-center justify-center rounded-2xl border border-sky-300/50 bg-gradient-to-br from-sky-400/25 via-[#121a24] to-[#0b1016] px-3 text-center text-[12px] font-semibold text-white shadow-[0_16px_30px_rgba(0,0,0,0.38)]">
                            <span>{activeStep.visual}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {tutorLesson ? (
                    <>
                      {tutorLesson.steps.slice(0, visibleSteps).map((step) => (
                        <div
                          key={`${step.badge}-${step.title}`}
                          className={`rounded-lg border px-3.5 py-2.5 transition-all ${
                            step.tone === "danger"
                              ? "border-rose-500/35 bg-rose-500/10"
                              : step.tone === "success"
                                ? "border-[#3ecf8e]/35 bg-[#3ecf8e]/10"
                                : "border-sky-400/30 bg-sky-500/10"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-white/80">
                              {step.badge} · {step.title}
                            </span>
                            <span className="text-[11px] text-[#a1a1aa]">{step.note}</span>
                          </div>
                          <p className="mt-1 font-mono text-[13px] font-semibold text-white">{step.visual}</p>
                        </div>
                      ))}
                      {visibleSteps >= tutorLesson.steps.length && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          {demoPreviewMode && (
                            <span className="text-[11px] text-[#a1a1aa]">
                              {isAm ? "የቀጥታ ቅድመ-እይታ · " : "Live preview · "}
                              <a href="/pair" className="text-[#3ecf8e] underline-offset-2 hover:underline">
                                {isAm ? "ለሙሉ AI ይግቡ" : "Sign in for full AI"}
                              </a>
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={asking}
                            onClick={() => void submitTutorRequest(tutorQuestion || (isAm ? "ከዚህ ፋይል ሌላ የተለየ ጥያቄ ጠይቀኝ" : "Ask me a different practice question from this material"))}
                            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#3ecf8e]/40 bg-[#3ecf8e]/10 px-3 py-1.5 text-[11px] font-semibold text-[#3ecf8e] transition-colors hover:bg-[#3ecf8e]/20"
                          >
                            <Sparkles size={12} />
                            {isAm ? "ሌላ የተለየ ጥያቄ ጠይቀኝ" : "Ask a different question on this"}
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    preset.steps.slice(0, visibleSteps).map((step) => (
                      <div
                        key={step.title}
                        className={`rounded-lg border px-3.5 py-2.5 transition-all ${
                          step.tone === "danger"
                            ? "border-rose-500/35 bg-rose-500/10"
                            : step.tone === "success"
                              ? "border-[#3ecf8e]/35 bg-[#3ecf8e]/10"
                              : "border-sky-400/30 bg-sky-500/10"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-white/80">
                            {step.badge} · {isAm ? step.titleAm : step.title}
                          </span>
                          <span className="text-[11px] text-[#a1a1aa]">{isAm ? step.noteAm : step.note}</span>
                        </div>
                        <p className="mt-1 font-mono text-[13px] font-semibold text-white">{step.visual}</p>
                      </div>
                    ))
                  )}
                </>
              )}
            </div>
          </div>

          {/* Mascot + Waveform + Live Captions */}
          <div className="mt-4 flex items-center gap-4 rounded-xl border border-white/10 bg-[#12151a] p-3.5">
            <AnimatedBotLogo size={56} speaking={speaking} mood={mascotMood} teaching={speaking || asking || Boolean(tutorLesson)} interactive className="mrbot-tutor-mascot" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#3ecf8e]">Mr.bot Tutor</span>
                <div className="flex h-3 items-end gap-0.5" aria-hidden="true">
                  {[40, 85, 60, 100, 50, 90, 65].map((h, i) => (
                    <span
                      key={i}
                      style={{ height: speaking ? `${h}%` : "25%" }}
                      className={`w-1 rounded-full transition-all duration-150 ${
                        speaking ? "bg-[#3ecf8e]" : "bg-white/20"
                      }`}
                    />
                  ))}
                </div>
              </div>
              <p aria-live="polite" className="mt-1 text-[12px] leading-relaxed text-[#e4e4e7]">{caption}</p>
              {speech.error && <p role="status" className="mt-1 text-[10px] text-amber-300">Voice: {speech.error}</p>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
