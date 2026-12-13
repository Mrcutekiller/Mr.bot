import { useEffect, useRef } from "react";

import { lastRequests } from "@/lib/automation-note";
import { asksToBuildSite, siteTitle } from "@/lib/build-intent";
import { closeStudio, openStudio, useStudio } from "@/lib/studio-pane";
import type { Bot, Message } from "@/state/store";

/** A line that asks to edit a video opens the video editor; a line that asks to study or use a whiteboard opens the whiteboard. */
export const VIDEO_INTENT = /\bedit(?:ing)?\s+(?:my|the|a|this)?\s*video\b|\bvideo\s+editor\b|\b(?:prompt|record|show)\s+(?:yourself|the\s+task|the\s+desktop)\s+(?:by|as|in|with)\s+video\b|\b(?:create|make|generate)\s+(?:a\s+)?(?:TikTok|task|screen[- ]recording)\s+video\b/i;
const WHITEBOARD_INTENT = /\bwhite[\s-]?boards?\b/i;
export const STUDY_INTENT = /\b(?:help\s+me\s+study|study\s+with\s+me|teach\s+me|tutor\s+me|quiz\s+me|study\s+(?:this|these)\s+(?:pdf|notes?|lesson|chapter|material)|explain\s+(?:this|these)\s+(?:lesson|chapter|notes?|topic))\b/i;

/** Opens the studio a line in this conversation asks for, beside the chat: the person asks in the transcript and the
 * editor appears next to it, where both can keep cutting and explaining, and the chat is never covered. Only a line
 * typed after this chat opened counts, so reopening a conversation never replays an old request; the pane stays until
 * it is closed, and changing conversation starts clean. */
export function ChatStudio({ bot, messages }: { bot: Bot; messages: readonly Message[] }) {
  const studio = useStudio();
  const chat = `${bot.id}:${bot.threadId}`;
  const seen = useRef<string | null>(null);
  const mountedAt = useRef(Date.now());

  useEffect(() => {
    closeStudio();
    seen.current = null;
    mountedAt.current = Date.now();
  }, [chat]);

  useEffect(() => {
    const typed = lastRequests(messages).typed;
    if (!typed || typed.id === seen.current || typed.at < mountedAt.current) return;
    seen.current = typed.id;
    const text = typed.text ?? "";
    if (VIDEO_INTENT.test(text)) openStudio({ kind: "video" });
    else if (WHITEBOARD_INTENT.test(text) || STUDY_INTENT.test(text)) openStudio({ kind: "whiteboard" });
    else if (asksToBuildSite(text)) openStudio({ kind: "build", subject: siteTitle(text) });
  }, [messages, chat, studio?.kind]);

  return null;
}
