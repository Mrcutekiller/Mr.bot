// What Mr.bot is doing right now, across every bot, from the same live turn store the sidebar reads. A turn.progress
// frame is the engine's own report of a tool call in progress, so this shows only what the engine said: searching,
// reading, writing, running a command, or acting through MOONLIGHT. A turn that has gone quiet stops counting.
import { useEffect, useState } from "react";

import type { Bot } from "@/state/store";
import { turnLive } from "@/state/turn-status";
import { useStoreSelector } from "@/state/store-select";
import { workingThreadId } from "@/components/SidebarWorkingStep";

export interface FleetActivity {
  botId: string;
  threadId: string;
  activity: string;
  target?: string;
  at: number;
}

const STALE_MS = 90_000;

/** The thread each bot is working in now: its open thread, or the busy task's when that is a different one. */
function activeThreads(bots: readonly Pick<Bot, "id" | "threadId" | "tasks">[]): { botId: string; threadId: string }[] {
  return bots.map((bot) => ({ botId: bot.id, threadId: workingThreadId(bot) }));
}

export function useFleetActivity(): FleetActivity | null {
  const threads = useStoreSelector(
    (state) => activeThreads(state.bots),
    (a, b) => a.length === b.length && a.every((row, i) => row.botId === b[i]!.botId && row.threadId === b[i]!.threadId),
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(id);
  }, []);

  let best: FleetActivity | null = null;
  for (const { botId, threadId } of threads) {
    const status = turnLive(threadId)?.status;
    if (!status || !("activity" in status) || !status.activity) continue;
    const target = "target" in status && typeof status.target === "string" ? status.target : undefined;
    best = { botId, threadId, activity: String(status.activity), ...(target ? { target } : {}), at: now };
  }
  if (!best) return null;
  return now - best.at <= STALE_MS ? best : null;
}
