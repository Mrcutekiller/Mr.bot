import { useTurnLive } from "@/state/turn-status";

import { Mascot } from "./Mascot";
import { useMascotActivity } from "./use-mascot-activity";

/** The character at the top of a conversation: it appears only while the engine is doing something, and takes its pose
 * from that work. Nothing is drawn when the turn has finished, so an idle conversation shows no character. */
export function ChatMascot({ threadId }: { threadId: string | null | undefined }) {
  const { mood, talking, running } = useMascotActivity(threadId);
  const { status } = useTurnLive(threadId);
  if (!running || !mood) return null;
  const file = status && "file" in status && typeof status.file === "string" ? status.file : "";
  return (
    <div className="pointer-events-none flex shrink-0 items-center gap-2 px-3 py-1" data-chat-mascot={mood} aria-hidden="true">
      <Mascot mood={mood} size={34} talking={talking} />
      <span className="text-[12px] text-ink-2">{status?.activity === "thinking" ? "thinking" : file || "working"}</span>
    </div>
  );
}
