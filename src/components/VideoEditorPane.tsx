import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Scissors, Trash2, Upload, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** One kept span of the source video, in source seconds. The clips in order are the edit: playback jumps the gaps a
 * removal or a trim leaves, so the preview shows every cut as it is made. */
interface Clip {
  id: string;
  start: number;
  end: number;
}

/** The smallest edit the preview can tell apart. */
const EDGE = 0.15;

function clipIndexIn(clips: readonly Clip[], time: number): number {
  return clips.findIndex((clip) => time >= clip.start && time < clip.end);
}

function edlTimeIn(clips: readonly Clip[], time: number): number {
  let passed = 0;
  for (const clip of clips) {
    if (time < clip.end) return passed + Math.max(0, time - clip.start);
    passed += clip.end - clip.start;
  }
  return passed;
}

function sourceTimeIn(clips: readonly Clip[], time: number): number {
  let passed = 0;
  for (const clip of clips) {
    const length = clip.end - clip.start;
    if (time <= passed + length) return clip.start + Math.max(0, time - passed);
    passed += length;
  }
  return clips[clips.length - 1]?.end ?? 0;
}

function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** The clip after the one the playhead was last in, in edit order — not source order, which stops matching once
 * clips have moved. */
function nextInEdit(clips: readonly Clip[], from: number): Clip | null {
  return from >= 0 && from + 1 < clips.length ? clips[from + 1]! : null;
}

/** The chat's video editor: a video cut live. Split at the playhead, set a clip's start or end, remove a clip or
 * reorder them — the preview follows every edit, and the transcript stays beside it to ask for the cut another way.
 * `embedded` fills the studio pane beside the chat; without it the editor covers the chat column, as before. */
export function VideoEditorPane({ onClose, embedded = false }: { onClose(): void; embedded?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sequence = useRef(0);
  const inClip = useRef(-1);
  const [source, setSource] = useState<{ url: string; name: string } | null>(null);
  const [error, setError] = useState(false);
  const [duration, setDuration] = useState(0);
  const [clips, setClips] = useState<Clip[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [edlTime, setEdlTime] = useState(0);

  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);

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

  const total = clips.reduce((sum, clip) => sum + clip.end - clip.start, 0);
  const playhead = sourceTimeIn(clips, edlTime);
  const atPlayhead = clipIndexIn(clips, playhead);
  const activeIndex = atPlayhead >= 0 ? atPlayhead : clips.findIndex((clip) => clip.id === selectedId);
  const active = activeIndex >= 0 ? clips[activeIndex] : null;
  const onClip = atPlayhead >= 0;
  const canSplit = onClip && playhead > clips[atPlayhead]!.start + EDGE && playhead < clips[atPlayhead]!.end - EDGE;
  const canTrimStart = onClip && playhead > clips[atPlayhead]!.start && playhead < clips[atPlayhead]!.end - EDGE;
  const canTrimEnd = onClip && playhead < clips[atPlayhead]!.end && playhead > clips[atPlayhead]!.start + EDGE;

  const commit = (next: Clip[], selectId?: string) => {
    setClips(next);
    if (selectId !== undefined) setSelectedId(selectId);
    const video = videoRef.current;
    if (!video || next.length === 0) {
      inClip.current = -1;
      return;
    }
    let time = video.currentTime;
    if (clipIndexIn(next, time) === -1) {
      time = (next.find((clip) => clip.end > time) ?? next[0]!).start;
      video.currentTime = time;
    }
    inClip.current = clipIndexIn(next, time);
    setEdlTime(edlTimeIn(next, time));
  };

  const choose = (file: File | null | undefined) => {
    if (!file) return;
    if (source) URL.revokeObjectURL(source.url);
    setSource({ url: URL.createObjectURL(file), name: file.name });
    setError(false);
    setDuration(0);
    setClips([]);
    setSelectedId(null);
    setPlaying(false);
    setEdlTime(0);
  };

  const loaded = () => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
      setError(true);
      return;
    }
    const first: Clip = { id: `clip-${++sequence.current}`, start: 0, end: video.duration };
    setDuration(video.duration);
    commit([first], first.id);
  };

  /** The preview plays the edit rather than the source: every frame the playhead is kept inside a clip, and at a cut
   * it jumps to the next clip in edit order, so removed footage never shows between edits. */
  const step = useCallback(() => {
    const video = videoRef.current;
    if (!video || clips.length === 0) return;
    const index = clipIndexIn(clips, video.currentTime);
    if (index >= 0) {
      inClip.current = index;
      setEdlTime(edlTimeIn(clips, video.currentTime));
      return;
    }
    const next = nextInEdit(clips, inClip.current);
    if (next) {
      inClip.current = clips.indexOf(next);
      video.currentTime = next.start;
      setEdlTime(edlTimeIn(clips, next.start));
      return;
    }
    video.pause();
    video.currentTime = clips[0]!.start;
    inClip.current = 0;
    setEdlTime(edlTimeIn(clips, clips[0]!.start));
    setPlaying(false);
  }, [clips]);

  useEffect(() => {
    if (!playing) return;
    let live = true;
    let frame = 0;
    const nextFrame = () => {
      if (!live) return;
      step();
      frame = requestAnimationFrame(nextFrame);
    };
    frame = requestAnimationFrame(nextFrame);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [playing, step]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video || clips.length === 0) return;
    if (video.paused) void video.play().catch(() => undefined);
    else video.pause();
  };

  const scrub = (clip: Clip, clientX: number, bounds: DOMRect) => {
    const video = videoRef.current;
    if (!video) return;
    const ratio = Math.min(1, Math.max(0, (clientX - bounds.left) / bounds.width));
    const time = clip.start + ratio * (clip.end - clip.start);
    video.currentTime = time;
    setSelectedId(clip.id);
    inClip.current = clips.indexOf(clip);
    setEdlTime(edlTimeIn(clips, time));
  };

  const split = () => {
    if (!canSplit || !active) return;
    const second: Clip = { id: `clip-${++sequence.current}`, start: playhead, end: active.end };
    const next = clips.flatMap((clip) => clip.id === active.id
      ? [{ ...clip, end: playhead }, second]
      : [clip]);
    commit(next, second.id);
  };

  const trim = (edge: "start" | "end") => {
    if (!active || (edge === "start" ? !canTrimStart : !canTrimEnd)) return;
    commit(clips.map((clip) => clip.id === active.id
      ? edge === "start" ? { ...clip, start: playhead } : { ...clip, end: playhead }
      : clip), active.id);
  };

  const remove = () => {
    if (!active || clips.length <= 1) return;
    const next = clips.filter((clip) => clip.id !== active.id);
    commit(next, next[0]!.id);
  };

  const move = (direction: -1 | 1) => {
    if (activeIndex < 0) return;
    const target = activeIndex + direction;
    if (target < 0 || target >= clips.length) return;
    const next = [...clips];
    const [moved] = next.splice(activeIndex, 1);
    next.splice(target, 0, moved!);
    commit(next, active!.id);
  };

  const reset = () => {
    if (duration <= 0) return;
    const first: Clip = { id: `clip-${++sequence.current}`, start: 0, end: duration };
    commit([first], first.id);
  };

  const stage = (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-hairline/40 bg-inset">
      {source && !error ? (
        <video
          ref={videoRef}
          src={source.url}
          playsInline
          preload="metadata"
          aria-label={source.name}
          onLoadedMetadata={loaded}
          onError={() => setError(true)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={step}
          className="max-h-full max-w-full"
        />
      ) : (
        <div className="flex flex-col items-center gap-3 p-6 text-center">
          <p className="text-[13px] leading-[18px] text-ink-secondary">{error ? t("videoEditor.unreadable") : t("videoEditor.empty")}</p>
          <button type="button" className="ui-button ui-button-sm ui-button-primary" onClick={() => fileRef.current?.click()}>
            <Upload size={14} aria-hidden="true" />
            {t("videoEditor.choose")}
          </button>
        </div>
      )}
    </div>
  );

  const timeline = (
    <div role="group" aria-label={t("videoEditor.timelineAria")} className="relative flex h-9 min-w-0 flex-1 gap-px overflow-hidden rounded-lg border border-hairline/40 bg-inset">
      {clips.map((clip, index) => (
        <button
          key={clip.id}
          type="button"
          aria-pressed={clip.id === selectedId}
          aria-label={t("videoEditor.clip", { index: index + 1 })}
          title={t("videoEditor.clip", { index: index + 1 })}
          style={{ flexGrow: clip.end - clip.start, flexBasis: 0 }}
          onPointerDown={(event) => scrub(clip, event.clientX, event.currentTarget.getBoundingClientRect())}
          className={cn(
            "min-w-2 truncate px-1 text-[12px] leading-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
            clip.id === selectedId ? "bg-control text-ink" : "text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink",
          )}
        >
          {index + 1}
        </button>
      ))}
      {total > 0 && (
        <span
          aria-hidden="true"
          style={{ insetInlineStart: `${Math.min(100, (edlTime / total) * 100)}%` }}
          className="pointer-events-none absolute inset-y-0 w-px bg-accent"
        />
      )}
    </div>
  );

  const toolbar = (
    <div className="flex shrink-0 flex-wrap items-center gap-1">
      <button type="button" className="ui-icon-button" disabled={clips.length === 0} aria-label={t(playing ? "videoEditor.pause" : "videoEditor.play")} title={t(playing ? "videoEditor.pause" : "videoEditor.play")} onClick={togglePlay}>
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-hairline/40" />
      <button type="button" className="ui-button ui-button-sm" disabled={!canSplit} onClick={split}>
        <Scissors size={14} aria-hidden="true" />
        {t("videoEditor.split")}
      </button>
      <button type="button" className="ui-button ui-button-sm" disabled={!canTrimStart} onClick={() => trim("start")}>
        {t("videoEditor.trimStart")}
      </button>
      <button type="button" className="ui-button ui-button-sm" disabled={!canTrimEnd} onClick={() => trim("end")}>
        {t("videoEditor.trimEnd")}
      </button>
      <button type="button" className="ui-button ui-button-sm" disabled={!active || clips.length <= 1} onClick={remove}>
        <Trash2 size={14} aria-hidden="true" />
        {t("videoEditor.remove")}
      </button>
      <button type="button" className="ui-icon-button" disabled={activeIndex <= 0} aria-label={t("videoEditor.moveEarlier")} title={t("videoEditor.moveEarlier")} onClick={() => move(-1)}>
        <ChevronLeft size={16} />
      </button>
      <button type="button" className="ui-icon-button" disabled={activeIndex < 0 || activeIndex >= clips.length - 1} aria-label={t("videoEditor.moveLater")} title={t("videoEditor.moveLater")} onClick={() => move(1)}>
        <ChevronRight size={16} />
      </button>
      <button type="button" className="ui-button ui-button-sm ms-auto" disabled={clips.length === 0} onClick={reset}>
        <RotateCcw size={14} aria-hidden="true" />
        {t("videoEditor.reset")}
      </button>
    </div>
  );

  return (
    <div
      role="region"
      aria-label={t("studio.videoEditor")}
      data-video-editor=""
      className={embedded
        ? "flex min-h-0 flex-1 flex-col bg-panel"
        : "absolute inset-x-0 top-0 z-[1] bottom-[var(--page-pane-bottom,0px)] flex animate-panel-in flex-col bg-panel pt-[var(--glass-top,0px)]"}
    >
      <div className={embedded ? "flex shrink-0 items-center gap-2 px-4 py-2.5" : "flex shrink-0 items-center gap-2 border-b border-hairline/40 px-4 py-2.5"}>
        <h2 className={embedded ? "sr-only" : "min-w-0 flex-1 truncate text-[15px] font-semibold text-ink"}>{t("studio.videoEditor")}</h2>
        {source && <span className="ui-chip max-w-[220px] truncate text-ink-secondary" title={source.name}>{source.name}</span>}
        {!embedded && (
          <button type="button" className="ui-icon-button shrink-0" aria-label={t("common.close")} title={t("common.close")} onClick={onClose}>
            <X size={16} />
          </button>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        {stage}
        <div className="flex shrink-0 items-center gap-3">
          <span className="shrink-0 tabular-nums text-[12px] leading-4 text-ink-secondary">{t("videoEditor.time", { current: clock(edlTime), total: clock(total) })}</span>
          {timeline}
        </div>
        {toolbar}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(event) => {
          choose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}
