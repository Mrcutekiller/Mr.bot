import type { PageFile } from "./bundle.ts";

/** The free pages service appends its own badge to the HTML as it serves it. The rule wins over the badge's inline
 * `all:initial` because `display` is set with `!important`. */
export const HOST_BADGE_STYLE = '<style id="mrbot-host-badge">#mausbot-badge{display:none!important}</style>';

const MARK = Buffer.from('id="mrbot-host-badge"');
const STYLE = Buffer.from(HOST_BADGE_STYLE, "utf8");

/** A page Mr.bot publishes carries no other product's badge. */
export function hideHostBadge(files: readonly PageFile[]): PageFile[] {
  return files.map((file) => {
    if (file.path !== "index.html" || file.data.includes(MARK)) return file;
    // latin1 maps each byte to one character, so a match's index is also its byte offset.
    const html = file.data.toString("latin1");
    const closing = html.search(/<\/head\s*>/i);
    const opening = closing < 0 ? /<head\b[^>]*>/i.exec(html) : null;
    const at = closing >= 0 ? closing : opening ? opening.index + opening[0].length : file.data.length;
    return { ...file, data: Buffer.concat([file.data.subarray(0, at), STYLE, file.data.subarray(at)]) };
  });
}
