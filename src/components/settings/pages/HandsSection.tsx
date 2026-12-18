import { useCallback, useEffect, useState } from "react";

import { HANDS_PRODUCT_NAME, HANDS_UPSTREAM_URL, handsSupportFor, handsSetup } from "@/lib/hands";
import { useFleetActivity } from "@/lib/fleet-activity";
import { SettingRow, SettingsGroup, SettingsRows, Switch } from "../../SettingsPrimitives";
import { useStoreDispatch } from "@/state/store-select";
import { api, type ConfigStatus } from "@/state/store";

interface Probe {
  supported: boolean;
  installed: boolean;
  version?: string;
  accessibility?: string;
  reason?: string;
}

/** The platform string `handsSupportFor` expects, from what the browser reports. */
function currentPlatform(): string {
  const platform = navigator.platform;
  if (platform.startsWith("Mac")) return "darwin";
  return platform.includes("Win") ? "win32" : "linux";
}

/** Asks this machine what is installed, falling back to the platform alone when the server has no route for it yet, so
 * the section still says something true instead of hanging. */
function detect(): Promise<Probe> {
  return fetch("/api/hands")
    .then((response) => (response.ok ? (response.json() as Promise<Probe>) : Promise.reject(new Error("no route"))))
    .catch(() => ({ supported: handsSupportFor(currentPlatform()).supported, installed: false }));
}

/** The live line the bot is working on right now, read from the turn store every bot's frames already update, so it
 * shows what the engine actually said it was doing rather than a guess. */
const ACTIVITY_VERB: Record<string, string> = {
  write: "writing", edit: "editing", command: "running", web: "browsing",
  read: "reading", fetch: "fetching", search: "searching", tool: "using",
};

function useMoonlightLive(on: boolean): string | null {
  const activity = useFleetActivity();
  if (!on || !activity) return null;
  const word = ACTIVITY_VERB[activity.activity] ?? "working";
  return activity.target ? `${word} ${activity.target}` : `${word}…`;
}

type State = "checking" | "ready" | "missing";

/** The MOONLIGHT panel: one switch. On means every bot on this computer can observe and drive the desktop apps, and if
 * the upstream tool is not installed yet this installs it (`npm install -g agent-desktop`) rather than making the
 * person run a command. It says what this machine actually has, and shows the live line while a bot works. */
export function HandsSection() {
  const support = handsSupportFor(currentPlatform());
  const [probe, setProbe] = useState<Probe | null>(null);
  const [on, setOn] = useState<boolean | null>(null);
  const [installing, setInstalling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const setup = handsSetup();
  const dispatch = useStoreDispatch();
  const live = useMoonlightLive(on === true);

  useEffect(() => {
    let live = true;
    void detect().then((status) => { if (live) setProbe(status); });
    void api("/api/config").then((config: ConfigStatus) => {
      if (live) setOn(config.features?.moonlight === true);
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  const toggle = useCallback(async (next: boolean) => {
    if (busy || next === on) return;
    setBusy(true); setError("");
    try {
      /* Turning it on is the whole contract: install the tool when it is missing, then flip the switch. The install is
         the only command this runs, and only because the person asked for the feature. */
      if (next && probe && !probe.installed) {
        setInstalling(true);
        try {
          const res = await api("/api/hands/install", { method: "POST" });
          const body = res as { ok?: boolean; error?: string };
          if (body.ok === false) throw new Error(body.error ?? "install failed");
          setProbe(await detect());
        } finally {
          setInstalling(false);
        }
      }
      const config = await api("/api/config", { method: "PATCH", body: JSON.stringify({ features: { moonlight: next } }) });
      dispatch({ type: "configStatus", config });
      setOn(config.features?.moonlight === true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change MOONLIGHT.");
    } finally {
      setBusy(false);
    }
  }, [busy, on, probe, dispatch]);

  if (!support.supported) return null;

  const state: State = !probe ? "checking" : probe.installed ? "ready" : "missing";
  const granted = probe?.accessibility === "granted";
  const status =
    state === "checking" ? "Checking this computer…"
      : state === "missing" ? (installing ? "Installing…" : probe?.reason ?? setup.install)
      : `Ready${probe?.version ? ` · v${probe.version}` : ""}${granted ? " · accessibility granted" : " · accessibility not granted yet"}`;

  return (
    <SettingsGroup
      label={HANDS_PRODUCT_NAME}
      description={setup.privacy}
      actions={
        <a href={HANDS_UPSTREAM_URL} target="_blank" rel="noreferrer" className="text-[12px] text-accent underline">
          vercel-labs/agent-desktop
        </a>
      }
    >
      <div className="flex flex-col items-center gap-3 px-4 pb-5 pt-2 text-center max-md:items-start max-md:text-start">
        <div
          className="grid size-14 place-items-center rounded-2xl border border-accent/25 bg-gradient-to-b from-accent/25 to-transparent shadow-[0_10px_30px_rgba(0,0,0,0.35)]"
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="size-7 text-accent" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3.2a8.8 8.8 0 1 0 8.8 10.6A7 7 0 0 1 12 3.2Z" />
          </svg>
        </div>
        <div className="flex flex-col items-center gap-1 max-md:items-start">
          <h3 className="text-[15px] font-semibold tracking-[0.14em] text-ink">{HANDS_PRODUCT_NAME}</h3>
          <p className="text-[12.5px] text-ink-2">Drive any app on this computer: click, type, drag, read it back.</p>
        </div>
        <div className="flex items-center gap-3" data-moonlight-state={state}>
          <Switch
            checked={on === true}
            disabled={busy || state === "checking"}
            aria-label={`${HANDS_PRODUCT_NAME} on or off`}
            onClick={() => void toggle(on !== true)}
          />
          <span className={`text-[12px] font-medium ${on === true ? "text-accent" : "text-ink-2"}`}>
            {on === true ? "On" : "Off"}
          </span>
        </div>
        <span className={`rounded-full px-3 py-1 text-[11.5px] font-medium ${
          state === "ready" ? "bg-accent/15 text-accent" : state === "missing" ? "bg-warning/15 text-warning" : "text-ink-2"
        }`}>
          {status}
        </span>
        {error && <p role="alert" className="text-[11.5px] text-danger">{error}</p>}
        {live && on === true && (
          <p data-moonlight-live="" className="max-w-[44ch] text-[11.5px] text-ink-2">
            <span className="mr-1 inline-block size-1.5 rounded-full bg-accent align-middle" aria-hidden="true" />
            {live}
          </p>
        )}
      </div>
      <SettingsRows>
        <SettingRow
          title="Desktop apps"
          subtitle={on === true ? "Every bot can observe, act and verify a running app. Live work shows above." : "Switch it on and Mr.bot installs the tool for you."}
        >
          <span className="font-mono text-[11px] text-ink-2">{granted ? "granted" : "not granted"}</span>
        </SettingRow>
      </SettingsRows>
    </SettingsGroup>
  );
}
