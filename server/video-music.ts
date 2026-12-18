// Match a requested mood against real audio files in folders the user has shared.

import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { chooseMusic, isAudioFile, type MusicTrack } from "./video-pro.ts";

const IGNORED_FOLDERS = new Set([
  ".git",
  ".cache",
  ".vscode",
  "AppData",
  "node_modules",
  "Windows",
]);

/** Index local audio without leaving the folders explicitly shared with the app. */
export async function indexLocalAudio(roots: string[], limit = 200): Promise<MusicTrack[]> {
  const found: MusicTrack[] = [];
  const seen = new Set<string>();

  const visit = async (dir: string, depth: number): Promise<void> => {
    if (found.length >= limit || depth > 2) return;

    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR") return;
      throw error;
    }

    for (const entry of entries) {
      if (found.length >= limit) return;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_FOLDERS.has(entry.name)) await visit(full, depth + 1);
      } else if (entry.isFile() && isAudioFile(entry.name) && !seen.has(full)) {
        seen.add(full);
        const base = entry.name.replace(/\.[^.]+$/, "");
        found.push({
          id: `local:${full}`,
          title: base,
          artist: "On this PC",
          vibe: base.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),
          seconds: 0,
          source: "local",
          path: full,
        });
      }
    }
  };

  for (const root of roots) await visit(root, 0);
  return found;
}

/** Resolve a mood only when a matching, usable audio file exists. */
export async function resolveMusic(
  vibe: string,
  localRoots: string[],
): Promise<{ track: MusicTrack; path: string } | null> {
  const track = chooseMusic(vibe, await indexLocalAudio(localRoots));
  return track ? { track, path: track.path } : null;
}
