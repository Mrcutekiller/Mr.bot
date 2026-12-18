// MOONLIGHT: the desktop computer-use integration, on or off with one switch. When it is on, every bot on this
// computer gets the upstream tool as an MCP server over stdio, so a bot can observe, click, type, drag and verify inside
// any desktop app. The switch lives in config.json (`features.moonlight`) so the server reads it too.
import { HANDS_PRODUCT_NAME, HANDS_UPSTREAM_PACKAGE, HANDS_MCP_ARGS, HANDS_INSTALL_COMMAND, handsSupportFor } from "../src/lib/hands.ts";

export const MOONLIGHT_MCP_NAME = HANDS_PRODUCT_NAME.toLowerCase();

/** Whether the person switched MOONLIGHT on. Off unless true: it drives the desktop, so it is never on by itself. */
export function moonlightEnabled(features: { moonlight?: boolean } | undefined | null): boolean {
  return features?.moonlight === true;
}

/** The MCP server entry the bots run, or null when the feature is off or this platform cannot reach the desktop.
 * `--read-only` keeps observation-only when asked, so a cautious person can hand a bot sight without hands. */
export function moonlightServer(features: { moonlight?: boolean } | undefined | null, platform: NodeJS.Platform | string = process.platform, readOnly = false): { command: string; args: string[]; env: Record<string, string> } | null {
  if (!moonlightEnabled(features)) return null;
  if (!handsSupportFor(platform).supported) return null;
  return {
    command: HANDS_UPSTREAM_PACKAGE,
    args: readOnly ? [...HANDS_MCP_ARGS, "--read-only"] : [...HANDS_MCP_ARGS],
    env: {},
  };
}

/** What the bot is told about using it: the loop is observe, act on a ref, verify, and never retry blindly. */
export function moonlightPrompt(features: { moonlight?: boolean } | undefined | null): string | null {
  if (!moonlightEnabled(features)) return null;
  return [
    `${HANDS_PRODUCT_NAME} is switched on: the MCP tools named desktop_* can observe and drive the desktop apps on this computer.`,
    "Use it for any task that needs a desktop app: open it, read its controls with desktop_snapshot or desktop_find, act on a ref (desktop_click, desktop_type, desktop_set_value), then read the result back with a fresh snapshot or desktop_wait. A field's value alone does not prove the app committed a change.",
    `Refs belong to their snapshot: re-snapshot after the UI changes. Retry a failed call only when error.disposition.retry is safe, and never repeat an action that reported delivered_unverified without reading live state first.`,
    `It runs headless: add --headed only when the person asked for a visible action. ${HANDS_INSTALL_COMMAND} installs it when it is missing.`,
  ].join(" ");
}
