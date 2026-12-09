import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DEEP_SPEECH,
  listLocalSystemVoices,
  localSystemVoiceActive,
  localSystemVoicesAvailable,
  pickDeepVoice,
  remoteSystemVoice,
  remoteVoiceProvider,
  resolveLocalSystemVoice,
  setRemoteSystemVoice,
  setRemoteVoiceProvider,
  setServerVoiceReady,
} from "./local-voice";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  };
}

const voices = [
  { voiceURI: "com.apple.voice.samantha", name: "Samantha", lang: "en-US" },
  { voiceURI: "com.apple.voice.daniel", name: "Daniel", lang: "en-GB" },
] as SpeechSynthesisVoice[];

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  // A configured server voice is the default in these tests, so the device voice only wins when it is asked for.
  setServerVoiceReady(true);
  vi.stubGlobal("window", {
    ogb: { platform: "darwin", remoteClient: { active: true } },
    SpeechSynthesisUtterance: class {},
    speechSynthesis: { getVoices: () => voices },
  });
});

afterEach(() => {
  setServerVoiceReady(false);
  vi.unstubAllGlobals();
});

describe("paired desktop voice preferences", () => {
  it("defaults a paired Mac to its local installed voices", () => {
    expect(localSystemVoicesAvailable()).toBe(true);
    expect(remoteVoiceProvider()).toBe("system");
    expect(localSystemVoiceActive()).toBe(true);
    expect(listLocalSystemVoices()).toEqual([
      { id: "com.apple.voice.samantha", label: "Samantha", description: "en-US" },
      { id: "com.apple.voice.daniel", label: "Daniel", description: "en-GB" },
    ]);
  });

  it("keeps engine and per-agent voice choices on this device", () => {
    setRemoteSystemVoice("bot-1", "com.apple.voice.samantha");
    expect(remoteSystemVoice("bot-1")).toBe("com.apple.voice.samantha");
    expect(resolveLocalSystemVoice("com.apple.voice.samantha")).toBe(voices[0]);

    setRemoteVoiceProvider("host");
    expect(remoteVoiceProvider()).toBe("host");
    expect(localSystemVoiceActive()).toBe(false);
    expect(remoteSystemVoice("bot-1")).toBe("com.apple.voice.samantha");
  });

  it("offers the device's own voices on Windows too, not only on a Mac", () => {
    vi.stubGlobal("window", {
      ogb: { platform: "win32", remoteClient: { active: true } },
      SpeechSynthesisUtterance: class {},
      speechSynthesis: { getVoices: () => voices },
    });
    expect(localSystemVoicesAvailable()).toBe(true);
    expect(listLocalSystemVoices()).toHaveLength(2);
  });

  it("speaks in the machine's own voice when the server has no working voice", () => {
    // The real case this exists for: a Windows install whose voice provider is unconfigured. The call button must still
    // have something to say rather than refusing.
    setServerVoiceReady(false);
    setRemoteVoiceProvider("host");
    expect(localSystemVoiceActive()).toBe(true);
  });

  it("has nothing to offer on a platform with no speech engine", () => {
    vi.stubGlobal("window", {
      ogb: { platform: "linux", remoteClient: { active: true } },
      SpeechSynthesisUtterance: class {},
      speechSynthesis: { getVoices: () => voices },
    });
    expect(localSystemVoicesAvailable()).toBe(false);
    expect(listLocalSystemVoices()).toEqual([]);
  });
});

describe("the one deep voice Mr.bot speaks in", () => {
  const windowsVoices = [
    { voiceURI: "zira", name: "Microsoft Zira Desktop", lang: "en-US" },
    { voiceURI: "david", name: "Microsoft David Desktop", lang: "en-US" },
  ] as SpeechSynthesisVoice[];

  it("picks the deep installed voice rather than whatever the machine lists first", () => {
    expect(pickDeepVoice(windowsVoices)?.name).toBe("Microsoft David Desktop");
  });

  it("prefers Daniel on a Mac, because it is the deepest stock voice there", () => {
    expect(pickDeepVoice(voices)?.name).toBe("Daniel");
  });

  it("falls back to any English voice, then to the first one, rather than silence", () => {
    const foreign = [
      { voiceURI: "a", name: "Anna", lang: "de-DE" },
      { voiceURI: "b", name: "Amelie", lang: "fr-FR" },
    ] as SpeechSynthesisVoice[];
    expect(pickDeepVoice(foreign)?.name).toBe("Anna");
    expect(pickDeepVoice([])).toBeNull();
  });

  it("uses the deep voice when no voice was picked by hand", () => {
    vi.stubGlobal("window", {
      ogb: { platform: "win32", remoteClient: { active: true } },
      SpeechSynthesisUtterance: class {},
      speechSynthesis: { getVoices: () => windowsVoices },
    });
    expect(resolveLocalSystemVoice("")?.name).toBe("Microsoft David Desktop");
  });

  it("lowers the pitch and slows the rate, which is what reads as deep", () => {
    expect(DEEP_SPEECH.pitch).toBeLessThan(1);
    expect(DEEP_SPEECH.rate).toBeLessThan(1);
  });
});
