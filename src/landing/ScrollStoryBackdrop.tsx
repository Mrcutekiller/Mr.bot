import { useEffect, useState, type RefObject } from "react";
import { ArrowRight } from "lucide-react";
import { RevealSection } from "./TaglineReveal";

/** Subtle parallax contours keep attention on the product showcase and mascot. */
export function ScrollStoryBackdrop({ scrollRef }: { scrollRef: RefObject<HTMLDivElement | null> }) {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setScrollY(el.scrollTop);
      });
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [scrollRef]);

  const farY = Math.round(scrollY * -0.08);
  const midY = Math.round(scrollY * -0.18);
  const nearY = Math.round(scrollY * -0.3);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden bg-[#000000]">
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        style={{ transform: `translate3d(0, ${farY}px, 0)` }}
        className="absolute inset-x-0 top-0 h-[120vh] w-full opacity-70"
      >
        <path d="M 790 -70 C 1010 42 1225 188 1490 445" fill="none" stroke="#ffffff" strokeOpacity="0.07" />
        <path d="M 736 -42 C 1004 85 1228 250 1466 528" fill="none" stroke="#3ecf8e" strokeOpacity="0.065" />
        <path d="M 878 -92 C 1087 62 1290 255 1452 604" fill="none" stroke="#ffffff" strokeOpacity="0.04" />
      </svg>

      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        style={{ transform: `translate3d(0, ${midY}px, 0)` }}
        className="absolute inset-x-0 top-[14vh] h-[130vh] w-full opacity-55"
      >
        <path d="M0 540 H1440 M0 650 H1440 M0 760 H1440" fill="none" stroke="#ffffff" strokeOpacity="0.035" />
        <path d="M220 0 V900 M440 0 V900 M660 0 V900 M880 0 V900 M1100 0 V900 M1320 0 V900" fill="none" stroke="#ffffff" strokeOpacity="0.025" />
        <circle cx="1060" cy="290" r="380" fill="none" stroke="#3ecf8e" strokeOpacity="0.045" />
      </svg>

      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        style={{ transform: `translate3d(0, ${nearY}px, 0)` }}
        className="absolute inset-x-0 top-[28vh] h-[125vh] w-full opacity-45"
      >
        <path d="M -120 628 C 118 466 337 484 514 630 C 704 786 890 800 1104 652" fill="none" stroke="#ffffff" strokeOpacity="0.045" />
        <path d="M -106 698 C 160 534 378 560 570 707 C 756 849 934 858 1140 720" fill="none" stroke="#3ecf8e" strokeOpacity="0.05" />
        <path d="M0 820 H1440" fill="none" stroke="#ffffff" strokeOpacity="0.05" />
      </svg>
    </div>
  );
}

/** Alternating 02 / 03 editorial story sections matching the video's scroll cadence. */
export function EditorialStoryScenes({ lang }: { lang: "en" | "am" }) {
  const isAm = lang === "am";

  return (
    <div className="mt-16 space-y-20 sm:mt-24 sm:space-y-28">
      {/* 02 / Automation — Right-aligned editorial block */}
      <RevealSection className="grid items-center gap-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#181818]/90 p-6 backdrop-blur-sm">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#1F1F1F] p-4">
            <div>
              <p className="caption-3 text-[#3ecf8e]">02 / LIVE ROUTINE</p>
              <p className="title-2 mt-1 text-white">
                {isAm ? "24/7 አውቶሜሽን" : "FreeLLMAPI · Groq · Gemini · OpenRouter"}
              </p>
            </div>
            <span className="caption-4 rounded-full border border-[#3ecf8e]/30 bg-[#181818] px-3 py-1 text-[#3ecf8e]">
              15/day · 50/wk
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              { label: "FreeLLMAPI", note: "Auto failover" },
              { label: "Groq & Gemini", note: "Fast inference" },
              { label: "Autopost", note: "TikTok · IG · YT" },
            ].map((card) => (
              <div key={card.label} className="rounded-lg border border-white/10 bg-[#1F1F1F] p-3">
                <p className="body-4 text-white">{card.label}</p>
                <p className="caption-5 mt-1 text-[#a1a1aa]">{card.note}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:pl-8">
          <p className="caption-3 tracking-widest text-[#3ecf8e]">02 / Experience</p>
          <h2 className="heading-2 mt-2 text-white">
            {isAm ? "24/7 አውቶሜሽን" : "Autopilot"}
          </h2>
          <p className="body-3 mt-4 max-w-[520px] text-[#a1a1aa]">
            {isAm
              ? "አዲስ ተጠቃሚዎች በነፃ በቀን እና በሳምንት ገደብ ማንኛውንም የAI ሞዴል (FreeLLMAPI፣ Groq፣ Gemini፣ OpenRouter) መምረጥ ይችላሉ — ኮምፒውተርዎ ቢጠፋም ስራዎ 24/7 ይቀጥላል።"
              : "Every new account starts with free daily and weekly access to FreeLLMAPI, Groq, Gemini, and OpenRouter. Pick any model, schedule reels, and let Mr.bot run while you sleep."}
          </p>
          <a
            href="/pair?action=signup"
            className="button-sm mt-6 inline-flex items-center gap-2 text-white transition-colors duration-300 hover:text-[#3ecf8e]"
          >
            <span>— {isAm ? "በነፃ ይጀምሩ" : "Start free"}</span>
            <ArrowRight size={15} />
          </a>
        </div>
      </RevealSection>

      {/* 03 / Education — Left-aligned editorial block */}
      <RevealSection className="grid items-center gap-8 lg:grid-cols-2">
        <div className="order-2 lg:order-1 lg:pr-8">
          <p className="caption-3 tracking-widest text-[#3ecf8e]">03 / Focus</p>
          <h2 className="heading-2 mt-2 text-white">
            {isAm ? "ስማርት ጥናት" : "Clarity"}
          </h2>
          <p className="body-3 mt-4 max-w-[520px] text-[#a1a1aa]">
            {isAm
              ? "የቤት ስራ ፎቶ አንስተው በአማርኛ ወይም በእንግሊዝኛ ደረጃ በደረጃ ማብራሪያ፣ ፍላሽካርድ እና የ12ኛ ክፍል (EUEE) ልምምድ በስማርት ዋይትቦርድ ያግኙ።"
              : "Snap homework or upload notes for step by step explanations, Socratic hints, and Grade 12 national exam preparation in English and Amharic."}
          </p>
          <a
            href="#study-tutor"
            className="button-sm mt-6 inline-flex items-center gap-2 text-white transition-colors duration-300 hover:text-[#3ecf8e]"
          >
            <span>— {isAm ? "ዋይትቦርዱን ይሞክሩ" : "Try the whiteboard"}</span>
            <ArrowRight size={15} />
          </a>
        </div>

        <div className="order-1 rounded-2xl border border-white/10 bg-[#181818]/90 p-6 backdrop-blur-sm lg:order-2">
          <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-5">
            <p className="caption-3 text-[#3ecf8e]">03 / STUDY TUTOR</p>
            <p className="title-2 mt-2 text-white">
              {isAm ? "የእንግሊዝኛ እና አማርኛ ዋይትቦርድ" : "Bilingual Whiteboard · English & አማርኛ"}
            </p>
            <p className="body-6 mt-2 text-[#a1a1aa]">
              {isAm
                ? "ፎርሙላዎችን፣ ግራፎችን እና የሂሳብ ደረጃዎችን በቀጥታ ይመልከቱ።"
                : "Interactive math diagrams, instant flashcards, and step by step guidance from your phone or PC."}
            </p>
          </div>
        </div>
      </RevealSection>
    </div>
  );
}
