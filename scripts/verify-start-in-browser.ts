// The built bundle's "Start in browser" path in a real browser, against the disposable fixture that serves dist/:
// /download's link, the account form in a browser the server already trusts, a new account landing on /app, an
// ordinary browser's sign-in, and the already-connected card's way in.
// Run: node --experimental-strip-types scripts/verify-start-in-browser.ts
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { launchVerificationServer, type VerificationServer } from "./control-omb.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
// Chrome's installer puts it somewhere different on every OS; OMB_CDP_CHROME names a Chrome for Testing instead.
const CHROME = process.env.OMB_CDP_CHROME ?? (
  process.platform === "win32" ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    : process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "google-chrome"
);
const PASSWORD = "start-in-browser-1";
const evidenceDir = join(tmpdir(), "openmausbot-verification-evidence");
const evidence: Array<Record<string, unknown>> = [];
const screenshots: string[] = [];
let shotPrefix = "";
let shotIndex = 0;

const pass = (step: string, detail: Record<string, unknown> = {}) => {
  evidence.push({ step, ...detail });
  console.log(`PASS ${step}`);
};

type Page = {
  send: (method: string, params?: object) => Promise<any>;
  evaluate: (expression: string) => Promise<any>;
  /** Polls until `condition`, a full boolean expression, holds; fails with the page's own state after `timeoutMs`. */
  until: (condition: string, what: string, timeoutMs?: number) => Promise<void>;
  /** Every /api response Chrome has seen so far, with the cookie it set, so a failure can name the exchange. */
  api: () => Array<{ url: string; status: number; cookie: string | null }>;
  shoot: (file: string) => Promise<void>;
  close: () => Promise<void>;
};

async function openChrome(profile: string): Promise<Page> {
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check",
    "--use-mock-keychain", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
  const ended = new Promise<void>((done) => { chrome.once("exit", () => done()); });
  let port = "";
  for (let i = 0; i < 100 && !port; i++) {
    await delay(100);
    try { port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]!.trim(); } catch {}
  }
  if (!port) { chrome.kill(); throw new Error("Chrome did not start"); }
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as Array<{ type: string; webSocketDebuggerUrl: string }>;
  const socket = new WebSocket(targets.find((target) => target.type === "page")!.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = () => done(null); socket.onerror = () => fail(new Error("Chrome's DevTools connection did not open")); });
  let next = 0;
  const waiting = new Map<number, { done: (value: any) => void; fail: (error: Error) => void }>();
  const api: Array<{ url: string; status: number; cookie: string | null }> = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === "Network.responseReceived" && String(message.params?.response?.url ?? "").includes("/api/")) {
      const headers = message.params.response.headers ?? {};
      api.push({ url: message.params.response.url, status: message.params.response.status, cookie: headers["set-cookie"] ?? null });
    }
    const call = waiting.get(message.id);
    if (!call) return;
    waiting.delete(message.id);
    if (message.error) call.fail(new Error(message.error.message)); else call.done(message.result);
  };
  socket.onclose = () => {
    for (const call of waiting.values()) call.fail(new Error("Chrome's DevTools connection closed"));
    waiting.clear();
  };
  const send = (method: string, params: object = {}) => new Promise<any>((done, fail) => {
    const id = ++next;
    const timer = setTimeout(() => { waiting.delete(id); fail(new Error(`${method} got no answer`)); }, 30_000);
    waiting.set(id, { done: (value) => { clearTimeout(timer); done(value); }, fail: (error) => { clearTimeout(timer); fail(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression: string) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result?.value;
  };
  await send("Page.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  return {
    send,
    evaluate,
    api: () => api.slice(),
    async until(condition, what, timeoutMs = 45_000) {
      const end = Date.now() + timeoutMs;
      for (;;) {
        if (await evaluate(condition).catch(() => false)) return;
        if (Date.now() > end) {
          const state = await evaluate(`({ path: location.pathname + location.search, alert: document.querySelector('[role="alert"]')?.textContent ?? '', text: document.body.textContent.replace(/\\s+/g, ' ').slice(0, 400) })`).catch(() => null);
          throw new Error(`${what} never happened: ${JSON.stringify(state)}`);
        }
        await delay(250);
      }
    },
    async shoot(file) {
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(file, Buffer.from(data, "base64"));
      screenshots.push(file);
    },
    async close() {
      socket.close();
      if (chrome.exitCode === null) chrome.kill();
      await Promise.race([ended, delay(5_000)]);
    },
  };
}

const shot = (page: Page, name: string) => {
  const file = `${shotPrefix}-${String(++shotIndex).padStart(2, "0")}-${name}.png`;
  return page.shoot(file).then(() => file);
};

/** React owns the field's value, so the prototype setter plus a bubbling input event is what its onChange reads. */
const fill = (page: Page, selector: string, value: string) => page.evaluate(
  `(() => { const field = document.querySelector(${JSON.stringify(selector)}); if (!field) return false;`
  + ` Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, ${JSON.stringify(value)});`
  + ` field.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`,
);

const pressSubmit = (page: Page) => page.evaluate(
  `(() => { const button = document.querySelector('form button[type="submit"]'); if (!button || button.disabled) return false; button.click(); return true; })()`,
);

const sessionState = (page: Page) => page.evaluate(
  "fetch('/api/auth/session', { credentials: 'same-origin' }).then((r) => r.json().then((body) => ({ status: r.status, body })))",
);

/** /download's link opens the signup form, creates the account, and lands in the app. */
async function trustedBrowserFlow(page: Page, url: string, email: string) {
  await page.send("Page.navigate", { url: `${url}/download` });
  await page.until(`location.pathname === '/download' && Boolean([...document.querySelectorAll('a')].find((link) => link.getAttribute('href') === '/pair?action=signup'))`, "Start in browser on /download");
  const link = await page.evaluate(`(() => { const found = [...document.querySelectorAll('a')].find((candidate) => candidate.getAttribute('href') === '/pair?action=signup');
    return { href: found.getAttribute('href'), text: found.textContent.trim() }; })()`);
  assert.equal(link.href, "/pair?action=signup");
  pass("/download offers Start in browser at /pair?action=signup", link);
  await shot(page, "download");

  await page.evaluate(`[...document.querySelectorAll('a')].find((candidate) => candidate.getAttribute('href') === '/pair?action=signup').click(); true`);
  await page.until(`location.pathname === '/pair' && location.search.includes('action=signup')`, "the pair page with action=signup");
  const session = await sessionState(page);
  assert.equal(session.status, 200, `the fixture trusts this browser: ${JSON.stringify(session)}`);
  assert.notEqual(session.body.trust, "service");
  const form = await page.evaluate(`({ heading: document.querySelector('h1')?.textContent?.trim() ?? '',
    emailVisible: Boolean(document.querySelector('#account-email')?.getBoundingClientRect().height),
    gate: document.body.textContent.includes('This browser is already connected.') })`);
  assert.equal(form.emailVisible, true, "the account form shows in a browser the server trusts");
  assert.equal(form.gate, false, "the already-connected card never replaces the form the link asked for");
  assert.equal(form.heading, "Create your account");
  pass("Start in browser shows the signup form to a browser the server already trusts", { session: session.body, ...form });
  await shot(page, "signup-form");

  await fill(page, "#account-email", email);
  await fill(page, "#account-password", PASSWORD);
  await page.until(`document.querySelector('form button[type="submit"]')?.disabled === false`, "the Create account button to enable");
  assert.equal(await pressSubmit(page), true);
  await page.until(`location.pathname === '/app' && Boolean(document.querySelector('[data-look="app"], [data-welcome]'))`, "the app after creating the account");
  const signedIn = await sessionState(page);
  console.log("DEBUG after signup", JSON.stringify({ signedIn, api: page.api() }));
  assert.equal(signedIn.status, 200, JSON.stringify({ signedIn, api: page.api() }));
  pass("a new account lands on /app, not the landing page", { session: signedIn.body });
  await shot(page, "app-after-signup");
}

/** An ordinary browser the server does not trust: sign up, sign out, sign in, and the already-connected card. */
async function ordinaryBrowserFlow(page: Page, url: string, email: string) {
  await page.send("Page.navigate", { url: `${url}/download` });
  await page.until(`location.pathname === '/download' && Boolean([...document.querySelectorAll('a')].find((link) => link.getAttribute('href') === '/pair?action=signup'))`, "Start in browser on /download");
  await page.evaluate(`[...document.querySelectorAll('a')].find((candidate) => candidate.getAttribute('href') === '/pair?action=signup').click(); true`);
  await page.until(`location.pathname === '/pair' && Boolean(document.querySelector('#account-email'))`, "the account form on /pair");
  await fill(page, "#account-email", email);
  await fill(page, "#account-password", PASSWORD);
  await page.until(`document.querySelector('form button[type="submit"]')?.disabled === false`, "the Create account button to enable");
  assert.equal(await pressSubmit(page), true);
  await page.until(`location.pathname === '/app' && Boolean(document.querySelector('[data-look="app"], [data-welcome]'))`, "the app after creating the account");
  pass("an ordinary browser creates its account and lands on /app");
  await shot(page, "app-after-signup");

  await page.send("Network.clearBrowserCookies");
  await page.send("Page.navigate", { url: `${url}/pair` });
  await page.until(`location.pathname === '/pair' && Boolean(document.querySelector('#account-email'))`, "the sign-in form on /pair");
  const form = await page.evaluate(`({ heading: document.querySelector('h1')?.textContent?.trim() ?? '',
    gate: document.body.textContent.includes('This browser is already connected.') })`);
  assert.equal(form.heading, "Welcome back", "without a session, /pair asks for a sign-in");
  assert.equal(form.gate, false);
  pass("a browser with no session gets the sign-in form", form);
  await shot(page, "signin-form");

  await fill(page, "#account-email", email);
  await fill(page, "#account-password", PASSWORD);
  await page.until(`document.querySelector('form button[type="submit"]')?.disabled === false`, "the Sign in button to enable");
  assert.equal(await pressSubmit(page), true);
  await page.until(`location.pathname === '/app' && Boolean(document.querySelector('[data-look="app"], [data-welcome]'))`, "the app after signing in");
  pass("the same account signs in and lands on /app");
  await shot(page, "app-after-login");

  await page.send("Page.navigate", { url: `${url}/pair` });
  await page.until(`location.pathname === '/pair'`, "the pair page");
  const beforeCard = await sessionState(page);
  const panel = await page.evaluate(`({ heading: document.querySelector('h1')?.textContent?.trim() ?? '', gate: document.body.textContent.includes('This browser is already connected.') })`);
  console.log("DEBUG before card", JSON.stringify({ beforeCard, panel, api: page.api().slice(-6) }));
  await page.until(`document.body.textContent.includes('This browser is already connected.')`, "the already-connected card");
  const card = await page.evaluate(`(() => { const open = [...document.querySelectorAll('a')].find((candidate) => candidate.textContent.includes('Open the app'));
    return { open: open?.getAttribute('href') ?? null }; })()`);
  assert.equal(card.open, "/app");
  pass("a signed-in browser's card offers Open the app at /app", card);
  await shot(page, "already-connected");
  await page.evaluate(`[...document.querySelectorAll('a')].find((candidate) => candidate.textContent.includes('Open the app')).click(); true`);
  await page.until(`location.pathname === '/app' && Boolean(document.querySelector('[data-look="app"], [data-welcome]'))`, "the app from the already-connected card");
  pass("Open the app reaches /app");
}

const build = join(root, "dist");
if (!existsSync(join(build, "index.html"))) throw new Error("Run pnpm build first: this check qualifies the built dist/ bundle");
mkdirSync(evidenceDir, { recursive: true });
const email = `start-in-browser-${Date.now()}@example.com`;
const fixtures: Array<{ label: string; info: VerificationServer["info"] }> = [];
const profile = mkdtempSync(join(tmpdir(), "omb-start-in-browser-chrome-"));
let page: Page | undefined;
try {
  page = await openChrome(profile);
  const trusted = await launchVerificationServer({ OMB_DEV_TRUST_LOCAL_BROWSER: "1" }, undefined, undefined, undefined, undefined, undefined, [], undefined, build);
  try {
    fixtures.push({ label: "trusted-browser", info: trusted.info });
    shotPrefix = join(evidenceDir, "start-in-browser-trusted");
    await trustedBrowserFlow(page, trusted.info.url, email);
  } finally {
    await trusted.close();
  }
  const ordinary = await launchVerificationServer({ OMB_DEV_TRUST_LOCAL_BROWSER: "0" }, undefined, undefined, undefined, undefined, undefined, [], undefined, build);
  try {
    fixtures.push({ label: "ordinary-browser", info: ordinary.info });
    shotPrefix = join(evidenceDir, "start-in-browser-ordinary");
    await ordinaryBrowserFlow(page, ordinary.info.url, `${email.split("@")[0]}-again@example.com`);
  } finally {
    await ordinary.close();
  }
} finally {
  await page?.close().catch(() => {});
  await delay(500);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch (error) {
    console.error(`Chrome's throwaway profile was left behind: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const record = join(evidenceDir, `start-in-browser-${Date.now()}-${process.pid}.json`);
writeFileSync(record, JSON.stringify({ ok: true, build, chrome: CHROME, platform: process.platform, fixtures, steps: evidence, screenshots }, null, 2));
console.log(JSON.stringify({ ok: true, record, screenshots }, null, 2));
