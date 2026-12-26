/** What Mr.bot says out loud when a spoken request finishes, in its own voice: savage, quick, never corporate.
 *
 * These are short on purpose. A spoken "done" has to land before the person has moved on, and a paragraph of status
 * read aloud is the fastest way to sound like a help desk. */

export type DoneOutcome = "success" | "error";

const SUCCESS = [
  "Done.",
  "There. Finished.",
  "Done, and I checked it.",
  "Boom. All done.",
  "That's handled.",
  "Done. You're welcome.",
];

const ERROR = [
  "That one didn't work. Want me to try another way?",
  "It failed, so I'll be honest rather than fake it.",
  "Nope. Broke on me. Say the word and I'll fix it.",
  "That didn't go through. What next?",
];

function pick(list: readonly string[], seed: number): string {
  if (list.length === 0) return "";
  return list[Math.abs(seed) % list.length]!;
}

/** One short line for the outcome. `seed` keeps it varied between turns without needing randomness at call sites. */
export function spokenDoneLine(outcome: DoneOutcome, seed = 0): string {
  return pick(outcome === "error" ? ERROR : SUCCESS, seed);
}
