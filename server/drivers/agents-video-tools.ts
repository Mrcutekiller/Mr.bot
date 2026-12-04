import type { ToolCallContext, ToolCallResult } from "./agents-call.ts";
import type { Json } from "./agents-client.ts";

export const VIDEO_TOOL_NAMES: ReadonlySet<string> = new Set(["generate_video", "edit_video"]);

export async function callVideoTool(name: string, args: Json, context: ToolCallContext): Promise<ToolCallResult> {
  const endpoint = name === "edit_video" ? "/api/internal/videos/edit" : "/api/internal/videos/generate";
  const { ok, body } = await context.client.apiResponse(endpoint, {
    method: "POST",
    body: JSON.stringify({ fromBotId: context.botId, fromThreadId: context.threadId, ...args }),
  });
  return ok
    ? { text: String(body.text ?? "Video ready.") }
    : { text: String(body.error ?? "Video operation failed."), isError: true };
}

export const VIDEO_TOOL_DEFINITIONS = [
  {
    name: "generate_video",
    description:
      "Create a short AI video (.mp4) from a text prompt using free open-source Hugging Face models (such as Wan-AI/Wan2.1-T2V-1.3B, Lightricks/LTX-Video, or zai-org/CogVideoX-2b). The video is saved and attached to your reply.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        prompt: { type: "string", minLength: 1, maxLength: 4000, description: "Visual description of the video scene, motion, and style in English." },
        model: { type: "string", minLength: 1, maxLength: 200, description: "Optional Hugging Face text-to-video model ID (defaults to Wan-AI/Wan2.1-T2V-1.3B)." },
      },
      required: ["prompt"],
    },
  },
  {
    name: "edit_video",
    description:
      "Edit a video (.mp4) directly on your PC using local ffmpeg (no VPS or cloud server needed): trim, resize/crop to 9:16 vertical (TikTok, Instagram Reels, YouTube Shorts), 16:9, or 1:1, merge clips, overlay background audio, or burn text captions. Runs live on this PC and attaches the edited video to your reply.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        input: { type: "string", minLength: 1, maxLength: 1000, description: "Path of the input video file." },
        aspect: { type: "string", enum: ["9:16", "16:9", "1:1"], description: "Target aspect ratio (9:16 for TikTok/Reels/Shorts)." },
        startSeconds: { type: "number", minimum: 0, maximum: 86400, description: "Start time in seconds to trim from." },
        durationSeconds: { type: "number", exclusiveMinimum: 0, maximum: 3600, description: "Duration in seconds to keep." },
        textOverlay: { type: "string", maxLength: 300, description: "Optional caption or title text to burn onto the video." },
        audio: { type: "string", minLength: 1, maxLength: 1000, description: "Optional audio/music file path to mix." },
        merge: { type: "array", items: { type: "string", minLength: 1, maxLength: 1000 }, maxItems: 20, description: "Optional list of additional clip paths to concatenate after the input clip." },
      },
      required: ["input"],
    },
  },
];
