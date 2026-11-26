import type { ToolCallContext, ToolCallResult } from "./agents-call.ts";
import type { Json } from "./agents-client.ts";

export const BUFFER_TOOL_NAMES: ReadonlySet<string> = new Set(["buffer_list_channels", "buffer_post"]);

export async function callBufferTool(name: string, args: Json, context: ToolCallContext): Promise<ToolCallResult> {
  const endpoint = name === "buffer_list_channels" ? "/api/internal/buffer/channels" : "/api/internal/buffer/post";
  const { ok, body } = await context.client.apiResponse(endpoint, {
    method: "POST",
    body: JSON.stringify({ fromBotId: context.botId, fromThreadId: context.threadId, ...args }),
  });
  return ok
    ? { text: String(body.text ?? body.message ?? "Buffer action succeeded.") }
    : { text: String(body.error ?? "Buffer operation failed."), isError: true };
}

export const BUFFER_TOOL_DEFINITIONS = [
  {
    name: "buffer_list_channels",
    description:
      "List social media channels (TikTok, Instagram, YouTube, X, LinkedIn, etc.) connected to the user's Buffer account so you can get their channelIds before posting.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
  },
  {
    name: "buffer_post",
    description:
      "Publish or schedule a social media post (TikTok, Instagram, YouTube, etc.) via Buffer. Call buffer_list_channels first to get channelIds.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        channelIds: {
          type: "array",
          items: { type: "string", minLength: 1, maxLength: 200 },
          minItems: 1,
          maxItems: 20,
          description: "Buffer channel/profile IDs from buffer_list_channels.",
        },
        text: { type: "string", minLength: 1, maxLength: 5000, description: "Post caption, hashtags, and text." },
        mediaUrl: { type: "string", minLength: 1, maxLength: 2000, description: "Optional public URL of the video or image to attach." },
        scheduledAt: { type: "string", minLength: 1, maxLength: 100, description: "Optional ISO-8601 timestamp to schedule the post." },
        now: { type: "boolean", description: "Set true to publish immediately instead of adding to the Buffer queue." },
      },
      required: ["channelIds", "text"],
    },
  },
];
