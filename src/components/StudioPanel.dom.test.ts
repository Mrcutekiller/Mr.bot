// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  state: { computerOpen: false, settingsOpen: false, inspectorOpen: false, activityOpen: false, activeView: "chat" },
}));
vi.mock("@/state/store", async (original) => ({ ...await original<typeof import("@/state/store")>(), useStore: () => ({ state: fixture.state, dispatch: () => {} }) }));

const { closeStudio, openStudio } = await import("@/lib/studio-pane");
const { StudioPanel } = await import("./StudioPanel");
const { BuildPane } = await import("./BuildPane");

let host: HTMLDivElement, root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  fixture.state = { computerOpen: false, settingsOpen: false, inspectorOpen: false, activityOpen: false, activeView: "chat" };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => { closeStudio(); root.unmount(); });
  host.remove();
  vi.unstubAllGlobals();
});

const draw = async (element: ReturnType<typeof createElement>) => { await act(async () => root.render(element)); };

describe("the studio beside the chat", () => {
  it("shows nothing until a line asks for it", async () => {
    await draw(createElement(StudioPanel, { threadId: "t1" }));
    expect(host.querySelector("[data-studio-pane]")).toBeNull();
  });

  it("opens the video editor as a panel beside the chat, never over it", async () => {
    await draw(createElement(StudioPanel, { threadId: "t1" }));
    await act(async () => openStudio({ kind: "video" }));
    const pane = host.querySelector("[data-studio-pane='video']");
    expect(pane).not.toBeNull();
    // Beside: a shrink-0 column with its own border, not an overlay pinned over the transcript.
    expect(pane!.className).toContain("shrink-0");
    expect(pane!.className).toContain("border-s");
    // Only a phone, too narrow for two columns, lets it take the width; a desktop window never does.
    expect(pane!.className).not.toMatch(/(^|\s)absolute(\s|$)/);
    expect(pane!.className).not.toMatch(/(^|\s)inset-0(\s|$)/);
    expect(pane!.className).not.toContain("absolute inset-x-0");
    // The editor fills the pane instead of covering the chat column.
    const editor = host.querySelector("[data-video-editor]");
    expect(editor).not.toBeNull();
    expect(editor!.className).toContain("flex-1");
    expect(editor!.className).not.toContain("absolute");
  });

  it("opens the whiteboard the same way", async () => {
    await draw(createElement(StudioPanel, { threadId: "t1" }));
    await act(async () => openStudio({ kind: "whiteboard" }));
    const pane = host.querySelector("[data-studio-pane='whiteboard']");
    expect(pane).not.toBeNull();
    expect(pane!.className).toContain("shrink-0");
    expect(pane!.className).not.toMatch(/(^|\s)absolute(\s|$)/);
    expect(pane!.className).not.toMatch(/(^|\s)inset-0(\s|$)/);
  });

  it("closes when another panel takes that side", async () => {
    await draw(createElement(StudioPanel, { threadId: "t1" }));
    await act(async () => openStudio({ kind: "video" }));
    expect(host.querySelector("[data-studio-pane]")).not.toBeNull();
    fixture.state = { ...fixture.state, computerOpen: true };
    await draw(createElement(StudioPanel, { threadId: "t1" }));
    expect(host.querySelector("[data-studio-pane]")).toBeNull();
  });

  it("closes when the conversation changes", async () => {
    await draw(createElement(StudioPanel, { threadId: "t1" }));
    await act(async () => openStudio({ kind: "video" }));
    await draw(createElement(StudioPanel, { threadId: "t2" }));
    expect(host.querySelector("[data-studio-pane]")).toBeNull();
  });
});

describe("the page being built", () => {
  it("shows the page itself, not its code", async () => {
    await draw(createElement(BuildPane, { threadId: "t1" }));
    await act(async () => openStudio({ kind: "build", subject: "Bakery" }));
    const frame = host.querySelector("[data-build-frame]");
    expect(frame).not.toBeNull();
    expect(frame!.getAttribute("srcdoc")).toContain("<!doctype html>");
    expect(host.querySelector("[data-build-pane]")!.className).toContain("shrink-0");
    expect(host.querySelector("[data-build-pane]")!.className).not.toMatch(/(^|\s)absolute(\s|$)/);
    expect(host.querySelector("[data-build-pane]")!.className).not.toMatch(/(^|\s)inset-0(\s|$)/);
  });

  it("explains the step in plain words under the page", async () => {
    await draw(createElement(BuildPane, { threadId: "t1" }));
    await act(async () => openStudio({ kind: "build", subject: "Bakery" }));
    expect(host.textContent).toContain("The frame");
    expect(host.textContent).toContain("empty box the size of the window");
  });

  it("builds up over time rather than appearing finished", async () => {
    vi.useFakeTimers();
    try {
      await draw(createElement(BuildPane, { threadId: "t1" }));
      await act(async () => openStudio({ kind: "build", subject: "Bakery" }));
      const step = () => Number(host.querySelector("[data-build-pane]")!.getAttribute("data-build-step"));
      expect(step()).toBe(0);
      // Each step schedules the next from its own render, so time is advanced one step at a time.
      for (const expected of [1, 2, 3]) {
        await act(async () => { vi.advanceTimersByTime(1200); });
        expect(step()).toBe(expected);
      }
      // The rest run to the end and stop there.
      for (let i = 0; i < 6; i += 1) await act(async () => { vi.advanceTimersByTime(1200); });
      expect(step()).toBe(6);
    } finally {
      vi.useRealTimers();
    }
  });
});
