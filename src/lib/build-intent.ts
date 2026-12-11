/** A line that asks to build or change a website or web app, so the page opens live beside the chat while it is built
 * rather than only when the reply is done. Kept narrow on purpose: "what is a website", "fix my site's DNS" and other
 * talk about sites must not open a pane. */
export const BUILD_INTENT = new RegExp([
  // build / make / create / design / code a website, web app, landing page, portfolio, store…
  String.raw`\b(?:build|make|create|design|code|develop|scaffold|ship)\s+(?:me\s+)?(?:a|an|the|my|our|this|that)?\s*(?:new\s+)?(?:website|web\s?site|web\s?app|webapp|landing\s+page|homepage|home\s+page|portfolio|storefront|dashboard|blog)\b`,
  // "a website for my bakery", "an app that tracks expenses"
  String.raw`\b(?:website|web\s?site|web\s?app|landing\s+page)\s+(?:for|that|which|to)\b`,
  // change an existing one
  String.raw`\b(?:edit|update|change|redo|restyle|redesign|improve|fix)\s+(?:my|the|our|this)\s+(?:website|web\s?site|web\s?app|landing\s+page|homepage|site)\b`,
  // the app's own words for it
  String.raw`\b(?:live\s+preview|preview\s+the\s+(?:site|page|website))\b`,
].join("|"), "i");

/** Whether a typed line asks for a site to be built or changed. */
export function asksToBuildSite(text: string): boolean {
  return BUILD_INTENT.test(text);
}

/** What to call the page in the pane's header: the name the person gave it, when the line names one, else a plain
 * default. "build me a website for my bakery" is called "bakery". */
export function siteTitle(text: string): string {
  const named = /\b(?:called|named)\s+["“']?([\p{L}\p{N}][\p{L}\p{N} &'’-]{1,40})["”']?/iu.exec(text)
    ?? /\b(?:for|about)\s+(?:my|our|a|an|the)\s+([\p{L}\p{N}][\p{L}\p{N} &'’-]{1,40})/iu.exec(text);
  const name = named?.[1]?.trim().replace(/[.,;:!?]+$/, "");
  if (!name) return "Your page";
  return name.charAt(0).toUpperCase() + name.slice(1);
}
