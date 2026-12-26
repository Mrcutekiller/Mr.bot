import { useEffect, useMemo, useRef, useState } from "react";

import { buildWhiteboardScript, type WbLessonInput, type WbTone } from "./whiteboard-script";

const TONE_COLOR: Record<WbTone, string> = {
  ink: "#0f2b1e",
  muted: "#5c6b63",
  accent: "#1d6f4f",
  danger: "#b4232f",
  success: "#1d6f4f",
};

/** The board writes itself: strokes are drawn with a pen and lines are typed a character at a time, in the order the
 * lesson teaches them. It starts the moment it mounts, so opening the whiteboard is the lesson starting, and it replays
 * on a loop so the board is never a static page. */
export function LiveWhiteboard({ lesson, loop = true }: { lesson: WbLessonInput; loop?: boolean }) {
  const script = useMemo(() => buildWhiteboardScript(lesson), [lesson]);
  const [clock, setClock] = useState(0);
  const [cycle, setCycle] = useState(0);
  const frame = useRef(0);
  const start = useRef(0);

  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setClock(script.duration);
      return;
    }
    start.current = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start.current;
      if (elapsed >= script.duration) {
        setClock(script.duration);
        if (loop) {
          window.setTimeout(() => setCycle((c) => c + 1), 2200);
          return;
        }
        return;
      }
      setClock(elapsed);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [script, loop, cycle]);

  const typed = (text: string, delay: number, cps: number) => {
    const elapsed = clock - delay;
    if (elapsed <= 0) return "";
    const count = Math.floor((elapsed / 1000) * cps);
    return text.slice(0, Math.max(0, Math.min(text.length, count)));
  };

  return (
    <svg
      key={cycle}
      viewBox={`0 0 ${script.width} ${script.height}`}
      className="w-full"
      role="img"
      aria-label={`Live whiteboard: ${lesson.heading}`}
      data-live-whiteboard=""
      data-whiteboard-duration={script.duration}
    >
      <rect width={script.width} height={script.height} rx="10" fill="#f7f8f6" />
      {script.strokes.map((stroke) => {
        const elapsed = clock - stroke.delay;
        const progress = Math.max(0, Math.min(1, elapsed / stroke.dur));
        if (progress <= 0) return null;
        return (
          <path
            key={stroke.id}
            d={stroke.d}
            fill="none"
            stroke={TONE_COLOR[stroke.tone]}
            strokeWidth={stroke.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - progress}
            opacity={stroke.tone === "muted" ? 0.7 : 1}
          />
        );
      })}
      {script.texts.map((line) => {
        const shown = typed(line.text, line.delay, line.cps);
        if (!shown) return null;
        return (
          <text
            key={line.id}
            x={line.x}
            y={line.y}
            fontSize={line.size}
            fontWeight={line.weight}
            fill={TONE_COLOR[line.tone]}
            textAnchor={line.id.startsWith("badge") ? "middle" : "start"}
            fontFamily={line.hand ? "'Caveat Brush', 'Segoe Print', cursive" : "inherit"}
          >
            {shown}
          </text>
        );
      })}
    </svg>
  );
}
