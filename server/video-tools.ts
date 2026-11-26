import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const DEFAULT_HF_VIDEO_MODEL = "Wan-AI/Wan2.1-T2V-1.3B";
const HF_VIDEO_TIMEOUT_MS = 180_000;
const FFMPEG_TIMEOUT_MS = 180_000;

export type VideoAspect = "9:16" | "16:9" | "1:1";

const ASPECT_DIMENSIONS: Record<VideoAspect, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
};

export interface GenerateVideoInput {
  prompt: string;
  model?: string;
  outDir: string;
  hfToken?: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export interface VideoResult {
  path: string;
  bytes: number;
  model?: string;
}

function hfTokenFromEnv(explicit?: string): string {
  return (explicit ?? process.env.HF_TOKEN ?? process.env.HUGGINGFACE_API_KEY ?? "").trim();
}

export async function generateVideoFromPrompt(input: GenerateVideoInput): Promise<VideoResult> {
  const model = (input.model?.trim() || DEFAULT_HF_VIDEO_MODEL).replace(/^\/+/, "");
  const token = hfTokenFromEnv(input.hfToken);
  const fetchImpl = input.fetchImpl ?? fetch;
  const endpoints = [
    `https://router.huggingface.co/hf-inference/models/${model}`,
    `https://api-inference.huggingface.co/models/${model}`,
  ];

  const headers: Record<string, string> = { "content-type": "application/json", accept: "video/mp4" };
  if (token) headers.authorization = `Bearer ${token}`;

  let lastError = "Hugging Face video inference failed.";
  for (const url of endpoints) {
    const signal = input.signal
      ? AbortSignal.any([input.signal, AbortSignal.timeout(HF_VIDEO_TIMEOUT_MS)])
      : AbortSignal.timeout(HF_VIDEO_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ inputs: input.prompt }),
        signal,
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        lastError = `HTTP ${response.status} from ${model}${text ? `: ${text.slice(0, 240)}` : ""}`;
        if (response.status === 404 || response.status === 410) continue;
        throw new Error(lastError);
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 1024) {
        lastError = `Model ${model} returned an empty or invalid video payload (${bytes.length} bytes).`;
        continue;
      }
      await mkdir(input.outDir, { recursive: true });
      const outPath = join(input.outDir, `video-${randomUUID()}.mp4`);
      await writeFile(outPath, bytes);
      return { path: outPath, bytes: bytes.length, model };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      lastError = error instanceof Error ? error.message : String(error);
    }
  }
  throw new Error(
    `${lastError} (Tip: set a free HF_TOKEN in Hugging Face Secrets or .env for higher rate limits on ${model}.)`,
  );
}

export interface EditVideoInput {
  inputPath: string;
  outDir: string;
  aspect?: VideoAspect;
  startSeconds?: number;
  durationSeconds?: number;
  textOverlay?: string;
  audioPath?: string;
  mergePaths?: string[];
  signal?: AbortSignal;
}

function escapeDrawtext(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll(":", "\\:")
    .replaceAll("'", "\\'")
    .replaceAll("%", "\\%");
}

export function buildFfmpegArgs(input: EditVideoInput, outputPath: string, concatListPath?: string): string[] {
  const args: string[] = ["-y"];

  if (concatListPath) {
    args.push("-f", "concat", "-safe", "0", "-i", concatListPath);
  } else {
    if (input.startSeconds !== undefined && input.startSeconds > 0) {
      args.push("-ss", String(input.startSeconds));
    }
    args.push("-i", input.inputPath);
  }

  if (input.audioPath) {
    args.push("-i", input.audioPath);
  }

  if (input.durationSeconds !== undefined && input.durationSeconds > 0) {
    args.push("-t", String(input.durationSeconds));
  }

  const filters: string[] = [];
  if (input.aspect) {
    const { width, height } = ASPECT_DIMENSIONS[input.aspect];
    filters.push(`scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1`);
  }
  if (input.textOverlay?.trim()) {
    const escaped = escapeDrawtext(input.textOverlay.trim());
    filters.push(
      `drawtext=text='${escaped}':fontsize=48:fontcolor=white:borderw=3:bordercolor=black:x=(w-text_w)/2:y=h-th-120`,
    );
  }
  if (filters.length) {
    args.push("-vf", filters.join(","));
  }

  if (input.audioPath) {
    args.push("-map", "0:v:0", "-map", "1:a:0", "-shortest");
  }

  args.push(
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-movflags", "+faststart",
    outputPath,
  );
  return args;
}

export async function editVideoWithFfmpeg(input: EditVideoInput): Promise<VideoResult> {
  await mkdir(input.outDir, { recursive: true });
  const outputPath = join(input.outDir, `edited-${randomUUID()}.mp4`);
  let concatListPath: string | undefined;

  if (input.mergePaths && input.mergePaths.length > 0) {
    const all = [input.inputPath, ...input.mergePaths].map((p) => `file '${resolve(p).replaceAll("'", "'\\''")}'`);
    concatListPath = join(input.outDir, `concat-${randomUUID()}.txt`);
    await writeFile(concatListPath, all.join("\n"), "utf8");
  }

  const args = buildFfmpegArgs(input, outputPath, concatListPath);
  try {
    await execFileAsync("ffmpeg", args, { timeout: FFMPEG_TIMEOUT_MS, signal: input.signal });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      throw new Error("ffmpeg is not installed on this server. Install ffmpeg (or use the Hugging Face Docker image) to edit videos.");
    }
    throw new Error(`ffmpeg failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    if (concatListPath) {
      await unlink(concatListPath).catch(() => {});
    }
  }

  const info = await stat(outputPath);
  return { path: outputPath, bytes: info.size };
}
