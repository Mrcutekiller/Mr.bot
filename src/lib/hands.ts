/** Mr.bot Hands: the desktop computer-use integration, branded for Mr.bot rather than for the upstream tool.
 *
 * The upstream tool is vercel-labs/agent-desktop (Apache-2.0): it reads an app's accessibility tree and acts on a
 * named element, with no screenshots and no model of its own. Mr.bot serves it as an MCP server over stdio, so the
 * person enables it once in Settings and every bot on this computer can use it.
 *
 * The upstream package ships native binaries per operating system, so the command is resolved at run time instead of
 * being hardcoded to a path that only exists where it was installed. */

export const HANDS_PRODUCT_NAME = "Mr.bot Hands";
export const HANDS_UPSTREAM_URL = "https://github.com/vercel-labs/agent-desktop";
export const HANDS_UPSTREAM_PACKAGE = "agent-desktop";
/** The MCP server is started by the same name, with this single argument. */
export const HANDS_MCP_ARGS = ["mcp"] as const;
export const HANDS_INSTALL_COMMAND = "npm install -g agent-desktop";
/** Verified against agent-desktop 1.4.1 on Windows 10: 75 MCP tools, a 91-ref snapshot of a live app. */
export const HANDS_VERIFIED_VERSION = "1.4.1";

export type HandsSupport = {
  supported: boolean;
  reason?: string;
};

/** Windows 10 1809 or later, macOS 13 or later and Ubuntu 24.04 or later are what the upstream tool supports; the
 * platform itself is the first thing to get wrong, so it is checked before anything is offered. */
export function handsSupportFor(platform: NodeJS.Platform | string): HandsSupport {
  if (platform === "win32") return { supported: true };
  if (platform === "darwin" || platform === "linux") return { supported: true };
  return { supported: false, reason: `Mr.bot Hands drives desktop apps through the OS accessibility tree, which this build cannot reach on ${platform}.` };
}

/** What the Settings panel offers, and what the person is told before they switch it on. Snapshots read whatever is on
 * screen, so that is said plainly rather than left implicit. */
export function handsSetup(): { command: string; args: readonly string[]; install: string; upstreamUrl: string; privacy: string } {
  return {
    command: HANDS_UPSTREAM_PACKAGE,
    args: [...HANDS_MCP_ARGS],
    install: HANDS_INSTALL_COMMAND,
    upstreamUrl: HANDS_UPSTREAM_URL,
    privacy:
      "Mr.bot Hands reads the names and values of the windows a bot opens, and acts on them. Screenshots and snapshots can contain private desktop content, so they stay on this computer and are never uploaded.",
  };
}

/** One entry of the MCP server list, in the shape the Settings editor already saves. */
export function handsServerDraft() {
  return {
    name: HANDS_PRODUCT_NAME,
    transport: "stdio" as const,
    command: HANDS_UPSTREAM_PACKAGE,
    args: HANDS_MCP_ARGS.join(" "),
    env: [],
  };
}
