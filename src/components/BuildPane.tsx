import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, GraduationCap, RotateCw, X } from "lucide-react";

import { useCaptionChrome } from "@/components/DesktopCapabilities";
import { buildDocument, BUILD_STEPS } from "@/lib/build-page";
import { cn } from "@/lib/cn";
import { closeStudio, useStudio } from "@/lib/studio-pane";
import { t } from "@/lib/i18n";
import { useStoreSelector } from "@/state/store-select";
import { PANEL_MIN_WIDTH, useComputerPanelResize } from "./computer-panel-resize";

/** The panel that takes the chat's right side, if any: the build pane gives way rather than stacking on top of it. */
const sidePanelTaken = (state: { computerOpen: boolean; settingsOpen: boolean; inspectorOpen: boolean; activityOpen: boolean; activeView: string }) =>
  state.computerOpen || state.settingsOpen || state.inspectorOpen || state.activityOpen || state.activeView !== "chat";

/** The page being built, live, beside the chat, with the step it is on explained underneath in plain words. The person
 * watches the page appear and reads why, instead of reading code. */
export function BuildPane({ threadId }: { threadId: string | undefined }) {
  const studio = useStudio();
  const otherPanel = useStoreSelector(sidePanelTaken);
  const hadOtherPanel = useRef(otherPanel);
  useEffect(() => {
    if (otherPanel && !hadOtherPanel.current) closeStudio();
    hadOtherPanel.current = otherPanel;
  }, [otherPanel]);
  useEffect(() => closeStudio, [threadId]);
  if (!studio || studio.kind !== "build" || otherPanel) return null;
  return <BuildDock key={studio.subject ?? "build"} title={studio.subject ?? "Your page"} />;
}

function BuildDock({ title }: { title: string }) {
  const { dragProps } = useCaptionChrome();
  const { panelWidth, maxWidth, separatorRef, separatorWidth, onSeparatorKeyDown, onResizeStart, onResizeMove, onResizeEnd } = useComputerPanelResize();
  const closeButton = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(true);
  const [dragging, setDragging] = useState(false);
  useEffect(() => closeButton.current?.focus({ preventScroll: true }), []);

  // The page builds itself, one step at a time, so the person watches it happen rather than finding it finished.
  useEffect(() => {
    if (step >= BUILD_STEPS.length) return;
    const timer = setTimeout(() => setStep((at) => Math.min(BUILD_STEPS.length, at + 1)), step === 0 ? 400 : 1100);
    return () => clearTimeout(timer);
  }, [step]);

  const source = useMemo(() => buildDocument(step, title), [step, title]);
  const current = BUILD_STEPS[Math.min(step, BUILD_STEPS.length - 1)]!;
  const done = step >= BUILD_STEPS.length;

  return (
    <aside
      aria-label={t("studio.build")}
      data-build-pane=""
      data-build-step={step}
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
        <div className="min-w-0 flex-1">
          <h2 dir="auto" className="truncate text-[15px] font-semibold text-ink">{title}</h2>
          <p className="truncate text-[12px] text-ink-secondary">{t(done ? "studio.build.done" : "studio.build.building")}</p>
        </div>
        <button type="button" className="ui-icon-button shrink-0" aria-label={t("studio.build.restart")} title={t("studio.build.restart")} onClick={() => setStep(0)}><RotateCw size={16} /></button>
        <button ref={closeButton} type="button" className="ui-icon-button shrink-0" aria-label={t("common.close")} title={t("common.close")} onClick={closeStudio}><X size={16} /></button>
      </header>
      {/* The frame swallows the pointer, so the resize drag would stop the moment it crossed the page. */}
      <div className={cn("flex min-h-0 flex-1 flex-col", dragging && "pointer-events-none")}>
        <iframe
          key={step}
          data-build-frame=""
          srcDoc={source}
          title={title}
          sandbox=""
          referrerPolicy="no-referrer"
          className="min-h-0 w-full flex-1 border-0 bg-white"
        />
      </div>
      <div className="shrink-0 border-t border-hairline/40">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2 text-start">
          <GraduationCap size={15} className="shrink-0 text-ink-secondary" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{current.title}</span>
          {open ? <ChevronDown size={15} className="shrink-0 text-ink-secondary" /> : <ChevronUp size={15} className="shrink-0 text-ink-secondary" />}
        </button>
        {open && (
          <div className="px-3 pb-3">
            <p className="text-[13px] leading-[19px] text-ink-secondary">{current.body}</p>
            <ol className="mt-2 flex flex-wrap gap-1" aria-label={t("studio.build.steps")}>
              {BUILD_STEPS.map((item, index) => (
                <li key={item.title} aria-current={index === Math.min(step, BUILD_STEPS.length - 1) ? "step" : undefined}>
                  <span className={cn("ui-chip text-[11px]", index < step ? "text-ink-secondary" : "opacity-50")}>{index + 1}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </aside>
  );
}
