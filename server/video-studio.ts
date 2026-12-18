// Composes the studio-split promo: a flat stage, one giant condensed headline on the left, the
// product's own screen floating in a rounded card on the right, a step bar across the top, and a
// logo end card. Everything is drawn by ffmpeg from stills and screen recordings, so the product's
// real interface is what the viewer sees — the layout never repaints it.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { promisify } from "node:util";

import { ASPECT_DIMENSIONS, renderEdit, type ClipPlan, type EditResult, type VideoAspect } from "./video-edit.ts";
import { escapeDrawtext, type TransitionName } from "./video-pro.ts";

const execFileAsync = promisify(execFile);
const FPS = 30;
const IMAGE_TYPES = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const VIDEO_TYPES = new Set([".mp4", ".mov", ".m4v", ".webm", ".mkv"]);

/** The condensed display face the reference promo uses; the rest are fallbacks per platform. */
const HEADLINE_FONTS = [
  "C:/Windows/Fonts/impact.ttf",
  "/Library/Fonts/Impact.ttf",
  "/usr/share/fonts/truetype/msttcorefonts/Impact.ttf",
  "C:/Windows/Fonts/ariblk.ttf",
  "/Library/Fonts/Arial Black.ttf",
  "/usr/share/fonts/truetype/msttcorefonts/Arial_Black.ttf",
];
const UI_FONTS = [
  "C:/Windows/Fonts/arialbd.ttf",
  "/Library/Fonts/Arial Bold.ttf",
  "/usr/share/fonts/truetype/msttcorefonts/Arial_Bold.ttf",
  "C:/Windows/Fonts/arial.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
];

const COLORS = {
  background: "0xFAFAFA",
  ink: "0x14141A",
  muted: "0x9AA0A6",
  kicker: "0x6B7280",
  border: "0xE6E7EB",
  accent: "0x2C55FF",
};

export interface StudioFilmScene {
  /** A screenshot or a screen recording of the real product. */
  path: string;
  durationSeconds: number;
  headline?: string;
  kicker?: string;
  /** Which step of `steps` this scene is on. Defaults to the scene's position. */
  step?: number;
}

export interface StudioFilmSpec {
  scenes: StudioFilmScene[];
  /** Progress labels across the top, e.g. ["READ", "SPLIT", "RUN", "SHIP"]. */
  steps?: string[];
  outDir: string;
  aspect?: VideoAspect;
  logoPath?: string;
  wordmark?: string;
  tagline?: string;
  accent?: string;
  transition?: TransitionName;
  musicPath?: string;
  musicVolume?: number;
  endCardSeconds?: number;
  signal?: AbortSignal;
}

interface StudioBar {
  x: number;
  y: number;
  size: number;
  gap: number;
  muted: string;
}

interface StudioHeadline {
  x: number;
  centerY: number;
  size: number;
  lead: number;
  maxWidth: number;
  maxLines: number;
  color: string;
}

interface StudioStage {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface StudioCard {
  radius: number;
  border: string;
  shadowDx: number;
  shadowDy: number;
  shadowBlur: number;
  shadowAlpha: number;
}

interface StudioEndCard {
  top: number;
  logoSize: number;
  wordmarkSize: number;
  gap: number;
  taglineSize: number;
  taglineLead: number;
  taglineTop: number;
}

export interface StudioLayout {
  width: number;
  height: number;
  background: string;
  bar: StudioBar;
  headline: StudioHeadline;
  stage: StudioStage;
  kicker: { size: number; gap: number; color: string };
  card: StudioCard;
  end: StudioEndCard;
}

/** Geometry for one aspect. The 16:9 numbers follow the reference cut: bar at the top left,
 * headline block centred against the card, card floating in the right two thirds. */
export function studioLayout(aspect: VideoAspect): StudioLayout {
  const { width, height } = ASPECT_DIMENSIONS[aspect];
  if (aspect === "9:16") {
    return {
      width, height,
      background: COLORS.background,
      bar: { x: 72, y: 132, size: 24, gap: 34, muted: COLORS.muted },
      headline: { x: 72, centerY: 470, size: 116, lead: 134, maxWidth: 936, maxLines: 4, color: COLORS.ink },
      stage: { x: 72, y: 780, w: 936, h: 940 },
      kicker: { size: 26, gap: 54, color: COLORS.kicker },
      card: { radius: 26, border: COLORS.border, shadowDx: 0, shadowDy: 18, shadowBlur: 36, shadowAlpha: 0.22 },
      end: { top: 640, logoSize: 200, wordmarkSize: 104, gap: 44, taglineSize: 92, taglineLead: 108, taglineTop: 980 },
    };
  }
  if (aspect === "1:1") {
    return {
      width, height,
      background: COLORS.background,
      bar: { x: 64, y: 110, size: 22, gap: 30, muted: COLORS.muted },
      headline: { x: 64, centerY: 330, size: 96, lead: 112, maxWidth: 952, maxLines: 3, color: COLORS.ink },
      stage: { x: 64, y: 480, w: 952, h: 536 },
      kicker: { size: 24, gap: 48, color: COLORS.kicker },
      card: { radius: 24, border: COLORS.border, shadowDx: 0, shadowDy: 16, shadowBlur: 32, shadowAlpha: 0.22 },
      end: { top: 260, logoSize: 148, wordmarkSize: 76, gap: 32, taglineSize: 68, taglineLead: 82, taglineTop: 520 },
    };
  }
  return {
    width, height,
    background: COLORS.background,
    bar: { x: 88, y: 132, size: 26, gap: 46, muted: COLORS.muted },
    headline: { x: 88, centerY: 560, size: 136, lead: 156, maxWidth: 848, maxLines: 4, color: COLORS.ink },
    stage: { x: 1000, y: 150, w: 856, h: 780 },
    kicker: { size: 26, gap: 56, color: COLORS.kicker },
    card: { radius: 26, border: COLORS.border, shadowDx: 0, shadowDy: 16, shadowBlur: 34, shadowAlpha: 0.22 },
    end: { top: 268, logoSize: 176, wordmarkSize: 96, gap: 40, taglineSize: 84, taglineLead: 100, taglineTop: 570 },
  };
}

function resolveFont(candidates: string[]): string | undefined {
  return candidates.find((path) => existsSync(path));
}

/** ffmpeg wants a path's colon doubled inside a filter option; quoting alone does not hold it. */
function escFont(path: string): string {
  return path.replace(/:/g, "\\\\:");
}

function normalizeColor(color: string): string {
  const trimmed = color.trim();
  return trimmed.startsWith("#") ? `0x${trimmed.slice(1)}` : trimmed;
}

interface DrawTextOptions {
  text: string;
  size: number;
  color: string;
  font?: string;
  x: string;
  y: string;
  alpha?: string;
}

function drawtext(options: DrawTextOptions): string {
  const tokens = [`text='${escapeDrawtext(options.text)}'`, `fontsize=${options.size}`, `fontcolor=${options.color}`];
  if (options.font) tokens.push(`fontfile=${escFont(options.font)}`);
  tokens.push(`x=${options.x}`, `y=${options.y}`);
  if (options.alpha) tokens.push(`alpha='${options.alpha}'`);
  return `drawtext=${tokens.join(":")}`;
}

/** Alpha ramp for an element that arrives after the cut. Commas must survive the graph parser. */
function fadeIn(startSeconds: number, rampSeconds: number): string {
  return `min(1\\,max(0\\,(t-${startSeconds})/${rampSeconds}))`;
}

async function runFfmpeg(args: string[], timeoutMs = 180_000): Promise<void> {
  try {
    await execFileAsync("ffmpeg", ["-y", "-v", "error", ...args], { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024 });
  } catch (error) {
    const stderr = String((error as { stderr?: unknown }).stderr ?? "");
    const lines = stderr.split("\n").map((line) => line.trim()).filter(Boolean);
    const detail = lines.filter((line) => /error|invalid|unable|no such|failed/i.test(line)).slice(-3).join(" ");
    const tail = lines.slice(-6).join(" | ");
    throw new Error(`ffmpeg failed: ${detail || tail || (error instanceof Error ? error.message : String(error))}${detail && tail ? ` — ${tail}` : ""}`);
  }
}

async function probeSize(path: string): Promise<{ width: number; height: number }> {
  let stdout: string;
  try {
    ({ stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", path,
    ], { timeout: 30_000 }));
  } catch (error) {
    throw new Error(`Could not inspect ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const [width, height] = stdout.trim().split(/[,\s]+/).map(Number);
  if (!width || !height) throw new Error(`Could not read the frame size of ${path}.`);
  return { width, height };
}

interface TextMetrics {
  width: number;
  height: number;
  /** Distance from the drawtext y to the first inked row, so baselines can be aligned. */
  top: number;
}

const metricsCache = new Map<string, TextMetrics>();
let metricsCounter = 0;

/** Ink box of one line, measured by rendering it. Font metrics are not readable from JS, and the
 * headline only fits if the real widths are known. */
async function measureText(dir: string, font: string | undefined, size: number, text: string): Promise<TextMetrics> {
  const key = `${font ?? "default"}|${size}|${text}`;
  const cached = metricsCache.get(key);
  if (cached) return cached;

  let canvasWidth = Math.min(9600, Math.max(160, Math.ceil(size * text.length * 1.4) + 160));
  const canvasHeight = Math.ceil(size * 2.6) + 96;
  const anchorY = Math.ceil(size * 0.9);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const rawPath = join(dir, `metrics-${(metricsCounter += 1)}.raw`);
    await runFfmpeg([
      "-f", "lavfi", "-i", `color=c=black:s=${canvasWidth}x${canvasHeight}:r=1:d=1`,
      "-vf", drawtext({ text, size, color: "white", font, x: "60", y: String(anchorY) }),
      "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", rawPath,
    ], 60_000);
    const raw = await readFile(rawPath);
    await rm(rawPath, { force: true });

    let x0 = Number.POSITIVE_INFINITY;
    let x1 = -1;
    let y0 = Number.POSITIVE_INFINITY;
    let y1 = -1;
    for (let y = 0; y < canvasHeight; y += 1) {
      const row = y * canvasWidth;
      for (let x = 0; x < canvasWidth; x += 1) {
        if (raw[row + x]! > 110) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) {
      const empty: TextMetrics = { width: 0, height: 0, top: 0 };
      metricsCache.set(key, empty);
      return empty;
    }
    // Ink reaching the canvas edge means the line was clipped: widen and measure again.
    if (x1 >= canvasWidth - 4 && attempt === 0) {
      canvasWidth = Math.min(16000, Math.ceil(canvasWidth * 1.6));
      continue;
    }
    const metrics: TextMetrics = { width: x1 - x0 + 1, height: y1 - y0 + 1, top: y0 - anchorY };
    metricsCache.set(key, metrics);
    return metrics;
  }
  throw new Error(`Could not measure the headline line "${text}".`);
}

function widthOf(text: string, ratio: number, size: number): number {
  const space = ratio * size * 0.6;
  let width = 0;
  for (const character of text) width += character === " " ? space : ratio * size;
  return width;
}

function greedyWrap(text: string, ratio: number, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && widthOf(candidate, ratio, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

interface HeadlineLayout {
  lines: string[];
  size: number;
  widths: number[];
  heights: number[];
}

/** Uppercase, greedy-wrapped, then shrunk until the real rendered widths clear the column. */
async function layoutHeadline(
  dir: string,
  text: string,
  font: string | undefined,
  startSize: number,
  maxWidth: number,
  maxLines: number,
): Promise<HeadlineLayout> {
  const clean = text.trim().replace(/\s+/g, " ").toUpperCase();
  const reference = await measureText(dir, font, 100, clean);
  const ratio = reference.width > 0 ? reference.width / 100 / clean.length : 0.55;

  let size = startSize;
  let best: HeadlineLayout = { lines: [clean], size, widths: [], heights: [] };
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const lines = greedyWrap(clean, ratio, size, maxWidth * 0.97);
    const measured = await Promise.all(lines.map(async (line) => measureText(dir, font, size, line)));
    best = { lines, size, widths: measured.map((item) => item.width), heights: measured.map((item) => item.height) };
    const widest = Math.max(...best.widths);
    if (lines.length <= maxLines && widest <= maxWidth) return best;
    size = lines.length > maxLines
      ? Math.floor(size * 0.9)
      : Math.max(40, Math.floor(size * (maxWidth / widest) * 0.96));
    if (size < 40) break;
  }
  if (best.lines.length > maxLines) {
    best = { ...best, lines: best.lines.slice(0, maxLines), widths: best.widths.slice(0, maxLines), heights: best.heights.slice(0, maxLines) };
  }
  return best;
}

/** Alpha channel of a rounded rectangle: 1 inside the corners' arc, 0 outside. `&&` is not a
 * boolean operator in ffmpeg expressions, so AND multiplies and OR adds, clamped by min(). */
function roundedInside(width: number, height: number, radius: number, inset = 0): string {
  const x0 = inset;
  const y0 = inset;
  const x1 = width - 1 - inset;
  const y1 = height - 1 - inset;
  const r = Math.max(1, radius - inset);
  const outside =
    `lt(X,${x0})+gt(X,${x1})+lt(Y,${y0})+gt(Y,${y1})` +
    `+lt(X,${x0 + r})*lt(Y,${y0 + r})*gt(hypot(${x0 + r}-X,${y0 + r}-Y),${r})` +
    `+gt(X,${x1 - r})*lt(Y,${y0 + r})*gt(hypot(X-${x1 - r},${y0 + r}-Y),${r})` +
    `+lt(X,${x0 + r})*gt(Y,${y1 - r})*gt(hypot(${x0 + r}-X,Y-${y1 - r}),${r})` +
    `+gt(X,${x1 - r})*gt(Y,${y1 - r})*gt(hypot(X-${x1 - r},Y-${y1 - r}),${r})`;
  return `min(1\\,${outside})`;
}

interface CardAssets {
  mask: string;
  shadow: string;
  border: string;
}

async function ensureCardAssets(
  dir: string,
  cache: Map<string, string>,
  width: number,
  height: number,
  card: StudioCard,
): Promise<CardAssets> {
  const base = `card-${width}x${height}-${card.radius}-${card.shadowBlur}-${card.shadowAlpha}`;
  const inside = roundedInside(width, height, card.radius);
  const ring = `(${inside})*(min(1\\,${roundedInside(width, height, card.radius, 2)}))`;
  const [red, green, blue] = [
    Number.parseInt(card.border.slice(2, 4), 16),
    Number.parseInt(card.border.slice(4, 6), 16),
    Number.parseInt(card.border.slice(6, 8), 16),
  ];

  const build = async (name: string, filter: string): Promise<string> => {
    const key = `${base}-${name}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const path = join(dir, `${key}.png`);
    await runFfmpeg([
      "-f", "lavfi", "-i", `color=c=white:s=${width}x${height}:r=1:d=1`,
      "-vf", filter, "-frames:v", "1", "-update", "1", path,
    ]);
    cache.set(key, path);
    return path;
  };

  const mask = await build("mask", `format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='${inside}'`);
  const shadow = await build(
    "shadow",
    `format=rgba,geq=r=0:g=0:b=0:a='${inside}',gblur=sigma=${card.shadowBlur},colorchannelmixer=aa=${card.shadowAlpha}`,
  );
  const border = await build(
    "border",
    `format=rgba,geq=r=${red}:g=${green}:b=${blue}:a='${ring}'`,
  );
  return { mask, shadow, border };
}

/** Card size that keeps the whole screen visible inside the stage, on even pixels for h264. */
function fitCard(stage: StudioStage, source: { width: number; height: number }): { x: number; y: number; w: number; h: number } {
  const scale = Math.min(stage.w / source.width, stage.h / source.height);
  const w = Math.max(2, Math.floor((source.width * scale) / 2) * 2);
  const h = Math.max(2, Math.floor((source.height * scale) / 2) * 2);
  return {
    x: Math.round(stage.x + (stage.w - w) / 2),
    y: Math.round(stage.y + (stage.h - h) / 2),
    w,
    h,
  };
}

interface SceneParams {
  dir: string;
  assets: Map<string, string>;
  scene: StudioFilmScene;
  index: number;
  layout: StudioLayout;
  steps: string[];
  accent: string;
  headlineFont?: string;
  uiFont?: string;
  outputPath: string;
  signal?: AbortSignal;
}

async function renderStudioScene(params: SceneParams): Promise<void> {
  const { dir, assets, scene, index, layout, steps, accent, headlineFont, uiFont, outputPath } = params;
  const extension = extname(scene.path).toLowerCase();
  if (!IMAGE_TYPES.has(extension) && !VIDEO_TYPES.has(extension)) {
    throw new Error(`Scene ${index + 1} must be a PNG, JPEG, WebP, or video file.`);
  }

  const frames = Math.max(2, Math.round(scene.durationSeconds * FPS));
  const source = await probeSize(scene.path);
  const card = fitCard(layout.stage, source);
  const cardAssets = await ensureCardAssets(dir, assets, card.w, card.h, layout.card);

  const headline = scene.headline
    ? await layoutHeadline(dir, scene.headline, headlineFont, layout.headline.size, layout.headline.maxWidth, layout.headline.maxLines)
    : null;
  const kicker = scene.kicker ? await measureText(dir, uiFont, layout.kicker.size, scene.kicker.toUpperCase()) : null;
  const stepLabels = steps.map((step, position) => `${String(position + 1).padStart(2, "0")} ${step.toUpperCase()}`);
  const stepWidths = stepLabels.length
    ? await Promise.all(stepLabels.map(async (label) => (await measureText(dir, uiFont, layout.bar.size, label)).width))
    : [];

  const layers: string[] = [];
  if (stepLabels.length) {
    let cursor = layout.bar.x;
    const active = Math.min(Math.max(scene.step ?? index, 0), stepLabels.length - 1);
    stepLabels.forEach((label, position) => {
      const width = stepWidths[position] ?? 0;
      const isCurrent = position === active;
      layers.push(drawtext({
        text: label,
        size: layout.bar.size,
        color: isCurrent ? accent : layout.bar.muted,
        font: uiFont,
        x: String(cursor),
        y: String(layout.bar.y),
      }));
      if (isCurrent) {
        layers.push(`drawbox=x=${cursor}:y=${layout.bar.y + layout.bar.size + 14}:w=${width}:h=3:color=${accent}:t=fill`);
      }
      cursor += width + layout.bar.gap;
    });
  }

  if (headline) {
    const blockHeight = (headline.lines.length - 1) * layout.headline.lead + Math.max(...headline.heights);
    const blockTop = Math.round(layout.headline.centerY - blockHeight / 2);
    if (kicker) {
      layers.push(drawtext({
        text: scene.kicker!.toUpperCase(),
        size: layout.kicker.size,
        color: layout.kicker.color,
        font: uiFont,
        x: String(layout.headline.x),
        y: String(blockTop - layout.kicker.gap),
        alpha: fadeIn(0.06, 0.4),
      }));
    }
    for (const [position, line] of headline.lines.entries()) {
      const y = blockTop + position * layout.headline.lead;
      const accentsFinalPeriod = position === headline.lines.length - 1 && line.endsWith(".") && Boolean(accent);
      const body = accentsFinalPeriod ? line.slice(0, -1) : line;
      const common = { size: headline.size, color: layout.headline.color, font: headlineFont, alpha: fadeIn(0.14, 0.5) };
      layers.push(drawtext({ ...common, text: body, x: String(layout.headline.x), y: String(y) }));
      if (accentsFinalPeriod) {
        const bodyWidth = (await measureText(dir, headlineFont, headline.size, body)).width;
        // A lone period is drawn with its ink at the anchor, so drop it to the measured baseline.
        const cap = (await measureText(dir, headlineFont, headline.size, "H")).height;
        const period = await measureText(dir, headlineFont, headline.size, ".");
        layers.push(drawtext({
          ...common,
          text: ".",
          color: accent,
          x: String(layout.headline.x + bodyWidth + Math.max(2, Math.round(headline.size * 0.03))),
          y: String(y + Math.max(0, cap - period.height)),
        }));
      }
    }
  }

  const inputs = ["-y", "-v", "error"];
  if (IMAGE_TYPES.has(extension)) inputs.push("-loop", "1", "-framerate", String(FPS), "-i", scene.path);
  else inputs.push("-i", scene.path);
  inputs.push("-i", cardAssets.mask, "-i", cardAssets.shadow, "-i", cardAssets.border);
  inputs.push("-f", "lavfi", "-i", `color=c=${layout.background}:s=${layout.width}x${layout.height}:r=${FPS}:d=${scene.durationSeconds}`);

  const zoom = IMAGE_TYPES.has(extension) ? 0.08 : 0.04;
  const rise = `36*(1-min(1\\,max(0\\,(t-0.05)/0.55)))`;
  const shadowX = card.x + layout.card.shadowDx;
  const shadowY = card.y + layout.card.shadowDy;
  const parts = [
    `[0:v]scale=${card.w}:${card.h}:force_original_aspect_ratio=increase,crop=${card.w}:${card.h},setsar=1,fps=${FPS},` +
      `zoompan=z='1+${zoom}*on/${frames - 1}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${card.w}x${card.h}:fps=${FPS},format=rgba[shot]`,
    "[1:v]format=rgba[msk]",
    "[shot][msk]alphamerge[card]",
    "[3:v]format=rgba[bd]",
    "[card][bd]overlay=0:0:format=auto[cardFull]",
    "[4:v]format=rgba[bg]",
    "[2:v]format=rgba[shd]",
    `[bg][shd]overlay=x=${shadowX}:y='${shadowY}+${rise}':eval=frame:format=auto[bgShadow]`,
    `[bgShadow][cardFull]overlay=x=${card.x}:y='${card.y}+${rise}':eval=frame:format=auto[composed]`,
    layers.length ? `[composed]${layers.join(",")}[vout]` : "[composed]null[vout]",
  ];

  await runFfmpeg([
    ...inputs,
    "-filter_complex", parts.join(";"),
    "-map", "[vout]",
    "-t", scene.durationSeconds.toFixed(3),
    "-r", String(FPS),
    "-c:v", "libx264", "-preset", "medium", "-crf", "18",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    outputPath,
  ]);
  if (params.signal?.aborted) throw new Error("The promo render was cancelled.");
}

interface EndCardParams {
  dir: string;
  layout: StudioLayout;
  accent: string;
  headlineFont?: string;
  uiFont?: string;
  logoPath?: string;
  wordmark?: string;
  tagline?: string;
  durationSeconds: number;
  outputPath: string;
  signal?: AbortSignal;
}

async function renderEndCard(params: EndCardParams): Promise<void> {
  const { dir, layout, accent, headlineFont, uiFont, logoPath, wordmark, tagline, durationSeconds, outputPath } = params;
  const end = layout.end;
  const layers: string[] = [];
  const parts: string[] = [];
  const inputs = ["-y", "-v", "error"];

  const wordmarkMetrics = wordmark ? await measureText(dir, uiFont, end.wordmarkSize, wordmark) : null;
  const taglineLayout = tagline
    ? await layoutHeadline(dir, tagline, headlineFont, end.taglineSize, Math.round(layout.width * 0.62), 3)
    : null;
  if (!wordmarkMetrics && !taglineLayout) throw new Error("The end card needs a wordmark or a tagline.");

  let logoWidth = 0;
  let logoHeight = 0;
  let groupX = 0;
  if (logoPath) {
    const size = await probeSize(logoPath);
    const scale = Math.min(end.logoSize / size.width, end.logoSize / size.height);
    logoWidth = Math.max(2, Math.floor((size.width * scale) / 2) * 2);
    logoHeight = Math.max(2, Math.floor((size.height * scale) / 2) * 2);
    const groupWidth = logoWidth + (wordmarkMetrics ? end.gap + wordmarkMetrics.width : 0);
    groupX = Math.round((layout.width - groupWidth) / 2);
    inputs.push("-i", logoPath);
  }
  inputs.push("-f", "lavfi", "-i", `color=c=${layout.background}:s=${layout.width}x${layout.height}:r=${FPS}:d=${durationSeconds}`);
  const bgIndex = logoPath ? 1 : 0;

  const alpha = fadeIn(0.1, 0.6);
  parts.push(`[${bgIndex}:v]format=rgba[bg]`);
  if (logoPath) {
    parts.push(
      `[0:v]scale=${logoWidth}:${logoHeight}:force_original_aspect_ratio=decrease,setsar=1,format=rgba[logo]`,
      `[bg][logo]overlay=x=${groupX}:y=${end.top}:format=auto[stage]`,
    );
  } else {
    parts.push("[bg]null[stage]");
  }

  if (wordmarkMetrics && wordmark) {
    const x = logoPath ? String(groupX + logoWidth + end.gap) : "(w-text_w)/2";
    const y = logoPath ? String(end.top + Math.round((logoHeight - wordmarkMetrics.height) / 2) - wordmarkMetrics.top) : String(end.top);
    layers.push(drawtext({ text: wordmark, size: end.wordmarkSize, color: layout.headline.color, font: uiFont, x, y, alpha }));
  }

  if (taglineLayout) {
    for (const [position, line] of taglineLayout.lines.entries()) {
      const y = end.taglineTop + position * end.taglineLead;
      const full = taglineLayout.widths[position] ?? 0;
      const startX = Math.round((layout.width - full) / 2);
      const accentsFinalPeriod = position === taglineLayout.lines.length - 1 && line.endsWith(".") && Boolean(accent);
      const body = accentsFinalPeriod ? line.slice(0, -1) : line;
      const common = { size: taglineLayout.size, color: layout.headline.color, font: headlineFont, alpha };
      layers.push(drawtext({ ...common, text: body, x: String(startX), y: String(y) }));
      if (accentsFinalPeriod) {
        const bodyWidth = (await measureText(dir, headlineFont, taglineLayout.size, body)).width;
        const cap = (await measureText(dir, headlineFont, taglineLayout.size, "H")).height;
        const period = await measureText(dir, headlineFont, taglineLayout.size, ".");
        layers.push(drawtext({
          ...common,
          text: ".",
          color: accent,
          x: String(startX + bodyWidth + Math.max(2, Math.round(taglineLayout.size * 0.03))),
          y: String(y + Math.max(0, cap - period.height)),
        }));
      }
    }
  }

  parts.push(`[stage]${layers.join(",")}[vout]`);

  await runFfmpeg([
    ...inputs,
    "-filter_complex", parts.join(";"),
    "-map", "[vout]",
    "-t", durationSeconds.toFixed(3),
    "-r", String(FPS),
    "-c:v", "libx264", "-preset", "medium", "-crf", "18",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    outputPath,
  ]);
  if (params.signal?.aborted) throw new Error("The promo render was cancelled.");
}

export async function renderStudioFilm(spec: StudioFilmSpec): Promise<EditResult> {
  const scenes = spec.scenes;
  if (scenes.length < 3 || scenes.length > 8) {
    throw new Error("A studio promo needs 3 to 8 product screens.");
  }
  const totalSeconds = scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
  if (totalSeconds < 12 || totalSeconds > 45) {
    throw new Error("Keep a product promo between 12 and 45 seconds for a short-form edit.");
  }
  if (scenes.some((scene) => !scene.path)) {
    throw new Error("Every studio scene needs a screenshot or screen recording of the real product.");
  }

  const aspect = spec.aspect ?? "16:9";
  const layout = studioLayout(aspect);
  const headlineFont = resolveFont(HEADLINE_FONTS);
  const uiFont = resolveFont(UI_FONTS);
  const accent = normalizeColor(spec.accent ?? COLORS.accent);
  const steps = (spec.steps ?? []).map((step) => step.trim()).filter(Boolean);
  const dir = await mkdtemp(join(tmpdir(), "mrbot-studio-"));

  try {
    const assets = new Map<string, string>();
    const clips: ClipPlan[] = [];
    for (let index = 0; index < scenes.length; index += 1) {
      const scene = scenes[index]!;
      const outputPath = join(dir, `scene-${index}.mp4`);
      await renderStudioScene({
        dir, assets, scene, index, layout, steps, accent, headlineFont, uiFont, outputPath, signal: spec.signal,
      });
      clips.push({
        path: outputPath,
        durationSeconds: scene.durationSeconds,
        transition: index === 0 ? undefined : spec.transition ?? "dissolve",
      });
    }

    if (spec.wordmark || spec.tagline) {
      const endCardSeconds = spec.endCardSeconds ?? 4;
      const outputPath = join(dir, "end-card.mp4");
      await renderEndCard({
        dir, layout, accent, headlineFont, uiFont,
        logoPath: spec.logoPath, wordmark: spec.wordmark, tagline: spec.tagline,
        durationSeconds: endCardSeconds, outputPath, signal: spec.signal,
      });
      clips.push({ path: outputPath, durationSeconds: endCardSeconds, transition: spec.transition ?? "dissolve" });
    }

    const result = await renderEdit({
      clips,
      outDir: spec.outDir,
      aspect,
      autoEnhance: false,
      musicPath: spec.musicPath,
      musicVolume: spec.musicVolume,
      fadeInSeconds: 0.3,
      fadeOutSeconds: 0.7,
      signal: spec.signal,
    });
    result.steps.unshift(`Studio-split layout: ${scenes.length} screens${steps.length ? `, ${steps.length} steps` : ""}`);
    return result;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
