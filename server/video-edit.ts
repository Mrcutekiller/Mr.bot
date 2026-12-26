// Compiles an edit plan into one ffmpeg invocation: per-clip effects, real xfade transitions
// between clips, a grade over the whole cut, animated captions, and music ducked under the
// original audio. The old path could only trim, resize, and burn one flat line of text.

import { execFile } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

import {
  AUTO_ENHANCE, CAPTIONS, EFFECTS, GRADES, TRANSITIONS, escapeDrawtext,
  type CaptionStyle, type EffectName, type GradeName, type TransitionName,
} from "./video-pro.ts";

const execFileAsync = promisify(execFile);
const FFMPEG_TIMEOUT_MS = 15 * 60 * 1000;

export const ASPECT_DIMENSIONS = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
} as const;

export type VideoAspect = keyof typeof ASPECT_DIMENSIONS;

/** One clip in the cut. */
export interface ClipPlan {
  path: string;
  /** Trim in/out within the source, in seconds. */
  startSeconds?: number;
  durationSeconds?: number;
  /** Effects applied to this clip only, in order. */
  effects?: EffectName[];
  /** Designed title or lower-third text for this clip alone. */
  caption?: { text: string; style: CaptionStyle };
  /** Transition INTO this clip from the previous one. Ignored on the first clip. */
  transition?: TransitionName;
}

export interface EditPlan {
  clips: ClipPlan[];
  outDir: string;
  aspect?: VideoAspect;
  grade?: GradeName;
  /** Correct exposure and white balance before grading. */
  autoEnhance?: boolean;
  caption?: { text: string; style: CaptionStyle };
  /** Music laid under the cut. */
  musicPath?: string;
  /** 0..1, how loud the music sits under the original audio. */
  musicVolume?: number;
  /** Drop the original audio entirely and keep only the music. */
  replaceAudio?: boolean;
  /** Fade in/out on the finished cut, in seconds. */
  fadeInSeconds?: number;
  fadeOutSeconds?: number;
  /** Total length of the finished cut, used for the fade-out. */
  signal?: AbortSignal;
}

export interface EditResult {
  path: string;
  bytes: number;
  /** The filter graph, so the caller can show what was actually done. */
  graph: string;
  steps: string[];
}

interface ProbedMedia {
  duration: number;
  hasAudio: boolean;
}

/** Read duration and audio presence together so trims and sound stay in sync. */
async function probeMedia(path: string): Promise<ProbedMedia> {
  let stdout: string;
  try {
    ({ stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", path,
    ], { timeout: 30_000 }));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") throw new Error("ffprobe is not installed on this PC. Install ffmpeg to edit videos.");
    const detail = String((error as { stderr?: unknown }).stderr ?? "").trim();
    throw new Error(`ffprobe could not inspect ${path}: ${detail || (error instanceof Error ? error.message : String(error))}`);
  }

  let result: { format?: { duration?: string }; streams?: { codec_type?: string }[] };
  try {
    result = JSON.parse(stdout) as typeof result;
  } catch {
    throw new Error(`ffprobe returned invalid media details for ${path}.`);
  }
  const duration = Number.parseFloat(result.format?.duration ?? "");
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`Video duration could not be read: ${path}`);
  return {
    duration,
    hasAudio: result.streams?.some((stream) => stream.codec_type === "audio") ?? false,
  };
}

/** Probe a clip's duration so transitions can be placed without guessing. */
export async function probeDuration(path: string): Promise<number> {
  return (await probeMedia(path)).duration;
}

/** The normalising prefix every clip gets: same size, same rate, same pixel format. */
function normalise(aspect: VideoAspect): string {
  const { width, height } = ASPECT_DIMENSIONS[aspect];
  return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=30,format=yuv420p`;
}

/**
 * Re-assert the frame size after effects. xfade refuses to blend two clips whose sizes differ
 * by even one pixel, and several effects crop or scale, so every clip is pinned back to the
 * target size before it reaches a transition.
 */
function pin(aspect: VideoAspect): string {
  const { width, height } = ASPECT_DIMENSIONS[aspect];
  return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,format=yuv420p`;
}

/**
 * Build the filter_complex graph and the input list.
 * Each clip is normalised, has its own effects applied, then clips are joined with xfade
 * (or concat where a hard cut was asked for), then graded, captioned, and faded.
 */
export function buildEditGraph(
  plan: EditPlan,
  durations: number[],
  audioStreams: boolean[] = plan.clips.map(() => true),
): { graph: string; args: string[]; steps: string[] } {
  const aspect = plan.aspect ?? "9:16";
  const steps: string[] = [];
  const parts: string[] = [];
  const extraInputs: string[] = [];
  const transitionDurations: number[] = [];

  plan.clips.forEach((clip, index) => {
    const trim: string[] = [];
    if (clip.startSeconds !== undefined && clip.startSeconds > 0) trim.push(`start=${clip.startSeconds}`);
    if (clip.durationSeconds !== undefined && clip.durationSeconds > 0) trim.push(`duration=${clip.durationSeconds}`);
    const chain = [trim.length ? `trim=${trim.join(":")}` : "", "setpts=PTS-STARTPTS", normalise(aspect)];
    if (plan.autoEnhance) {
      chain.push(AUTO_ENHANCE);
      steps.push(`Auto exposure and white balance on clip ${index + 1}`);
    }
    if (clip.effects?.length) {
      for (const name of clip.effects) {
        const spec = EFFECTS[name];
        if (!spec) continue;
        chain.push(spec.filter(durations[index] ?? 5));
        steps.push(`${spec.label}: ${spec.about}`);
      }
      // Effects may crop or scale: pin the size back before any transition sees it.
      chain.push(pin(aspect));
    }
    if (clip.caption?.text.trim()) {
      const style = CAPTIONS[clip.caption.style];
      const caption = style?.build(escapeDrawtext(clip.caption.text.trim()));
      if (caption) {
        chain.push(caption);
        steps.push(`${style.label} caption on clip ${index + 1}`);
      }
    }
    parts.push(`[${index}:v]${chain.filter(Boolean).join(",")}[v${index}]`);
  });

  // Join: xfade blends two clips over an overlap; concat is the hard cut.
  let current = "v0";
  let elapsed = durations[0] ?? 0;
  for (let index = 1; index < plan.clips.length; index += 1) {
    const name = plan.clips[index]!.transition ?? "cut";
    const spec = TRANSITIONS[name];
    const out = `x${index}`;
    if (!spec || spec.xfade === null) {
      parts.push(`[${current}][v${index}]concat=n=2:v=1:a=0[${out}]`);
      elapsed += durations[index] ?? 0;
      transitionDurations[index] = 0;
      steps.push("Hard cut");
    } else {
      const overlap = Math.min(spec.seconds, elapsed, durations[index] ?? 0);
      if (overlap <= 0) {
        parts.push(`[${current}][v${index}]concat=n=2:v=1:a=0[${out}]`);
        elapsed += durations[index] ?? 0;
        transitionDurations[index] = 0;
        steps.push("Hard cut");
      } else {
        const offset = Math.max(0, elapsed - overlap);
        parts.push(`[${current}][v${index}]xfade=transition=${spec.xfade}:duration=${overlap.toFixed(3)}:offset=${offset.toFixed(3)}[${out}]`);
        elapsed = offset + (durations[index] ?? 0);
        transitionDurations[index] = overlap;
        steps.push(`${spec.label} (${overlap.toFixed(2)}s)`);
      }
    }
    current = out;
  }

  // Apply one shared grade after the per-clip exposure correction for a consistent look.
  const look: string[] = [];
  const grade = GRADES[plan.grade ?? "none"];
  if (grade?.filter) { look.push(grade.filter); steps.push(`${grade.label} grade`); }
  if (plan.fadeInSeconds && plan.fadeInSeconds > 0) look.push(`fade=t=in:st=0:d=${plan.fadeInSeconds}`);
  if (plan.fadeOutSeconds && plan.fadeOutSeconds > 0 && elapsed > plan.fadeOutSeconds) {
    look.push(`fade=t=out:st=${(elapsed - plan.fadeOutSeconds).toFixed(3)}:d=${plan.fadeOutSeconds}`);
    steps.push(`${plan.fadeOutSeconds}s fade out`);
  }
  if (plan.caption?.text.trim()) {
    const style = CAPTIONS[plan.caption.style];
    const built = style?.build(escapeDrawtext(plan.caption.text.trim()));
    if (built) { look.push(built); steps.push(`${style.label} caption`); }
  }
  if (look.length) {
    parts.push(`[${current}]${look.join(",")}[vout]`);
    current = "vout";
  }

  const args: string[] = ["-y"];
  // Trim inside the filter graph only. Putting -ss on the input as well would skip twice:
  // once at the demuxer and again at trim=start.
  plan.clips.forEach((clip) => {
    args.push("-i", clip.path);
  });

  const hasOriginalAudio = !plan.replaceAudio && audioStreams.slice(0, plan.clips.length).some(Boolean);
  let audioMap: string | null = null;
  let nextInputIndex = plan.clips.length;
  let currentAudio: string | null = null;

  if (hasOriginalAudio) {
    plan.clips.forEach((clip, index) => {
      const duration = durations[index] ?? 0;
      let inputIndex = index;
      if (!audioStreams[index]) {
        inputIndex = nextInputIndex++;
        extraInputs.push("-f", "lavfi", "-t", duration.toFixed(3), "-i", "anullsrc=r=44100:cl=stereo");
      }
      const start = clip.startSeconds && clip.startSeconds > 0 ? clip.startSeconds : 0;
      parts.push(
        `[${inputIndex}:a]atrim=start=${start}:duration=${duration.toFixed(3)},asetpts=PTS-STARTPTS,apad=whole_dur=${duration.toFixed(3)},aformat=sample_rates=44100:channel_layouts=stereo[a${index}]`,
      );
    });

    currentAudio = "a0";
    for (let index = 1; index < plan.clips.length; index += 1) {
      const output = `ax${index}`;
      const overlap = transitionDurations[index] ?? 0;
      if (overlap > 0) {
        parts.push(`[${currentAudio}][a${index}]acrossfade=d=${overlap.toFixed(3)}:c1=tri:c2=tri[${output}]`);
      } else {
        parts.push(`[${currentAudio}][a${index}]concat=n=2:v=0:a=1[${output}]`);
      }
      currentAudio = output;
    }

    const audioFades: string[] = [];
    if (plan.fadeInSeconds && plan.fadeInSeconds > 0) audioFades.push(`afade=t=in:st=0:d=${plan.fadeInSeconds}`);
    if (plan.fadeOutSeconds && plan.fadeOutSeconds > 0 && elapsed > plan.fadeOutSeconds) {
      audioFades.push(`afade=t=out:st=${(elapsed - plan.fadeOutSeconds).toFixed(3)}:d=${plan.fadeOutSeconds}`);
    }
    if (audioFades.length) {
      parts.push(`[${currentAudio}]${audioFades.join(",")}[afaded]`);
      currentAudio = "afaded";
    }
  }

  if (plan.musicPath) {
    const musicIndex = nextInputIndex;
    const volume = plan.musicVolume ?? 0.28;
    args.push(...extraInputs, "-stream_loop", "-1", "-i", plan.musicPath);
    const musicFades = [`volume=${volume}`, "afade=t=in:st=0:d=0.5"];
    if (plan.fadeOutSeconds && plan.fadeOutSeconds > 0 && elapsed > plan.fadeOutSeconds) {
      musicFades.push(`afade=t=out:st=${(elapsed - plan.fadeOutSeconds).toFixed(3)}:d=${plan.fadeOutSeconds}`);
    }
    parts.push(`[${musicIndex}:a]${musicFades.join(",")}[bed]`);
    if (plan.replaceAudio || !currentAudio) {
      parts.push("[bed]anull[aout]");
      steps.push(`Music only at ${Math.round(volume * 100)}%`);
    } else {
      parts.push(`[bed][${currentAudio}]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=250[ducked]`);
      parts.push(`[${currentAudio}][ducked]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.95[aout]`);
      steps.push(`Music ducked under the original audio at ${Math.round(volume * 100)}%`);
    }
    audioMap = "[aout]";
  } else {
    args.push(...extraInputs);
    if (currentAudio) audioMap = `[${currentAudio}]`;
  }

  args.push("-filter_complex", parts.join(";"), "-map", `[${current}]`);
  if (audioMap) args.push("-map", audioMap);
  args.push(
    "-c:v", "libx264", "-preset", "medium", "-crf", "20",
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart", "-shortest",
  );
  return { graph: parts.join(";"), args, steps };
}

/** How long a clip actually contributes, after its trim. */
export function effectiveDuration(clip: ClipPlan, sourceSeconds: number): number {
  const start = clip.startSeconds && clip.startSeconds > 0 ? clip.startSeconds : 0;
  const available = Math.max(0, sourceSeconds - start);
  if (clip.durationSeconds && clip.durationSeconds > 0) return Math.min(clip.durationSeconds, available);
  return available;
}

export async function renderEdit(plan: EditPlan): Promise<EditResult> {
  await mkdir(plan.outDir, { recursive: true });
  const outputPath = join(plan.outDir, `edit-${randomUUID()}.mp4`);
  // Durations must be the trimmed lengths, or every transition offset lands past the clip.
  if (plan.clips.length === 0) throw new Error("Add at least one video clip before rendering.");
  const media = await Promise.all(plan.clips.map((clip) => probeMedia(clip.path)));
  const durations = plan.clips.map((clip, index) => effectiveDuration(clip, media[index]!.duration));
  if (durations.some((duration) => duration <= 0)) {
    throw new Error("A clip trim starts after the end of its source video.");
  }
  if (plan.musicPath && !(await probeMedia(plan.musicPath)).hasAudio) {
    throw new Error("The selected music file has no audio stream.");
  }
  const { graph, args, steps } = buildEditGraph(plan, durations, media.map((item) => item.hasAudio));
  try {
    await execFileAsync("ffmpeg", [...args, outputPath], { timeout: FFMPEG_TIMEOUT_MS, signal: plan.signal, maxBuffer: 32 * 1024 * 1024 });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") throw new Error("ffmpeg is not installed on this PC. Install ffmpeg to edit videos.");
    const stderr = String((error as { stderr?: unknown }).stderr ?? "");
    const detail = stderr.split("\n").filter((line) => /error|invalid|unable|no such/i.test(line)).slice(-3).join(" ");
    throw new Error(`ffmpeg failed: ${detail || (error instanceof Error ? error.message : String(error))}`);
  }
  const info = await stat(outputPath);
  return { path: outputPath, bytes: info.size, graph, steps };
}

/** The effect and transition names the model may ask for, for the tool schema. */
export const EFFECT_NAMES = Object.keys(EFFECTS) as EffectName[];
export const TRANSITION_NAMES = Object.keys(TRANSITIONS) as TransitionName[];
export const GRADE_NAMES = Object.keys(GRADES) as GradeName[];
export const CAPTION_NAMES = Object.keys(CAPTIONS) as CaptionStyle[];
