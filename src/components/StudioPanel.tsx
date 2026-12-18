import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

import { useCaptionChrome } from "@/components/DesktopCapabilities";
import { cn } from "@/lib/cn";
import { closeStudio, useStudio } from "@/lib/studio-pane";
import { t } from "@/lib/i18n";
import { useStoreSelector } from "@/state/store-select";
import { PANEL_MIN_WIDTH, useComputerPanelResize } from "./computer-panel-resize";
import { VideoEditorPane } from "./VideoEditorPane";
import { WhiteboardPane } from "./WhiteboardPane";

/** The panel that takes the chat's right side, if any: the studio gives way rather than stacking on top of it. */
const sidePanelTaken = (state: { computerOpen: boolean; settingsOpen: boolean; inspectorOpen: boolean; activityOpen: boolean; activeView: string }) =>
  state.computerOpen || state.settingsOpen || state.inspectorOpen || state.activityOpen || state.activeView !== "chat";

/** The studio beside the conversation, where the Computer panel sits: the video editor, the whiteboard, or a page being
 * built, live, with the transcript and the message box still in reach. It gives way when another panel takes that side,
 * and closes when the chat changes. */
export function StudioPanel({ threadId }: { threadId: string | undefined }) {
  const studio = useStudio();
  const otherPanel = useStoreSelector(sidePanelTaken);
  const hadOtherPanel = useRef(otherPanel);
  useEffect(() => {
    if (otherPanel && !hadOtherPanel.current) closeStudio();
    hadOtherPanel.current = otherPanel;
  }, [otherPanel]);
  useEffect(() => closeStudio, [threadId]);
  if (!studio || otherPanel || studio.kind === "build") return null;
  return <StudioDock key={studio.kind} kind={studio.kind} />;
}

function StudioDock({ kind }: { kind: "video" | "whiteboard" }) {
  const { dragProps } = useCaptionChrome();
  const { panelWidth, maxWidth, separatorRef, separatorWidth, onSeparatorKeyDown, onResizeStart, onResizeMove, onResizeEnd } = useComputerPanelResize();
  const closeButton = useRef<HTMLButtonElement>(null);
  const [dragging, setDragging] = useState(false);
  useEffect(() => closeButton.current?.focus({ preventScroll: true }), []);
  return (
    <aside
      aria-label={t(kind === "video" ? "studio.videoEditor" : "studio.whiteboard")}
      data-studio-pane={kind}
      style={{ width: panelWidth }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.stopPropagation();
        closeStudio();
      }}
      className="animate-panel-in relative flex h-full shrink-0 flex-col border-s border-hairline/40 bg-panel motion-reduce:animate-none max-md:absolute max-md:inset-0 max-md:z-40 max-md:w-full!"
    >
      <div
        ref={separatorRef}
        role="separator"
        aria-orientation="vertical"
        aria-label={t("computer.resizeAria")}
        aria-valuemin={PANEL_MIN_WIDTH}
        aria-valuemax={maxWidth}
        aria-valuenow={separatorWidth ?? undefined}
        tabIndex={0}
        onKeyDown={onSeparatorKeyDown}
        onPointerDown={(event) => { setDragging(true); onResizeStart(event); }}
        onPointerMove={onResizeMove}
        onPointerUp={(event) => { setDragging(false); onResizeEnd(event); }}
        onPointerCancel={(event) => { setDragging(false); onResizeEnd(event); }}
        className="absolute inset-y-0 start-0 z-10 w-1.5 cursor-col-resize hover:bg-accent/40 focus-visible:bg-accent/60 max-md:hidden"
      />
      <header {...dragProps} className="ms-1.5 flex shrink-0 items-center gap-2 border-b border-hairline/40 py-2.5 ps-2.5 pe-3">
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{t(kind === "video" ? "studio.videoEditor" : "studio.whiteboard")}</h2>
        <button ref={closeButton} type="button" className="ui-icon-button shrink-0" aria-label={t("common.close")} title={t("common.close")} onClick={closeStudio}><X size={16} /></button>
      </header>
      {/* The editor's own stage swallows the pointer, so the resize drag would stop the moment it crossed the video. */}
      <div className={cn("flex min-h-0 flex-1 flex-col", dragging && "pointer-events-none")}>
        {kind === "video" ? <VideoEditorPane embedded onClose={closeStudio} /> : <WhiteboardPane embedded onClose={closeStudio} />}
      </div>
    </aside>
  );
}
