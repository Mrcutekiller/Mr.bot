import { useEffect, useState } from "react";
import jsQR from "jsqr";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Instagram,
  Loader2,
  MessageCircle,
  Monitor,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Upload,
  Video,
  X,
  Zap,
} from "lucide-react";
import { serverFetch } from "../lib/relay-server";
import { isConnected, readSessionState, type SessionState } from "../lib/session";

interface DownloadItem {
  available: boolean;
  filename: string | null;
  url: string | null;
  sizeBytes: number | null;
}

interface DownloadsStatus {
  android: DownloadItem;
  windows: DownloadItem;
}

interface CbeVerifyResponse {
  approved: boolean;
  reason: string;
  mismatches: string[];
  qrUrl: string | null;
  screenshot?: { tin: string; fullName: string; amount: number | null; date: string };
  receipt?: { tin: string; fullName: string; amount: number | null; date: string };
}

interface FeedbackEntry {
  id: string;
  name: string;
  rating: number;
  message: string;
  createdAt: number;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function BotMark({ size = 22 }: { size?: number }) {
  return (
    <img
      src="/app-icon.svg"
      alt="Mr.bot"
      width={size}
      height={size}
      className="rounded-[6px] object-cover"
    />
  );
}

async function decodeQrFromImageFile(file: File): Promise<{ base64: string; mimeType: string; qrUrl: string | null }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  const qrUrl = await new Promise<string | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        resolve(decoded?.data?.trim() || null);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });

  return { base64: dataUrl, mimeType: file.type || "image/png", qrUrl };
}

const PREVIEW_BOTS = [
  {
    id: "chief",
    name: "Mr.bot Chief",
    sub: "Waiting on your yes",
    time: "now",
    prompt: "Post it now and reply in አማርኛ next time!",
    messages: [
      { from: "bot", text: "Three things ready today: your 9:16 TikTok clip is rendered, Buffer channels are synced, and your daily 8:00 PM autopost is armed." },
      { from: "user", text: "Post it now and reply in አማርኛ next time!" },
      { from: "bot", text: "እሺ! ቪዲዮው ወደ TikTok፣ Instagram እና YouTube በBuffer ተልኳል። (Done — queued to all 3 channels.)" },
    ],
  },
  {
    id: "video",
    name: "Video Studio",
    sub: "9:16 clip ready (FFmpeg)",
    time: "9:00 AM",
    prompt: "Create a 9:16 promo video about coffee in Addis Ababa.",
    messages: [
      { from: "user", text: "Create a 9:16 promo video about coffee in Addis Ababa." },
      { from: "bot", text: "Generated clip with Wan2.1, cropped to 1080×1920 (9:16), and added bold captions with FFmpeg." },
      { from: "bot", text: "Attached edited-video.mp4 — ready to send to Buffer!" },
    ],
  },
  {
    id: "social",
    name: "TikTok & IG",
    sub: "Buffer autopost queued",
    time: "Every 30m",
    prompt: "Autopost every day at 8 PM even when I am offline.",
    messages: [
      { from: "bot", text: "Connected channels: @mrbot_et (TikTok), @mrbot.et (Instagram), Mr.bot Official (YouTube)." },
      { from: "user", text: "Autopost every day at 8 PM even when I am offline." },
      { from: "bot", text: "Daily 8:00 PM routine scheduled! I will generate, edit, and post via Buffer automatically." },
    ],
  },
  {
    id: "amharic",
    name: "Amharic Helper",
    sub: "English & አማርኛ",
    time: "Online",
    prompt: "ሰላም Mr.bot፣ ዛሬ ምን መስራት ትችላለህ?",
    messages: [
      { from: "user", text: "ሰላም Mr.bot፣ ዛሬ ምን መስራት ትችላለህ?" },
      { from: "bot", text: "ሰላም! ቪዲዮ መፍጠር፣ በFFmpeg ማስተካከል፣ እና ወደ TikTok፣ Instagram እና YouTube በራስ-ሰር መለጠፍ እችላለሁ።" },
    ],
  },
];

const ECOSYSTEM = [
  "Groq Ultra-Fast AI",
  "Google Gemini",
  "OpenRouter",
  "FreeLLMAPI (87+ Providers)",
  "Hugging Face Video",
  "FFmpeg Studio",
  "Buffer Autopost",
  "CBE Birr Verified",
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    icon: ShieldCheck,
    title: "Sign in or bring your keys",
    titleAm: "ይግቡ ወይም የራስዎን API ቁልፍ ያስገቡ",
    desc: "Private owner access with preloaded keys, or let new users sign up with their own isolated API keys in seconds.",
    descAm: "የባለቤት መለያ ወይም አዲስ ተጠቃሚዎች የራሳቸውን AI API ቁልፍ በማስገባት በሰከንዶች ውስጥ መጀመር ይችላሉ።",
  },
  {
    step: "02",
    icon: Video,
    title: "Generate & edit 9:16 clips",
    titleAm: "AI ቪዲዮ ይፍጠሩ እና በFFmpeg ያስተካክሉ",
    desc: "Turn any idea into an AI video via Hugging Face, then auto-crop for TikTok/Reels/Shorts and burn captions with FFmpeg.",
    descAm: "ማንኛውንም ሀሳብ በነጻ ወደ AI ቪዲዮ ይቀይሩ፣ ወደ 9:16 ይቁረጡ እና ጽሑፍ ያክሉበት።",
  },
  {
    step: "03",
    icon: CalendarClock,
    title: "Autopost 24/7 while offline",
    titleAm: "ኮምፒውተርዎ ቢጠፋም 24/7 ይለጥፋል",
    desc: "Schedule daily posts to TikTok, Instagram, and YouTube through Buffer — running nonstop even when your PC is off.",
    descAm: "በBuffer አማካኝነት ወደ TikTok፣ Instagram እና YouTube በየቀኑ በራስ-ሰር ይለጥፋል።",
  },
];

const ETHIOPIA_PLANS = [
  {
    name: "Starter",
    nameAm: "ነጻ (Starter)",
    monthlyPrice: "0 ETB",
    yearlyPrice: "0 ETB",
    monthlyNumeric: 0,
    yearlyNumeric: 0,
    badge: "Free forever",
    description: "Bring your own AI API keys (Groq, Gemini, OpenRouter, Ollama) on phone & Windows.",
    features: [
      "Free AI Video Generator (Hugging Face)",
      "FFmpeg Video Editor (9:16, captions, merge)",
      "Buffer social posting (TikTok, IG, YouTube)",
      "English & አማርኛ replies",
      "Android & Windows app",
    ],
    cta: "Start Free",
    ctaAm: "በነጻ ይጀምሩ",
    href: "/pair",
    highlight: false,
  },
  {
    name: "Pro Autopilot",
    nameAm: "ፕሮ አውቶፓይለት (Pro)",
    monthlyPrice: "1,500 ETB",
    yearlyPrice: "14,400 ETB",
    monthlyNumeric: 1500,
    yearlyNumeric: 14400,
    badge: "CBE Birr · Ethiopia",
    description: "24/7 always-on cloud assistant that creates & posts videos even when your PC is off.",
    features: [
      "Everything in Starter",
      "24/7 Cloud Hosting (works offline)",
      "Automated daily TikTok, IG & YouTube schedules",
      "Fast priority Groq & Gemini routing",
      "Instant AI verification with CBE Birr QR",
    ],
    cta: "Pay with CBE Birr",
    ctaAm: "በCBE Birr ይክፈሉ",
    href: "#pricing",
    highlight: true,
  },
  {
    name: "Business Team",
    nameAm: "ቢዝነስ ቲም (Team)",
    monthlyPrice: "4,500 ETB",
    yearlyPrice: "43,200 ETB",
    monthlyNumeric: 4500,
    yearlyNumeric: 43200,
    badge: "CBE Birr · Teams",
    description: "Full AI team for Ethiopian businesses, creators, and marketing agencies.",
    features: [
      "Multiple dedicated bots (Sales, Support, Video)",
      "Team accounts with isolated API keys",
      "Custom workflows & priority support",
      "Instant AI verification with CBE Birr QR",
    ],
    cta: "Pay with CBE Birr",
    ctaAm: "በCBE Birr ይክፈሉ",
    href: "#pricing",
    highlight: false,
  },
];

const FAQS = [
  {
    q: "Do I need an international Mastercard or USD ($) to use Mr.bot?",
    a: "No. Mr.bot was built specifically for Ethiopia so you can start free or pay in ETB (ብር) with CBE Birr — verified automatically from your payment screenshot and QR receipt.",
  },
  {
    q: "How does CBE Birr AI verification work?",
    a: "Pay via CBE Birr, upload your payment screenshot, and Mr.bot scans the QR code, opens the official CBE receipt page, and checks that TIN, Full Name, Amount, and Date all match.",
  },
  {
    q: "Does Mr.bot keep working and posting when my PC is turned off?",
    a: "Yes. When hosted on Hugging Face Spaces (free Docker tier), Mr.bot stays online 24/7 on your phone and runs your scheduled Buffer video posts even while your PC is off.",
  },
  {
    q: "What languages does Mr.bot reply in?",
    a: "Mr.bot replies in English by default and switches to Amharic (አማርኛ) whenever you write in Amharic or ask it to reply in Amharic.",
  },
];

export function LandingPage() {
  const [lang, setLang] = useState<"en" | "am">("en");
  const [status, setStatus] = useState<DownloadsStatus | null>(null);
  const [dlMenuOpen, setDlMenuOpen] = useState(false);
  const [activeBotId, setActiveBotId] = useState("chief");
  const [typedCount, setTypedCount] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // CBE Birr checkout modal state
  const [session, setSession] = useState<SessionState | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [copiedCbe, setCopiedCbe] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<(typeof ETHIOPIA_PLANS)[number] | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [detectedQr, setDetectedQr] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<CbeVerifyResponse | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Feedback state
  const [feedbackList, setFeedbackList] = useState<FeedbackEntry[]>([]);
  const [fbName, setFbName] = useState("");
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState("");
  const [fbBusy, setFbBusy] = useState(false);
  const [fbStatus, setFbStatus] = useState<string | null>(null);

  useEffect(() => {
    void readSessionState().then(setSession);
    void serverFetch("/api/downloads/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DownloadsStatus | null) => setStatus(d))
      .catch(() => setStatus(null));
    void serverFetch("/api/feedback")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { entries?: FeedbackEntry[] } | null) => {
        if (Array.isArray(d?.entries)) setFeedbackList(d.entries);
      })
      .catch(() => {});
  }, []);

  const activeBot = PREVIEW_BOTS.find((b) => b.id === activeBotId) ?? PREVIEW_BOTS[0]!;

  useEffect(() => {
    setTypedCount(0);
    const total = activeBot.prompt.length;
    const id = window.setInterval(() => {
      setTypedCount((c) => {
        if (c >= total) {
          window.clearInterval(id);
          return c;
        }
        return c + 1;
      });
    }, 80);
    return () => window.clearInterval(id);
  }, [activeBot.id, activeBot.prompt.length]);

  const android = status?.android;
  const windows = status?.windows;
  const windowsHref = windows?.url ?? "/downloads/Mr.bot-Setup.exe";
  const windowsFilename = windows?.filename ?? "Mr.bot-Setup.exe";
  const androidHref = android?.url ?? "/downloads/Mr.bot.apk";
  const androidFilename = android?.filename ?? "Mr.bot.apk";
  const isAm = lang === "am";

  async function handleScreenshotUpload(file: File | undefined) {
    if (!file || !selectedPlan) return;
    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);
    try {
      const { base64, mimeType, qrUrl } = await decodeQrFromImageFile(file);
      setPreviewImg(base64);
      setDetectedQr(qrUrl);

      const expectedAmount = billingCycle === "yearly" ? selectedPlan.yearlyNumeric : selectedPlan.monthlyNumeric;
      const res = await serverFetch("/api/payments/cbe-verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          qrUrl: qrUrl ?? undefined,
          expectedAmount,
          planName: selectedPlan.name,
          billingCycle,
        }),
      });
      const data = (await res.json()) as CbeVerifyResponse & { error?: string };
      if (!res.ok && data.error) {
        setVerifyError(data.error);
      } else {
        setVerifyResult(data);
      }
    } catch (error) {
      setVerifyError(error instanceof Error ? error.message : "Verification failed.");
    } finally {
      setVerifying(false);
    }
  }

  function openCbeModal(plan: (typeof ETHIOPIA_PLANS)[number]) {
    setSelectedPlan(plan);
    setVerifyResult(null);
    setVerifyError(null);
    setDetectedQr(null);
    setPreviewImg(null);
  }

  async function submitFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!fbMessage.trim()) return;
    setFbBusy(true);
    setFbStatus(null);
    try {
      const res = await serverFetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: fbName, rating: fbRating, message: fbMessage }),
      });
      const data = (await res.json()) as { entries?: FeedbackEntry[]; error?: string };
      if (!res.ok) {
        setFbStatus(data.error ?? "Could not send feedback.");
      } else {
        if (Array.isArray(data.entries)) setFeedbackList(data.entries);
        setFbMessage("");
        setFbStatus(isAm ? "እናመሰግናለን! አስተያየትዎ ተልኳል።" : "Thank you! Your feedback has been posted.");
      }
    } catch {
      setFbStatus("Could not send feedback.");
    } finally {
      setFbBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 overflow-x-hidden overflow-y-auto scroll-smooth bg-[#000000] text-[#f4f4f5] antialiased selection:bg-[#3ecf8e]/30 selection:text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 75% 55% at 50% 12%, #000 20%, transparent 100%)",
        }}
      />

      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-6">
            <a href="/download" className="flex items-center gap-2 font-semibold tracking-tight text-white transition-transform duration-200 active:scale-[0.97]">
              <BotMark size={24} />
              <span className="text-[16px]">Mr.bot</span>
            </a>
            <nav className="hidden items-center gap-5 text-[13px] text-[#a1a1aa] md:flex">
              <a href="#preview" className="transition-colors duration-200 hover:text-white">{isAm ? "ቅድመ-እይታ" : "Product"}</a>
              <a href="#workflow" className="transition-colors duration-200 hover:text-white">{isAm ? "አሰራር" : "How it works"}</a>
              <a href="#downloads" className="transition-colors duration-200 hover:text-white">{isAm ? "አውርድ" : "Downloads"}</a>
              <a href="#pricing" className="transition-colors duration-200 hover:text-white">{isAm ? "ዋጋ (ETB)" : "Pricing (ETB)"}</a>
              <a href="#about" className="transition-colors duration-200 hover:text-white">{isAm ? "ስለ እኛ" : "About Us"}</a>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((l) => (l === "en" ? "am" : "en"))}
              className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-medium text-[#d4d4d8] transition-colors hover:border-[#3ecf8e]/60 hover:text-white"
              title="Switch English / አማርኛ"
            >
              {isAm ? "EN" : "አማ"}
            </button>
            <a
              href="/pair"
              className="rounded-full border border-white/15 px-3 py-1.5 text-[12px] font-medium text-[#e4e4e7] transition-all duration-200 hover:border-white/40 hover:text-white active:scale-[0.97] sm:px-3.5 sm:text-[13px]"
            >
              {isAm ? "ይግቡ" : "Sign in"}
            </a>
            <a
              href="/pair"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-black transition-all duration-200 hover:opacity-95 active:scale-[0.97] sm:px-4 sm:text-[13px]"
            >
              <span className="sm:hidden">{isAm ? "ጀምር" : "Open App"}</span>
              <span className="hidden sm:inline">{isAm ? "24/7 ረዳትዎን ይጀምሩ" : "Get your 24/7 working team"}</span>
            </a>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 pb-20 sm:px-5">
        {/* Hero */}
        <section className="relative flex flex-col items-center pt-12 text-center sm:pt-20">
          <div
            aria-hidden="true"
            className="mrbot-glow-pulse pointer-events-none absolute top-6 h-56 w-full max-w-[440px] rounded-full bg-[#3ecf8e]/15 blur-[96px]"
          />

          <div className="mrbot-enter mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#0d0e11]/90 px-3.5 py-1 text-[11px] text-[#a1a1aa] sm:text-[12px]">
            <Zap size={13} className="text-[#3ecf8e]" />
            <span>{isAm ? "ለኢትዮጵያ የተሰራ · ያለ Mastercard እና ዶላር" : "Built for Ethiopia · CBE Birr supported · No USD required"}</span>
          </div>

          <div className="mrbot-enter relative select-none">
            <span className="mrbot-float-a pointer-events-none absolute -left-10 -top-4 hidden rounded-xl border border-white/10 bg-[#0d0e11] p-1.5 shadow-lg sm:block">
              <BotMark size={22} />
            </span>
            <span className="mrbot-float-b pointer-events-none absolute -right-11 top-2 hidden rounded-xl border border-white/10 bg-[#0d0e11] p-1.5 shadow-lg sm:block">
              <BotMark size={22} />
            </span>
            <span className="mrbot-float-b pointer-events-none absolute -bottom-3 left-10 hidden rounded-xl border border-white/10 bg-[#0d0e11] p-1 shadow-lg sm:block">
              <BotMark size={18} />
            </span>
            <span className="mrbot-float-a pointer-events-none absolute -bottom-2 right-12 hidden rounded-xl border border-white/10 bg-[#0d0e11] p-1 shadow-lg sm:block">
              <BotMark size={18} />
            </span>
            <h1 className="relative text-[56px] font-black leading-none tracking-[-0.04em] text-[#3ecf8e] sm:text-[108px]">
              Mr.bot
            </h1>
          </div>

          <h2 className="mrbot-enter-delay-1 mt-4 text-[28px] font-bold leading-tight tracking-tight text-white sm:text-[50px]">
            {isAm ? (
              <>ስራዎን <span className="text-[#3ecf8e]">በራስ-ሰር</span> ያስኪዱ</>
            ) : (
              <>Your <span className="text-[#3ecf8e]">business</span> on autopilot</>
            )}
          </h2>

          <div className="mrbot-enter-delay-2 relative mt-7 flex flex-wrap items-center justify-center gap-3">
            <div className="relative inline-flex items-center transition-transform duration-200 active:scale-[0.97]">
              <a
                href={windowsHref}
                download={windowsFilename}
                className="inline-flex items-center gap-2 rounded-l-full bg-white py-2.5 pl-4 pr-3 text-[13px] font-semibold text-black transition-opacity hover:opacity-95 sm:pl-5 sm:pr-3.5 sm:text-[14px]"
              >
                <Monitor size={16} />
                {isAm ? "ለWindows አውርድ" : "Download for Windows"}
              </a>
              <button
                type="button"
                aria-label="More download options"
                onClick={() => setDlMenuOpen((v) => !v)}
                className="inline-flex items-center rounded-r-full border-l border-black/15 bg-white py-2.5 pl-2.5 pr-3.5 text-black transition-opacity hover:opacity-95"
              >
                <ChevronDown size={16} className={`transition-transform duration-200 ${dlMenuOpen ? "rotate-180" : ""}`} />
              </button>

              {dlMenuOpen ? (
                <div className="mrbot-enter absolute left-0 top-full z-20 mt-2 w-60 rounded-xl border border-white/15 bg-[#0f1013] p-1.5 text-left shadow-2xl">
                  <a
                    href={windowsHref}
                    download={windowsFilename}
                    onClick={() => setDlMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-white transition-colors hover:bg-white/10"
                  >
                    <Monitor size={15} className="text-[#3ecf8e]" />
                    <span>Windows PC (.exe)</span>
                  </a>
                  <a
                    href={androidHref}
                    download={androidFilename}
                    onClick={() => setDlMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-white transition-colors hover:bg-white/10"
                  >
                    <Smartphone size={15} className="text-[#3ecf8e]" />
                    <span>Android App (.apk)</span>
                  </a>
                </div>
              ) : null}
            </div>

            <a
              href="/pair"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0f1013] px-5 py-2.5 text-[13px] font-medium text-white transition-all duration-200 hover:border-[#3ecf8e]/50 active:scale-[0.97] sm:text-[14px]"
            >
              {isAm ? "24/7 ረዳትዎን ይጀምሩ" : "Get your 24/7 working team"}
            </a>
          </div>

          <p className="mrbot-enter-delay-2 mt-4 max-w-xl text-[13px] text-[#71717a]">
            {isAm
              ? "ፈጣን AI ረዳት፣ የቪዲዮ ስቱዲዮ እና በBuffer ራስ-ሰር መለጠፊያ። በብር (CBE Birr) ይክፈሉ — በእንግሊዝኛ እና በአማርኛ ይሰራል።"
              : "Free & fast AI assistant with Video Studio & Buffer autoposting. Pay in ETB via CBE Birr — English & አማርኛ supported."}
          </p>
        </section>

        {/* Cinematic 3D Perspective Slab */}
        <section id="preview" className="mrbot-enter-delay-3 mt-12">
          <div
            className="mrbot-camera-drift relative overflow-hidden rounded-[14px] bg-[#0e1013]"
            style={{
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08), inset 0 1px 0 rgba(255,255,255,0.1), 0 32px 64px rgba(0,0,0,0.7)",
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 68% 58% at 64% 48%, rgba(255,255,255,0.03) 0%, rgba(0,0,0,0.22) 65%, rgba(0,0,0,0.55) 100%)",
              }}
            />

            <div className="relative grid min-h-[380px] md:min-h-[430px] md:grid-cols-[270px_1fr]">
              <div className="border-b border-white/[0.07] bg-[#111317] p-3 md:border-b-0 md:border-r">
                <div className="flex items-center justify-between px-1 pb-2.5 md:pb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#eab308]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#22c55e]" />
                  </div>
                  <span className="text-[11px] text-[#71717a]">Click a bot</span>
                </div>
                <div className="mb-3 hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-black/50 px-2.5 py-1.5 text-[12px] text-[#71717a] md:flex">
                  <Search size={13} />
                  <span>Search</span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1 md:block md:space-y-1 md:overflow-visible md:pb-0">
                  {PREVIEW_BOTS.map((bot) => {
                    const isSelected = bot.id === activeBot.id;
                    return (
                      <button
                        key={bot.id}
                        type="button"
                        onClick={() => setActiveBotId(bot.id)}
                        className={`flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-all duration-300 active:scale-[0.98] md:w-full md:gap-2.5 ${
                          isSelected ? "bg-white/[0.09] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white/90"
                        }`}
                      >
                        <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-black/60 md:h-7 md:w-7">
                          <BotMark size={15} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[12px] font-medium">{bot.name}</span>
                            <span className="hidden text-[10px] text-[#71717a] md:inline">{bot.time}</span>
                          </div>
                          <p className="hidden truncate text-[11px] text-[#71717a] md:block">{bot.sub}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col justify-between bg-[#0c0d10] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
                  <div className="flex items-center gap-2.5">
                    <BotMark size={18} />
                    <span className="text-[14px] font-semibold text-white">{activeBot.name}</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#15171c] px-3 py-1 text-[11px] text-[#d4d4d8]">
                    <Sparkles size={11} className="text-[#3ecf8e]" />
                    Groq · Gemini · OpenRouter
                  </span>
                </div>

                <div key={activeBot.id} className="mrbot-enter my-5 space-y-3 text-[13px]">
                  <p className="text-center text-[11px] text-[#71717a]">Today 7:30 AM</p>
                  {activeBot.messages.map((msg, idx) =>
                    msg.from === "user" ? (
                      <div key={idx} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl bg-[#272a30] px-4 py-2 text-white">
                          {msg.text}
                        </div>
                      </div>
                    ) : (
                      <div key={idx} className="max-w-lg rounded-2xl bg-[#181a20] px-4 py-2.5 text-[#e4e4e7]">
                        {msg.text}
                      </div>
                    ),
                  )}
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-[12px] text-[#d4d4d8] sm:text-[13px]">
                  <span className="truncate">
                    {activeBot.prompt.slice(0, typedCount)}
                    <span className="mrbot-caret ml-0.5 inline-block h-4 w-[2px] bg-[#3ecf8e] align-middle" />
                  </span>
                  <span className="ml-3 shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-[#a1a1aa]">Send</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Ecosystem Strip */}
        <section className="mt-12 border-y border-white/[0.06] py-5">
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-[12px] font-medium tracking-wide text-[#71717a] sm:gap-x-8">
            {ECOSYSTEM.map((item) => (
              <span key={item} className="transition-colors hover:text-[#d4d4d8]">{item}</span>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="mt-16 sm:mt-20">
          <div className="text-center">
            <h2 className="text-[26px] font-bold tracking-tight text-white sm:text-[34px]">
              {isAm ? <>በ3 ቀላል ደረጃዎች <span className="text-[#3ecf8e]">በራስ-ሰር</span> ይጀምሩ</> : <>From idea to <span className="text-[#3ecf8e]">autopilot</span> in 3 steps</>}
            </h2>
            <p className="mt-2 text-[14px] text-[#a1a1aa]">
              {isAm ? "AI ውይይት፣ ቪዲዮ ፈጠራ እና ራስ-ሰር መለጠፊያ በአንድ ቦታ።" : "One workspace for AI chat, video creation, editing, and social publishing."}
            </p>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="rounded-2xl border border-white/10 bg-[#0d0e11] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-white/25">
                  <div className="flex items-center justify-between">
                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#3ecf8e]/15 text-[#3ecf8e]">
                      <Icon size={20} />
                    </div>
                    <span className="font-mono text-[12px] text-[#71717a]">{item.step}</span>
                  </div>
                  <h3 className="mt-4 text-[16px] font-semibold text-white">{isAm ? item.titleAm : item.title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-[#a1a1aa]">{isAm ? item.descAm : item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Live Demo Video Showcase (Before / After Clip) */}
        <section id="demo-video" className="mt-16 sm:mt-20">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#3ecf8e]/30 bg-[#3ecf8e]/10 px-3 py-1 text-[12px] font-medium text-[#3ecf8e]">
              <Video size={13} />
              {isAm ? "የቪዲዮ ስቱዲዮ ቅድመ-እይታ (Before → After)" : "Live Video Showcase · Before → After"}
            </div>
            <h2 className="mt-3 text-[26px] font-bold tracking-tight text-white sm:text-[34px]">
              {isAm ? "ከጽሑፍ ወደ TikTok / IG / YouTube ቪዲዮ" : "One prompt to a ready-to-post 9:16 Reel"}
            </h2>
            <p className="mt-2 text-[14px] text-[#a1a1aa]">
              {isAm
                ? "Mr.bot በHugging Face ነጻ ቪዲዮ ይፈጥራል፣ በFFmpeg ወደ 9:16 ቆርጦ ጽሑፍ ያክላል፣ ከዚያ በBuffer ይለጥፋል።"
                : "Generated with free Hugging Face AI, auto-cropped & captioned by FFmpeg, and queued to Buffer."}
            </p>
          </div>

          <div className="mt-8 grid items-center gap-6 rounded-2xl border border-white/10 bg-[#0d0e11] p-5 sm:p-8 lg:grid-cols-2">
            {/* Before: Prompt + Raw AI Output */}
            <div className="rounded-xl border border-white/10 bg-black/60 p-5">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#d4d4d8]">
                  BEFORE · Raw Prompt &amp; AI Clip
                </span>
                <span className="font-mono text-[11px] text-[#71717a]">Wan2.1-T2V-1.3B</span>
              </div>
              <div className="mt-4 rounded-lg border border-white/10 bg-[#121418] p-3.5 text-[13px] text-[#e4e4e7]">
                <p className="text-[11px] uppercase tracking-wider text-[#71717a]">Your Prompt</p>
                <p className="mt-1">&ldquo;Ethiopian coffee ceremony in Addis Ababa, warm morning sunlight, steam rising, cinematic 4k.&rdquo;</p>
              </div>
              <div className="mt-4 flex aspect-video items-center justify-center rounded-lg border border-white/10 bg-gradient-to-br from-[#1b1f26] via-[#0e1013] to-[#1a2621] p-4 text-center">
                <div>
                  <Sparkles size={24} className="mx-auto text-[#3ecf8e]" />
                  <p className="mt-2 text-[13px] font-medium text-white">Raw 16:9 AI Clip Generated</p>
                  <p className="mt-1 text-[11px] text-[#a1a1aa]">No captions · Uncropped · Needs vertical format</p>
                </div>
              </div>
            </div>

            {/* After: FFmpeg 9:16 Vertical + Captions + Buffer */}
            <div className="flex flex-col items-center rounded-xl border border-[#3ecf8e]/40 bg-[#0c1310] p-5">
              <div className="flex w-full items-center justify-between">
                <span className="rounded-full bg-[#3ecf8e]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#3ecf8e]">
                  AFTER · FFmpeg 9:16 + Buffer Ready
                </span>
                <span className="font-mono text-[11px] text-[#3ecf8e]">1080×1920</span>
              </div>
              <div className="relative mt-4 flex h-[280px] w-[165px] flex-col justify-between overflow-hidden rounded-[22px] border-2 border-white/20 bg-gradient-to-b from-[#172820] via-[#0c120f] to-black p-3 shadow-2xl">
                <div className="flex items-center justify-between text-[10px] text-white/80">
                  <span>9:16 Reel</span>
                  <span className="rounded bg-[#3ecf8e] px-1.5 py-0.5 font-semibold text-black">HD</span>
                </div>
                <div className="text-center">
                  <p className="rounded-md bg-black/70 px-2 py-1 text-[12px] font-bold text-white shadow">
                    Addis Coffee ☕✨
                  </p>
                  <p className="mt-1 text-[10px] text-[#3ecf8e]">Auto-captioned</p>
                </div>
                <div className="space-y-1.5">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                    <div className="h-full w-2/3 rounded-full bg-[#3ecf8e]" />
                  </div>
                  <p className="text-center text-[10px] text-[#d4d4d8]">TikTok · IG · YouTube</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Downloads Section */}
        <section id="downloads" className="mt-16 sm:mt-20">
          <div className="text-center">
            <h2 className="text-[26px] font-bold tracking-tight text-white sm:text-[34px]">
              {isAm ? <><span className="text-[#3ecf8e]">Mr.bot</span> አውርድ</> : <>Download <span className="text-[#3ecf8e]">Mr.bot</span></>}
            </h2>
            <p className="mt-2 text-[14px] text-[#a1a1aa]">
              {isAm ? "በአንድሮይድ ስልክ፣ በWindows ኮምፒውተር ወይም በድር 24/7 ይጠቀሙ።" : "Run Mr.bot on your Android phone, Windows PC, or straight in your browser 24/7."}
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0d0e11] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#3ecf8e]/40">
              <div>
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#3ecf8e]/15 text-[#3ecf8e]">
                    <Smartphone size={22} />
                  </div>
                  <div>
                    <h3 className="text-[18px] font-semibold text-white">Android App (.apk)</h3>
                    <p className="text-[12px] text-[#a1a1aa]">
                      {android?.available
                        ? `${android.filename} · ${formatBytes(android.sizeBytes)}`
                        : "Android APK Installer"}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-[13px] leading-relaxed text-[#a1a1aa]">
                  Control Mr.bot from your phone anywhere, generate & edit 9:16 videos, and autopost to TikTok, Instagram, and YouTube even when your PC is off.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <a
                  href={androidHref}
                  download={androidFilename}
                  className="inline-flex items-center gap-2 rounded-full bg-[#3ecf8e] px-5 py-2 text-[13px] font-semibold text-black transition-transform duration-200 active:scale-[0.97]"
                >
                  <Download size={15} />
                  Download APK
                </a>
                <a
                  href="/pair"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-[13px] text-white transition-colors hover:border-white/35 active:scale-[0.97]"
                >
                  Open Web App
                </a>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0d0e11] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-white/30">
              <div>
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#3ecf8e]/15 text-[#3ecf8e]">
                    <Monitor size={22} />
                  </div>
                  <div>
                    <h3 className="text-[18px] font-semibold text-white">Windows PC Software (.exe)</h3>
                    <p className="text-[12px] text-[#a1a1aa]">
                      {windows?.available
                        ? `${windows.filename} · ${formatBytes(windows.sizeBytes)}`
                        : "Windows 10 / 11 (64-bit)"}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-[13px] leading-relaxed text-[#a1a1aa]">
                  Full Windows desktop app with system tray, local file automation, FFmpeg video editing, and background routines.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <a
                  href={windowsHref}
                  download={windowsFilename}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-black transition-transform duration-200 active:scale-[0.97]"
                >
                  <Download size={15} />
                  Download for Windows
                </a>
                <a
                  href="/pair"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-[13px] text-white transition-colors hover:border-white/35 active:scale-[0.97]"
                >
                  Open Web App
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section (Ethiopia · ETB · CBE Birr Only) */}
        <section id="pricing" className="mt-16 sm:mt-20">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#3ecf8e]/30 bg-[#3ecf8e]/10 px-3 py-1 text-[12px] font-medium text-[#3ecf8e]">
              {isAm ? "የኢትዮጵያ ዋጋ (ETB · ብር · CBE Birr)" : "Ethiopia Pricing (ETB · CBE Birr Only)"}
            </div>
            <h2 className="mt-3 text-[26px] font-bold tracking-tight text-white sm:text-[34px]">
              {isAm ? "ቀላል የኢትዮጵያ ብር ክፍያ" : "Simple local pricing for Ethiopia"}
            </h2>
            <p className="mt-2 text-[14px] text-[#a1a1aa]">
              {isAm
                ? "በCBE Birr ይክፈሉ እና የክፍያ screenshot ይላኩ — AI QR ኮዱን አንብቦ ወዲያውኑ ያረጋግጣል።"
                : "Pay with CBE Birr QR and upload your screenshot — our AI verifies the official CBE receipt automatically."}
            </p>
            <div className="mt-5 inline-flex items-center rounded-full border border-white/15 bg-[#0d0e11] p-1 text-[12px]">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`rounded-full px-4 py-1.5 font-medium transition-colors ${
                  billingCycle === "monthly" ? "bg-[#3ecf8e] text-black" : "text-[#a1a1aa] hover:text-white"
                }`}
              >
                {isAm ? "በወር (Monthly)" : "Monthly"}
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("yearly")}
                className={`rounded-full px-4 py-1.5 font-medium transition-colors ${
                  billingCycle === "yearly" ? "bg-[#3ecf8e] text-black" : "text-[#a1a1aa] hover:text-white"
                }`}
              >
                {isAm ? "በዓመት · 20% ቅናሽ" : "Yearly · Save 20%"}
              </button>
            </div>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-3">
            {ETHIOPIA_PLANS.map((plan) => {
              const displayPrice = billingCycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
              const numericAmount = billingCycle === "yearly" ? plan.yearlyNumeric : plan.monthlyNumeric;
              const periodLabel = billingCycle === "yearly" ? (isAm ? "/ ዓመት" : "/ year") : (isAm ? "/ ወር" : "/ month");
              return (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1.5 ${
                  plan.highlight
                    ? "border-[#3ecf8e]/60 bg-[#0d1411] shadow-lg shadow-[#3ecf8e]/10 hover:border-[#3ecf8e]"
                    : "border-white/10 bg-[#0d0e11] hover:border-white/25"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[18px] font-semibold text-white">{isAm ? plan.nameAm : plan.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        plan.highlight
                          ? "bg-[#3ecf8e]/20 text-[#3ecf8e]"
                          : "bg-white/10 text-[#a1a1aa]"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-[32px] font-bold text-white">{displayPrice}</span>
                    <span className="text-[13px] text-[#71717a]">{periodLabel}</span>
                  </div>
                  <p className="mt-2 text-[13px] text-[#a1a1aa]">{plan.description}</p>
                  <ul className="mt-5 space-y-2.5">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-[13px] text-[#d4d4d8]">
                        <Check size={15} className="mt-0.5 shrink-0 text-[#3ecf8e]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {numericAmount > 0 ? (
                  <button
                    type="button"
                    onClick={() => openCbeModal(plan)}
                    className={`mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-semibold transition-all duration-200 active:scale-[0.97] ${
                      plan.highlight
                        ? "bg-[#3ecf8e] text-black"
                        : "border border-white/15 bg-white/5 text-white hover:bg-white/10"
                    }`}
                  >
                    {isAm ? plan.ctaAm : plan.cta}
                    <ArrowRight size={14} />
                  </button>
                ) : (
                  <a
                    href={plan.href}
                    className="mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-[13px] font-semibold text-white transition-all duration-200 hover:bg-white/10 active:scale-[0.97]"
                  >
                    {isAm ? plan.ctaAm : plan.cta}
                    <ArrowRight size={14} />
                  </a>
                )}
              </div>
              );
            })}
          </div>
        </section>

        {/* About Us Section */}
        <section id="about" className="mt-16 sm:mt-20">
          <div className="rounded-2xl border border-white/10 bg-[#0d0e11] p-5 sm:p-10">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#3ecf8e]/30 bg-[#3ecf8e]/10 px-3 py-1 text-[12px] font-medium text-[#3ecf8e]">
                {isAm ? "ስለ እኛ · ለኢትዮጵያ የተሰራ" : "About Us · Built for Ethiopia"}
              </div>
              <h2 className="mt-3 text-[24px] font-bold tracking-tight text-white sm:text-[32px]">
                {isAm ? <>በ<span className="text-[#3ecf8e]">Biruk (Mr.cute)</span> የተሰራ</> : <>Created by <span className="text-[#3ecf8e]">Biruk (Mr.cute)</span></>}
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-[#d4d4d8]">
                <strong className="text-white">Mr.bot</strong> was built by <strong className="text-white">Biruk (Mr.cute)</strong> with one clear mission: Ethiopians need powerful AI tools, video automation, and online business assistants more than anyone — yet global platforms lock us out by requiring international Mastercard/Visa cards and USD ($).
              </p>
              <p className="mt-3 text-[14px] leading-relaxed text-[#a1a1aa]">
                With Mr.bot, you don&apos;t need a foreign card or dollars. Start free or pay locally in <strong className="text-white">ETB (ብር)</strong> using <strong className="text-white">CBE Birr</strong>, chat in <strong className="text-white">English or አማርኛ</strong>, generate &amp; edit videos for TikTok, Instagram, and YouTube, and let your AI team work 24/7 even when your PC is off.
              </p>
            </div>

            <div className="mt-7 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                <h3 className="text-[14px] font-semibold text-white">No Mastercard or USD Needed</h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                  Pay directly in ETB with CBE Birr QR &amp; AI receipt verification, or start free with your own keys.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                <div className="flex items-center gap-2">
                  <Globe size={15} className="text-[#3ecf8e]" />
                  <h3 className="text-[14px] font-semibold text-white">English &amp; አማርኛ Native</h3>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                  Replies cleanly in English by default, or in Amharic whenever you ask — tailored for Ethiopian workflows.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                <h3 className="text-[14px] font-semibold text-white">24/7 Video &amp; Social Autopilot</h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                  Free Hugging Face AI video creation, FFmpeg 9:16 editing, and Buffer autoposting to TikTok, Instagram, and YouTube.
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col items-start justify-between gap-4 rounded-xl border border-white/10 bg-black/50 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-[14px] font-semibold text-white">Follow for other cool developments</p>
                <p className="text-[12px] text-[#a1a1aa]">See new AI tools, updates, and open-source projects by Biruk (Mr.cute).</p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <a
                  href="https://instagram.com/mrcute_killer"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#3ecf8e] px-4 py-2 text-[12px] font-semibold text-black transition-transform duration-200 active:scale-[0.97]"
                >
                  <Instagram size={15} />
                  <span>@mrcute_killer</span>
                  <ExternalLink size={12} />
                </a>
                <a
                  href="https://github.com/Mrcutekiller"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[12px] font-medium text-white transition-colors hover:border-white/35 active:scale-[0.97]"
                >
                  <Code2 size={15} className="text-[#3ecf8e]" />
                  <span>GitHub · Mrcutekiller</span>
                  <ExternalLink size={12} />
                </a>
                <a
                  href="https://t.me/mrcute_killer"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[12px] font-medium text-white transition-colors hover:border-white/35 active:scale-[0.97]"
                >
                  <MessageCircle size={15} className="text-[#3ecf8e]" />
                  <span>Telegram</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mt-16 sm:mt-20">
          <div className="text-center">
            <h2 className="text-[26px] font-bold tracking-tight text-white sm:text-[32px]">
              Frequently asked questions
            </h2>
          </div>
          <div className="mx-auto mt-8 max-w-3xl space-y-3">
            {FAQS.map((item, index) => {
              const isOpen = openFaq === index;
              return (
                <div key={item.q} className="rounded-2xl border border-white/10 bg-[#0d0e11] transition-colors hover:border-white/20">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : index)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[14px] font-medium text-white"
                  >
                    <span>{item.q}</span>
                    <Plus size={16} className={`shrink-0 text-[#3ecf8e] transition-transform duration-200 ${isOpen ? "rotate-45" : ""}`} />
                  </button>
                  {isOpen ? (
                    <div className="mrbot-enter border-t border-white/[0.06] px-5 py-3.5 text-[13px] leading-relaxed text-[#a1a1aa]">
                      {item.a}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        {/* Feedback Section */}
        <section id="feedback" className="mt-16 sm:mt-20">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#3ecf8e]/30 bg-[#3ecf8e]/10 px-3 py-1 text-[12px] font-medium text-[#3ecf8e]">
              {isAm ? "አስተያየት (Feedback)" : "User Feedback"}
            </div>
            <h2 className="mt-3 text-[26px] font-bold tracking-tight text-white sm:text-[32px]">
              {isAm ? "ስለ Mr.bot አስተያየትዎን ይስጡ" : "Share your feedback on Mr.bot"}
            </h2>
            <p className="mt-2 text-[14px] text-[#a1a1aa]">
              {isAm ? "ሀሳብዎን ወይም ማሻሻያ የሚፈልግ ነገር እዚህ ይጻፉ።" : "Tell Biruk (Mr.cute) what you love or what we should build next."}
            </p>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
            <form onSubmit={(e) => void submitFeedback(e)} className="rounded-2xl border border-white/10 bg-[#0d0e11] p-6">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-white">{isAm ? "ደረጃ ይስጡ" : "Your Rating"}</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} stars`}
                      onClick={() => setFbRating(star)}
                      className="p-0.5 transition-transform hover:scale-110"
                    >
                      <Star
                        size={18}
                        className={star <= fbRating ? "fill-[#3ecf8e] text-[#3ecf8e]" : "text-[#52525b]"}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label className="mt-4 block text-[12px] text-[#a1a1aa]" htmlFor="fb-name">
                {isAm ? "ስም (አማራጭ)" : "Your Name (optional)"}
              </label>
              <input
                id="fb-name"
                value={fbName}
                onChange={(e) => setFbName(e.target.value)}
                placeholder={isAm ? "ለምሳሌ፡ አበበ" : "e.g. Abebe"}
                maxLength={60}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-[13px] text-white outline-none focus:border-[#3ecf8e]"
              />

              <label className="mt-4 block text-[12px] text-[#a1a1aa]" htmlFor="fb-msg">
                {isAm ? "አስተያየትዎ" : "Feedback"}
              </label>
              <textarea
                id="fb-msg"
                rows={3}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                placeholder={isAm ? "ሀሳብዎን እዚህ ይጻፉ..." : "Write your feedback or feature request..."}
                maxLength={1000}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-[13px] text-white outline-none focus:border-[#3ecf8e]"
              />

              {fbStatus ? (
                <p className="mt-2.5 text-[12px] text-[#3ecf8e]">{fbStatus}</p>
              ) : null}

              <button
                type="submit"
                disabled={fbBusy || !fbMessage.trim()}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#3ecf8e] px-5 py-2.5 text-[13px] font-semibold text-black transition-all duration-200 disabled:opacity-50 active:scale-[0.97]"
              >
                {fbBusy ? "Sending..." : isAm ? "አስተያየት ላክ" : "Send Feedback"}
              </button>
            </form>

            <div className="space-y-3">
              {feedbackList.length === 0 ? (
                <div className="flex h-full min-h-[220px] items-center justify-center rounded-2xl border border-white/10 bg-[#0d0e11] p-6 text-center text-[13px] text-[#71717a]">
                  {isAm ? "የመጀመሪያውን አስተያየት ይስጡ!" : "Be the first to leave feedback for Mr.bot!"}
                </div>
              ) : (
                feedbackList.slice(0, 4).map((item) => (
                  <div key={item.id} className="rounded-2xl border border-white/10 bg-[#0d0e11] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-white">{item.name}</span>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: item.rating }).map((_, idx) => (
                          <Star key={idx} size={12} className="fill-[#3ecf8e] text-[#3ecf8e]" />
                        ))}
                      </div>
                    </div>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#d4d4d8]">{item.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-20 border-t border-white/[0.08] pt-10">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2.5">
                <BotMark size={22} />
                <span className="text-[15px] font-semibold text-white">Mr.bot</span>
              </div>
              <p className="mt-2 text-[12px] text-[#71717a]">
                Built in Ethiopia by Biruk (Mr.cute) · Pay in ETB with CBE Birr, no foreign card required.
              </p>
            </div>
            <div className="flex flex-wrap gap-5 text-[13px] text-[#a1a1aa]">
              <a href="#preview" className="hover:text-white">Product</a>
              <a href="#downloads" className="hover:text-white">Downloads</a>
              <a href="#pricing" className="hover:text-white">Pricing (ETB)</a>
              <a href="#about" className="hover:text-white">About Us</a>
              <a href="https://instagram.com/mrcute_killer" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-white">
                <Instagram size={13} />
                @mrcute_killer
              </a>
              <a href="https://github.com/Mrcutekiller" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-white">
                <Code2 size={13} />
                GitHub
              </a>
              <a href="/pair" className="text-[#3ecf8e] hover:underline">Sign In</a>
            </div>
          </div>
        </footer>
      </main>

      {/* CBE Birr Only Payment & AI Verification Modal */}
      {selectedPlan ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="mrbot-enter max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#0f1115] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-[#3ecf8e]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#3ecf8e]">
                  CBE Birr Only · Ethiopia
                </span>
                <h3 className="mt-2 text-[20px] font-bold text-white">
                  {selectedPlan.name} — {billingCycle === "yearly" ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice} ({billingCycle === "yearly" ? "Yearly" : "Monthly"})
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close payment modal"
                onClick={() => setSelectedPlan(null)}
                className="rounded-lg p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {!isConnected(session) ? (
              <div className="mt-5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-5 text-[13px]">
                <p className="font-semibold text-white">
                  {isAm ? "ከመክፈልዎ በፊት መግባት (Sign in) አለብዎት" : "Sign in or create an account before paying"}
                </p>
                <p className="mt-1.5 leading-relaxed text-[#d4d4d8]">
                  {isAm
                    ? "ክፍያዎ ከተረጋገጠ በኋላ መለያዎን ወዲያውኑ ወደ Pro/Business ለማሳደግ ኢሜልዎን ማወቅ አለብን።"
                    : "We need your signed-in account email so we can automatically upgrade your account as soon as your CBE Birr receipt is verified."}
                </p>
                <a
                  href="/pair"
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#3ecf8e] px-5 py-2 text-[13px] font-semibold text-black"
                >
                  {isAm ? "ይግቡ ወይም መለያ ይፍጠሩ" : "Sign in / Create Account"}
                  <ArrowRight size={14} />
                </a>
              </div>
            ) : (
            <>
            <div className="mt-4 flex flex-col items-center gap-4 rounded-xl border border-white/10 bg-black/50 p-4 sm:flex-row">
              <div className="rounded-xl bg-white p-2.5">
                <QRCodeSVG
                  value={`CBE:1000724852177:BIRUK-FIKRU:${billingCycle === "yearly" ? selectedPlan.yearlyNumeric : selectedPlan.monthlyNumeric}-ETB`}
                  size={104}
                  level="M"
                />
              </div>
              <div className="min-w-0 flex-1 text-[13px] text-[#d4d4d8]">
                <p className="font-semibold text-white">
                  1. Pay {billingCycle === "yearly" ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice} via CBE
                </p>
                <div className="mt-2 rounded-lg border border-white/10 bg-[#12151a] p-2.5 text-[12px]">
                  <p className="text-[#a1a1aa]">CBE Account Name: <strong className="text-white">Biruk Fikru</strong></p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-semibold text-[#3ecf8e]">1000724852177</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText("1000724852177");
                        setCopiedCbe(true);
                        window.setTimeout(() => setCopiedCbe(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[11px] text-white hover:bg-white/20"
                    >
                      <Copy size={11} />
                      {copiedCbe ? "Copied!" : "Copy"}
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-[#a1a1aa]">
                  Keep the receipt screen showing the <strong>QR code</strong>, <strong>TIN</strong>, <strong>Full Name</strong>, <strong>Amount</strong>, and <strong>Date</strong>.
                </p>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-[13px] font-semibold text-white">2. Upload CBE Birr Receipt Screenshot</p>
              <label className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-black/40 p-5 text-center transition-colors hover:border-[#3ecf8e]/60">
                <Upload size={20} className="text-[#3ecf8e]" />
                <span className="text-[13px] text-[#d4d4d8]">
                  {verifying ? "AI is scanning QR & checking CBE receipt..." : "Tap to upload CBE Birr screenshot (PNG / JPG)"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={verifying}
                  onChange={(e) => void handleScreenshotUpload(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
            </>
            )}

            {previewImg ? (
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-black/40 p-2.5">
                <img src={previewImg} alt="Uploaded receipt" className="h-14 w-14 rounded-lg object-cover" />
                <div className="min-w-0 flex-1 text-[12px]">
                  <p className="font-medium text-white">Screenshot uploaded</p>
                  <p className="truncate text-[#a1a1aa]">
                    {detectedQr ? `QR detected: ${detectedQr}` : "QR not decoded locally — AI will inspect image"}
                  </p>
                </div>
              </div>
            ) : null}

            {verifying ? (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/50 p-3.5 text-[13px] text-[#d4d4d8]">
                <Loader2 size={16} className="animate-spin text-[#3ecf8e]" />
                <span>Scanning QR code, opening CBE receipt page, and matching TIN, Name, Amount &amp; Date...</span>
              </div>
            ) : null}

            {verifyError ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-[13px] text-red-200">
                <AlertCircle size={17} className="mt-0.5 shrink-0 text-red-400" />
                <span>{verifyError}</span>
              </div>
            ) : null}

            {verifyResult ? (
              <div
                className={`mt-4 rounded-xl border p-4 text-[13px] ${
                  verifyResult.approved
                    ? "border-[#3ecf8e]/50 bg-[#3ecf8e]/10 text-[#d1fae5]"
                    : "border-red-500/40 bg-red-500/10 text-red-200"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {verifyResult.approved ? (
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#3ecf8e]" />
                  ) : (
                    <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-400" />
                  )}
                  <div>
                    <p className="font-semibold text-white">
                      {verifyResult.approved ? "Payment Approved!" : "Verification Failed"}
                    </p>
                    <p className="mt-1 leading-relaxed">{verifyResult.reason}</p>
                    {verifyResult.mismatches.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px]">
                        {verifyResult.mismatches.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    ) : null}
                    {verifyResult.approved ? (
                      <a
                        href="/pair"
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#3ecf8e] px-4 py-1.5 text-[12px] font-semibold text-black"
                      >
                        Continue to Mr.bot
                        <ArrowRight size={13} />
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
