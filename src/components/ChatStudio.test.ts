// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Bot, Message } from "@/state/store";

import { ChatStudio } from "./ChatStudio";

const { closeStudio, currentStudio } = await import("@/lib/studio-pane");

const bot = { id: "scout", threadId: "thread-scout" } as Bot;
const request = (text: string): Message => ({
  id: `request-${text}`,
  role: "user",
  kind: "text",
  text,
  at: Date.now() + 1,
} as Message);

/** What the studio pane is showing, as the panel beside the chat would read it. */
function shown(): string | null {
  return currentStudio()?.kind ?? null;
}

describe("chat studios", () => {
  let root: Root | undefined;
  let host: HTMLDivElement | undefined;

  afterEach(async () => {
    if (root) await act(async () => root!.unmount());
    await act(async () => closeStudio());
    host?.remove();
    root = undefined;
    host = undefined;
  });

  it.each([
    ["edit my video", "video"],
    ["explain this on a whiteboard", "whiteboard"],
    ["help me study this lesson", "whiteboard"],
    ["quiz me on these notes", "whiteboard"],
    ["build me a website for my bakery", "build"],
  ])("opens the %s request in the pane beside the chat", async (text, kind) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const render = (messages: Message[]) => root!.render(createElement(ChatStudio, { bot, messages }));

    await act(async () => { render([]); });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      render([request(text)]);
    });

    // The studio is opened for the panel beside the chat to draw; nothing is portalled over the transcript.
    expect(shown()).toBe(kind);
    expect(host.querySelector("[data-video-editor],[data-whiteboard],[data-build-pane]")).toBeNull();
  });

  it("leaves ordinary talk about sites alone", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const render = (messages: Message[]) => root!.render(createElement(ChatStudio, { bot, messages }));

    await act(async () => { render([]); });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      render([request("why is my site slow")]);
    });

    expect(shown()).toBeNull();
  });

  it("never replays a request typed before the chat opened", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const old = { ...request("edit my video"), at: Date.now() - 60_000 } as Message;

    await act(async () => {
      root!.render(createElement(ChatStudio, { bot, messages: [old] }));
    });

    expect(shown()).toBeNull();
  });
});
