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

/** Settings → Features: the desktop computer-use integration, under its own name. It says what is actually installed on
 * this machine rather than assuming, because the upstream tool is a separate install the person runs themselves. */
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

  const granted = probe?.accessibility === "granted";
  return (
    <SettingsGroup
      label={HANDS_PRODUCT_NAME}
      description={
        setup.privacy
      }
      actions={
        <a href={HANDS_UPSTREAM_URL} target="_blank" rel="noreferrer" className="text-[12px] text-accent underline">
          vercel-labs/agent-desktop
        </a>
      }
    >
      <SettingsRows>
        <SettingRow
          title={`${HANDS_PRODUCT_NAME} — drive desktop apps`}
          subtitle={
            probe?.installed === false
              ? probe.reason ?? setup.install
              : probe?.installed
                ? `Installed${probe.version ? ` · v${probe.version}` : ""}${granted ? " · accessibility granted" : " · accessibility not granted yet"}`
                : "Checking this computer…"
          }
        >
          <code className="font-mono text-[11px] text-ink-2">{setup.install}</code>
        </SettingRow>
      </SettingsRows>
    </SettingsGroup>
  );
}
