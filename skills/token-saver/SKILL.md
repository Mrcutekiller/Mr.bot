---
name: token-saver
description: Spend as few AI/API tokens as the job actually needs. Use whenever Mr.bot calls a model, an API that bills per request or token, or a tool that runs a prompt — before making the call, and when reviewing a task, a prompt or a plan for wasted spend.
---

# Token Saver

Every model call costs money. The default is to spend nothing: work out what is
actually needed, ask for only that, and take the cheapest path that does the job.

## Before any call

- **Decide whether to call at all.** If the answer is in the repo, the file, the
  docs or the last message, read it instead of asking a model. Trivial lookups,
  formatting, renaming, math and re-stating what is already on screen are local
  work, not model work.
- **Do not ask twice.** Re-sending the same prompt, polling a model for a status
  it already gave, or re-running a call that returned a usable answer is waste.
  Cache the result and reuse it for the rest of the task.
- **One call, everything it needs.** Put the whole requirement, the relevant
  context and the constraints in the first prompt. A follow-up round trip costs
  more than a complete prompt.

## Keep the payload small

- **Prompt:** send only the lines that matter — the exact error, the exact
  function, the exact spec. Never paste a whole file, a whole log or a whole
  conversation when a snippet and one sentence of context will do. Strip stack
  traces to the frames that matter; drop retries, timestamps and debug noise.
- **Context:** attach the smallest set of files that makes the answer correct.
  Prefer an excerpt with line numbers over a full read. Do not re-send files
  unchanged between calls — refer to them by path.
- **Output:** ask for the shortest form that is usable — a diff, a JSON object,
  a one-line verdict. Cap the length ("under 200 words", "only the changed
  lines"). Never ask for prose, explanations or a summary when the code or the
  value is what is needed.
- **Batch:** gather every question for one model into a single call instead of
  several small ones. Splitting work across calls only pays when the calls can
  run in parallel and each has its own small payload.

## Pick the cheapest thing that works

- Use the smallest capable model: a fast, cheap model for classification,
  extraction, formatting, drafting and simple edits; a large model only when the
  task genuinely needs reasoning, long context or high stakes.
- Do not escalate to a bigger model on the first failure. Retry once with the
  error and the missing constraint added, then stop and report.
- Prefer deterministic tools over a model: grep, a parser, a linter, a test run,
  a compiler. A local tool costs nothing and is usually right.

## Refuse unwanted work

- If a request would trigger a paid call the person did not ask for — a
  regeneration, a re-render, a background job, a speculative prefetch — ask
  first, or skip it and say why. Spending on something unwanted is worse than
  not doing the task.
- No speculative calls "just in case". Do the step in front of you.
- Do not run a paid call to check whether a previous paid call worked; read the
  artifact it produced.

## When it is worth spending

Spend more only when the alternative is worse: correctness the cheap path cannot
reach, a real security or data risk, or a person waiting on a broken result.
Say what the call is for before making it, and keep it to one.

## After the call

- Reuse the answer for the rest of the session instead of asking again.
- If the same prompt is needed repeatedly, it belongs in a script, a rule or a
  cached fixture — not in a loop of model calls.
