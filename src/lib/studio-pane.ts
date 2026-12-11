import { useSyncExternalStore } from "react";

/** What the chat's studio pane is showing beside the conversation. Renderer-only: nothing about it is stored or sent
 * anywhere. */
export type StudioKind = "video" | "whiteboard" | "build";

export interface Studio {
  kind: StudioKind;
  /** The page or file the studio was opened for, so reopening the same one does not restart it. */
  subject?: string;
}

let current: Studio | null = null;
const listeners = new Set<() => void>();

function set(next: Studio | null): void {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

export const openStudio = (studio: Studio): void => set({ ...studio });
export const closeStudio = (): void => set(null);

export function useStudio(): Studio | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => current, () => null);
}

/** What the pane is showing right now, for code outside a render that needs the answer without subscribing. */
export function currentStudio(): Studio | null {
  return current;
}
