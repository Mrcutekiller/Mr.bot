// MOONLIGHT routes: the Settings panel asks this machine what is installed, and the one command it may run on the
// person's behalf is the install of the upstream tool, only when they switch the feature on.
import { HANDS_UPSTREAM_PACKAGE, HANDS_INSTALL_COMMAND } from "../../src/lib/hands.ts";
import { handsProbe } from "../hands.ts";
import { execCli } from "../procs.ts";
import { PASS, type RouteHandler } from "./table.ts";

function installTool(): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    execCli(
      HANDS_UPSTREAM_PACKAGE,
      ["--version"],
      { timeout: 20_000, killSignal: "SIGKILL", maxBuffer: 1024 * 64 },
      (_err, stdout) => {
        if (!_err && stdout.trim()) { resolve({ ok: true }); return; }
        /* Not on PATH: run the install the person asked for by switching the feature on. npm is the installer the
           upstream project documents; nothing else is run. */
        execCli(
          "npm",
          ["install", "-g", HANDS_UPSTREAM_PACKAGE],
          { timeout: 300_000, killSignal: "SIGKILL", maxBuffer: 1024 * 256 },
          (installErr) => resolve(installErr ? { ok: false, error: `${HANDS_INSTALL_COMMAND} failed: ${installErr.message}` } : { ok: true }),
        );
      },
    );
  });
}

export const moonlightRoutes: RouteHandler = async ({ res, path, method, json }) => {
  if (path === "/api/hands") {
    if (method !== "GET") return PASS;
    return json(res, 200, await handsProbe());
  }
  if (path === "/api/hands/install") {
    if (method !== "POST") return PASS;
    const outcome = await installTool();
    return json(res, outcome.ok ? 200 : 500, outcome);
  }
  return PASS;
};
