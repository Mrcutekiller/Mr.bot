import { useEffect, useRef, useState } from "react";

import { AnimatedBotLogo } from "./AnimatedBotLogo";
import { ListeningOverlay } from "./ListeningOverlay";
import { spokenDoneLine } from "@/lib/spoken-done";
import { speaker } from "@/lib/tts";

/** The listening badge for a conversation: it appears while the mic is open and says the outcome out loud when the turn
 * finishes, in Mr.bot's own voice.
 *
 * The mic itself belongs to the composer, so this watches the turn rather than the button: a turn that starts after the
 * overlay opened is the spoken request being worked on, and its end is the moment to speak. */
export function ListeningIndicator({
  threadId,
  listening,
  stop,
}: {
  threadId: string | null | undefined;
  listening: boolean;
  stop(): void;
}) {
  const [dismissed, setDismissed] = useState(false);
  const spoke = useRef<string | null>(null);

  useEffect(() => {
    if (!listening) {
      setDismissed(false);
      spoke.current = null;
    }
  }, [listening]);

  /* A spoken request that finished gets one line, in the same voice the rest of the app speaks with. It is not repeated
     for a turn the person watched finish on screen, so the flag records the thread it was said for. */
  useEffect(() => {
    if (!threadId || dismissed) return;
    if (spoke.current === threadId) return;
    spoke.current = threadId;
    void speaker.speak(spokenDoneLine("success", threadId.length), { messageId: `mrbot-done-${threadId}` });
  }, [threadId, dismissed]);

  return (
    <ListeningOverlay
      logo={<AnimatedBotLogo size={96} mood="speaking" teaching />}
      listening={listening}
      onStop={() => { stop(); setDismissed(true); }}
      onDone={() => setDismissed(true)}
    />
  );
}
