import { createReadStream, readdirSync, statSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, extname, join, resolve } from "node:path";

export interface DownloadEntry {
  available: boolean;
  filename: string | null;
  url: string | null;
  sizeBytes: number | null;
}

export interface DownloadsStatus {
  android: DownloadEntry;
  windows: DownloadEntry;
}

const ALLOWED_EXTENSIONS = new Set([".apk", ".exe", ".msi", ".zip"]);

function candidateDirs(rootDir: string): string[] {
  const staticDir = process.env.OMB_STATIC_DIR;
  return [
    resolve(rootDir, "public", "downloads"),
    ...(staticDir ? [resolve(staticDir, "downloads")] : []),
    resolve(rootDir, "dist", "downloads"),
    resolve(rootDir, "release"),
  ];
}

function findFirstByExt(dirs: readonly string[], extensions: readonly string[]): { filePath: string; filename: string; sizeBytes: number } | null {
  for (const dir of dirs) {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const ext = extname(entry).toLowerCase();
      if (!extensions.includes(ext)) continue;
      const full = join(dir, entry);
      try {
        const info = statSync(full);
        if (info.isFile() && info.size > 0) {
          return { filePath: full, filename: entry, sizeBytes: info.size };
        }
      } catch {
        continue;
      }
    }
  }
  return null;
}

export function getDownloadsStatus(rootDir = process.cwd()): DownloadsStatus {
  const dirs = candidateDirs(rootDir);
  const apk = findFirstByExt(dirs, [".apk"]);
  const win = findFirstByExt(dirs, [".exe", ".msi"]);
  return {
    android: apk
      ? { available: true, filename: apk.filename, url: `/downloads/${encodeURIComponent(apk.filename)}`, sizeBytes: apk.sizeBytes }
      : { available: false, filename: null, url: null, sizeBytes: null },
    windows: win
      ? { available: true, filename: win.filename, url: `/downloads/${encodeURIComponent(win.filename)}`, sizeBytes: win.sizeBytes }
      : { available: false, filename: null, url: null, sizeBytes: null },
  };
}

export function serveDownloadFile(res: ServerResponse, rawPath: string, rootDir = process.cwd()): boolean {
  const requested = decodeURIComponent(rawPath.replace(/^\/downloads\//, ""));
  const safeName = basename(requested);
  if (!safeName || safeName !== requested || !ALLOWED_EXTENSIONS.has(extname(safeName).toLowerCase())) {
    return false;
  }
  for (const dir of candidateDirs(rootDir)) {
    const full = join(dir, safeName);
    try {
      const info = statSync(full);
      if (!info.isFile()) continue;
      const ext = extname(safeName).toLowerCase();
      const contentType = ext === ".apk" ? "application/vnd.android.package-archive" : "application/octet-stream";
      res.writeHead(200, {
        "content-type": contentType,
        "content-length": String(info.size),
        "content-disposition": `attachment; filename="${safeName.replaceAll('"', "")}"`,
        "cache-control": "no-cache",
      });
      createReadStream(full).pipe(res);
      return true;
    } catch {
      continue;
    }
  }
  return false;
}
