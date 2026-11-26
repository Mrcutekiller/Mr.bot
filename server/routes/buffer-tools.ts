import type { ServerResponse } from "node:http";
import { z } from "zod";

import { createBufferPost, listBufferChannels } from "../buffer-tools.ts";
import { PASS } from "./table.ts";

export interface BufferRouteContext {
  method: string;
  path: string;
  res: ServerResponse;
  json: (res: ServerResponse, status: number, data: unknown) => void;
  readBody: () => Promise<Record<string, unknown>>;
  threadId: string;
  requireActive: () => string | null | void;
}

export interface BufferRouteDeps {
  resolveToken: (threadId: string) => string | undefined;
  fetchImpl?: typeof fetch;
}

const postSchema = z.object({
  channelIds: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
  text: z.string().trim().min(1).max(5000),
  mediaUrl: z.string().trim().url().optional(),
  scheduledAt: z.string().trim().min(1).max(100).optional(),
  now: z.boolean().optional(),
});

export function createBufferToolRoutes(deps: BufferRouteDeps) {
  return {
    async internal(ctx: BufferRouteContext): Promise<typeof PASS | void> {
      const isChannels = ctx.path === "/api/internal/buffer/channels";
      const isPost = ctx.path === "/api/internal/buffer/post";
      if (ctx.method !== "POST" || (!isChannels && !isPost)) return PASS;

      const blocked = ctx.requireActive();
      if (typeof blocked === "string" && blocked) return ctx.json(ctx.res, 409, { error: blocked });

      const token = deps.resolveToken(ctx.threadId);
      if (!token) {
        return ctx.json(ctx.res, 400, {
          error: "Buffer API key is not configured for your account. Add your Buffer API key in Settings (or sign in as the owner).",
        });
      }

      const call = new AbortController();
      ctx.res.once("close", () => { if (!ctx.res.writableEnded) call.abort(); });

      const body = await ctx.readBody();
      try {
        if (isChannels) {
          const channels = await listBufferChannels({
            token,
            fetchImpl: deps.fetchImpl,
            signal: call.signal,
          });
          const summary = channels.length
            ? channels.map((c) => `- ${c.id}: ${c.name} (${c.service})`).join("\n")
            : "No Buffer channels connected yet.";
          return ctx.json(ctx.res, 200, { channels, text: summary });
        }

        const parsed = postSchema.safeParse(body);
        if (!parsed.success) {
          return ctx.json(ctx.res, 400, { error: "buffer_post requires channelIds (array) and text." });
        }

        const result = await createBufferPost({
          token,
          channelIds: parsed.data.channelIds,
          text: parsed.data.text,
          mediaUrl: parsed.data.mediaUrl,
          scheduledAt: parsed.data.scheduledAt,
          now: parsed.data.now,
          fetchImpl: deps.fetchImpl,
          signal: call.signal,
        });
        return ctx.json(ctx.res, 200, result);
      } catch (error) {
        return ctx.json(ctx.res, 500, { error: error instanceof Error ? error.message : String(error) });
      }
    },
  };
}
