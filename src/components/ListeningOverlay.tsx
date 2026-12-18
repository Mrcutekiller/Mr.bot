import { useEffect, useState } from "react";

/**
 * The listening badge shown while Mr.bot is hearing: the character inside a soft bubble with the word "Listening" and a
 * stop control, the way the demo video shows it. It is deliberately an overlay, not a screen: the work keeps happening
 * behind it, and the only thing it takes is a click on the stop button.
 */
export function ListeningOverlay({
  logo,
  listening,
  working = false,
  onStop,
  onDone,
}: {
  /** The character, drawn by the caller so it stays the app's own mascot. */
  logo: React.ReactNode;
  listening: boolean;
  /** True once the words have become a task, so the badge can say it is working instead of listening. */
  working?: boolean;
  onStop(): void;
  onDone?(): void;
}) {
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!listening) return;
    setSeen(true);
    const id = window.setTimeout(() => setSeen(false), 60_000);
    return () => window.clearTimeout(id);
  }, [listening]);

  if (!listening && !seen) return null;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-[70] grid place-items-center bg-black/55 backdrop-blur-[2px]"
      data-mrbot-listening={listening ? "true" : "false"}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="mrbot-listening-pulse relative grid size-32 place-items-center">
          <span className="absolute inset-0 rounded-full bg-[#3ecf8e]/25 blur-xl" aria-hidden="true" />
          <div className="relative">{logo}</div>
        </div>
        <div className="flex items-center gap-3 rounded-full bg-white/92 px-5 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
          <span className="text-[15px] font-semibold text-[#111]">
            {listening ? "Listening" : working ? "Working" : "Done"}
          </span>
          <button
            type="button"
            onClick={onStop}
            aria-label={listening ? "Stop listening" : "Dismiss"}
            className="grid size-7 place-items-center rounded-full bg-[#111] text-white"
          >
            <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden="true">
              {listening ? <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /> : <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />}
            </svg>
          </button>
        </div>
        <p className="max-w-[34ch] text-center text-[12.5px] text-white/72">
          {listening ? "Speak to Mr.bot. Press the square when you are finished." : "Mr.bot is on it."}
        </p>
        {onDone && !listening ? (
          <button type="button" onClick={onDone} className="text-[12.5px] text-white/70 underline">
            Close
          </button>
        ) : null}
      </div>
    </div>
  );
}
