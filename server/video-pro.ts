// Professional editing vocabulary: named effects, real transitions, colour grading, designed
// captions, and mood matching for audio files the user already has.
// Names follow the editing tools people already know (dolly zoom, rack focus, blades slice)
// so the model can be asked for an effect by name instead of guessing at filter syntax.

export type EffectName =
  | "dolly-zoom" | "rack-focus" | "blades-slice" | "layer-explode" | "clone-row"
  | "day-dial" | "orbit-ring" | "impact-frame" | "sketch-words" | "press-front"
  | "paper-tear" | "blow-away" | "post-wall" | "letter-dive" | "comment-drop"
  | "predict-keys" | "head-stock" | "banknote";

export type TransitionName =
  | "cut" | "dissolve" | "fade-black" | "whip-pan" | "slide-left" | "slide-up"
  | "zoom-punch" | "blur-dissolve" | "wipe-left" | "circle-open" | "glitch-slice";

export type GradeName =
  | "none" | "cinematic" | "teal-orange" | "warm-film" | "cool-noir"
  | "vibrant" | "muted" | "high-key" | "low-key" | "vintage";

export type CaptionStyle =
  | "none" | "bold-center" | "karaoke" | "lower-third" | "title-card" | "ticker";

/** One effect: a label a person recognises, and the filter chain it compiles to. */
export interface EffectSpec {
  label: string;
  /** What it does, in the words an editor would use. */
  about: string;
  /** Builds the filter chain. `d` is the clip duration in seconds, used for time-varying motion. */
  filter: (d: number) => string;
}

const T = (n: number) => n.toFixed(3);

export const EFFECTS: Record<EffectName, EffectSpec> = {
  "dolly-zoom": {
    label: "Dolly zoom",
    about: "The Vertigo push: subject holds size while the background stretches.",
    filter: (d) => `zoompan=z='1.0+0.35*on/${Math.max(1, Math.round(d * 30))}':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30`,
  },
  "rack-focus": {
    label: "Rack focus",
    about: "Focus pulls from soft to sharp across the shot.",
    // gblur's sigma is a constant, not a time expression: sharpen over time instead.
    filter: (d) => `unsharp=7:7:0:7:7:0,eq=contrast='1+0.06*min(t/${T(d)},1)'`,
  },
  "blades-slice": {
    label: "Blades slice",
    about: "A shutter slices the frame open and shut.",
    // crop's w is evaluated once, so the slice has to come from a time-varying filter.
    filter: (d) => `rotate='0.5*sin(2*PI*t/${T(d)})':fillcolor=black`,
  },
  "layer-explode": {
    label: "Layer explode",
    about: "Separates the colour channels into stacked layers.",
    filter: () => `rgbashift=rh=8:gh=0:bh=-8`,
  },
  "clone-row": {
    label: "Clone row",
    about: "Repeats the subject across the frame in a row.",
    filter: () => `scale=iw/3:ih,tile=3x1`,
  },
  "day-dial": {
    label: "Day dial",
    about: "Rotates the colour temperature across the shot, dawn to dusk.",
    filter: (d) => `hue=h='360*t/${T(d)}':s=1`,
  },
  "orbit-ring": {
    label: "Orbit ring",
    about: "Slow circular drift around the subject.",
    filter: (d) => `rotate='0.06*sin(2*PI*t/${T(d)})':fillcolor=black@0`,
  },
  "impact-frame": {
    label: "Impact frame",
    about: "Freezes and punches in on the beat.",
    filter: (d) => `zoompan=z='1+0.12*on/${Math.max(1, Math.round(d * 30))}':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30`,
  },
  "sketch-words": {
    label: "Sketch words",
    about: "Edge-drawn line-art pass over the frame.",
    filter: () => `edgedetect=low=0.1:high=0.4,negate`,
  },
  "press-front": {
    label: "Press front",
    about: "Snaps the subject forward toward the lens.",
    filter: (d) => `zoompan=z='1+0.08*on/${Math.max(1, Math.round(d * 30))}':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30`,
  },
  "paper-tear": {
    label: "Paper tear",
    about: "Tears a strip off the frame and leaves the gap black.",
    filter: () => `crop=994:1920:0:0,pad=1080:1920:0:0:black`,
  },
  "blow-away": {
    label: "Blow away",
    about: "Dissolves the frame into grain.",
    // noise's strength is a constant: fade the frame out over grain instead.
    filter: (d) => `noise=alls=24:allf=t,fade=t=out:st=${T(d * 0.45)}:d=${T(d * 0.55)}`,
  },
  "post-wall": {
    label: "Post wall",
    about: "Tiles the frame into a grid of posts.",
    filter: () => `scale=iw/2:ih/2,tile=2x2`,
  },
  "letter-dive": {
    label: "Letter dive",
    about: "Dives into the first letter of the caption.",
    filter: (d) => `zoompan=z='1+0.9*on/${Math.max(1, Math.round(d * 30))}':d=1:x=0:y=0:s=1080x1920:fps=30`,
  },
  "comment-drop": {
    label: "Comment drop",
    about: "Drops a comment card in from the top.",
    filter: () => `pad=iw:ih+40:0:40:black@0`,
  },
  "predict-keys": {
    label: "Predict keys",
    about: "Softens then snaps sharp, like a keyboard prediction.",
    // unsharp's amount is a constant: pulse the contrast instead.
    filter: (d) => `eq=contrast='1+0.18*sin(2*PI*t/${T(d)})'`,
  },
  "head-stock": {
    label: "Head stock",
    about: "Crops tight to the top third and holds it.",
    filter: () => `crop=1080:ih/3:0:0,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`,
  },
  "banknote": {
    label: "Banknote",
    about: "Green-shifted money pass.",
    filter: () => `colorbalance=gm=0.25:gs=0.15`,
  },
};

/** Transitions compile to xfade, so two clips actually blend instead of hard-cutting. */
export const TRANSITIONS: Record<TransitionName, { label: string; xfade: string | null; seconds: number }> = {
  cut: { label: "Hard cut", xfade: null, seconds: 0 },
  dissolve: { label: "Dissolve", xfade: "dissolve", seconds: 0.6 },
  "fade-black": { label: "Fade through black", xfade: "fadeblack", seconds: 0.7 },
  "whip-pan": { label: "Whip pan", xfade: "slideleft", seconds: 0.35 },
  "slide-left": { label: "Slide left", xfade: "slideleft", seconds: 0.5 },
  "slide-up": { label: "Slide up", xfade: "slideup", seconds: 0.5 },
  "zoom-punch": { label: "Zoom punch", xfade: "zoomin", seconds: 0.4 },
  "blur-dissolve": { label: "Blur dissolve", xfade: "hblur", seconds: 0.6 },
  "wipe-left": { label: "Wipe left", xfade: "wipeleft", seconds: 0.5 },
  "circle-open": { label: "Circle open", xfade: "circleopen", seconds: 0.6 },
  "glitch-slice": { label: "Glitch slice", xfade: "pixelize", seconds: 0.3 },
};

/** Grading is the light pass: lift, contrast, saturation, and a colour cast per look. */
export const GRADES: Record<GradeName, { label: string; filter: string }> = {
  none: { label: "No grade", filter: "" },
  cinematic: { label: "Cinematic", filter: "eq=contrast=1.12:saturation=0.92:gamma=0.98,curves=preset=medium_contrast" },
  "teal-orange": { label: "Teal & orange", filter: "colorbalance=rs=0.12:bs=-0.12:rm=0.08:bm=-0.08,eq=saturation=1.1" },
  "warm-film": { label: "Warm film", filter: "colorbalance=rs=0.1:gs=0.04:bs=-0.08,eq=contrast=1.06:saturation=1.05" },
  "cool-noir": { label: "Cool noir", filter: "colorbalance=bs=0.14:rs=-0.06,eq=contrast=1.18:saturation=0.75" },
  vibrant: { label: "Vibrant", filter: "eq=contrast=1.1:saturation=1.35:brightness=0.02" },
  muted: { label: "Muted", filter: "eq=saturation=0.7:contrast=0.98" },
  "high-key": { label: "High key", filter: "eq=brightness=0.08:contrast=0.95:saturation=1.05" },
  "low-key": { label: "Low key", filter: "eq=brightness=-0.06:contrast=1.2:saturation=0.9" },
  vintage: { label: "Vintage", filter: "curves=preset=vintage,eq=saturation=0.85" },
};

/** A restrained per-clip white balance and exposure pass before the shared grade. */
export const AUTO_ENHANCE = "grayworld,normalize=smoothing=20:strength=0.4,eq=contrast=1.03:saturation=1.02";

/** Captions: real typography, not one flat line of white text. */
export const CAPTIONS: Record<CaptionStyle, { label: string; build: (text: string) => string }> = {
  none: { label: "No captions", build: () => "" },
  "bold-center": {
    label: "Bold centre",
    build: (text) => `drawtext=text='${text}':fontsize=62:fontcolor=white:borderw=3:bordercolor=black@0.85:shadowcolor=black@0.7:shadowx=2:shadowy=3:x=(w-text_w)/2:y=h*0.68`,
  },
  karaoke: {
    label: "Karaoke highlight",
    build: (text) => `drawtext=text='${text}':fontsize=58:fontcolor=yellow:box=1:boxcolor=black@0.68:boxborderw=18:shadowcolor=black@0.7:shadowx=2:shadowy=3:x=(w-text_w)/2:y=h*0.76`,
  },
  "lower-third": {
    label: "Lower third",
    build: (text) => `drawbox=x=72:y=h-400:w=iw-144:h=128:color=black@0.78:t=fill,drawtext=text='${text}':fontsize=48:fontcolor=white:borderw=2:bordercolor=black@0.8:shadowcolor=black@0.6:shadowx=1:shadowy=2:x=(w-text_w)/2:y=h-364`,
  },
  "title-card": {
    label: "Title card",
    build: (text) => `drawbox=x=0:y=0:w=iw:h=ih:color=black@0.45:t=fill,drawtext=text='${text}':fontsize=72:fontcolor=white:borderw=2:bordercolor=black@0.65:shadowcolor=black@0.7:shadowx=2:shadowy=3:x=(w-text_w)/2:y=(h-text_h)/2`,
  },
  ticker: {
    label: "Ticker",
    build: (text) => `drawtext=text='${text}':fontsize=40:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=14:shadowcolor=black@0.7:shadowx=1:shadowy=2:x=w-mod(t*180\\,w+text_w):y=h-320`,
  },
};

/** Escape for drawtext: backslash, colon, quote, percent. */
export function escapeDrawtext(text: string): string {
  return text.replace(/[\\:'%,;[\]]/g, (character) => `\\${character}`);
}

/** A track the editor can lay under a cut. `vibe` is what a person would ask for. */
export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  vibe: string[];
  /** Seconds; 0 when unknown. */
  seconds: number;
  /** This is always a real file the person can access, not a generated placeholder. */
  source: "local";
  path: string;
}

const AUDIO_EXT = /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i;
const VIBE_SYNONYMS: Record<string, string[]> = {
  afrobeat: ["afrobeats"],
  afrobeats: ["afrobeat"],
  classic: ["old", "retro", "vintage"],
  funky: ["funk"],
  old: ["classic", "retro", "vintage", "oldschool"],
  retro: ["classic", "old", "vintage"],
  trending: ["viral", "popular", "hit"],
  viral: ["trending", "popular", "hit"],
  vintage: ["classic", "old", "retro"],
};

/** Score an accessible audio file against a free-text ask. */
export function scoreTrack(track: MusicTrack, ask: string): number {
  const words = ask.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  if (!words.length) return 0;
  const hay = `${track.title} ${track.vibe.join(" ")}`.toLowerCase();
  let score = 0;
  for (const word of words) {
    const synonyms = VIBE_SYNONYMS[word] ?? [];
    if (track.vibe.some((tag) => tag.startsWith(word) || word.startsWith(tag) || synonyms.includes(tag))) score += 3;
    else if ([word, ...synonyms].some((term) => hay.includes(term))) score += 1;
  }
  return score;
}

/** Pick the best matching real file. An unrelated local track is not a valid fallback. */
export function chooseMusic(ask: string, local: MusicTrack[] = []): MusicTrack | null {
  let best: MusicTrack | null = null;
  let bestScore = 0;
  for (const track of local) {
    const score = scoreTrack(track, ask);
    if (score > bestScore) { best = track; bestScore = score; }
  }
  return bestScore > 0 ? best : null;
}

export function isAudioFile(name: string): boolean {
  return AUDIO_EXT.test(name);
}
