export type RemoteVoiceProvider = "host" | "system";

type Preferences = {
  provider?: RemoteVoiceProvider;
  voices?: Record<string, string>;
};

const STORAGE_KEY = "openmausbot.remote-voice.v1";

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function read(): Preferences {
  try {
    const value = storage()?.getItem(STORAGE_KEY);
    if (!value) return {};
    const parsed = JSON.parse(value) as Preferences;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function write(next: Preferences): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
  }
}

/** The browser's own voices, spoken on this device. macOS and Windows both ship them: WebKit uses the Mac's voices,
 * Chromium on Windows uses SAPI (David, Mark, Zira). The gate is "this page can reach speechSynthesis on a machine
 * that has voices", not "this is a Mac". The person's own computer counts, not only a paired remote one. */
export function localSystemVoicesAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.ogb?.platform === "darwin" || window.ogb?.platform === "win32") &&
    typeof window.speechSynthesis !== "undefined" &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

/** Whether the server's own voice provider (ElevenLabs, Fish, Chatterbox…) can speak. The store keeps this current.
 * When it cannot, the device's voices are used instead of leaving the call button dead. */
let serverVoiceReady = false;
export function setServerVoiceReady(ready: boolean): void {
  serverVoiceReady = ready;
}

/** Records the config's voice readiness and hands the value straight back, so the store's config reducer can note it
 * without growing a line: `return withServerVoice(config, nextState)`. */
export function withServerVoice<T>(config: { tts?: { ready?: boolean } } | null | undefined, next: T): T {
  serverVoiceReady = config?.tts?.ready === true;
  return next;
}

export function remoteVoiceProvider(): RemoteVoiceProvider {
  const provider = read().provider;
  return provider === "host" ? "host" : "system";
}

export function setRemoteVoiceProvider(provider: RemoteVoiceProvider): void {
  write({ ...read(), provider });
}

export function remoteSystemVoice(botId?: string): string {
  if (!botId) return "";
  return read().voices?.[botId] ?? "";
}

export function setRemoteSystemVoice(botId: string, voiceId: string): void {
  const current = read();
  write({
    ...current,
    voices: {
      ...current.voices,
      [botId]: voiceId,
    },
  });
}

/** The device's voices are used when the person chose them, or when the server has no working voice at all: a call
 * button that refuses because no provider is configured is worse than one that speaks in the machine's own voice. */
export function localSystemVoiceActive(): boolean {
  return localSystemVoicesAvailable() && (remoteVoiceProvider() === "system" || !serverVoiceReady);
}

export type LocalSystemVoice = {
  id: string;
  label: string;
  description?: string;
};

export function listLocalSystemVoices(): LocalSystemVoice[] {
  if (!localSystemVoicesAvailable()) return [];
  return window.speechSynthesis.getVoices().map((voice) => ({
    id: voice.voiceURI,
    label: voice.name,
    description: voice.lang || undefined,
  }));
}

export function resolveLocalSystemVoice(voiceId: string): SpeechSynthesisVoice | null {
  if (!localSystemVoicesAvailable()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voiceId) return pickDeepVoice(voices);
  return voices.find((voice) => voice.voiceURI === voiceId || voice.name === voiceId) ?? null;
}

/** The one voice Mr.bot speaks in until the person picks another: deep, unhurried, and actually installed.
 *
 * Ordered by how deep and natural the voice sounds, not by locale: Windows ships David and Mark (SAPI desktop voices,
 * both low and level), macOS ships Daniel and Alex. A name that is not installed is skipped, so the same list is safe
 * on every machine. English first, because that is what Mr.bot answers in by default. */
const DEEP_VOICE_NAMES = [
  "Daniel",              // macOS en-GB, the deepest of the stock Mac voices
  "Alex",                // macOS en-US, low and dry
  "Microsoft David Desktop",
  "Microsoft David",
  "Microsoft Mark Desktop",
  "Microsoft Mark",
  "Google UK English Male",
  "Microsoft Guy",
  "Microsoft Ryan",
  "Microsoft George",
  "Fred",                // macOS en-US, famously flat
  "Microsoft Zira Desktop",
  "Microsoft Zira",
  "Samantha",            // macOS en-US, the least bad of the rest
];

/** A low pitch and a slightly slow rate is what makes a stock voice read as "deep" rather than clipped. Applied to the
 * whole utterance, so it holds for every block of a reply. */
export const DEEP_SPEECH = { rate: 0.94, pitch: 0.82 } as const;

export function pickDeepVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  for (const name of DEEP_VOICE_NAMES) {
    const match = voices.find((voice) => voice.name === name);
    if (match) return match;
  }
  // Nothing on the list: prefer any English voice over a random one, then whatever the machine has first.
  return voices.find((voice) => /^en([-_]|$)/i.test(voice.lang)) ?? voices[0] ?? null;
}
