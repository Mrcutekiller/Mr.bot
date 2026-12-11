import { useState } from "react";

// Desktop-only "tape shelf" hero for Mr.bot. Each spine is one thing Mr.bot can do.
// Click a spine (or use the arrows) to read its explanation on the big cover.

const BLUE = "#1F4FD8";
const CREAM = "#EFEDE6";
const INK = "#111111";

interface ShelfItem {
  id: string;
  title: string;
  subtitle: string;
  category: "chat" | "video" | "study" | "automation";
  year: string;
  color: string;
  text: string;
  points: string[];
}

const SHELF: ShelfItem[] = [
  {
    id: "chat",
    title: "AI Chat",
    subtitle: "Ask anything in English or አማርኛ",
    category: "chat",
    year: "Chat",
    color: BLUE,
    text: "Ask questions, pick models, and create specialist bots for the work you repeat.",
    points: ["Groq, Gemini, OpenRouter and more", "Create up to 5 custom bots", "English & Amharic replies"],
  },
  {
    id: "web",
    title: "Web & UI Design",
    subtitle: "From idea to working code",
    category: "chat",
    year: "Build",
    color: "#2b2b2b",
    text: "Shape website ideas, refine interface details, and turn the direction into working code.",
    points: ["Website and UI/UX drafts", "Refine layouts with chat", "Export code you can run"],
  },
  {
    id: "video",
    title: "9:16 Video Studio",
    subtitle: "Auto-crop with Amharic captions",
    category: "video",
    year: "Video",
    color: "#d9432b",
    text: "Turn raw clips into TikTok, Reels and Shorts ready videos with color, transitions and captions.",
    points: ["Auto-crop to 1080×1920", "Amharic (Ge'ez) & English captions", "Color grade with FFmpeg"],
  },
  {
    id: "study",
    title: "Study Tutor",
    subtitle: "Whiteboard & voice tutor",
    category: "study",
    year: "Study",
    color: "#1e6b52",
    text: "Solve homework step by step on a live whiteboard, with a voice tutor and flashcards.",
    points: ["Photo homework solver", "Grade 12 / EUEE prep mode", "Instant flashcards"],
  },
  {
    id: "auto",
    title: "24/7 Autopost",
    subtitle: "TikTok, Instagram, YouTube",
    category: "automation",
    year: "Auto",
    color: "#c9a227",
    text: "Schedule daily posts that run in the cloud, even when your PC is turned off.",
    points: ["Daily scheduled publishing", "Runs while PC is off", "Connected channels in one place"],
  },
  {
    id: "voice",
    title: "Voice Dictation",
    subtitle: "Speak instead of type",
    category: "study",
    year: "Voice",
    color: "#5b3a8c",
    text: "Dictate in Amharic or English and let the tutor read answers back to you.",
    points: ["Amharic & English dictation", "Reactive voice tutor", "Works on Phone, Web and PC"],
  },
  {
    id: "pay",
    title: "Pay in Birr",
    subtitle: "CBE Birr & Telebirr",
    category: "automation",
    year: "Pay",
    color: "#2b2b2b",
    text: "Pay locally in ETB. No Visa or Mastercard and no USD needed.",
    points: ["CBE Birr & Telebirr QR", "Receipt checked in under 60s", "Start free with no card"],
  },
];

const FILTERS: Array<{ key: "all" | ShelfItem["category"]; label: string }> = [
  { key: "all", label: "All / ሁሉም" },
  { key: "chat", label: "Chat" },
  { key: "video", label: "Video" },
  { key: "study", label: "Study" },
  { key: "automation", label: "Automation" },
];

function Spine({ item, active, onClick }: { item: ShelfItem; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={item.title}
      className="relative flex h-[300px] w-[58px] shrink-0 flex-col items-center justify-between overflow-hidden rounded-[3px] py-4 transition-transform duration-300 hover:-translate-y-2"
      style={{
        background: active ? BLUE : item.color,
        color: CREAM,
        boxShadow: active ? "0 10px 24px rgba(31,79,216,0.35)" : "0 4px 10px rgba(0,0,0,0.18)",
      }}
    >
      <span className="text-[9px] tracking-[0.2em] opacity-70">{item.year.toUpperCase()}</span>
      <span
        className="font-serif text-[15px] font-semibold tracking-wide"
        style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
      >
        {item.title}
      </span>
      <span className="text-[9px] tracking-[0.15em] opacity-80">MR.BOT</span>
    </button>
  );
}

export function DesktopShelf() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const visible = filter === "all" ? SHELF : SHELF.filter((i) => i.category === filter);
  const [selectedId, setSelectedId] = useState(SHELF[0]!.id);
  const selected = visible.find((i) => i.id === selectedId) ?? visible[0] ?? SHELF[0]!;
  const index = visible.findIndex((i) => i.id === selected.id);

  function step(dir: -1 | 1) {
    if (visible.length === 0) return;
    const next = (index + dir + visible.length) % visible.length;
    setSelectedId(visible[next]!.id);
  }

  return (
    <div className="hidden min-h-[100vh] flex-col md:flex" style={{ background: CREAM, color: INK }}>
      {/* Top bar: logo centered in blue */}
      <header className="flex items-center justify-between px-10 pt-7">
        <a href="/#workflow" className="font-mono text-[11px] tracking-widest" style={{ color: INK }}>
          HOW IT WORKS
        </a>
        <div className="flex flex-col items-center">
          <span className="font-serif text-[30px] font-bold leading-none" style={{ color: BLUE }}>
            Mr.bot
          </span>
          <span className="mt-1 text-[9px] tracking-[0.35em]" style={{ color: BLUE }}>
            YOUR AI WORKSPACE
          </span>
        </div>
        <a href="/pair?action=signup" className="font-mono text-[11px] tracking-widest" style={{ color: INK }}>
          START FREE →
        </a>
      </header>

      {/* Filter tabs */}
      <div className="mt-6 flex justify-center">
        <div className="inline-flex border" style={{ borderColor: INK }}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setFilter(f.key);
                  const first = f.key === "all" ? SHELF : SHELF.filter((i) => i.category === f.key);
                  if (first[0]) setSelectedId(first[0].id);
                }}
                className="px-3 py-1 text-[11px]"
                style={{
                  background: on ? BLUE : "transparent",
                  color: on ? CREAM : INK,
                  borderRight: `1px solid ${INK}`,
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shelf */}
      <div className="relative mt-10 flex items-end justify-center gap-[6px] overflow-x-auto px-10 pb-2">
        {visible.map((item) => (
          <Spine key={item.id} item={item} active={item.id === selected.id} onClick={() => setSelectedId(item.id)} />
        ))}
      </div>

      {/* Explanation under the shelf */}
      <div className="mx-auto mt-8 grid max-w-4xl grid-cols-[1fr_1.4fr] items-center gap-10 px-10">
        <div
          className="flex h-[210px] flex-col justify-between rounded-[4px] p-6"
          style={{ background: selected.color, color: CREAM }}
        >
          <span className="text-[10px] tracking-[0.3em] opacity-80">MR.BOT · {selected.year.toUpperCase()}</span>
          <span className="font-serif text-[30px] font-semibold leading-tight">{selected.title}</span>
          <span className="text-[11px] opacity-80">{selected.subtitle}</span>
        </div>
        <div>
          <p className="font-serif text-[22px] leading-snug">{selected.text}</p>
          <ul className="mt-4 space-y-2">
            {selected.points.map((p) => (
              <li key={p} className="flex gap-2 text-[13px]">
                <span style={{ color: BLUE }}>■</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
          <a
            href="/pair?action=signup"
            className="mt-6 inline-block px-5 py-2 text-[12px] tracking-widest"
            style={{ background: BLUE, color: CREAM }}
          >
            TRY MR.BOT FREE
          </a>
        </div>
      </div>

      {/* Prev / next */}
      <div className="mt-8 flex items-center justify-center gap-10">
        <button type="button" onClick={() => step(-1)} aria-label="Previous" className="text-[22px]" style={{ color: INK }}>
          ←
        </button>
        <span className="font-mono text-[11px] tracking-widest">
          {String(index + 1).padStart(2, "0")} / {String(visible.length).padStart(2, "0")}
        </span>
        <button type="button" onClick={() => step(1)} aria-label="Next" className="text-[22px]" style={{ color: INK }}>
          →
        </button>
      </div>

      <footer className="mt-auto flex items-center justify-between px-10 py-6 font-mono text-[10px] tracking-widest">
        <span>© MR.BOT · BUILT BY BIRUK (MR.CUTE)</span>
        <span>
          <a href="#faq">FAQ</a> · <a href="#pricing">PRICING</a> · <a href="/download">DOWNLOAD</a>
        </span>
      </footer>
    </div>
  );
}
