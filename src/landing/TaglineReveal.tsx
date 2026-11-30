import { useEffect, useRef, useState, type ReactNode } from "react";

/** Reveals a section once on scroll using IntersectionObserver (no unthrottled scroll listeners). */
export function RevealSection({
  children,
  className = "",
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={ref}
      id={id}
      className={`transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"
      } ${className}`}
    >
      {children}
    </section>
  );
}

/**
 * Mandatory B11 Tagline Reveal section.
 * Words start at 30% opacity and transition individually to 100% opacity in reading order
 * as each word crosses into the viewport via IntersectionObserver.
 */
export function TaglineReveal({ lang }: { lang: "en" | "am" }) {
  const containerRef = useRef<HTMLElement | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);

  const lines =
    lang === "am"
      ? [
          "ቪዲዮ ይስሩ፣ 24/7 በራሱ ፖስት ያድርጉ፣",
          "እና በስማርት ዋይትቦርድ ያጥኑ — ሁሉም በብር።",
        ]
      : [
          "Run automated tasks while your PC sleeps.",
          "Study, create videos, and pay in Ethiopian Birr.",
        ];

  const words = lines.flatMap((line, lineIdx) =>
    line.split(" ").map((word, wordIdx, arr) => ({
      text: word,
      lineBreakAfter: wordIdx === arr.length - 1 && lineIdx < lines.length - 1,
    })),
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setRevealedCount(words.length);
      return;
    }

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setRevealedCount(words.length);
      return;
    }

    const wordNodes = Array.from(el.querySelectorAll<HTMLElement>("[data-tagline-word]"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-tagline-word") ?? "0");
            setRevealedCount((prev) => Math.max(prev, idx + 1));
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -18% 0px", threshold: 0.5 },
    );

    for (const node of wordNodes) observer.observe(node);
    return () => observer.disconnect();
  }, [lang, words.length]);

  return (
    <section ref={containerRef} className="py-16 sm:py-24">
      <div className="mx-auto max-w-[680px] text-center">
        <p className="caption-3 uppercase tracking-widest text-[#3ecf8e]">
          {lang === "am" ? "ለምን Mr.bot" : "Built for daily output"}
        </p>
        <h2 className="heading-2 mt-4 leading-tight text-white">
          {words.map((item, idx) => (
            <span key={`${idx}-${item.text}`}>
              <span
                data-tagline-word={idx}
                style={{ transitionDelay: `${Math.min(idx * 35, 350)}ms` }}
                className={`inline-block transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  idx < revealedCount ? "opacity-100" : "opacity-30"
                }`}
              >
                {item.text}
              </span>
              {item.lineBreakAfter ? <br /> : " "}
            </span>
          ))}
        </h2>
      </div>
    </section>
  );
}
