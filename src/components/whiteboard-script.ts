/** The whiteboard draws itself: a lesson becomes an ordered script of pen strokes and typed lines, each with its own
 * start time, so the board writes live instead of appearing already written. Pure and deterministic, so the timing can
 * be tested without a DOM. */

export type WbTone = "ink" | "muted" | "accent" | "danger" | "success";

export interface WbStroke {
  id: string;
  d: string;
  tone: WbTone;
  width: number;
  delay: number;
  dur: number;
}

export interface WbText {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  weight: number;
  tone: WbTone;
  hand: boolean;
  delay: number;
  /** Characters per second, so a long line takes longer to write than a short one. */
  cps: number;
}

export interface WbScript {
  width: number;
  height: number;
  strokes: WbStroke[];
  texts: WbText[];
  /** When the last line finishes, in ms from mount. */
  duration: number;
}

export interface WbLessonInput {
  heading: string;
  steps: readonly { badge: string; title: string; visual: string; tone: "danger" | "success" | "info" }[];
  question?: string;
}

const MARGIN = 44;
const WIDTH = 720;
const HEADING_Y = 74;
const FIRST_ROW_Y = 138;
const ROW_H = 64;
const QUESTION_H = 66;

/** Rough advance width per character for the board's fonts, used to keep a line inside the frame. */
function fit(text: string, x: number, size: number): string {
  const room = WIDTH - MARGIN - x;
  const perChar = size * 0.54;
  const max = Math.max(8, Math.floor(room / perChar));
  const clean = text.replace(/\s+/gu, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

function circle(cx: number, cy: number, r: number): string {
  return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0`;
}

function rule(x1: number, y: number, x2: number): string {
  const mid = (x1 + x2) / 2;
  return `M ${x1} ${y} Q ${mid} ${y - 5} ${x2} ${y + 2}`;
}

function box(x: number, y: number, w: number, h: number): string {
  const r = 12;
  return [
    `M ${x + r} ${y}`,
    `L ${x + w - r} ${y}`,
    `Q ${x + w} ${y} ${x + w} ${y + r}`,
    `L ${x + w} ${y + h - r}`,
    `Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
    `L ${x + r} ${y + h}`,
    `Q ${x} ${y + h} ${x} ${y + h - r}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
  ].join(" ");
}

function arrow(x: number, y1: number, y2: number): string {
  return `M ${x} ${y1} L ${x} ${y2} M ${x - 5} ${y2 - 7} L ${x} ${y2} L ${x + 5} ${y2 - 7}`;
}

const toneOf = (tone: "danger" | "success" | "info"): WbTone =>
  tone === "danger" ? "danger" : tone === "success" ? "success" : "accent";

/** A line takes longer the more of it there is, so the pen never races ahead of the words. */
const typingMs = (text: string, cps: number): number => Math.round((text.length / cps) * 1000);

export function buildWhiteboardScript(input: WbLessonInput): WbScript {
  const strokes: WbStroke[] = [];
  const texts: WbText[] = [];
  const steps = input.steps.slice(0, 5);
  let cursor = 220;
  let n = 0;
  const id = (kind: string) => `${kind}-${(n += 1)}`;

  const heading = fit(input.heading, MARGIN, 30);
  texts.push({
    id: id("heading"), text: heading, x: MARGIN, y: HEADING_Y, size: 30, weight: 700,
    tone: "ink", hand: true, delay: cursor, cps: 24,
  });
  cursor += typingMs(heading, 24) + 160;

  strokes.push({ id: id("rule"), d: rule(MARGIN, HEADING_Y + 18, WIDTH - MARGIN), tone: "ink", width: 2.4, delay: cursor, dur: 520 });
  cursor += 640;

  steps.forEach((step, index) => {
    const y = FIRST_ROW_Y + index * ROW_H;
    const cx = MARGIN + 18;
    const cy = y + 16;

    strokes.push({ id: id("bullet"), d: circle(cx, cy, 17), tone: toneOf(step.tone), width: 2.6, delay: cursor, dur: 420 });
    texts.push({
      id: id("badge"), text: String(index + 1), x: cx, y: cy + 6, size: 17, weight: 800,
      tone: toneOf(step.tone), hand: false, delay: cursor + 260, cps: 40,
    });
    cursor += 380;

    const title = fit(step.title, MARGIN + 48, 19);
    texts.push({
      id: id("title"), text: title, x: MARGIN + 48, y: y + 12, size: 19, weight: 700,
      tone: "ink", hand: true, delay: cursor, cps: 26,
    });
    cursor += typingMs(title, 26) + 120;

    const visual = fit(step.visual, MARGIN + 48, 14);
    if (visual) {
      texts.push({
        id: id("visual"), text: visual, x: MARGIN + 48, y: y + 36, size: 14, weight: 600,
        tone: "muted", hand: false, delay: cursor, cps: 30,
      });
      cursor += typingMs(visual, 30) + 140;
    }

    if (index < steps.length - 1) {
      strokes.push({ id: id("link"), d: arrow(cx, cy + 22, y + ROW_H - 4), tone: "ink", width: 1.6, delay: cursor, dur: 300 });
      cursor += 220;
    }
  });

  const questionTop = FIRST_ROW_Y + steps.length * ROW_H + 6;
  const question = input.question ? fit(input.question, MARGIN + 18, 15) : "";
  if (question) {
    strokes.push({ id: id("qbox"), d: box(MARGIN, questionTop, WIDTH - MARGIN * 2, QUESTION_H), tone: "accent", width: 2.2, delay: cursor, dur: 560 });
    cursor += 640;
    texts.push({
      id: id("qlabel"), text: "YOUR TURN", x: MARGIN + 18, y: questionTop + 22, size: 11, weight: 800,
      tone: "accent", hand: false, delay: cursor, cps: 34,
    });
    cursor += 220;
    texts.push({
      id: id("question"), text: question, x: MARGIN + 18, y: questionTop + 46, size: 15, weight: 700,
      tone: "ink", hand: true, delay: cursor, cps: 28,
    });
    cursor += typingMs(question, 28);
  }

  return {
    width: WIDTH,
    height: questionTop + (question ? QUESTION_H : 0) + 44,
    strokes,
    texts,
    duration: cursor + 700,
  };
}
