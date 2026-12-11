import { stat } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { extname, isAbsolute, join, resolve } from "node:path";
import { z } from "zod";

import { generateVideoFromPrompt } from "../video-tools.ts";
import { renderEdit, EFFECT_NAMES, GRADE_NAMES, TRANSITION_NAMES, type ClipPlan } from "../video-edit.ts";
import { inspectVideoReference, renderProductPromo } from "../video-promo.ts";
import { resolveMusic } from "../video-music.ts";
import type { EffectName, GradeName, TransitionName } from "../video-pro.ts";
import { PASS } from "./table.ts";

export interface VideoRouteContext {
  method: string;
  path: string;
  res: ServerResponse;
  json: (res: ServerResponse, status: number, data: unknown) => void;
  readBody: () => Promise<Record<string, unknown>>;
  threadId: string;
  folders: () => Promise<{ roots: string[]; vmWorkspace: string | null }>;
  requireActive: () => string | null | void;
}

export interface VideoTurnStore {
  dataDir: string;
  liveTurn: (threadId: string) => unknown;
  key: (turn: never) => string;
  attachVideo: (key: string, filePath: string) => Promise<void> | void;
  /** Only screenshots saved by this bot's own browser profile are usable as promo assets. */
  browserScreenshotsRoot?: (threadId: string) => string | null;
  fetchImpl?: typeof fetch;
  /** Video editing runs live on the user's PC only (not on Cloud/VPS). */
  pcOnly?: () => boolean;
}

const generateSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  model: z.string().trim().min(1).max(200).optional(),
});

const inspectSchema = z.object({
  input: z.string().trim().min(1).max(1000),
});

const promoSchema = z.object({
  scenes: z.array(z.object({
    asset: z.string().trim().min(1).max(1000),
    durationSeconds: z.number().min(2).max(12),
    caption: z.string().trim().max(120).optional(),
    headline: z.string().trim().min(1).max(120).optional(),
    kicker: z.string().trim().min(1).max(40).optional(),
    step: z.number().int().min(0).max(7).optional(),
    startSeconds: z.number().min(0).max(86400).optional(),
    effects: z.array(z.enum(EFFECT_NAMES as [EffectName, ...EffectName[]])).max(3).optional(),
  })).min(3).max(8),
  hook: z.string().trim().min(1).max(100),
  callToAction: z.string().trim().min(1).max(100),
  style: z.enum(["cinematic", "studio-split"]).optional(),
  steps: z.array(z.string().trim().min(1).max(24)).max(6).optional(),
  logo: z.string().trim().min(1).max(1000).optional(),
  wordmark: z.string().trim().min(1).max(40).optional(),
  tagline: z.string().trim().min(1).max(120).optional(),
  accent: z.string().trim().min(1).max(20).optional(),
  aspect: z.enum(["9:16", "16:9", "1:1"]).optional(),
  transitions: z.array(z.enum(TRANSITION_NAMES as [TransitionName, ...TransitionName[]])).max(7).optional(),
  grade: z.enum(GRADE_NAMES as [GradeName, ...GradeName[]]).optional(),
  autoEnhance: z.boolean().optional(),
  audio: z.string().trim().min(1).max(1000).optional(),
  musicVibe: z.string().trim().max(120).optional(),
  musicVolume: z.number().min(0).max(1).optional(),
});

const editSchema = z.object({
  input: z.string().trim().min(1).max(1000),
  aspect: z.enum(["9:16", "16:9", "1:1"]).optional(),
  startSeconds: z.number().min(0).max(86400).optional(),
  durationSeconds: z.number().positive().max(3600).optional(),
  textOverlay: z.string().max(300).optional(),
  captionStyle: z.enum(["bold-center", "karaoke", "lower-third", "title-card", "ticker"]).optional(),
  effects: z.array(z.enum(EFFECT_NAMES as [EffectName, ...EffectName[]])).max(6).optional(),
  effectsByClip: z.array(z.array(z.enum(EFFECT_NAMES as [EffectName, ...EffectName[]])).max(6)).max(21).optional(),
  grade: z.enum(GRADE_NAMES as [GradeName, ...GradeName[]]).optional(),
  autoEnhance: z.boolean().optional(),
  audio: z.string().trim().min(1).max(1000).optional(),
  musicVibe: z.string().trim().max(120).optional(),
  musicVolume: z.number().min(0).max(1).optional(),
  replaceAudio: z.boolean().optional(),
  merge: z.array(z.string().trim().min(1).max(1000)).max(20).optional(),
  transitions: z.array(z.enum(TRANSITION_NAMES as [TransitionName, ...TransitionName[]])).max(20).optional(),
  fadeInSeconds: z.number().min(0).max(5).optional(),
  fadeOutSeconds: z.number().min(0).max(5).optional(),
});

async function resolveReadablePath(rawPath: string, roots: string[]): Promise<string | null> {
  const candidates = isAbsolute(rawPath) ? [rawPath] : roots.map((root) => resolve(root, rawPath));
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
      continue;
    }
  }
  return null;
}

export function createVideoToolRoutes(deps: VideoTurnStore) {
  const outDir = join(deps.dataDir, "videos");

  return {
    async internal(ctx: VideoRouteContext): Promise<typeof PASS | void> {
      const isGenerate = ctx.path === "/api/internal/videos/generate";
      const isEdit = ctx.path === "/api/internal/videos/edit";
      const isInspect = ctx.path === "/api/internal/videos/inspect-reference";
      const isPromo = ctx.path === "/api/internal/videos/create-promo";
      if (ctx.method !== "POST" || (!isGenerate && !isEdit && !isInspect && !isPromo)) return PASS;

      const blocked = ctx.requireActive();
      if (typeof blocked === "string" && blocked) return ctx.json(ctx.res, 409, { error: blocked });
      const live = deps.liveTurn(ctx.threadId);
      if (!live) return ctx.json(ctx.res, 409, { error: "No active turn for this conversation." });

      const call = new AbortController();
      ctx.res.once("close", () => { if (!ctx.res.writableEnded) call.abort(); });

      const body = await ctx.readBody();
      try {
        if (isGenerate) {
          const parsed = generateSchema.safeParse(body);
          if (!parsed.success) {
            return ctx.json(ctx.res, 400, { error: "generate_video requires a non-empty prompt." });
          }
          const result = await generateVideoFromPrompt({
            prompt: parsed.data.prompt,
            model: parsed.data.model,
            outDir,
            fetchImpl: deps.fetchImpl,
            signal: call.signal,
          });
          await deps.attachVideo(deps.key(live as never), result.path);
          return ctx.json(ctx.res, 200, {
            path: result.path,
            bytes: result.bytes,
            text: `Generated video with ${result.model ?? "Hugging Face"} and attached it (${result.path}).`,
          });
        }

        if (isInspect) {
          if (deps.pcOnly && !deps.pcOnly()) {
            return ctx.json(ctx.res, 400, { error: "Video reference inspection runs on your PC. Open Mr.bot on your PC to inspect a local reference video." });
          }
          const parsed = inspectSchema.safeParse(body);
          if (!parsed.success) return ctx.json(ctx.res, 400, { error: "inspect_video_reference requires a video file path." });
          const { roots } = await ctx.folders();
          const inputPath = await resolveReadablePath(parsed.data.input, [outDir, ...roots]);
          if (!inputPath) return ctx.json(ctx.res, 400, { error: `Reference video not found: ${parsed.data.input}` });
          if (![".mp4", ".mov", ".m4v", ".webm", ".mkv"].includes(extname(inputPath).toLowerCase())) {
            return ctx.json(ctx.res, 400, { error: "The reference must be an MP4, MOV, M4V, WebM, or MKV video." });
          }
          const result = await inspectVideoReference(inputPath);
          return ctx.json(ctx.res, 200, {
            text: `Reference video: ${result.width}×${result.height}, ${result.durationSeconds.toFixed(1)} seconds. The following three frames are samples for visual style analysis only; do not reuse their product text or artwork.`,
            frames: result.frames.map((frame) => ({ timestampSeconds: frame.timestampSeconds, mimeType: "image/jpeg", data: frame.data })),
          });
        }

        if (deps.pcOnly && !deps.pcOnly()) {
          return ctx.json(ctx.res, 400, { error: "Video editing runs live on your PC only (no VPS needed). Open Mr.bot on your PC to edit videos." });
        }

        if (isPromo) {
          const parsed = promoSchema.safeParse(body);
          if (!parsed.success) {
            return ctx.json(ctx.res, 400, { error: "create_product_promo requires 3 to 8 actual product screenshots or video clips, a hook, and a call to action." });
          }
          const { roots } = await ctx.folders();
          const screenshotsRoot = deps.browserScreenshotsRoot?.(ctx.threadId);
          const searchRoots = [outDir, ...roots, ...(screenshotsRoot ? [screenshotsRoot] : [])];
          const scenes: Parameters<typeof renderProductPromo>[0]["scenes"] = [];
          for (const scene of parsed.data.scenes) {
            const asset = await resolveReadablePath(scene.asset, searchRoots);
            if (!asset) return ctx.json(ctx.res, 400, { error: `Promo asset not found: ${scene.asset}` });
            scenes.push({
              path: asset,
              durationSeconds: scene.durationSeconds,
              caption: scene.caption,
              headline: scene.headline,
              kicker: scene.kicker,
              step: scene.step,
              startSeconds: scene.startSeconds,
              effects: scene.effects,
            });
          }

          const logoPath = parsed.data.logo ? await resolveReadablePath(parsed.data.logo, searchRoots) : undefined;
          if (parsed.data.logo && !logoPath) return ctx.json(ctx.res, 400, { error: `Logo file not found: ${parsed.data.logo}` });

          const audioPath = parsed.data.audio ? await resolveReadablePath(parsed.data.audio, searchRoots) : undefined;
          if (parsed.data.audio && !audioPath) return ctx.json(ctx.res, 400, { error: `Audio file not found: ${parsed.data.audio}` });
          const matchedMusic = !audioPath && parsed.data.musicVibe
            ? await resolveMusic(parsed.data.musicVibe, searchRoots)
            : null;
          if (parsed.data.musicVibe && !audioPath && !matchedMusic) {
            return ctx.json(ctx.res, 400, {
              error: `No local music track matched "${parsed.data.musicVibe}". Add a licensed audio file to an accessible folder or provide its path with audio.`,
            });
          }

          const result = await renderProductPromo({
            scenes,
            outDir,
            hook: parsed.data.hook,
            callToAction: parsed.data.callToAction,
            style: parsed.data.style,
            steps: parsed.data.steps,
            logoPath: logoPath ?? undefined,
            wordmark: parsed.data.wordmark,
            tagline: parsed.data.tagline,
            accent: parsed.data.accent,
            aspect: parsed.data.aspect,
            transitions: parsed.data.transitions,
            grade: parsed.data.grade,
            autoEnhance: parsed.data.autoEnhance,
            musicPath: audioPath ?? matchedMusic?.path,
            musicVolume: parsed.data.musicVolume,
          });
          await deps.attachVideo(deps.key(live as never), result.path);
          return ctx.json(ctx.res, 200, {
            path: result.path,
            bytes: result.bytes,
            steps: result.steps,
            musicTrack: matchedMusic?.track.title,
            text: `Created and attached the product promo (${result.path}). ${result.steps.join(". ")}.${matchedMusic ? ` Music track: ${matchedMusic.track.title}.` : ""}`,
          });
        }

        const parsed = editSchema.safeParse(body);
        if (!parsed.success) {
          return ctx.json(ctx.res, 400, { error: "edit_video requires an input video path and valid edit options." });
        }
        const { roots } = await ctx.folders();
        const searchRoots = [outDir, ...roots];
        const inputPath = await resolveReadablePath(parsed.data.input, searchRoots);
        if (!inputPath) return ctx.json(ctx.res, 400, { error: `Input video not found: ${parsed.data.input}` });

        const audioPath = parsed.data.audio ? await resolveReadablePath(parsed.data.audio, searchRoots) : undefined;
        if (parsed.data.audio && !audioPath) {
          return ctx.json(ctx.res, 400, { error: `Audio file not found: ${parsed.data.audio}` });
        }

        const mergePaths: string[] = [];
        for (const extra of parsed.data.merge ?? []) {
          const resolved = await resolveReadablePath(extra, searchRoots);
          if (!resolved) return ctx.json(ctx.res, 400, { error: `Merge clip not found: ${extra}` });
          mergePaths.push(resolved);
        }

        // A described mood must match a real file in the user's shared folders.
        const matchedMusic = !audioPath && parsed.data.musicVibe
          ? await resolveMusic(parsed.data.musicVibe, searchRoots)
          : null;
        if (parsed.data.musicVibe && !audioPath && !matchedMusic) {
          return ctx.json(ctx.res, 400, {
            error: `No local music track matched "${parsed.data.musicVibe}". Add a licensed audio file to an accessible folder or provide its path with audio. The source clip's sound will be kept.`,
          });
        }
        if (parsed.data.replaceAudio && !audioPath && !matchedMusic) {
          return ctx.json(ctx.res, 400, { error: "replaceAudio requires an audio file or a matching musicVibe." });
        }
        const music = audioPath ?? matchedMusic?.path;

        const transitions = parsed.data.transitions ?? [];
        const clips: ClipPlan[] = [
          {
            path: inputPath,
            startSeconds: parsed.data.startSeconds,
            durationSeconds: parsed.data.durationSeconds,
            effects: parsed.data.effectsByClip?.[0] ?? parsed.data.effects,
          },
          ...mergePaths.map((path, index) => ({
            path,
            transition: transitions[index] ?? "dissolve",
            effects: parsed.data.effectsByClip?.[index + 1],
          })),
        ];

        const result = await renderEdit({
          clips,
          outDir,
          aspect: parsed.data.aspect,
          grade: parsed.data.grade,
          autoEnhance: parsed.data.autoEnhance ?? true,
          caption: parsed.data.textOverlay?.trim()
            ? { text: parsed.data.textOverlay, style: parsed.data.captionStyle ?? "lower-third" }
            : undefined,
          musicPath: music,
          musicVolume: parsed.data.musicVolume,
          replaceAudio: parsed.data.replaceAudio,
          fadeInSeconds: parsed.data.fadeInSeconds,
          fadeOutSeconds: parsed.data.fadeOutSeconds,
          signal: call.signal,
        });
        await deps.attachVideo(deps.key(live as never), result.path);
        const musicNote = matchedMusic ? ` Music track: ${matchedMusic.track.title}.` : "";
        return ctx.json(ctx.res, 200, {
          path: result.path,
          bytes: result.bytes,
          steps: result.steps,
          musicTrack: matchedMusic?.track.title,
          text: `Edited video and attached it (${result.path}). ${result.steps.join(". ")}.${musicNote}`,
        });
      } catch (error) {
        return ctx.json(ctx.res, 500, { error: error instanceof Error ? error.message : String(error) });
      }
    },
  };
}
