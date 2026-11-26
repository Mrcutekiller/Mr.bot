import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getDownloadsStatus, serveDownloadFile } from "./downloads.ts";
import { FeedbackStore } from "./feedback.ts";
import { REPLY_HABITS_PROMPT } from "./reply-habits.ts";

describe("downloads & language policy", () => {
  const dirs: string[] = [];

  afterEach(() => {
    vi.unstubAllEnvs();
    while (dirs.length) {
      rmSync(dirs.pop()!, { recursive: true, force: true });
    }
  });

  function fixture(name: string, ...segments: string[]) {
    const root = mkdtempSync(join(tmpdir(), name));
    dirs.push(root);
    const downloads = join(root, ...segments);
    mkdirSync(downloads, { recursive: true });
    writeFileSync(join(downloads, "Mr.bot.apk"), "apk-bytes");
    writeFileSync(join(downloads, "Mr.bot-Setup.exe"), "exe-bytes");
    return root;
  }

  async function download(root: string, urlPath: string) {
    const server = createServer((req, res) => {
      if (!serveDownloadFile(res, req.url ?? "/", root)) res.writeHead(404).end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    try {
      const { port } = server.address() as AddressInfo;
      const response = await fetch(`http://127.0.0.1:${port}${urlPath}`);
      return {
        status: response.status,
        contentType: response.headers.get("content-type"),
        contentDisposition: response.headers.get("content-disposition"),
        body: Buffer.from(await response.arrayBuffer()),
      };
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  const neverResponds = () =>
    ({ writeHead() { throw new Error("wrote a response for a refused path"); } }) as unknown as ServerResponse;

  it("detects APK and Windows installer files in public/downloads", () => {
    const root = fixture("mrbot-dl-", "public", "downloads");

    const status = getDownloadsStatus(root);
    expect(status.android.available).toBe(true);
    expect(status.android.filename).toBe("Mr.bot.apk");
    expect(status.android.url).toBe("/downloads/Mr.bot.apk");
    expect(status.windows.available).toBe(true);
    expect(status.windows.filename).toBe("Mr.bot-Setup.exe");
    expect(status.windows.url).toBe("/downloads/Mr.bot-Setup.exe");
  });

  it("detects installer files in the built static bundle", () => {
    vi.stubEnv("OMB_STATIC_DIR", undefined);
    const root = fixture("mrbot-dl-dist-", "dist", "downloads");

    const status = getDownloadsStatus(root);
    expect(status.android.filename).toBe("Mr.bot.apk");
    expect(status.windows.filename).toBe("Mr.bot-Setup.exe");
  });

  it("detects installer files under OMB_STATIC_DIR, where the desktop bundle and the container both serve from", () => {
    const root = fixture("mrbot-dl-static-", "downloads");
    vi.stubEnv("OMB_STATIC_DIR", root);

    const status = getDownloadsStatus(join(root, "somewhere-else"));
    expect(status.android.filename).toBe("Mr.bot.apk");
    expect(status.windows.filename).toBe("Mr.bot-Setup.exe");
  });

  it("serves an installer over HTTP with its download headers", async () => {
    const root = fixture("mrbot-dl-serve-", "public", "downloads");

    const apk = await download(root, "/downloads/Mr.bot.apk");
    expect(apk.status).toBe(200);
    expect(apk.contentType).toBe("application/vnd.android.package-archive");
    expect(apk.contentDisposition).toBe('attachment; filename="Mr.bot.apk"');
    expect(apk.body.toString()).toBe("apk-bytes");

    const exe = await download(root, "/downloads/Mr.bot-Setup.exe");
    expect(exe.status).toBe(200);
    expect(exe.contentType).toBe("application/octet-stream");
    expect(exe.body.toString()).toBe("exe-bytes");
  });

  it("refuses paths outside the download directory and non-installer files", async () => {
    const root = fixture("mrbot-dl-guard-", "public", "downloads");

    expect(serveDownloadFile(neverResponds(), "/downloads/../package.json", root)).toBe(false);
    expect(serveDownloadFile(neverResponds(), "/downloads/%2e%2e%2fpackage.json", root)).toBe(false);
    expect(serveDownloadFile(neverResponds(), "/downloads/README.md", root)).toBe(false);
    expect(serveDownloadFile(neverResponds(), "/downloads/", root)).toBe(false);

    const missing = await download(root, "/downloads/README.md");
    expect(missing.status).toBe(404);
  });

  it("enforces English and Amharic-only reply language rule", () => {
    expect(REPLY_HABITS_PROMPT).toContain("English or Amharic");
    expect(REPLY_HABITS_PROMPT).toContain("Never reply in any other language");
  });

  it("stores and lists user feedback", () => {
    const root = mkdtempSync(join(tmpdir(), "mrbot-fb-"));
    dirs.push(root);
    const store = new FeedbackStore(root);
    const added = store.add({ name: "Abebe", rating: 5, message: "Works great in Ethiopia!" });
    expect(added.ok).toBe(true);
    expect(store.list()).toHaveLength(1);
    expect(store.list()[0]?.name).toBe("Abebe");
  });
});
