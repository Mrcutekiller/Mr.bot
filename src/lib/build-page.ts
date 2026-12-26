/** How a page is shown while it is being built: the document as it stands, redrawn as each step lands. */

export interface BuildStep {
  title: string;
  body: string;
}

/** The steps a site is built in, in the order a person would explain them. Each one is what the pane says while that
 * part of the page appears, so the person watches the page grow and hears why, in plain words. */
export const BUILD_STEPS: readonly BuildStep[] = [
  {
    title: "The frame",
    body: "Every page starts as an empty box the size of the window. Nothing to see yet, but this is the space the page will fill.",
  },
  {
    title: "The top of the page",
    body: "The header goes in first: the name of the site and the links to its other pages. It is what tells a visitor where they are.",
  },
  {
    title: "The big first message",
    body: "The hero is the first thing someone reads. One clear sentence about what this is, and one button to do the main thing.",
  },
  {
    title: "The parts that explain",
    body: "Sections under the hero, each with a heading and a short paragraph. This is where the page answers the questions a visitor already has.",
  },
  {
    title: "The colours and the type",
    body: "Now it stops looking like a wireframe. Spacing, colour and text size decide whether the page feels calm or crowded.",
  },
  {
    title: "The bottom",
    body: "The footer closes the page: contact details, small links, and the legal bits nobody reads but everybody expects.",
  },
];

/** A title is drawn into the page, so it is escaped rather than trusted: it comes from what the person typed. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

/** The page as it stands after `step` steps, as a complete document the frame can draw. Kept as one string so the pane
 * shows the real page, not a picture of one. Step 1 is the empty frame, so each part appears on the step that explains
 * it, and the colours and type land on step 5. */
export function buildDocument(step: number, title: string): string {
  const at = Math.max(0, Math.min(BUILD_STEPS.length, step));
  const name = escapeHtml(title);
  const part = (index: number, html: string) => (at >= index ? html : "");
  const styled = at >= 5;
  const css = styled
    ? "body{margin:0;font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;color:#111;background:#fff}"
      + "header{display:flex;gap:24px;align-items:center;padding:20px 32px;border-bottom:1px solid #eee}"
      + "header b{font-size:18px}header nav{margin-left:auto;display:flex;gap:20px;color:#555;font-size:14px}"
      + ".hero{padding:72px 32px;text-align:center;background:#fafafa}"
      + ".hero h1{margin:0 0 12px;font-size:40px;line-height:1.15;letter-spacing:-.02em}"
      + ".hero p{margin:0 auto 24px;max-width:34em;color:#555}"
      + ".hero a{display:inline-block;padding:12px 22px;border-radius:10px;background:#111;color:#fff;text-decoration:none;font-weight:600}"
      + "section{padding:48px 32px;max-width:760px;margin:0 auto}"
      + "section h2{margin:0 0 8px;font-size:24px}section p{margin:0;color:#555}"
      + "footer{padding:32px;border-top:1px solid #eee;color:#777;font-size:14px;text-align:center}"
    : "body{margin:0;font:14px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:#888;background:#fff}"
      + "header,.hero,section,footer{border:1px dashed #d4d4d4;margin:12px;padding:16px;color:#999}";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<title>${name}</title><style>${css}</style></head><body>`
    + part(1, `<header><b>${name}</b><nav><span>Work</span><span>About</span><span>Contact</span></nav></header>`)
    + part(2, `<div class="hero"><h1>${name}</h1><p>A short, clear sentence about what this is and who it is for.</p><a href="#">Get started</a></div>`)
    + part(3, `<section><h2>What you get</h2><p>The first thing this does for you, in one plain sentence.</p></section>`
      + `<section><h2>How it works</h2><p>Three steps at most. Nobody reads a fourth.</p></section>`)
    + part(6, `<footer>${name} · hello@example.com</footer>`)
    + `</body></html>`;
}
