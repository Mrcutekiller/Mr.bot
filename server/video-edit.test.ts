import { describe, expect, it } from "vitest";

import { buildEditGraph, EFFECT_NAMES, GRADE_NAMES, TRANSITION_NAMES, type EditPlan } from "./video-edit.ts";
import { CAPTIONS, EFFECTS, GRADES, TRANSITIONS, chooseMusic, escapeDrawtext, scoreTrack } from "./video-pro.ts";

const clip = (path: string, extra: Record<string, unknown> = {}) => ({ path, ...extra });

describe("the editing vocabulary", () => {
  it("names every effect the way an editor does, and says what it does", () => {
    expect(EFFECT_NAMES.length).toBeGreaterThanOrEqual(18);
    for (const name of EFFECT_NAMES) {
      const spec = EFFECTS[name];
      expect(spec.label.length).toBeGreaterThan(2);
      expect(spec.about.length).toBeGreaterThan(10);
      expect(spec.filter(4).length).toBeGreaterThan(5);
    }
  });

  it("offers real transitions, not just a hard cut", () => {
    const blending = TRANSITION_NAMES.filter((name) => TRANSITIONS[name].xfade !== null);
    expect(blending.length).toBeGreaterThanOrEqual(10);
    expect(TRANSITIONS.cut.xfade).toBeNull();
    for (const name of blending) expect(TRANSITIONS[name].seconds).toBeGreaterThan(0);
  });

  it("grades the light rather than only adding text", () => {
    expect(GRADE_NAMES).toContain("teal-orange");
    expect(GRADE_NAMES).toContain("cinematic");
    for (const name of GRADE_NAMES) {
      if (name === "none") continue;
      expect(GRADES[name].filter).toMatch(/eq=|colorbalance|curves/);
    }
  });

  it("typesets captions instead of one flat white line", () => {
    const styles = Object.entries(CAPTIONS).filter(([name]) => name !== "none");
    expect(styles.length).toBeGreaterThanOrEqual(5);
    for (const [, style] of styles) expect(style.build("hi")).toContain("drawtext");
    expect(CAPTIONS["lower-third"].build("hi")).toContain("drawbox");
    expect(CAPTIONS["title-card"].build("hi")).toContain("drawbox");
  });
});

describe("compiling a cut", () => {
  const plan: EditPlan = {
    outDir: "/tmp/out",
    aspect: "9:16",
    grade: "teal-orange",
    autoEnhance: true,
    caption: { text: "hello: world's 50%", style: "lower-third" },
    fadeOutSeconds: 0.6,
    clips: [
      clip("/a.mp4", { startSeconds: 2, durationSeconds: 4, effects: ["impact-frame", "rack-focus"] }),
      clip("/b.mp4", { transition: "whip-pan" }),
      clip("/c.mp4", { transition: "blur-dissolve" }),
    ],
  };

  it("normalises, effects, transitions, grades, captions and fades in one graph", () => {
    const { graph, steps } = buildEditGraph(plan, [4, 4, 4]);
    expect(graph).toContain("scale=1080:1920");
    expect(graph).toContain("trim=start=2:duration=4");
    expect(graph).toContain("xfade=transition=slideleft");
    expect(graph).toContain("xfade=transition=hblur");
    expect(graph).toContain("normalize=");
    expect(graph).toContain("colorbalance=");
    expect(graph).toContain("drawtext=");
    expect(graph).toContain("fade=t=out");
    expect(steps.join(" ")).toContain("Whip pan");
    expect(steps.join(" ")).toContain("Teal & orange grade");
  });

  it("can design independent captions for each scene before transitions", () => {
    const { graph, steps } = buildEditGraph({
      outDir: "/tmp/out",
      clips: [
        clip("/a.mp4", { caption: { text: "A useful hook", style: "bold-center" } }),
        clip("/b.mp4", { transition: "dissolve", caption: { text: "Try the product", style: "lower-third" } }),
      ],
    }, [4, 4]);

    expect(graph).toContain("[0:v]setpts=PTS-STARTPTS");
    expect(graph).toContain("A useful hook");
    expect(graph).toContain("Try the product");
    expect(graph.indexOf("[v0]")).toBeLessThan(graph.indexOf("xfade="));
    expect(steps.join(" ")).toContain("Bold centre caption on clip 1");
    expect(steps.join(" ")).toContain("Lower third caption on clip 2");
  });

  it("places each transition at the running length of the cut so far", () => {
    const { graph } = buildEditGraph(plan, [4, 4, 4]);
    // First transition starts at 4 - 0.35; the second at (3.65 + 4) - 0.6.
    expect(graph).toContain("offset=3.650");
    expect(graph).toContain("offset=7.050");
  });

  it("hard-cuts with concat when no transition is asked for", () => {
    const { graph } = buildEditGraph({ outDir: "/tmp", clips: [clip("/a.mp4"), clip("/b.mp4")] }, [3, 3]);
    expect(graph).toContain("concat=n=2:v=1:a=0");
    expect(graph).not.toContain("xfade");
  });

  it("ducks music under the original audio, or replaces it", () => {
    const ducked = buildEditGraph({ ...plan, musicPath: "/m.mp3", musicVolume: 0.3 }, [4, 4, 4]);
    expect(ducked.graph).toContain("amix=inputs=2");
    expect(ducked.graph).toContain("sidechaincompress");
    expect(ducked.graph).toContain("volume=0.3,");

    const replaced = buildEditGraph({ ...plan, musicPath: "/m.mp3", replaceAudio: true }, [4, 4, 4]);
    expect(replaced.graph).not.toContain("amix");
    expect(replaced.steps.join(" ")).toContain("Music only");
  });

  it("escapes caption text so a colon or quote cannot break the graph", () => {
    expect(escapeDrawtext("a:b'c%d\\e")).toBe("a\\:b\\'c\\%d\\\\e");
    expect(escapeDrawtext("one, two; [three]")).toBe("one\\, two\\; \\[three\\]");
    const { graph } = buildEditGraph(plan, [4, 4, 4]);
    expect(graph).toContain("hello\\: world\\'s 50\\%");
  });

  it("uses the same overlap for video and source audio and pads silent clips", () => {
    const result = buildEditGraph({
      outDir: "/tmp/out",
      clips: [clip("/a.mp4"), clip("/b.mp4", { transition: "dissolve" })],
    }, [4, 3], [false, true]);

    expect(result.graph).toContain("xfade=transition=dissolve:duration=0.600");
    expect(result.graph).toContain("[2:a]atrim");
    expect(result.graph).toContain("acrossfade=d=0.600");
    expect(result.args).toContain("anullsrc=r=44100:cl=stereo");
    expect(result.args).toContain("-map");
  });

  it("shortens a transition to fit short clips instead of rendering an invalid xfade", () => {
    const { graph } = buildEditGraph({
      outDir: "/tmp/out",
      clips: [clip("/a.mp4"), clip("/b.mp4", { transition: "dissolve" })],
    }, [0.2, 0.15]);

    expect(graph).toContain("xfade=transition=dissolve:duration=0.150:offset=0.050");
  });
});

describe("finding music", () => {
  const tracks = [
    { id: "local-funk", title: "Old School Funk", artist: "On this PC", vibe: ["old", "school", "funk"], seconds: 0, source: "local" as const, path: "/music/old-school-funk.mp3" },
    { id: "local-cinema", title: "Cinematic Score", artist: "On this PC", vibe: ["cinematic", "score"], seconds: 0, source: "local" as const, path: "/music/cinematic-score.wav" },
    { id: "local-lofi", title: "Lofi Chill", artist: "On this PC", vibe: ["lofi", "chill"], seconds: 0, source: "local" as const, path: "/music/lofi-chill.mp3" },
  ];

  it("matches a described vibe to a track", () => {
    expect(chooseMusic("something old and funky", tracks)?.id).toBe("local-funk");
    expect(chooseMusic("tense cinematic", tracks)?.id).toBe("local-cinema");
    expect(chooseMusic("lofi chill", tracks)?.id).toBe("local-lofi");
  });

  it("does not choose an unrelated file when no mood matches", () => {
    expect(chooseMusic("afrobeat", tracks)).toBeNull();
  });

  it("scores a track higher when the ask matches its vibe", () => {
    const funk = tracks[0]!;
    const lofi = tracks[2]!;
    expect(scoreTrack(funk, "old funk")).toBeGreaterThan(scoreTrack(lofi, "old funk"));
  });
});
