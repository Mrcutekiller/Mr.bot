import { useEffect } from "react";
import { X } from "lucide-react";

import { activeLocale, t } from "@/lib/i18n";

import { StudyTutorDemo } from "./StudyTutorDemo";

/** The chat's whiteboard: the interactive study tutor beside the conversation, so an explanation is drawn where the
 * person asked for it and the transcript stays beside it to ask for another one. `embedded` fills the studio pane
 * beside the chat; without it the whiteboard covers the chat column, as before. */
export function WhiteboardPane({ onClose, embedded = false }: { onClose(): void; embedded?: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"))) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="region"
      aria-label={t("studio.whiteboard")}
      data-whiteboard=""
      className={embedded
        ? "flex min-h-0 flex-1 flex-col bg-panel"
        : "absolute inset-x-0 top-0 z-[1] bottom-[var(--page-pane-bottom,0px)] flex animate-panel-in flex-col bg-panel pt-[var(--glass-top,0px)]"}
    >
      {!embedded && (
        <div className="flex shrink-0 items-center gap-2 border-b border-hairline/40 px-4 py-2.5">
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{t("studio.whiteboard")}</h2>
          <button type="button" className="ui-icon-button shrink-0" aria-label={t("common.close")} title={t("common.close")} onClick={onClose}>
            <X size={16} />
          </button>
        </div>
      )}
      <div className="mrbot-landing min-h-0 flex-1 overflow-y-auto px-4 pb-8 [&>section]:mt-6">
        <StudyTutorDemo lang={activeLocale().startsWith("am") ? "am" : "en"} />
      </div>
    </div>
  );
}
