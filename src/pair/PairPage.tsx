import { useEffect, useState } from "react";
import { ArrowLeft, Cpu, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { DesktopWorkspaceSwitcher } from "../components/DesktopWorkspaceSwitcher";
import { productName } from "../lib/brand";

import {
  defaultDeviceLabel,
  isConnected,
  loginWithPassword,
  newAttemptId,
  pairWithCode,
  readSessionState,
  reasonWorthShowing,
  rememberedTeamSignIn,
  signUpWithPassword,
  startEmailSignIn,
  verifyEmailSignIn,
  type EnvironmentDescriptor,
  type SessionState,
} from "../lib/session";
import { pairedDestination } from "../lib/phone-pairing";
import { t } from "../lib/i18n";
import { formatPairingCode, PAIRING_INPUT_PROBLEM_KEY, readPairingInput } from "../../shared/pairing-code";
import { isPrivateHost } from "../../shared/private-host";
import { serverFetch } from "../lib/relay-server";

const input = "mt-1.5 w-full rounded-lg border border-white/15 bg-[#1F1F1F] px-3 py-2.5 text-sm text-white placeholder:text-[#71717a] outline-none transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#3ecf8e] focus-visible:ring-2 focus-visible:ring-[#3ecf8e]/40";
const button = "button-md mt-6 w-full rounded-lg bg-[#3ecf8e] px-3 py-2.5 text-black transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3ecf8e]";
const fieldLabel = "title-4 mt-4 block text-[#d4d4d8]";

/** Only the desktop app pairs from a link at once; a browser asks, so a sent link cannot sign it in unseen. */
export function pairsAutomatically(initialCode: string | null, desktop = typeof window !== "undefined" && Boolean(window.ogb?.workspaces)): boolean {
  return Boolean(initialCode) && desktop;
}

export function pairIntro({ mode, sent, email, cloudHome }: { mode: "email" | "code" | null; sent: boolean; email: string; cloudHome: boolean }): string {
  if (mode === "email") return sent ? t("pair.intro.emailSent", { email }) : t("pair.intro.email");
  if (cloudHome) return t("pair.intro.cloud", { app: productName(), open: t("cloudHome.connect"), section: t("settings.section.cloudAccount") });
  return t("pair.intro.code");
}

/** The sentence for a wrong kind of code (an email's sign-in code, an old six-digit code, a script key), else null. */
export function codeProblem(code: string): string | null {
  const read = readPairingInput(code);
  return read.kind === "wrong" && read.problem !== "notACode" ? t(PAIRING_INPUT_PROBLEM_KEY[read.problem]) : null;
}

export function codeReady(code: string): boolean {
  const kind = readPairingInput(code).kind;
  return kind === "code" || kind === "credential";
}

/** The phone app opens this server with the code already filled in. */
export function openInAppLink(origin: string, code: string): string {
  const read = readPairingInput(code);
  const filled = read.kind === "code" ? `&code=${encodeURIComponent(formatPairingCode(read.code))}` : "";
  return `openmausbot://pair?address=${encodeURIComponent(origin)}${filled}`;
}

/** Plain http to the open internet: the session cookie and every chat would cross it readable. */
export function unencryptedPublic(where: { protocol: string; hostname: string }): boolean {
  return where.protocol === "http:" && !isPrivateHost(where.hostname);
}

/** A team's Cloud: the person's team page on MausBot Cloud, as their signed-in session told this browser (never before
 * sign-in), where they open it again. Only an https page (or a loopback fixture's). */
export function teamPage(environment: EnvironmentDescriptor | null, remembered: string | null = rememberedTeamSignIn()): string | null {
  if (!environment?.capabilities.cloudTeam || typeof remembered !== "string") return null;
  try {
    const url = new URL(remembered);
    const loopback = url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    return (url.protocol === "https:" || loopback) && !url.username && !url.password && !url.hash ? url.href : null;
  } catch { return null; }
}

export function pairTitle(environment: EnvironmentDescriptor | null, mode: "email" | "code" | null): string {
  if (environment?.capabilities.cloudTeam) return environment.label;
  if (environment?.capabilities.cloudHome) return t("pair.myCloud");
  return t(mode === "email" ? "pair.signInTo" : "pair.connectTo", { name: environment?.label ?? t("pair.thisMr.bot", { app: productName() }) });
}

/** A team's page whose session ended because its person is no longer in the team: one sentence, nothing that can't work. */
export function TeamLeftPage({ team }: { team: string | null }) {
  return <main data-team-left className="flex min-h-screen items-center justify-center bg-app px-6 text-ink">
    <p role="status" className="max-w-[420px] text-[16px]">{t("homeLine.left", { name: team ?? t("pair.thisMr.bot", { app: productName() }) })}</p>
  </main>;
}

function initialActionFromLocation(): "login" | "signup" {
  if (typeof location === "undefined" || typeof location.search !== "string") return "login";
  const params = new URLSearchParams(location.search);
  return params.get("action") === "signup" || params.get("mode") === "signup" ? "signup" : "login";
}

function appDestination(): string {
  const dest = pairedDestination(typeof location !== "undefined" ? location.search : "");
  if (dest === "/" && typeof window !== "undefined" && !window.ogb) return "/app";
  return dest;
}

export function PairPage({ initialCode, initialEmail = null, reason }: { initialCode: string | null; initialEmail?: string | null; reason?: string }) {
  const [code, setCode] = useState(initialCode ?? "");
  const [label, setLabel] = useState(defaultDeviceLabel());
  const [environment, setEnvironment] = useState<EnvironmentDescriptor | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState(() => newAttemptId());
  const [mode, setMode] = useState<"account" | "email" | "code">(initialCode ? "code" : initialEmail ? "email" : "account");
  const [accountAction, setAccountAction] = useState<"login" | "signup">(initialActionFromLocation);
  const [showAccountFormAnyway, setShowAccountFormAnyway] = useState(() => initialActionFromLocation() === "signup");
  const [email, setEmail] = useState(initialEmail ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [signupKeys, setSignupKeys] = useState({ groq: "", gemini: "", openrouter: "", buffer: "" });
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [opening, setOpening] = useState(() => pairsAutomatically(initialCode));

  useEffect(() => {
    if (!opening || !initialCode) return;
    let active = true;
    void pairWithCode({ code: initialCode, label, attemptId }).then((result) => {
      if (!active) return;
      if (result.ok) { location.replace(pairedDestination(location.search)); return; }
      setOpening(false);
      setError(result.error);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void serverFetch("/.well-known/openmausbot/environment")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: EnvironmentDescriptor | null) => {
        setEnvironment(d);
      })
      .catch(() => {
        setEnvironment(null);
      });
    void readSessionState().then(setSession);
  }, []);

  const connected = isConnected(session);
  const emailOffered = environment?.capabilities.emailSignIn === true;
  const cloudHome = environment?.capabilities.cloudHome === true;
  const ownServer = !cloudHome && environment?.capabilities.cloudTeam !== true;
  const problem = codeProblem(code);
  const where = typeof location !== "undefined" && typeof location.protocol === "string" ? location : null;

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await pairWithCode({ code, label, attemptId });
    setBusy(false);
    if (result.ok) {
      location.replace(appDestination());
      return;
    }
    setError(result.error);
  }

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = sent ? await verifyEmailSignIn({ email, code: otp, label }) : await startEmailSignIn(email);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (sent) {
      location.replace(appDestination());
      return;
    }
    setSent(true);
  }

  async function submitAccount(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = accountAction === "login"
      ? await loginWithPassword({ email, password, label })
      : await signUpWithPassword({ email, password, label, keys: signupKeys });
    setBusy(false);
    if (result.ok) {
      location.replace(appDestination());
      return;
    }
    setError(result.error);
  }

  function switchMode(next: "account" | "email" | "code") {
    setMode(next);
    setError(null);
  }

  const emailTrimmed = email.trim();
  const emailValid = emailTrimmed.includes("@") && emailTrimmed.includes(".");

  return (
    <div className="mrbot-landing min-h-screen bg-[#000000] px-4 py-6 text-white antialiased selection:bg-[#3ecf8e]/30 selection:text-white sm:px-6">
      <div className="mx-auto flex max-w-5xl items-center justify-between">
        <a
          href="/"
          className="caption-1 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#181818] px-3 py-1.5 text-[#a1a1aa] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <ArrowLeft size={14} />
          Back to home
        </a>
        <a
          href="/download"
          className="caption-1 rounded-full border border-white/10 bg-[#181818] px-3 py-1.5 text-[#a1a1aa] transition-colors duration-300 hover:text-white"
        >
          Downloads
        </a>
      </div>

      <main className="mx-auto mt-10 grid w-full max-w-5xl items-start gap-8 lg:grid-cols-[1.05fr_1fr]">
        <div className="absolute left-3 top-12 max-w-[280px]"><DesktopWorkspaceSwitcher /></div>

        {/* Left panel: Value proposition, free AI models, and daily/weekly limits */}
        <aside className="hidden rounded-2xl border border-white/10 bg-[#181818] p-8 lg:block">
          <div className="flex items-center gap-3">
            <img src="/app-icon.svg" alt="Mr.bot" width={40} height={40} className="rounded-lg object-cover" />
            <span className="caption-3 rounded-full border border-[#3ecf8e]/30 bg-[#1F1F1F] px-3 py-1 text-[#3ecf8e]">
              Free starter access included
            </span>
          </div>

          <h2 className="heading-3 mt-6 bg-gradient-to-r from-[#FFFFFF] to-[#9B9B9B] bg-clip-text text-transparent">
            Your AI workspace across phone and desktop
          </h2>
          <p className="body-6 mt-3 text-[#a1a1aa]">
            Create an account to chat, study with the interactive whiteboard, edit vertical videos, and automate posts 24/7.
          </p>

          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#1F1F1F] p-4">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#272727] text-[#3ecf8e]">
                <Cpu size={18} />
              </div>
              <div>
                <h3 className="title-3 text-white">Select any AI model</h3>
                <p className="caption-2 mt-1 text-[#a1a1aa]">
                  New accounts start with shared access to FreeLLMAPI, Groq, Gemini, and OpenRouter models.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#1F1F1F] p-4">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#272727] text-[#3ecf8e]">
                <Sparkles size={18} />
              </div>
              <div>
                <h3 className="title-3 text-white">15/day and 50/week free quota</h3>
                <p className="caption-2 mt-1 text-[#a1a1aa]">
                  Use the built in daily and weekly allowance for free, or add your own API keys for unlimited runs.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#1F1F1F] p-4">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#272727] text-[#3ecf8e]">
                <ShieldCheck size={18} />
              </div>
              <div>
                <h3 className="title-3 text-white">Pay locally in ETB</h3>
                <p className="caption-2 mt-1 text-[#a1a1aa]">
                  Upgrade anytime with CBE Birr or Telebirr receipt verification, with no foreign card required.
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* Right panel: Auth card */}
        <div className="mx-auto w-full max-w-md rounded-2xl border border-white/10 bg-[#181818] p-6 sm:p-8 lg:max-w-none">
          <div className="mb-6 flex items-center gap-3">
            <img src="/app-icon.svg" alt="Mr.bot" width={36} height={36} className="rounded-lg object-cover" />
            <div>
              <span className="caption-3 text-[#3ecf8e]">Mr.bot Account</span>
              {opening ? null : (
                <h1 className="heading-5 text-white">
                  {mode === "account"
                    ? accountAction === "login"
                      ? "Welcome back"
                      : "Create your account"
                    : pairTitle(environment, mode === "email" ? "email" : "code")}
                </h1>
              )}
            </div>
          </div>

          {where && unencryptedPublic(where) ? (
            <p role="alert" className="mb-4 rounded-lg border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-200">
              {t("pair.notEncrypted")}
            </p>
          ) : null}

          {opening ? (
            <p role="status" className="title-1 text-white">
              {cloudHome ? t("pair.openingCloud") : t("pair.connectingTo", { name: environment?.label ?? t("pair.thisMr.bot") })}
            </p>
          ) : (
            <>
              <p className="body-6 text-[#a1a1aa]">
                {environment && !cloudHome ? `${t("pair.version", { version: environment.version, platform: environment.platform })} ` : ""}
                {mode === "account"
                  ? accountAction === "login"
                    ? "Sign in with your Mr.bot email and password to open your workspace."
                    : "Create your Mr.bot account. Add API keys below or configure them later in Settings."
                  : pairIntro({ mode, sent, email, cloudHome })}
              </p>

              {reasonWorthShowing(reason) && !connected ? (
                <p className="caption-2 mt-3 text-[#a1a1aa]">{reasonWorthShowing(reason)}</p>
              ) : null}

              {error && cloudHome && initialCode ? (
                <p className="caption-2 mt-3 text-[#a1a1aa]">
                  {t("pair.expired", { app: productName(), open: t("cloudHome.connect"), section: t("settings.section.cloudAccount") })}
                </p>
              ) : null}

              {!connected && teamPage(environment) ? (
                <div data-team-sign-in className="mt-4 flex flex-col items-start gap-2">
                  <a
                    href={teamPage(environment)!}
                    className="button-md inline-flex items-center rounded-lg bg-[#3ecf8e] px-3 py-2 text-black"
                  >
                    {t("pair.team.open", { team: environment!.label })}
                  </a>
                  <p className="caption-2 text-[#a1a1aa]">{t("pair.team.openHint")}</p>
                </div>
              ) : null}
            </>
          )}

          {opening ? null : connected && !showAccountFormAnyway ? (
            <div className="mt-6 rounded-xl border border-[#3ecf8e]/30 bg-[#1F1F1F] p-4">
              <p className="body-5 text-white">
                {t("pair.alreadyConnected")}{" "}
                <a href={typeof window !== "undefined" && !window.ogb ? "/app" : "/"} className="text-[#3ecf8e] underline">
                  {t("pair.openApp")}
                </a>
              </p>
              <button
                type="button"
                onClick={() => { setShowAccountFormAnyway(true); setAccountAction("signup"); setError(null); }}
                className="mt-2 text-[12px] text-[#a1a1aa] underline-offset-2 hover:text-white hover:underline"
              >
                Sign in or create an account instead
              </button>
            </div>
          ) : mode === "account" ? (
            <form onSubmit={submitAccount} noValidate>
              <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#1F1F1F] p-1">
                <button
                  type="button"
                  onClick={() => { setAccountAction("login"); setError(null); }}
                  className={`button-sm rounded-lg px-3 py-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    accountAction === "login" ? "bg-[#3ecf8e] text-black" : "text-[#a1a1aa] hover:text-white"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => { setAccountAction("signup"); setError(null); }}
                  className={`button-sm rounded-lg px-3 py-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    accountAction === "signup" ? "bg-[#3ecf8e] text-black" : "text-[#a1a1aa] hover:text-white"
                  }`}
                >
                  Create account
                </button>
              </div>

              <label className={fieldLabel} htmlFor="account-email">Email address</label>
              <input
                id="account-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
                className={input}
              />
              {emailTrimmed.length > 0 && !emailValid ? (
                <p className="caption-5 mt-1 text-[#a1a1aa]">Enter a valid email address.</p>
              ) : null}

              <label className={fieldLabel} htmlFor="account-password">Password</label>
              <div className="relative">
                <input
                  id="account-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={accountAction === "signup" ? "At least 6 characters" : "Enter your password"}
                  autoComplete={accountAction === "login" ? "current-password" : "new-password"}
                  className={`${input} pr-10`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-[55%] -translate-y-1/2 rounded p-1 text-[#a1a1aa] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3ecf8e]"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {accountAction === "signup" ? (
                <details className="mt-4 rounded-xl border border-white/10 bg-[#1F1F1F] p-3">
                  <summary className="title-4 cursor-pointer text-white">
                    Optional API keys (add now or later in Settings)
                  </summary>
                  <div className="mt-3 space-y-2">
                    <label className={fieldLabel} htmlFor="signup-groq">Groq API Key</label>
                    <input id="signup-groq" type="password" value={signupKeys.groq} onChange={(e) => setSignupKeys((k) => ({ ...k, groq: e.target.value }))} placeholder="gsk_..." className={input} />
                    <label className={fieldLabel} htmlFor="signup-gemini">Gemini API Key</label>
                    <input id="signup-gemini" type="password" value={signupKeys.gemini} onChange={(e) => setSignupKeys((k) => ({ ...k, gemini: e.target.value }))} placeholder="AIza... or AQ..." className={input} />
                    <label className={fieldLabel} htmlFor="signup-openrouter">OpenRouter API Key</label>
                    <input id="signup-openrouter" type="password" value={signupKeys.openrouter} onChange={(e) => setSignupKeys((k) => ({ ...k, openrouter: e.target.value }))} placeholder="sk-or-v1-..." className={input} />
                    <label className={fieldLabel} htmlFor="signup-buffer">Buffer API Key (TikTok, IG, YouTube)</label>
                    <input id="signup-buffer" type="password" value={signupKeys.buffer} onChange={(e) => setSignupKeys((k) => ({ ...k, buffer: e.target.value }))} placeholder="Buffer access token" className={input} />
                  </div>
                </details>
              ) : null}

              {error ? (
                <p role="alert" className="body-6 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200">
                  {error}
                </p>
              ) : null}

              <button type="submit" disabled={busy || !emailValid || !password} className={button}>
                {busy ? "Please wait..." : accountAction === "login" ? "Sign in" : "Create account"}
              </button>

              <button
                type="button"
                onClick={() => switchMode("code")}
                className="caption-1 mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#1F1F1F] px-3 py-2 text-[#d4d4d8] transition-colors duration-300 hover:border-white/25 hover:text-white"
              >
                <KeyRound size={14} />
                {t("pair.useCode")}
              </button>
            </form>
          ) : mode === "email" ? (
            <form onSubmit={submitEmail}>
              <label className={fieldLabel} htmlFor="signin-email">
                {t("cloudBuy.signIn.email")}
              </label>
              <input
                id="signin-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSent(false);
                  setOtp("");
                }}
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
                className={input}
              />
              {sent ? (
                <>
                  <label className={fieldLabel} htmlFor="signin-code">
                    {t("pair.emailCode")}
                  </label>
                  <input
                    id="signin-code"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="12345678"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    spellCheck={false}
                    className={`${input} font-mono text-base tracking-[0.12em]`}
                  />
                  <label className={fieldLabel} htmlFor="signin-label">
                    {t("pair.deviceLabel")}
                  </label>
                  <input id="signin-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} className={input} />
                </>
              ) : null}
              {error ? (
                <p role="alert" className="body-6 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200">
                  {error}
                </p>
              ) : null}
              <button type="submit" disabled={busy || !email.includes("@") || (sent && otp.replace(/\D/g, "").length < 8)} className={button}>
                {t(busy ? (sent ? "pair.signingIn" : "pair.sending") : sent ? "pair.signIn" : "cloudBuy.signIn.send")}
              </button>
              {sent ? (
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="caption-1 mt-3 inline-flex w-full items-center justify-center rounded-lg border border-white/10 bg-[#1F1F1F] px-3 py-2 text-[#d4d4d8] transition-colors hover:border-white/25 hover:text-white"
                >
                  {t("pair.resend")}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => switchMode("code")}
                className="caption-1 mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#1F1F1F] px-3 py-2 text-[#d4d4d8] transition-colors hover:border-white/25 hover:text-white"
              >
                <KeyRound size={14} />
                {t("pair.useCode")}
              </button>
              <button
                type="button"
                onClick={() => switchMode("account")}
                className="caption-1 mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#1F1F1F] px-3 py-2 text-[#d4d4d8] transition-colors hover:border-white/25 hover:text-white"
              >
                <Lock size={14} />
                Sign in with password instead
              </button>
            </form>
          ) : (
            <form onSubmit={submitCode}>
              <label className={fieldLabel} htmlFor="pair-code">
                {t("pair.code")}
              </label>
              <input
                id="pair-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setAttemptId(newAttemptId());
                }}
                placeholder="XXXX-XXXX-XXXX"
                aria-describedby={initialCode && code === initialCode ? "pair-code-from-link" : undefined}
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                className={`${input} font-mono text-base tracking-[0.12em]`}
              />
              {initialCode && code === initialCode ? (
                <p id="pair-code-from-link" className="caption-2 mt-1.5 text-[#a1a1aa]">{t("pair.fromLink")}</p>
              ) : null}
              <label className={fieldLabel} htmlFor="pair-label">
                {t("pair.deviceLabel")}
              </label>
              <input id="pair-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} className={input} />
              {problem ? (
                <p role="alert" className="body-6 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200">{problem}</p>
              ) : error ? (
                <p role="alert" className="body-6 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200">{error}</p>
              ) : null}
              <button type="submit" disabled={busy || !codeReady(code)} className={button}>
                {t(busy ? "pair.connecting" : "pair.connect")}
              </button>
              {where?.origin ? (
                <p className="caption-2 mt-3 text-[#a1a1aa]">
                  {t("pair.onPhone")}{" "}
                  <a href={openInAppLink(where.origin, code)} className="text-[#3ecf8e] underline">{t("pair.openInApp", { app: productName() })}</a>
                </p>
              ) : null}
              {ownServer ? (
                <p className="caption-2 mt-3 text-[#a1a1aa]">
                  {t("pair.noCode")} <code className="select-all rounded bg-[#1F1F1F] px-1.5 py-0.5 text-xs text-white">npx openmausbot pair</code>
                </p>
              ) : null}
              {emailOffered ? (
                <button
                  type="button"
                  onClick={() => switchMode("email")}
                  className="caption-1 mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#1F1F1F] px-3 py-2 text-[#d4d4d8] transition-colors hover:border-white/25 hover:text-white"
                >
                  <Mail size={14} />
                  {t("pair.useEmail")}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => switchMode("account")}
                className="caption-1 mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#1F1F1F] px-3 py-2 text-[#d4d4d8] transition-colors hover:border-white/25 hover:text-white"
              >
                <Lock size={14} />
                Sign in or create account with password
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
