import { stat } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { isAbsolute, join, resolve } from "node:path";
import { z } from "zod";

import { editVideoWithFfmpeg, generateVideoFromPrompt } from "../video-tools.ts";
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
  fetchImpl?: typeof fetch;
  /** Video editing runs live on the user's PC only (not on Cloud/VPS). */
  pcOnly?: () => boolean;
}

const generateSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  model: z.string().trim().min(1).max(200).optional(),
});

const editSchema = z.object({
  input: z.string().trim().min(1).max(1000),
  aspect: z.enum(["9:16", "16:9", "1:1"]).optional(),
  startSeconds: z.number().min(0).max(86400).optional(),
  durationSeconds: z.number().positive().max(3600).optional(),
  textOverlay: z.string().max(300).optional(),
  audio: z.string().trim().min(1).max(1000).optional(),
  merge: z.array(z.string().trim().min(1).max(1000)).max(20).optional(),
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
      if (ctx.method !== "POST" || (!isGenerate && !isEdit)) return PASS;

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

        if (deps.pcOnly && !deps.pcOnly()) {
          return ctx.json(ctx.res, 400, { error: "Video editing runs live on your PC only (no VPS needed). Open Mr.bot on your PC to edit videos." });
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

        const result = await editVideoWithFfmpeg({
          inputPath,
          outDir,
          aspect: parsed.data.aspect,
          startSeconds: parsed.data.startSeconds,
          durationSeconds: parsed.data.durationSeconds,
          textOverlay: parsed.data.textOverlay,
          audioPath: audioPath ?? undefined,
          mergePaths,
          signal: call.signal,
        });
        await deps.attachVideo(deps.key(live as never), result.path);
        return ctx.json(ctx.res, 200, {
          path: result.path,
          bytes: result.bytes,
          text: `Edited video and attached it (${result.path}).`,
        });
      } catch (error) {
        return ctx.json(ctx.res, 500, { error: error instanceof Error ? error.message : String(error) });
      }
    },
  };
}
