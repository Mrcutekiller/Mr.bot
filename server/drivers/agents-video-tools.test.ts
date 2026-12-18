import { describe, expect, it } from "vitest";

import type { HarnessClient, Json } from "./agents-client.ts";
import type { ToolCallContext } from "./agents-call.ts";
import { callVideoTool, VIDEO_TOOL_DEFINITIONS, VIDEO_TOOL_NAMES } from "./agents-video-tools.ts";

function contextFor(path: string, body: Json): ToolCallContext {
  const client: HarnessClient = {
    api: async () => body,
    apiResponse: async (requestedPath) => ({
      ok: true,
      status: 200,
      body: requestedPath === path ? body : {},
    }),
  };
  return { botId: "bot-1", threadId: "thread-1", externalRuntime: false, sharedComputers: false, client };
}

describe("video product promotion tools", () => {
  it("passes inspected reference frames to the model as visible images", async () => {
    const result = await callVideoTool("inspect_video_reference", { input: "reference.mp4" }, contextFor(
      "/api/internal/videos/inspect-reference",
      {
        text: "Reference frames for visual style analysis.",
        frames: [{ timestampSeconds: 2, mimeType: "image/jpeg", data: "aGVsbG8=" }],
      },
    ));

    expect(result.passthrough).toEqual({
      content: [
        { type: "text", text: "Reference frames for visual style analysis." },
        { type: "image", mimeType: "image/jpeg", data: "aGVsbG8=" },
      ],
    });
  });

  it("registers an actual promo renderer instead of treating the request as UI design only", () => {
    expect(VIDEO_TOOL_NAMES.has("inspect_video_reference")).toBe(true);
    expect(VIDEO_TOOL_NAMES.has("create_product_promo")).toBe(true);
    const promo = VIDEO_TOOL_DEFINITIONS.find((tool) => tool.name === "create_product_promo");
    expect(promo?.description).toContain("finished short-form product promo MP4");
    expect(promo?.description).toContain("actual product");
  });

  it("routes product promo creation to the local renderer endpoint", async () => {
    const result = await callVideoTool(
      "create_product_promo",
      { hook: "A useful hook" },
      contextFor("/api/internal/videos/create-promo", { text: "Created and attached the product promo." }),
    );

    expect(result).toEqual({ text: "Created and attached the product promo." });
  });
});
