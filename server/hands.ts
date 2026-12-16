// Mr.bot Hands is the desktop computer-use integration built on vercel-labs/agent-desktop (Apache-2.0). The upstream
// tool ships one native binary per operating system and installs onto PATH, so whether it is usable is asked of the
// machine rather than assumed from the platform.
import { HANDS_UPSTREAM_PACKAGE, handsSupportFor, handsSetup } from "../src/lib/hands.ts";
import { execCli } from "./procs.ts";

export interface HandsProbe {
  supported: boolean;
  /** Why it cannot be offered, when `supported` is false. */
  reason?: string;
  /** Whether the upstream tool was found on this machine's PATH. */
  installed: boolean;
  version?: string;
  /** Accessibility permission, as the upstream tool reports it, when it could be read. */
  accessibility?: string;
}

function runCli(cli: string, args: string[]): Promise<{ stdout: string }> {
  return new Promise((resolve, reject) => {
    execCli(
      cli,
      args,
      { timeout: 15_000, killSignal: "SIGKILL", maxBuffer: 1024 * 256 },
      (err, stdout) => (err ? reject(err) : resolve({ stdout })),
    );
  });
}

export function handsProbe({
  platform = process.platform,
  run = runCli,
}: { platform?: NodeJS.Platform | string; run?: (cli: string, args: string[]) => Promise<{ stdout: string }> } = {}): Promise<HandsProbe> {
  const support = handsSupportFor(platform);
  const setup = handsSetup();
  if (!support.supported) return Promise.resolve({ ...support, installed: false });

  return run(HANDS_UPSTREAM_PACKAGE, ["status"])
    .then(({ stdout }) => {
      const report = JSON.parse(stdout) as { data?: Record<string, unknown> };
      const data = report.data ?? {};
      const permissions = (data.permissions ?? {}) as Record<string, { state?: string }>;
      return {
        supported: true,
        installed: true,
        version: typeof data.version === "string" ? data.version : undefined,
        accessibility: permissions.accessibility?.state,
      };
    })
    .catch(() => ({
      supported: true,
      installed: false,
      reason: `Mr.bot Hands needs ${setup.install}, then a restart of Mr.bot to pick up the new PATH.`,
    }));
}
