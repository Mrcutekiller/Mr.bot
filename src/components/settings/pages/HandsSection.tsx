import { useEffect, useState } from "react";

import { HANDS_PRODUCT_NAME, HANDS_UPSTREAM_URL, handsSupportFor, handsSetup } from "@/lib/hands";
import { SettingRow, SettingsGroup, SettingsRows } from "../../SettingsPrimitives";

interface Probe {
  supported: boolean;
  installed: boolean;
  version?: string;
  accessibility?: string;
  reason?: string;
}

/** Asks this machine what is installed, falling back to the platform alone when the server has no route for it yet, so
 * the section still says something true instead of hanging. */
function detect(): Promise<Probe> {
  return fetch("/api/hands")
    .then((response) => (response.ok ? (response.json() as Promise<Probe>) : Promise.reject(new Error("no route"))))
    .catch(() => ({ supported: handsSupportFor(navigator.platform.includes("Win") ? "win32" : "linux").supported, installed: false }));
}

type State = "checking" | "ready" | "missing";

/** The MOONLIGHT panel: the same centred hero the desktop Settings pages open with, so the feature reads as a place of
 * its own rather than one more row. It says what this machine actually has, because the upstream tool is a separate
 * install the person runs themselves. */
export function HandsSection() {
  const support = handsSupportFor(navigator.platform.includes("Win") ? "win32" : "linux");
  const [probe, setProbe] = useState<Probe | null>(null);
  const setup = handsSetup();

  useEffect(() => {
    let live = true;
    void detect().then((status) => { if (live) setProbe(status); });
    return () => { live = false; };
  }, []);

  if (!support.supported) return null;

  const state: State = !probe ? "checking" : probe.installed ? "ready" : "missing";
  const granted = probe?.accessibility === "granted";
  const status =
    state === "checking" ? "Checking this computer…"
      : state === "missing" ? probe?.reason ?? setup.install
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
        <span
          data-moonlight-state={state}
          className={`rounded-full px-3 py-1 text-[11.5px] font-medium ${
            state === "ready" ? "bg-accent/15 text-accent" : state === "missing" ? "bg-warning/15 text-warning" : "text-ink-2"
          }`}
        >
          {status}
        </span>
        {state !== "ready" && (
          <code className="rounded-lg border border-hairline/40 bg-panel-2 px-3 py-1.5 font-mono text-[11px] text-ink-2">
            {setup.install}
          </code>
        )}
      </div>
      <SettingsRows>
        <SettingRow
          title="Desktop apps"
          subtitle={state === "ready" ? "A bot can observe, act and verify a running app." : "Install the tool above to switch this on."}
        >
          <span className="font-mono text-[11px] text-ink-2">{granted ? "granted" : "not granted"}</span>
        </SettingRow>
      </SettingsRows>
    </SettingsGroup>
  );
}
