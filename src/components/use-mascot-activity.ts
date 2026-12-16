import { useEffect, useState } from "react";

import { activityMood, type BotActivity, type BotMascotMood } from "./mascot-poses";
import { useTurnLive, type LiveStatus } from "@/state/turn-status";

/** The engine's live activities that mean it is producing something rather than merely looking. */
const WRITING = new Set(["write", "edit", "command"]);

function activityOf(status: LiveStatus | null): BotActivity {
  if (!status) return null;
  if (status.activity === "thinking") return "thinking";
  if (status.activity === "reply" || status.activity === "summarizing") return "streaming";
  return WRITING.has(status.activity) ? "tool" : "tool";
}

export interface MascotActivity {
  mood: BotMascotMood | null;
  talking: boolean;
  activity: BotActivity;
  /** True while the turn is still running. */
  running: boolean;
}

/** The character's pose, read from what the thread's turn is actually doing: reasoning, writing a file, replying, or
 * done. The mood is null once the turn has finished, so an idle character stays out of the conversation instead of
 * animating for nothing. An error is reported by the caller, because a failed turn has no runtime frame of its own. */
export function useMascotActivity(threadId: string | null | undefined): MascotActivity {
  const live = useTurnLive(threadId);
  const activity = activityOf(live.status);
  const running = !live.ended && (live.status !== null || live.turnId !== undefined);
  return {
    mood: running ? activityMood(activity) : null,
    talking: activity === "streaming",
    activity,
    running,
  };
}

/** Holds a mood for a moment after it happens, so a finished turn gets a real reaction instead of blinking out. */
export function useMascotHold(mood: BotMascotMood | null, holdMs = 1800): BotMascotMood | null {
  const [held, setHeld] = useState<BotMascotMood | null>(null);
  useEffect(() => {
    if (!mood) return;
    setHeld(mood);
    const id = window.setTimeout(() => setHeld(null), holdMs);
    return () => window.clearTimeout(id);
  }, [mood, holdMs]);
  return held;
}
