// Product promos: real screenshots of the user's own app, animated into a short-form cut with
// the hook, the steps, the call to action, and a music bed. Nothing here invents product UI.

import { execFile } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

import { AUTO_ENHANCE, EFFECTS, GRADES, TRANSITIONS, type EffectName, type GradeName, type TransitionName } from "./video-pro.ts";

const execFileAsync = promisify(execFile);
const RENDER_TIMEOUT_MS = 20 * 60 * 1000;

export const ASPECT_DIMENSIONS = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
} as const;

export type PromoAspect = keyof typeof ASPECT_DIMENSIONS;

/** The light stage and ink of the reference product films. */
export const STAGE = "0xF7F7F5";
export const INK = "0x111111";
const FONT_BOLD = "C\\:/Windows/Fonts/arialbd.ttf";
const FONT_REG = "C\\:/Windows/Fonts/arial.ttf";

export interface PromoSceneInput {
  path: string;
  durationSeconds: number;
  caption?: string;
  headline?: string;
  kicker?: string;
  step?: number;
  startSeconds?: number;
  effects?: EffectName[];
}

export interface ProductPromoInput {
  scenes: PromoSceneInput[];
  outDir: string;
  hook: string;
  callToAction: string;
  style?: "cinematic" | "studio-split";
  steps?: string[];
  logoPath?: string;
  wordmark?: string;
  tagline?: string;
  accent?: string;
  aspect?: PromoAspect;
  transitions?: TransitionName[];
  grade?: GradeName;
  autoEnhance?: boolean;
  musicPath?: string;
  musicVolume?: number;
  signal?: AbortSignal;
}

export interface ProductPromoResult {
  path: string;
  bytes: number;
  steps: string[];
}

/** Escape text for drawtext. */
export function escapeDrawtext(text: string): string {
  return text.replaceAll("\\", "\\\\").replaceAll(":", "\\:").replaceAll("'", "\\'").replaceAll("%", "\\%");
}

/** Break a line into lines that fit the frame at the given size. */
export function wrap(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (!line) line = word;
    else if (`${line} ${word}`.length <= maxChars) line = `${line} ${word}`;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

/** Three sample points across a reference video: near the start, the middle, and the end. */
export function referenceTimestamps(durationSeconds: number): [number, number, number] {
  const safe = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 1;
  return [safe * 0.18, safe * 0.5, safe * 0.82];
}

/** The frame size for an aspect. */
export function frameFor(aspect: PromoAspect): { width: number; height: number } {
  return ASPECT_DIMENSIONS[aspect];
}

/**
 * A still becomes a moving shot: the screenshot is looped for the scene's length and given a
 * slow push so it is not a frozen slide. The source is never modified.
 */
export function buildStillSceneArgs(imagePath: string, outputPath: string, seconds: number, aspect: PromoAspect): string[] {
  const { width, height } = frameFor(aspect);
  const frames = Math.max(1, Math.round(seconds * 30));
  return [
    "-y",
    "-loop", "1",
    "-t", String(seconds),
    "-i", imagePath,
    "-vf",
    [
      `scale=${width}:${height}:force_original_aspect_ratio=increase`,
      `crop=${width}:${height}`,
      "setsar=1",
      `zoompan=z='1+0.06*on/${frames}':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${width}x${height}:fps=30`,
      "format=yuv420p",
    ].join(","),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
    "-pix_fmt", "yuv420p",
    outputPath,
  ];
}

async function probeSize(path: string): Promise<{ width: number; height: number }> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-select_streams", "v:0",
      "-show_entries", "stream=width,height", "-of", "csv=p=0", path,
    ], { timeout: 30_000 });
    const [width, height] = String(stdout).trim().split(",").map(Number);
    return { width: width || 1920, height: height || 1080 };
  } catch {
    return { width: 1920, height: 1080 };
  }
}

async function probeDuration(path: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path,
    ], { timeout: 30_000 });
    const value = Number.parseFloat(String(stdout).trim());
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

/**
 * The content box of a screenshot. Captures often carry a flat or gradient backdrop around the
 * window, and pasting that backdrop onto the stage reads as a grey slab. cropdetect only handles
 * a uniform border, so this finds the bright window itself: the image is decoded to greyscale and
 * the bounding box of the brightest pixels is taken as the window.
 */
export async function contentBox(path: string): Promise<{ w: number; h: number; x: number; y: number } | null> {
  const probeWidth = 384;
  try {
    const { stdout } = await execFileAsync("ffmpeg", [
      "-v", "error", "-i", path,
      "-vf", `scale=${probeWidth}:-2,format=gray`,
      "-f", "rawvideo", "-",
    ], { timeout: 60_000, maxBuffer: 16 * 1024 * 1024, encoding: "buffer" as never });
    const buf = stdout as unknown as Buffer;
    const size = await probeSize(path);
    const w = probeWidth;
    const h = Math.floor(buf.length / w);
    if (h < 8) return null;

    let max = 0;
    for (const value of buf) if (value > max) max = value;
    const threshold = Math.max(200, max - 6);

    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (buf[y * w + x]! >= threshold) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX <= minX || maxY <= minY) return null;

    const scaleX = size.width / w;
    const scaleY = size.height / h;
    const pad = 2;
    const x = Math.max(0, Math.round((minX - pad) * scaleX));
    const y = Math.max(0, Math.round((minY - pad) * scaleY));
    const cw = Math.min(size.width - x, Math.round((maxX - minX + 1 + pad * 2) * scaleX));
    const ch = Math.min(size.height - y, Math.round((maxY - minY + 1 + pad * 2) * scaleY));
    if (cw < size.width * 0.2 || ch < size.height * 0.2) return null;
    if (cw > size.width * 0.985 && ch > size.height * 0.985) return null;
    return { w: cw, h: ch, x, y };
  } catch {
    return null;
  }
}

/** One scene's filter graph: the stage, the shot, the kicker, the headline, the step label. */
export function buildSceneGraph(
  scene: PromoSceneInput,
  index: number,
  shot: { width: number; height: number },
  box: { w: number; h: number; x: number; y: number } | null,
  frame: { width: number; height: number },
  style: "cinematic" | "studio-split",
  accent: string,
): { graph: string; steps: string[] } {
  const { width: W, height: H } = frame;
  const seconds = scene.durationSeconds;
  const label = `s${index}`;
  const parts: string[] = [];
  const steps: string[] = [];

  parts.push(`color=c=${STAGE}:s=${W}x${H}:d=${seconds}:r=30[${label}bg]`);
  let current = `${label}bg`;

  // The shot: cropped to the window, then placed on the stage.
  const crop = box ? `crop=${box.w}:${box.h}:${box.x}:${box.y},` : "";
  const shotW = box?.w ?? shot.width;
  const shotH = box?.h ?? shot.height;
  const isVertical = H > W;
  const targetH = Math.round(H * (style === "studio-split" ? 0.56 : 0.68));
  const targetW = Math.min(Math.round((shotW / shotH) * targetH), Math.round(W * (isVertical ? 0.9 : 0.52)));
  const x = isVertical ? Math.round((W - targetW) / 2) : Math.round(W * 0.44);
  const y = isVertical ? Math.round(H * 0.2) : Math.round((H - targetH) / 2);
  parts.push(`[${index}:v]${crop}scale=${targetW}:${targetH},format=rgba[${label}shot]`);
  parts.push(`[${current}][${label}shot]overlay=x=${x}:y=${y}[${label}w1]`);
  current = `${label}w1`;
  steps.push(`Shot ${targetW}x${targetH}${box ? ` cropped from ${shot.width}x${shot.height}` : ""}`);

  // Kicker and step label above the headline, with a short accent rule.
  const textX = isVertical ? Math.round(W * 0.08) : Math.round(W * 0.055);
  const labelY = isVertical ? Math.round(H * 0.06) : Math.round(H * 0.17);
  if (scene.kicker) {
    parts.push(`[${current}]drawtext=fontfile='${FONT_BOLD}':text='${escapeDrawtext(scene.kicker)}':fontsize=${isVertical ? 26 : 22}:fontcolor=${INK}:x=${textX}:y=${labelY}[${label}k1]`);
    parts.push(`[${label}k1]drawbox=x=${textX}:y=${labelY + (isVertical ? 38 : 34)}:w=54:h=3:color=${accent}@1:t=fill[${label}k2]`);
    current = `${label}k2`;
    steps.push(`Kicker "${scene.kicker}"`);
  }

  // The headline, wrapped and set tight.
  if (scene.headline) {
    const big = isVertical ? 64 : 76;
    const lines = wrap(scene.headline, isVertical ? 16 : 18);
    const lineH = Math.round(big * 1.06);
    const blockH = lines.length * lineH;
    const startY = isVertical
      ? Math.round(H * 0.72)
      : Math.round(H / 2 - blockH / 2) + (scene.kicker ? 24 : 0);
    lines.forEach((line, lineIndex) => {
      parts.push(`[${current}]drawtext=fontfile='${FONT_BOLD}':text='${escapeDrawtext(line)}':fontsize=${big}:fontcolor=${INK}:x=${textX}:y=${startY + lineIndex * lineH}[${label}h${lineIndex}]`);
      current = `${label}h${lineIndex}`;
    });
    steps.push(`Headline "${scene.headline}" at ${big}px`);
  }

  if (scene.caption) {
    parts.push(`[${current}]drawtext=fontfile='${FONT_REG}':text='${escapeDrawtext(scene.caption)}':fontsize=${isVertical ? 26 : 24}:fontcolor=${INK}@0.6:x=${textX}:y=${isVertical ? Math.round(H * 0.9) : Math.round(H * 0.87)}[${label}cap]`);
    current = `${label}cap`;
    steps.push(`Caption "${scene.caption}"`);
  }

  parts.push(`[${current}]fade=t=in:st=0:d=0.28,fade=t=out:st=${(seconds - 0.28).toFixed(2)}:d=0.28,format=yuv420p[${label}out]`);
  return { graph: parts.join(";"), steps };
}

/** A title card: the hook, then the wordmark and tagline. */
export function buildCardGraph(text: string, seconds: number, frame: { width: number; height: number }, accent: string, sub?: string, label = "card"): { graph: string; steps: string[] } {
  const { width: W, height: H } = frame;
  const parts: string[] = [];
  parts.push(`color=c=${STAGE}:s=${W}x${H}:d=${seconds}:r=30[${label}bg]`);
  const big = H > W ? 96 : 118;
  const lines = wrap(text, H > W ? 12 : 14);
  const lineH = Math.round(big * 1.06);
  const blockH = lines.length * lineH;
  const startY = Math.round(H / 2 - blockH / 2);
  let current = `${label}bg`;
  lines.forEach((line, index) => {
    parts.push(`[${current}]drawtext=fontfile='${FONT_BOLD}':text='${escapeDrawtext(line)}':fontsize=${big}:fontcolor=${INK}:x=(w-text_w)/2:y=${startY + index * lineH}[${label}t${index}]`);
    current = `${label}t${index}`;
  });
  parts.push(`[${current}]drawbox=x=(iw-72)/2:y=${startY + blockH + 28}:w=72:h=4:color=${accent}@1:t=fill[${label}r]`);
  current = `${label}r`;
  if (sub) {
    parts.push(`[${current}]drawtext=fontfile='${FONT_REG}':text='${escapeDrawtext(sub)}':fontsize=${Math.round(big * 0.36)}:fontcolor=${INK}@0.55:x=(w-text_w)/2:y=${startY + blockH + 76}[${label}s]`);
    current = `${label}s`;
  }
  parts.push(`[${current}]fade=t=in:st=0:d=0.3,fade=t=out:st=${(seconds - 0.3).toFixed(2)}:d=0.3,format=yuv420p[${label}out]`);
  return { graph: parts.join(";"), steps: [`Card "${text}"${sub ? ` with "${sub}"` : ""}`] };
}

export async function renderProductPromo(input: ProductPromoInput): Promise<ProductPromoResult> {
  if (input.scenes.length < 3 || input.scenes.length > 8) {
    throw new Error("A product promo needs 3 to 8 real product screens: screenshots or clips of the actual product, not mockups.");
  }
  const aspect = input.aspect ?? "9:16";
  const frame = frameFor(aspect);
  const accent = input.accent ?? "0xE8503A";
  const style = input.style ?? "cinematic";
  await mkdir(input.outDir, { recursive: true });
  const outputPath = join(input.outDir, `promo-${randomUUID()}.mp4`);

  const shots = await Promise.all(input.scenes.map((scene) => probeSize(scene.path)));
  const boxes = await Promise.all(input.scenes.map((scene) => contentBox(scene.path)));

  const parts: string[] = [];
  const inputs: string[] = [];
  const steps: string[] = [];
  const beats: { label: string; seconds: number }[] = [];
  let inputIndex = 0;

  // Opening card: the hook.
  const hookSeconds = 2.4;
  const hook = buildCardGraph(input.hook, hookSeconds, frame, accent, input.tagline, "hook");
  parts.push(hook.graph);
  steps.push(`Hook card: ${hook.steps.join(", ")}`);
  beats.push({ label: "[hookout]", seconds: hookSeconds });

  input.scenes.forEach((scene, index) => {
    inputs.push("-i", scene.path);
    const built = buildSceneGraph(scene, inputIndex, shots[index]!, boxes[index] ?? null, frame, style, accent);
    parts.push(built.graph);
    steps.push(`Scene ${index + 1}: ${built.steps.join(", ")}`);
    beats.push({ label: `[s${inputIndex}out]`, seconds: scene.durationSeconds });
    inputIndex += 1;
  });

  // Closing card: the call to action.
  const ctaSeconds = 2.6;
  const cta = buildCardGraph(input.callToAction, ctaSeconds, frame, accent, input.wordmark, "cta");
  parts.push(cta.graph);
  steps.push(`Call to action: ${cta.steps.join(", ")}`);
  beats.push({ label: "[ctaout]", seconds: ctaSeconds });

  const transitions = input.transitions ?? [];
  let current = beats[0]!.label;
  let elapsed = beats[0]!.seconds;
  for (let index = 1; index < beats.length; index += 1) {
    const name = transitions[index - 1] ?? "dissolve";
    const spec = TRANSITIONS[name] ?? TRANSITIONS.dissolve;
    const out = `m${index}`;
    if (!spec.xfade) {
      parts.push(`${current}${beats[index]!.label}concat=n=2:v=1:a=0[${out}]`);
      elapsed += beats[index]!.seconds;
    } else {
      const offset = Math.max(0, elapsed - spec.seconds);
      parts.push(`${current}${beats[index]!.label}xfade=transition=${spec.xfade}:duration=${spec.seconds}:offset=${offset.toFixed(2)}[${out}]`);
      elapsed = offset + beats[index]!.seconds;
      steps.push(`${spec.label} into beat ${index + 1}`);
    }
    current = `[${out}]`;
  }

  // Grade and enhance over the whole cut.
  const look: string[] = [];
  if (input.autoEnhance) look.push(AUTO_ENHANCE);
  const grade = input.grade ? GRADES[input.grade] : undefined;
  if (grade?.filter) look.push(grade.filter);
  if (look.length) {
    parts.push(`${current}${look.join(",")}[vout]`);
    current = "[vout]";
    const applied = [grade?.filter ? grade.label : null, input.autoEnhance ? "auto exposure and white balance" : null].filter(Boolean);
    steps.push(applied.join(" with "));
  }

  const args: string[] = ["-y", ...inputs];
  let audioMap: string | null = null;
  if (input.musicPath) {
    const musicIndex = input.scenes.length;
    args.push("-i", input.musicPath);
    const volume = input.musicVolume ?? 0.5;
    parts.push(`[${musicIndex}:a]volume=${volume},afade=t=in:st=0:d=1[aout]`);
    audioMap = "[aout]";
    steps.push(`Music at ${Math.round(volume * 100)}%`);
  }
  args.push("-filter_complex", parts.join(";"), "-map", current);
  if (audioMap) args.push("-map", audioMap);
  args.push("-c:v", "libx264", "-preset", "medium", "-crf", "23", "-maxrate", "6M", "-bufsize", "12M", "-pix_fmt", "yuv420p", "-movflags", "+faststart");
  if (audioMap) args.push("-c:a", "aac", "-b:a", "192k", "-shortest");

  try {
    await execFileAsync("ffmpeg", [...args, outputPath], { timeout: RENDER_TIMEOUT_MS, signal: input.signal, maxBuffer: 32 * 1024 * 1024 });
  } catch (error) {
    const stderr = String((error as { stderr?: unknown }).stderr ?? "");
    const detail = stderr.split("\n").filter((line) => /error|invalid|unable|no such/i.test(line)).slice(-3).join(" ");
    throw new Error(`promo render failed: ${detail || (error instanceof Error ? error.message : String(error))}`);
  }

  const info = await stat(outputPath);
  return { path: outputPath, bytes: info.size, steps };
}

/** Sample frames from a reference video so the model can read its style. */
export async function inspectVideoReference(inputPath: string): Promise<{
  width: number;
  height: number;
  durationSeconds: number;
  frames: { timestampSeconds: number; data: string }[];
}> {
  const size = await probeSize(inputPath);
  const durationSeconds = await probeDuration(inputPath);
  const frames: { timestampSeconds: number; data: string }[] = [];
  for (const timestamp of referenceTimestamps(durationSeconds)) {
    try {
      const { stdout } = await execFileAsync("ffmpeg", [
        "-v", "error", "-ss", String(timestamp), "-i", inputPath,
        "-frames:v", "1", "-vf", "scale=640:-2", "-f", "image2", "-vcodec", "mjpeg", "-",
      ], { timeout: 60_000, maxBuffer: 16 * 1024 * 1024, encoding: "buffer" as never });
      const buf = stdout as unknown as Buffer;
      if (buf.length > 0) frames.push({ timestampSeconds: timestamp, data: buf.toString("base64") });
    } catch {
      continue;
    }
  }
  return { width: size.width, height: size.height, durationSeconds, frames };
}

/** The effect names a promo scene may use. */
export const PROMO_EFFECT_NAMES = Object.keys(EFFECTS) as EffectName[];
