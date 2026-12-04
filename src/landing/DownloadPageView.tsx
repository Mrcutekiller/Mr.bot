import { ArrowLeft, ArrowRight, CheckCircle2, Download, Globe, Monitor, ShieldCheck, Smartphone } from "lucide-react";

export interface DownloadItemInfo {
  available: boolean;
  filename: string | null;
  url: string | null;
  sizeBytes: number | null;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export function DownloadCards({
  lang,
  android,
  windows,
  androidHref,
  windowsHref,
  androidFilename,
  windowsFilename,
}: {
  lang: "en" | "am";
  android?: DownloadItemInfo;
  windows?: DownloadItemInfo;
  androidHref: string;
  windowsHref: string | null;
  androidFilename: string;
  windowsFilename: string;
}) {
  const isAm = lang === "am";

  return (
    <div className="mt-8 grid gap-6 sm:grid-cols-2">
      {/* Android APK Card — outer rounded-2xl, padding 24px (p-6), inner rounded-lg */}
      <article className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#181818] p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-[#3ecf8e]/50">
        <div>
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-lg bg-[#272727] text-[#3ecf8e]">
              <Smartphone size={22} />
            </div>
            <div>
              <h3 className="title-1 text-white">Android App (.apk)</h3>
              <p className="caption-2 text-[#a1a1aa]">
                {android?.available && android.sizeBytes && android.sizeBytes >= 1024 * 1024
                  ? `${android.filename} · ${formatBytes(android.sizeBytes)}`
                  : "Android 10 and newer"}
              </p>
            </div>
          </div>
          <p className="body-6 mt-4 text-[#d4d4d8]">
            {isAm
              ? "ኮምፒውተር አያስፈልግም። AI ውይይት፣ የጥናት ዋይትቦርድ፣ የቪዲዮ አርትዖት እና 24/7 አውቶሜሽን በቀጥታ ከስልክዎ ይጠቀሙ።"
              : "Use AI chat, the interactive Study Whiteboard, video captioning, and 24/7 background routines straight from your Android phone."}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={androidHref}
            download={androidFilename}
            className="button-md inline-flex items-center gap-2 rounded-lg bg-[#3ecf8e] px-3 py-2 text-black transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3ecf8e]"
          >
            <Download size={16} />
            {isAm ? "APK አውርድ" : "Download APK"}
          </a>
          <a
            href="/pair"
            className="button-sm inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#1F1F1F] px-3 py-2 text-white transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-white/30 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            {isAm ? "በስልክ ይጠቀሙ" : "Open web app"}
          </a>
        </div>
      </article>

      {/* Windows PC Card */}
      <article className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#181818] p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-white/30">
        <div>
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-lg bg-[#272727] text-white">
              <Monitor size={22} />
            </div>
            <div>
              <h3 className="title-1 text-white">Windows PC (.exe)</h3>
              <p className="caption-2 text-[#a1a1aa]">
                {windows?.available && windows.sizeBytes && windows.sizeBytes >= 1024 * 1024
                  ? `${windows.filename} · ${formatBytes(windows.sizeBytes)}`
                  : "Windows 10 and 11 (64 bit)"}
              </p>
            </div>
          </div>
          <p className="body-6 mt-4 text-[#d4d4d8]">
            {isAm
              ? "ሙሉ የWindows መተግበሪያ ከሲስተም ትሬይ፣ የፋይል አውቶሜሽን፣ የቪዲዮ ስቱዲዮ እና የድምጽ ጥሪ ጋር።"
              : "Full Windows desktop app with system tray, local file automation, vertical video studio, and scheduled background routines."}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {windowsHref ? (
            <a
              href={windowsHref}
              download={windowsFilename}
              className="button-md inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-black transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Download size={16} />
              {isAm ? "ለWindows አውርድ" : "Download for Windows"}
            </a>
          ) : (
            <a
              href="/pair"
              className="button-md inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-black transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Globe size={16} />
              {isAm ? "በብራውዘር ይጀምሩ" : "Start in browser"}
            </a>
          )}
          <a
            href="/pair"
            className="button-sm inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#1F1F1F] px-3 py-2 text-white transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-white/30 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            <Globe size={15} />
            {isAm ? "በብራውዘር ክፈት" : "Run in browser"}
          </a>
        </div>
      </article>
    </div>
  );
}

/** Dedicated /download minimal conversion page (Layout Type C). */
export function DownloadPageView({
  lang,
  android,
  windows,
  androidHref,
  windowsHref,
  androidFilename,
  windowsFilename,
}: {
  lang: "en" | "am";
  android?: DownloadItemInfo;
  windows?: DownloadItemInfo;
  androidHref: string;
  windowsHref: string | null;
  androidFilename: string;
  windowsFilename: string;
}) {
  const isAm = lang === "am";

  return (
    <div className="pt-12 pb-16 sm:pt-20">
      <div className="mx-auto max-w-[680px] text-center">
        <a
          href="/"
          className="caption-1 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#181818] px-3 py-1.5 text-[#a1a1aa] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <ArrowLeft size={14} />
          {isAm ? "ወደ መነሻ ገጽ ተመለስ" : "Back to overview"}
        </a>

        <h1 className="heading-1 mt-6 bg-gradient-to-r from-[#FFFFFF] to-[#9B9B9B] bg-clip-text text-transparent">
          {isAm ? (
            <>
              Mr.botን በስልክዎ ወይም
              <br />
              በኮምፒውተርዎ ያውርዱ
            </>
          ) : (
            <>
              Download Mr.bot for
              <br />
              Android and Windows
            </>
          )}
        </h1>

        <p className="body-3 mt-4 text-[#a1a1aa]">
          {isAm
            ? "አንድ መለያ በስልክ፣ በPC እና በብራውዘር 24/7 ይሰራል። በነፃ ይጀምሩ፣ ክሬዲት ካርድ አያስፈልግም።"
            : "Install the native app on your phone or desktop in under a minute, or open the web workspace with zero setup."}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-[#a1a1aa]">
          <span className="caption-2 inline-flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-[#3ecf8e]" />
            {isAm ? "ነፃ መለያ" : "Free plan included"}
          </span>
          <span className="caption-2 inline-flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#3ecf8e]" />
            {isAm ? "ካርድ አያስፈልግም" : "No credit card needed"}
          </span>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-4xl">
        <DownloadCards
          lang={lang}
          android={android}
          windows={windows}
          androidHref={androidHref}
          windowsHref={windowsHref}
          androidFilename={androidFilename}
          windowsFilename={windowsFilename}
        />

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            {
              step: "01",
              title: isAm ? "መተግበሪያውን ያውርዱ" : "Download the installer",
              desc: isAm ? "ለአንድሮይድ APK ወይም ለWindows EXE ይምረጡ።" : "Pick Android APK for mobile or Windows EXE for desktop.",
            },
            {
              step: "02",
              title: isAm ? "በአንድ ንኪት ይጫኑ" : "Install in seconds",
              desc: isAm ? "ፋይሉን ከፍተው ይጫኑ ወይም በብራውዘር /pair ይክፈቱ።" : "Run the installer and pair your device with a single code.",
            },
            {
              step: "03",
              title: isAm ? "24/7 መስራት ይጀምሩ" : "Start your first routine",
              desc: isAm ? "ጥናት፣ ቪዲዮ ወይም 24/7 ፖስት በአማርኛ እና በእንግሊዝኛ ይጀምሩ።" : "Launch your AI tutor, video workflow, or scheduled social posts.",
            },
          ].map((item) => (
            <div key={item.step} className="rounded-2xl border border-white/10 bg-[#181818] p-6">
              <span className="caption-3 font-mono text-[#3ecf8e]">{item.step}</span>
              <h2 className="title-3 mt-2 text-white">{item.title}</h2>
              <p className="body-6 mt-2 text-[#a1a1aa]">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#181818] p-6">
          <div>
            <h2 className="title-2 text-white">{isAm ? "መጫን አይፈልጉም?" : "Prefer zero installation?"}</h2>
            <p className="body-6 mt-1 text-[#a1a1aa]">
              {isAm ? "ሙሉ የMr.bot አገልግሎት በቀጥታ በብራውዘር ይሰራል።" : "Launch the full Mr.bot workspace directly in your browser."}
            </p>
          </div>
          <a
            href="/pair?action=signup"
            className="button-md inline-flex items-center gap-2 rounded-lg bg-[#3ecf8e] px-3 py-2 text-black transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 active:scale-[0.98]"
          >
            {isAm ? "በብራውዘር ጀምር" : "Start in browser"}
            <ArrowRight size={16} />
          </a>
        </div>
      </div>
    </div>
  );
}
