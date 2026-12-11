import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { indexLocalAudio, resolveMusic } from "./video-music.ts";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "mrbot-music-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe("local music matching", () => {
  it("finds a real shared audio file by mood words in its filename", async () => {
    const root = makeTempDir();
    const music = join(root, "music");
    mkdirSync(music);
    const trackPath = join(music, "old-school-funk.mp3");
    writeFileSync(trackPath, Buffer.from("audio"));

    const match = await resolveMusic("something old and funky", [root]);

    expect(match?.path).toBe(trackPath);
    expect(match?.track.source).toBe("local");
  });

  it("returns no match instead of substituting an unrelated track", async () => {
    const root = makeTempDir();
    writeFileSync(join(root, "quiet-piano.mp3"), Buffer.from("audio"));

    expect(await resolveMusic("viral afrobeats", [root])).toBeNull();
  });

  it("matches common mood language against shared track filenames", async () => {
    const root = makeTempDir();
    const trackPath = join(root, "trending-afrobeats.mp3");
    writeFileSync(trackPath, Buffer.from("audio"));

    expect((await resolveMusic("viral afrobeat", [root]))?.path).toBe(trackPath);
  });

  it("does not index files inside dependency folders", async () => {
    const root = makeTempDir();
    const dependencies = join(root, "node_modules");
    mkdirSync(dependencies);
    writeFileSync(join(dependencies, "viral-beat.mp3"), Buffer.from("audio"));

    expect(await indexLocalAudio([root])).toEqual([]);
  });
});
