import type { ServerResponse } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createVideoToolRoutes } from "./routes/video-tools.ts";
import { buildFfmpegArgs, DEFAULT_HF_VIDEO_MODEL, generateVideoFromPrompt } from "./video-tools.ts";

const tempDirs: string[] = [];
const makeTempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "mrbot-video-test-"));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (tempDirs.length) rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe("buildFfmpegArgs", () => {
  it("builds 9:16 vertical crop, trim, text overlay, and audio mix args", () => {
    const args = buildFfmpegArgs(
      {
        inputPath: "/tmp/in.mp4",
        outDir: "/tmp/out",
        aspect: "9:16",
        startSeconds: 2,
        durationSeconds: 15,
        textOverlay: "Mr.bot Clip!",
        audioPath: "/tmp/bg.mp3",
      },
      "/tmp/out/final.mp4",
    );
    expect(args).toContain("-ss");
    expect(args).toContain("2");
    expect(args).toContain("-t");
    expect(args).toContain("15");
    expect(args.join(" ")).toContain("scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1");
    expect(args.join(" ")).toContain("drawtext=text='Mr.bot Clip!'");
    expect(args).toContain("-shortest");
    expect(args.at(-1)).toBe("/tmp/out/final.mp4");
  });
});

describe("generateVideoFromPrompt", () => {
  it("saves an mp4 returned by Hugging Face inference", async () => {
    const outDir = makeTempDir();
    const fakeMp4 = Buffer.alloc(2048, 0x41);
    const result = await generateVideoFromPrompt({
      prompt: "a glowing robot dancing",
      outDir,
      hfToken: "hf_test",
      fetchImpl: async () => new Response(fakeMp4, { status: 200, headers: { "content-type": "video/mp4" } }),
    });
    expect(result.model).toBe(DEFAULT_HF_VIDEO_MODEL);
    expect(result.bytes).toBe(2048);
    expect(readFileSync(result.path)).toEqual(fakeMp4);
  });
});

describe("createVideoToolRoutes", () => {
  it("rejects edit_video with 400 when not running on PC", async () => {
    const dataDir = makeTempDir();
    const routes = createVideoToolRoutes({
      dataDir,
      liveTurn: () => ({ id: "turn-1" }),
      key: () => "key-1",
      attachVideo: () => {},
      pcOnly: () => false,
    });

    let statusCode = 0;
    let payload: unknown = null;
    const res = {
      writableEnded: false,
      once: () => res,
    } as unknown as ServerResponse;

    await routes.internal({
      method: "POST",
      path: "/api/internal/videos/edit",
      res,
      json: (_r, status, data) => {
        statusCode = status;
        payload = data;
      },
      readBody: async () => ({ input: "clip.mp4" }),
      threadId: "thread-1",
      folders: async () => ({ roots: [dataDir], vmWorkspace: null }),
      requireActive: () => null,
    });

    expect(statusCode).toBe(400);
    expect(payload).toEqual({
      error: "Video editing runs live on your PC only (no VPS needed). Open Mr.bot on your PC to edit videos.",
    });
  });
});
