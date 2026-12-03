import { useEffect, useState, type RefObject } from "react";
import { ArrowRight } from "lucide-react";
import { RevealSection } from "./TaglineReveal";

/**
 * Multi-layer parallax backdrop inspired by scenic scroll-storytelling (design_taste.mp4).
 * Uses a single requestAnimationFrame-throttled scroll listener on the scroll container
 * and animates only GPU `transform: translate3d(...)` and `opacity`.
 */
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
      {/* Far mountain ridge layer (Ethiopian highlands silhouette) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        style={{ transform: `translate3d(0, ${farY}px, 0)` }}
        className="absolute inset-x-0 top-0 h-[120vh] w-full opacity-55 transition-transform duration-100 ease-out"
      >
        <path
          d="M0,620 L160,480 L310,540 L490,370 L670,490 L860,310 L1060,450 L1250,350 L1440,470 L1440,900 L0,900 Z"
          fill="#181818"
        />
        <circle cx="960" cy="250" r="140" fill="#3ecf8e" fillOpacity="0.08" />
        <circle cx="960" cy="250" r="76" fill="#3ecf8e" fillOpacity="0.12" />
      </svg>

      {/* Midground cascading ridge + waterfall stream lines */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        style={{ transform: `translate3d(0, ${midY}px, 0)` }}
        className="absolute inset-x-0 top-[14vh] h-[130vh] w-full opacity-75 transition-transform duration-100 ease-out"
      >
        <path
          d="M0,690 L220,560 L410,640 L610,510 L830,630 L1080,490 L1310,610 L1440,540 L1440,900 L0,900 Z"
          fill="#1F1F1F"
        />
        <rect x="260" y="560" width="6" height="320" rx="3" fill="#3ecf8e" fillOpacity="0.16" />
        <rect x="276" y="590" width="3" height="290" rx="1.5" fill="#3ecf8e" fillOpacity="0.10" />
      </svg>

      {/* Foreground silhouette framing */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        style={{ transform: `translate3d(0, ${nearY}px, 0)` }}
        className="absolute inset-x-0 top-[28vh] h-[125vh] w-full opacity-85 transition-transform duration-100 ease-out"
      >
        <path
          d="M0,780 Q320,690 680,770 T1440,720 L1440,900 L0,900 Z"
          fill="#131209"
        />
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
