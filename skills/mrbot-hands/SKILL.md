---
name: mrbot-hands
description: Use Mr.bot Hands to see and operate desktop apps on the person's computer through the OS accessibility tree, so a bot can click, type, drag, navigate menus and manage windows without screenshots.
---

# Mr.bot Hands — desktop computer use

**Mr.bot Hands** is Mr.bot's name for the desktop integration it ships on
[`vercel-labs/agent-desktop`](https://github.com/vercel-labs/agent-desktop)
(Apache-2.0). It reads an app's accessibility tree and hands back JSON with a
`ref` for every element, so a bot acts on a named control instead of matching
pixels. There is no model inside; the loop is yours.

## Before the first use

```bash
agent-desktop status          # permissions and supported surfaces on this machine
agent-desktop skills get desktop
agent-desktop skills get platform
```

Run those before the first action and follow them. If `status` reports a missing
permission or `state_root_privacy.ok: false`, say so and stop: never change
permissions or delete saved state on your own.

In Mr.bot the same integration is offered under **Settings → Features →
Mr.bot Hands**. If it says the tool is not installed, the person runs
`npm install -g agent-desktop` themselves and restarts Mr.bot.

## The loop: observe, act, verify

1. **Observe.** `agent-desktop snapshot -i --app "<app>"` returns interactive
   elements, each with a ref. In a large window take a skeleton first and drill
   into one region with `--root`.
2. **Act on a ref.** Prefer `check`/`uncheck` over `click` where they report the
   resulting state. `set-value` replaces a whole field; `type` inserts at the caret.
3. **Verify with an independent read.** A fresh snapshot or a condition-based
   `wait`. Never a fixed sleep, and a field's value alone does not prove the app
   committed anything.
4. **On an error**, branch on `error.code` and `error.disposition`, and retry only
   when `disposition.retry` is `safe`.

Refs look like `@s8f3k2p9:e12` and belong to their snapshot and session. Quote
them in PowerShell, where a bare `@token` is the splatting operator.

```bash
agent-desktop click '@s8f3k2p9:e12' --wait-for "<role>:<text>"
agent-desktop set-value '@s8f3k2p9:e4' --stdin
```

## What Mr.bot Hands will not do on its own

- **Headless by default.** Everything runs through the accessibility API without
  moving the pointer or taking focus. Add `--headed` only when the person asked
  for something visible, and never to recover from a headless failure.
- **No blind retries.** `delivered_unverified`, `delivery_uncertain` and
  `unknown` do not prove nothing happened. Read live state before repeating an
  action.
- **No silent data loss.** `close-app --force` discards unsaved work. That needs
  the person's agreement first.
- **No private content in logs.** Snapshots, clipboard reads and screenshots can
  contain whatever was on screen. Keep them on this machine.

## As an MCP server

Every command is also an MCP tool over stdio, named `desktop_<command>`:

```json
{ "mcpServers": { "agent-desktop": { "command": "agent-desktop", "args": ["mcp"] } } }
```

Add `--read-only` to serve only the calls that can change nothing. Give each bot
its own session, so one bot snapshotting in a loop cannot evict another's refs.
