import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Globe,
  Monitor,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

export interface DownloadItemInfo {
  available: boolean;
  filename: string | null;
  url: string | null;
  sizeBytes: number | null;
}

const GITHUB_RELEASES = "https://github.com/Mrcutekiller/Mr.bot/releases/latest";

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function versionFromFilename(filename: string | null | undefined): string | null {
  return filename?.match(/(\d+\.\d+\.\d+)/)?.[1] ?? null;
}

function PrimaryDownloadButton({
  href,
  filename,
  labelUnavailable,
}: {
  href: string | null;
  filename: string;
  labelUnavailable: string;
}) {
  if (!href) {
    return (
      <div className="mt-6">
        <span className="button-md inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-[#71717a]">
          <Download size={18} />
          {labelUnavailable}
        </span>
        <a
          href={GITHUB_RELEASES}
          target="_blank"
          rel="noreferrer"
          className="caption-2 mt-3 flex w-fit items-center gap-1.5 text-[#a1a1aa] underline-offset-4 transition-colors hover:text-white hover:underline"
        >
          Get the installer from GitHub
          <ArrowRight size={13} />
        </a>
      </div>
    );
  }

  return (
    <a
      href={href}
      download={filename}
      className="button-md mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#3ecf8e] px-4 py-3 text-black transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3ecf8e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#181818]"
    >
      <Download size={18} />
      Download for Windows
    </a>
  );
}

export function DownloadCards({
  lang,
  windows,
  android,
  windowsHref,
  windowsFilename,
}: {
  lang: "en" | "am";
  windows?: DownloadItemInfo;
  android?: DownloadItemInfo;
  windowsHref: string | null;
  windowsFilename: string;
}) {
  const isAm = lang === "am";
  const version = versionFromFilename(windows?.filename ?? windowsFilename);
  const size = formatBytes(windows?.sizeBytes ?? null);
  const androidHref = android?.available && android.url ? android.url : null;

  return (
    <div className="mx-auto mt-8 max-w-2xl">
      <article className="rounded-2xl border border-white/10 bg-[#181818] p-6 transition-colors duration-300 hover:border-white/25 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-lg bg-[#272727] text-white">
              <Monitor size={22} />
            </div>
            <div>
              <h3 className="title-1 text-white">Windows PC (.exe)</h3>
              <p className="caption-2 text-[#a1a1aa]">
                {isAm ? "Windows 10 እና 11 (64 ቢት)" : "Windows 10 and 11 (64 bit)"}
              </p>
            </div>
          </div>
          {version ? (
            <span className="caption-3 rounded-full border border-white/10 bg-[#272727] px-3 py-1 font-mono text-[#d4d4d8]">
              v{version}
            </span>
          ) : null}
        </div>

        <p className="body-6 mt-4 text-[#d4d4d8]">
          {isAm
            ? "ሙሉ የWindows መተግበሪያ ከሲስተም ትሬይ፣ የፋይል አውቶሜሽን፣ የቪዲዮ ስቱዲዮ እና የወቅታዊ የጀርባ ስራዎች ጋር።"
            : "Full Windows desktop app with system tray, local file automation, vertical video studio, and scheduled background routines."}

        </p>

        {windows?.available && size ? (
          <p className="caption-2 mt-2 font-mono text-[#71717a]">
            {windows.filename} · {size}
          </p>
        ) : null}

        <PrimaryDownloadButton
          href={windowsHref}
          filename={windowsFilename}
          labelUnavailable={isAm ? "መጫኛው አሁን አይገኝም" : "Installer unavailable right now"}
        />

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-white/10 bg-black/40 p-3.5">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[#eab308]" aria-hidden="true" />
          <p className="caption-2 leading-relaxed text-[#a1a1aa]">
            {isAm
              ? "መጫኛው ገና በዲጂታል አልተፈረመም። Windows SmartScreen «Unknown publisher» ሊያሳይ ይችላል — More info ከዚያ Run anyway ይጫኑ።"
              : "The installer is not code-signed yet, so Windows SmartScreen may show \"Unknown publisher\". Choose More info, then Run anyway."}
          </p>
        </div>
      </article>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <article className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#181818] p-5 transition-colors duration-300 hover:border-white/25">
          <div>
            <div className="flex items-center gap-2.5">
              <Smartphone size={18} className="text-[#3ecf8e]" aria-hidden="true" />
              <h3 className="title-3 text-white">{isAm ? "Android (.apk)" : "Android (.apk)"}</h3>
            </div>
            <p className="caption-2 mt-2 leading-relaxed text-[#a1a1aa]">
              {isAm
                ? "ከኮምፒውተርዎ ጋር ተመሳሳይ ኢሜይል በመጠቀም ይግቡ — የእርስዎን የኮምፒውተር ሥራ ቦታ በስልክዎ ላይ ይከፍታል። መለያ የሌለው ከኮምፒውተር ሶፍትዌር ይመዝገቡ።"
                : "Sign in with the same email as your PC and your PC workspace opens on your phone. No account yet? Sign up in the PC software first."}
            </p>
          </div>
          {androidHref ? (
            <a
              href={androidHref}
              download={android?.filename ?? "Mr.bot.apk"}
              className="button-sm mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-white transition-colors duration-300 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3ecf8e]"
            >
              <Download size={15} />
              {isAm ? "APK አውርድ" : "Download APK"}
            </a>
          ) : (
            <span className="caption-2 mt-4 text-[#71717a]">
              {isAm ? "በቅርቡ ይገኛል" : "Not available yet"}
            </span>
          )}
        </article>

        <article className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#181818] p-5 transition-colors duration-300 hover:border-white/25">
          <div>
            <div className="flex items-center gap-2.5">
              <Globe size={18} className="text-[#3ecf8e]" aria-hidden="true" />
              <h3 className="title-3 text-white">{isAm ? "በብራውዘር" : "In the browser"}</h3>
            </div>
            <p className="caption-2 mt-2 leading-relaxed text-[#a1a1aa]">
              {isAm
                ? "ምንም ሳይጭኑ ወዲያውኑ ይጀምሩ — በስልክም በኮምፒውተርም።"
                : "Start now with nothing to install, on phone or computer."}
            </p>
          </div>
          <a
            href="/pair?action=signup"
            className="button-sm mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-white transition-colors duration-300 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3ecf8e]"
          >
            {isAm ? "በነፃ ይክፈቱ" : "Open in browser"}
            <ArrowRight size={15} />
          </a>
        </article>
      </div>
    </div>
  );
}

/** Dedicated /download minimal conversion page (Layout Type C). */
export function DownloadPageView({
  lang,
  windows,
  android,
  windowsHref,
  windowsFilename,
}: {
  lang: "en" | "am";
  windows?: DownloadItemInfo;
  android?: DownloadItemInfo;
  windowsHref: string | null;
  windowsFilename: string;
}) {
  const isAm = lang === "am";

  const steps = [
    {
      step: "01",
      title: isAm ? "መጫኛውን ያውርዱ" : "Download the installer",
      desc: isAm
        ? "የWindows EXE መጫኛውን ያውርዱ።"
        : "Grab the Windows EXE above. It is about 266 MB.",
    },
    {
      step: "02",
      title: isAm ? "ይጫኑት" : "Run it and allow it",
      desc: isAm
        ? "መጫኛውን ከፍተው SmartScreen «More info» ከዚያ «Run anyway» ይጫኑ።"
        : "Open the file. If SmartScreen appears, choose More info, then Run anyway.",
    },
    {
      step: "03",
      title: isAm ? "ይግቡ እና ይጀምሩ" : "Sign in and start",
      desc: isAm
        ? "ወደ መለያዎ ይግቡ እና የመጀመሪያ ስራዎን ይጀምሩ።"
        : "Sign in to your account and start your first routine.",
    },
  ];

  const requirements = isAm
    ? ["Windows 10 ወይም 11 (64 ቢት)", "4 GB RAM", "700 MB ነፃ ቦታ", "የኢንተርኔት ግንኙነት"]
    : ["Windows 10 or 11, 64 bit", "4 GB RAM", "700 MB free disk space", "An internet connection"];

  return (
    <div className="pb-16 pt-12 sm:pt-20">
      <div className="mx-auto max-w-[680px] text-center">
        <a
          href="/"
          className="caption-1 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#181818] px-3 py-1.5 text-[#a1a1aa] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <ArrowLeft size={14} />
          {isAm ? "ወደ መነሻ ገጽ ተመለስ" : "Back to overview"}
        </a>

        <h1 className="heading-1 mt-6 bg-gradient-to-r from-[#FFFFFF] to-[#9B9B9B] bg-clip-text text-transparent">
          {isAm ? "Mr.botን ለWindows ያውርዱ" : "Download Mr.bot for Windows"}
        </h1>

        <p className="body-3 mt-4 text-[#a1a1aa]">
          {isAm
            ? "የMr.bot የWindows መተግበሪያን ያውርዱ። በነፃ ይጀምሩ፣ ክሬዲት ካርድ አያስፈልግም።"
            : "The full desktop app, installed in about a minute. Free plan, no credit card."}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[#a1a1aa]">
          <span className="caption-2 inline-flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-[#3ecf8e]" aria-hidden="true" />
            {isAm ? "ነፃ መለያ" : "Free plan included"}
          </span>
          <span className="caption-2 inline-flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#3ecf8e]" aria-hidden="true" />
            {isAm ? "ካርድ አያስፈልግም" : "No credit card needed"}
          </span>
          <span className="caption-2 inline-flex items-center gap-1.5">
            <Monitor size={14} className="text-[#3ecf8e]" aria-hidden="true" />
            {isAm ? "Windows 10 እና 11" : "Windows 10 and 11"}
          </span>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-4xl">
        <DownloadCards
          lang={lang}
          windows={windows}
          android={android}
          windowsHref={windowsHref}
          windowsFilename={windowsFilename}
        />

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {steps.map((item) => (
            <div key={item.step} className="rounded-2xl border border-white/10 bg-[#181818] p-6">
              <span className="caption-3 font-mono text-[#3ecf8e]">{item.step}</span>
              <h2 className="title-3 mt-2 text-white">{item.title}</h2>
              <p className="body-6 mt-2 text-[#a1a1aa]">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-2xl border border-white/10 bg-[#181818] p-6">
          <h2 className="title-3 text-white">{isAm ? "የሲስተም መስፈርቶች" : "System requirements"}</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {requirements.map((req) => (
              <li key={req} className="caption-2 flex items-start gap-2 text-[#d4d4d8]">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#3ecf8e]" aria-hidden="true" />
                <span>{req}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
