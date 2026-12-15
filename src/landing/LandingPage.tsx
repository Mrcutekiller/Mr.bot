import { useEffect, useRef, useState } from "react";
import { copyText } from "../lib/copy-text";
import { StudyTutorDemo } from "../components/StudyTutorDemo";
import { AnimatedBotLogo } from "../components/AnimatedBotLogo";
import { PaymentCheckoutModal } from "./PaymentCheckoutModal";
import { TaglineReveal } from "./TaglineReveal";
import { DownloadCards, DownloadPageView } from "./DownloadPageView";
import { LandingFaqSection, LandingFooter } from "./LandingFaqFooter";
import { DesktopShelf } from "./DesktopShelf";
import { EditorialStoryScenes, ScrollStoryBackdrop } from "./ScrollStoryBackdrop";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  ExternalLink,
  Globe,
  Instagram,
  Menu,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Video,
  X,
} from "lucide-react";
import { serverFetch } from "../lib/relay-server";
import { isConnected, readSessionState, type SessionState } from "../lib/session";
import { fetchSupabaseFeedback, submitSupabaseFeedback } from "../lib/supabase";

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

interface FeedbackEntry {
  id: string;
  name: string;
  rating: number;
  message: string;
  createdAt: number;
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

const PREVIEW_BOTS = [
  {
    id: "chief",
    name: "Mr.bot Chief",
    sub: "Waiting on your yes",
    time: "now",
    messages: [
      { from: "bot", text: "Three things ready today: your 9:16 TikTok clip with Amharic captions is rendered, channels are synced, and your daily 8:00 PM autopost is armed." },
      { from: "user", text: "Post it now and reply in አማርኛ next time!" },
      { from: "bot", text: "እሺ! ቪዲዮው ወደ TikTok፣ Instagram እና YouTube በራስ-ሰር ተልኳል። (Done — queued to all 3 channels.)" },
    ],
  },
  {
    id: "video",
    name: "Video Studio",
    sub: "9:16 clip + Amharic captions",
    time: "9:00 AM",
    messages: [
      { from: "user", text: "Create a 9:16 promo video about coffee in Addis Ababa with Amharic captions." },
      { from: "bot", text: "Generated your AI clip, auto-cropped to 1080×1920 (9:16), and burned in clean Amharic (ግዕዝ) & English captions." },
      { from: "bot", text: "Attached addis-coffee-reel.mp4 — ready to publish!" },
    ],
  },
  {
    id: "social",
    name: "TikTok & IG",
    sub: "24/7 autopost queued",
    time: "Every 30m",
    messages: [
      { from: "bot", text: "Connected channels: @mrbot_et (TikTok), @mrbot.et (Instagram), Mr.bot Official (YouTube)." },
      { from: "user", text: "Autopost every day at 8 PM even when I am offline." },
      { from: "bot", text: "Daily 8:00 PM routine scheduled! I will create, caption, and publish automatically 24/7." },
    ],
  },
  {
    id: "amharic",
    name: "Amharic Helper",
    sub: "English & አማርኛ",
    time: "Online",
    messages: [
      { from: "user", text: "ሰላም Mr.bot፣ ዛሬ ምን መስራት ትችላለህ?" },
      { from: "bot", text: "ሰላም! ቪዲዮ መፍጠር፣ የአማርኛ ጽሑፍ ማከል፣ ትምህርት ማስጠናት፣ እና ወደ TikTok፣ Instagram እና YouTube በራስ-ሰር መለጠፍ እችላለሁ።" },
    ],
  },
];

const OUTCOME_PILLS = [
  "Auto-crop to 9:16 TikTok, Reels & Shorts",
  "Accurate Amharic (Ge'ez) & English captions",
  "Voice dictation & reactive voice tutor",
  "24/7 social autoposting while PC is off",
  "CBE Birr & Telebirr verified",
];

const TECH_STACK = [
  "Groq Ultra-Fast AI",
  "Google Gemini",
  "OpenRouter",
  "FreeLLMAPI (87+ Providers)",
  "Hugging Face (Wan2.1 Video)",
  "FFmpeg Studio",
  "OpenChatCut / OpenCut / OpenMotion",
  "OpenWhispr Voice",
  "Buffer & Mixpost",
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    icon: ShieldCheck,
    title: "Start free in seconds — no API keys needed",
    titleAm: "ያለ API ቁልፍ ወዲያውኑ በነፃ ይጀምሩ",
    desc: "Jump straight into chatting on the Free Plan with zero setup or card required. Power users can also plug in optional custom API keys anytime.",
    descAm: "ያለምንም API ቁልፍ ወይም ካርድ በነፃው ፓኬጅ ወዲያውኑ መጠቀም ይጀምሩ። ከፈለጉ የራስዎን API ቁልፍ ማስገባትም ይችላሉ።",
  },
  {
    step: "02",
    icon: Video,
    title: "Create 9:16 videos or study with AI",
    titleAm: "9:16 ቪዲዮ ይፍጠሩ ወይም በዋይትቦርድ ያጥኑ",
    desc: "Auto-crop clips for TikTok/Reels/Shorts with burned-in Amharic (Ge'ez) & English captions, or solve homework step-by-step on the Whiteboard Tutor.",
    descAm: "ቪዲዮዎችን ወደ 9:16 ቆርጠው በአማርኛ እና በእንግሊዝኛ ጽሑፍ ያዘጋጁ፣ ወይም በስማርት ዋይትቦርድ ትምህርትዎን ያጥኑ።",
  },
  {
    step: "03",
    icon: CalendarClock,
    title: "Autopost 24/7 while your PC is off",
    titleAm: "ኮምፒውተርዎ ቢጠፋም 24/7 ይለጥፋል",
    desc: "Schedule daily posts to TikTok, Instagram, and YouTube — running nonstop in the cloud even when your computer is turned off.",
    descAm: "ኮምፒውተርዎ ቢጠፋም እንኳን TikTok፣ Instagram እና YouTube ላይ በቀጠሩት ሰዓት በራሱ ፖስት ያደርጋል።",
  },
];

const ETHIOPIA_PLANS = [
  {
    name: "Starter",
    nameAm: "ነፃ (Starter)",
    monthlyPrice: "0 ETB",
    yearlyPrice: "0 ETB",
    monthlyNumeric: 0,
    yearlyNumeric: 0,
    badge: "Free Plan",
    badgeAm: "ነፃ ፓኬጅ",
    description: "Start free immediately — no API keys or card needed.",
    descriptionAm: "ያለ API ቁልፍ እና ያለ ካርድ ወዲያውኑ በነፃ ይጀምሩ።",
    features: [
      "Start free immediately — no API keys or card needed",
      "Starter AI models & daily chat limits",
      "Basic Study Tutor & limited file uploads",
      "English & አማርኛ replies on Phone, Web & PC",
      "Optional Bring-Your-Own-API-Key mode",
    ],
    featuresAm: [
      "ያለ API ቁልፍ እና ያለ ካርድ ወዲያውኑ በነፃ ይጀምሩ",
      "መሠረታዊ AI ሞዴሎች እና የቀን ውይይት ገደብ",
      "መሠረታዊ የጥናት አስተማሪ እና የተወሰነ ፋይል መጫኛ",
      "በአማርኛ እና በእንግሊዝኛ መልሶች — በስልክ፣ በድር እና በኮምፒውተር",
      "በፍላጎትዎ የራስዎን API ቁልፍ ማስገባት ይችላሉ",
    ],
    cta: "Start Free",
    ctaAm: "በነፃ ጀምር",
    href: "/pair?action=signup",
    highlight: false,
  },
  {
    name: "Student",
    nameAm: "የተማሪ ፓኬጅ",
    monthlyPrice: "600 ETB",
    yearlyPrice: "480 ETB",
    monthlyNumeric: 600,
    yearlyNumeric: 5760,
    badge: "Best for Students",
    badgeAm: "ለተማሪዎች ምርጥ",
    description: "Full Interactive Whiteboard & Reactive Voice Tutor for high school & university.",
    descriptionAm: "ለሁለተኛ ደረጃ እና ለዩኒቨርሲቲ ተማሪዎች የተሟላ ስማርት ዋይትቦርድ እና የድምፅ አስተማሪ።",
    features: [
      "Full Interactive Whiteboard & Reactive Voice Tutor",
      "Homework photo solver, step-by-step hints & instant flashcards",
      "Ethiopian Grade 12 / EUEE exam prep mode",
      "Faster AI models, voice dictation & higher file upload limits",
      "English & አማርኛ replies across Phone, Web & PC",
    ],
    featuresAm: [
      "ሙሉ ስማርት ዋይትቦርድ እና የድምፅ AI አስተማሪ",
      "የቤት ሥራ ፎቶ አንስቶ ማስረዳት፣ ደረጃ በደረጃ ፍንጭ እና ፍላሽካርዶች",
      "የ12ኛ ክፍል ብሔራዊ ፈተና (EUEE) ዝግጅት",
      "ፈጣን AI ሞዴሎች፣ በድምፅ መጻፍ እና ከፍተኛ የፋይል መጫኛ ገደብ",
      "በአማርኛ እና በእንግሊዝኛ መልሶች — በስልክ፣ በድር እና በኮምፒውተር",
    ],
    cta: "Pay with CBE Birr / Telebirr",
    ctaAm: "በሲቢኢ ብር / ቴሌብር ይክፈሉ",
    href: "#pricing",
    highlight: false,
  },
  {
    name: "Pro Creator",
    nameAm: "ፕሮ ፈጣሪ (Pro Creator)",
    monthlyPrice: "950 ETB",
    yearlyPrice: "760 ETB",
    monthlyNumeric: 950,
    yearlyNumeric: 9120,
    badge: "Most Popular",
    badgeAm: "በብዛት የተመረጠ",
    description: "For creators & students — AI Video Studio, Amharic captions, and 24/7 autoposting.",
    descriptionAm: "ለይዘት ፈጣሪዎች — AI ቪዲዮ ስቱዲዮ፣ የአማርኛ ጽሑፍ እና 24/7 ራስ-ሰር ፖስቲንግ።",
    features: [
      "Up to 5 custom AI bots & higher upload limits",
      "AI Video Studio: 9:16 auto-crop & Amharic/English burned-in captions",
      "Image editing & voice dictation",
      "Full Interactive Whiteboard & Voice Tutor included",
      "24/7 scheduled social autoposting (TikTok, Instagram, YouTube)",
    ],
    featuresAm: [
      "እስከ 5 የግል AI ቦቶች እና ከፍተኛ የፋይል መጫኛ ገደብ",
      "AI ቪዲዮ ስቱዲዮ፡ 9:16 መቁረጥ እና የአማርኛ/እንግሊዝኛ ጽሑፍ",
      "የምስል ማስተካከያ እና በድምፅ መጻፍ",
      "ሙሉ ስማርት ዋይትቦርድ እና የድምፅ አስተማሪ ተካቷል",
      "24/7 በራሱ TikTok፣ Instagram እና YouTube ላይ መለጠፍ",
    ],
    cta: "Pay with CBE Birr / Telebirr",
    ctaAm: "በሲቢኢ ብር / ቴሌብር ይክፈሉ",
    href: "#pricing",
    highlight: true,
  },
  {
    name: "All Access Unlimited",
    nameAm: "ያልተገደበ (All Access)",
    monthlyPrice: "2,400 ETB",
    yearlyPrice: "1,920 ETB",
    monthlyNumeric: 2400,
    yearlyNumeric: 23040,
    badge: "Unlimited",
    badgeAm: "ያልተገደበ",
    description: "Nothing limited — unlimited custom bots, unlimited uploads, and priority 24/7 cloud autopilot.",
    descriptionAm: "ምንም ገደብ የሌለው — ያልተገደቡ ቦቶች፣ ያልተገደበ ፋይል መጫኛ እና 24/7 ክላውድ አውቶፓይለት።",
    features: [
      "Unlimited custom bots & unlimited file uploads",
      "All AI models unlocked with priority speed",
      "Every skill unlocked (Video, Image, Web Apps, Study, Social)",
      "24/7 cloud autopilot (runs even when your PC is off)",
      "Priority receipt verification & direct support",
    ],
    featuresAm: [
      "ያልተገደቡ AI ቦቶች እና ያልተገደበ የፋይል መጫኛ",
      "ሁሉም AI ሞዴሎች በከፍተኛ ፍጥነት የተከፈቱ",
      "ሁሉም ክህሎቶች የተከፈቱ (ቪዲዮ፣ ምስል፣ ዌብ አፕ፣ ጥናት፣ ሶሻል)",
      "24/7 ክላውድ አውቶፓይለት (ኮምፒውተርዎ ቢጠፋም ይሠራል)",
      "ቅድሚያ የሚሰጠው የደረሰኝ ማረጋገጫ እና ቀጥተኛ ድጋፍ",
    ],
    cta: "Pay with CBE Birr / Telebirr",
    ctaAm: "በሲቢኢ ብር / ቴሌብር ይክፈሉ",
    href: "#pricing",
    highlight: false,
  },
];

const FAQS = [
  {
    q: "Can I pay in Ethiopian Birr without a USD or Visa card?",
    qAm: "ዶላር ወይም ቪዛ ካርድ ሳይኖረኝ በኢትዮጵያ ብር መክፈል እችላለሁ?",
    a: "Yes! You don't need a Visa, Mastercard, or foreign currency. Pay for any plan directly in ETB using CBE Birr or Telebirr QR codes—or start immediately on the Free Plan with zero payment required.",
    aAm: "አዎ! ቪዛ ካርድ፣ ማስተርካርድ ወይም የውጭ ምንዛሪ አያስፈልግም። ማንኛውንም ፓኬጅ በሲቢኢ ብር (CBE Birr) ወይም በቴሌብር (Telebirr) QR ኮድ በቀጥታ በኢትዮጵያ ብር መክፈል ይችላሉ። እንዲሁም በነፃው ፓኬጅ ምንም ሳይከፍሉ ወዲያውኑ መጀመር ይችላሉ።",
  },
  {
    q: "How does receipt verification work, and what if my screenshot fails?",
    qAm: "የክፍያ ደረሰኝ ማረጋገጫው እንዴት ይሠራል? ስክሪንሾቱ ባይነበብስ?",
    a: "After paying via CBE Birr or Telebirr, upload your receipt screenshot and our system automatically verifies it and unlocks your plan in under 60 seconds. If a screenshot is blurry or fails to scan, don't worry—contact our support team and a real person will verify and activate your account fast.",
    aAm: "በሲቢኢ ብር ወይም በቴሌብር ከከፈሉ በኋላ የደረሰኙን ስክሪንሾት ሲጭኑ፣ ሲስተማችን ከ60 ሰከንድ ባነሰ ጊዜ በራሱ አረጋግጦ አካውንትዎን ይከፍታል። ስክሪንሾቱ ደብዛዛ ቢሆን ወይም ባይነበብ እንኳን አይጨነቁ — የድጋፍ ቡድናችንን ሲያናግሩን በፍጥነት አረጋግጠን እንከፍትልዎታለን።",
  },
  {
    q: "Will my scheduled posts still go live if my PC is off or offline?",
    qAm: "ኮምፒውተሬ ቢጠፋ ወይም ኢንተርኔት ቢቋረጥ ፖስቶች ይወጣሉ?",
    a: "Yes! Once your videos and schedule are set, Mr.bot runs in the cloud 24/7, automatically publishing to TikTok, Instagram, and YouTube on time even when your computer is turned off or offline.",
    aAm: "አዎ! ቪዲዮዎችዎን እና የፖስት ሰዓታቸውን አንዴ ካዘጋጁ በኋላ፣ Mr.bot በክላውድ (Cloud) ላይ 24/7 ስለሚሠራ ኮምፒውተርዎ ቢጠፋም ወይም ኦፍላይን ቢሆኑም በቀጠሩት ሰዓት TikTok፣ Instagram እና YouTube ላይ በራሱ ፖስት ያደርጋል።",
  },
  {
    q: "Does Mr.bot understand Amharic and generate Amharic video captions?",
    qAm: "Mr.bot አማርኛን በትክክል ይረዳል? ለቪዲዮ የአማርኛ ጽሑፍ (Captions) ይሠራል?",
    a: "Absolutely. You can chat, study, and dictate by voice in both Amharic and English. For creators, Mr.bot converts speech into clean, accurate Amharic (Ge'ez) burned-in captions styled for TikTok, Reels, and Shorts.",
    aAm: "በሚገባ! በአማርኛም ሆነ በእንግሊዝኛ መጠየቅ፣ ማጥናት እና በድምፅ መጻፍ ይችላሉ። በተለይም ለይዘት ፈጣሪዎች ንግግርዎን በትክክለኛ የግዕዝ ፊደል ወደ ቪዲዮ ጽሑፍ (Captions) ቀይሮ በቪዲዮው ላይ በጥራት ያስቀምጥልዎታል።",
  },
  {
    q: "Are my files, payment receipts, and optional API keys safe?",
    qAm: "ፋይሎቼ፣ የክፍያ ደረሰኞቼ እና የግል API ቁልፎቼ ደህንነታቸው የተጠበቀ ነው?",
    a: "Yes. Your uploaded files and any custom API keys you choose to add are encrypted and strictly isolated to your account. Payment screenshots are used solely to verify your subscription and are never shared with third parties—and you don't need any API keys at all to use the Free Plan.",
    aAm: "አዎ። የሚጭኗቸው ፋይሎች እና በፍላጎትዎ የሚያስገቧቸው API ቁልፎች በምስጠራ (Encryption) ተጠብቀው ለእርስዎ ብቻ ተለይተው ይቀመጣሉ። የክፍያ ደረሰኞች የሚያገለግሉት ክፍያዎን ለማረጋገጥ ብቻ ሲሆን ለሦስተኛ ወገን አይጋሩም። በነፃው ፓኬጅ ለመጀመርም ምንም API ቁልፍ ማስገባት አይጠበቅብዎትም።",
  },
];

export function LandingPage() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [lang, setLang] = useState<"en" | "am">("en");
  const [status, setStatus] = useState<DownloadsStatus | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<"privacy" | "terms" | null>(null);
  const isDownloadRoute = typeof window !== "undefined" && window.location.pathname.startsWith("/download");
  const [activeBotId, setActiveBotId] = useState("chief");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showTechStack, setShowTechStack] = useState(false);
  // CBE & Telebirr checkout modal state
  const [session, setSession] = useState<SessionState | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [selectedPlan, setSelectedPlan] = useState<(typeof ETHIOPIA_PLANS)[number] | null>(null);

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
      .then(async (d: DownloadsStatus | null) => {
        if (d?.windows?.available) {
          setStatus(d);
          return;
        }
        try {
          const ghRes = await serverFetch("https://api.github.com/repos/Mrcutekiller/Mr.bot/releases/latest");
          if (ghRes.ok) {
            const release = (await ghRes.json()) as {
              assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
            };
            const exeAsset = release.assets?.find((a) => /\.exe$/i.test(a.name ?? ""));
            if (exeAsset?.browser_download_url) {
              setStatus({
                android: d?.android ?? { available: false, filename: null, url: null, sizeBytes: null },
                windows: {
                  available: true,
                  filename: exeAsset.name ?? "Mr.bot-Setup.exe",
                  url: exeAsset.browser_download_url,
                  sizeBytes: exeAsset.size ?? null,
                },
              });
              return;
            }
          }
        } catch {
          // GitHub release lookup failed; leave windows unavailable instead of linking a 404.
        }
        setStatus(d);
      })
      .catch(() => setStatus(null));
    void serverFetch("/api/feedback")
      .then((r) => (r.ok ? r.json() : null))
      .then(async (d: { entries?: FeedbackEntry[] } | null) => {
        if (Array.isArray(d?.entries)) {
          setFeedbackList(d.entries);
          return;
        }
        const rows = await fetchSupabaseFeedback().catch(() => []);
        if (rows.length > 0) {
          setFeedbackList(rows.map((r) => ({
            id: r.id,
            name: r.name,
            rating: r.rating,
            message: r.message,
            createdAt: Date.parse(r.created_at) || Date.now(),
          })));
        }
      })
      .catch(async () => {
        const rows = await fetchSupabaseFeedback().catch(() => []);
        if (rows.length > 0) {
          setFeedbackList(rows.map((r) => ({
            id: r.id,
            name: r.name,
            rating: r.rating,
            message: r.message,
            createdAt: Date.parse(r.created_at) || Date.now(),
          })));
        }
      });
  }, []);

  useEffect(() => {
    const root = scrollRef.current;
    if (
      isDownloadRoute ||
      !root ||
      !("IntersectionObserver" in window) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const sections = root.querySelectorAll<HTMLElement>("#main-content > section");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { root, threshold: 0.12, rootMargin: "0px 0px -24px 0px" },
    );

    sections.forEach((section) => {
      section.classList.add("mrbot-section-reveal");
      observer.observe(section);
    });

    return () => {
      observer.disconnect();
      sections.forEach((section) => section.classList.remove("mrbot-section-reveal", "is-visible"));
    };
  }, [isDownloadRoute]);

  const activeBot = PREVIEW_BOTS.find((b) => b.id === activeBotId) ?? PREVIEW_BOTS[0]!;

  const windows = status?.windows;
  const windowsHref = windows?.available && windows.url ? windows.url : null;
  const windowsFilename = windows?.filename ?? "Mr.bot-Setup.exe";
  const isAm = lang === "am";
  const heroCapabilities = [
    {
      icon: MessageCircle,
      label: isAm ? "AI ውይይት እና ኤጀንቶች" : "AI chat and agents",
      description: isAm
        ? "ጥያቄዎችን ይጠይቁ፣ ሞዴሎችን ይምረጡ እና ለተደጋጋሚ ሥራ ልዩ ቦቶችን ይፍጠሩ።"
        : "Ask questions, choose models, and create specialist bots for the work you repeat.",
    },
    {
      icon: Code2,
      label: isAm ? "ድር እና UI/UX ንድፍ" : "Web and UI/UX design",
      description: isAm
        ? "የድረ ገጽ ሀሳቦችን ያዳብሩ፣ የተጠቃሚ መገናኛን ያስተካክሉ እና ወደ ሚሰራ ኮድ ይቀይሩ።"
        : "Shape website ideas, refine interface details, and turn the direction into working code.",
    },
    {
      icon: Video,
      label: isAm ? "ቪዲዮ እና ድምፅ" : "Video and audio",
      description: isAm
        ? "ቪዲዮዎችን በቀለም፣ በሽግግር፣ በጽሑፍ እና በሙዚቃ ያስተካክሉ።"
        : "Edit clips with color, transitions, captions, and music controls.",
    },
    {
      icon: BookOpen,
      label: isAm ? "ጥናት እና አውቶሜሽን" : "Study and automation",
      description: isAm
        ? "በዋይትቦርድ ይማሩ፣ ከዚያ ተደጋጋሚ ልጥፎችን ያቅዱ።"
        : "Learn with a live whiteboard, then schedule routine social posts.",
    },
  ];

  function openCbeModal(plan: (typeof ETHIOPIA_PLANS)[number]) {
    setSelectedPlan(plan);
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
      if (res.ok) {
        const data = (await res.json()) as { entries?: FeedbackEntry[]; error?: string };
        if (Array.isArray(data.entries)) setFeedbackList(data.entries);
        setFbMessage("");
        setFbStatus(isAm ? "እናመሰግናለን! አስተያየትዎ ተልኳል።" : "Thank you! Your feedback has been posted.");
      } else {
        const sbRow = await submitSupabaseFeedback({ name: fbName, rating: fbRating, message: fbMessage });
        if (sbRow) {
          setFeedbackList((prev) => [{
            id: sbRow.id,
            name: sbRow.name,
            rating: sbRow.rating,
            message: sbRow.message,
            createdAt: Date.parse(sbRow.created_at) || Date.now(),
          }, ...prev]);
          setFbMessage("");
          setFbStatus(isAm ? "እናመሰግናለን! አስተያየትዎ ተልኳል።" : "Thank you! Your feedback has been posted.");
        } else {
          setFbStatus("Could not send feedback.");
        }
      }
    } catch {
      const sbRow = await submitSupabaseFeedback({ name: fbName, rating: fbRating, message: fbMessage }).catch(() => null);
      if (sbRow) {
        setFeedbackList((prev) => [{
          id: sbRow.id,
          name: sbRow.name,
          rating: sbRow.rating,
          message: sbRow.message,
          createdAt: Date.parse(sbRow.created_at) || Date.now(),
        }, ...prev]);
        setFbMessage("");
        setFbStatus(isAm ? "እናመሰግናለን! አስተያየትዎ ተልኳል።" : "Thank you! Your feedback has been posted.");
      } else {
        setFbStatus("Could not send feedback.");
      }
    } finally {
      setFbBusy(false);
    }
  }

  return (
    <div ref={scrollRef} id="top" className="mrbot-landing fixed inset-0 overflow-x-hidden overflow-y-auto scroll-smooth antialiased selection:bg-[#dce2ea]/30 selection:text-white">
      <ScrollStoryBackdrop scrollRef={scrollRef} />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#dce2ea] focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-black"
      >
        {isAm ? "ወደ ዋናው ይዘት እለፍ" : "Skip to content"}
      </a>

      {/* Floating compact pill navigation bar (B7) */}
      <header className="sticky top-4 z-30 mx-auto mt-4 flex w-fit max-w-[calc(100vw-2rem)] items-center gap-4 rounded-full border border-white/10 bg-[#181818]/85 px-4 py-2 backdrop-blur-md">
        <a
          href="/"
          aria-current={!isDownloadRoute ? "page" : undefined}
          className="flex items-center gap-2 font-semibold tracking-tight text-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
        >
          <BotMark size={24} />
          <span className="title-3">Mr.bot</span>
        </a>

        <nav className="hidden items-center gap-4 text-[#a1a1aa] md:flex" aria-label="Primary">
          <a href="/#preview" className="title-4 transition-colors duration-300 hover:text-white">{isAm ? "ቅድመ እይታ" : "Product"}</a>
          <a href="/#workflow" className="title-4 transition-colors duration-300 hover:text-white">{isAm ? "አሰራር" : "How it works"}</a>
          <a
            href="/download"
            aria-current={isDownloadRoute ? "page" : undefined}
            className={`title-4 transition-colors duration-300 hover:text-white ${isDownloadRoute ? "text-white" : ""}`}
          >
            {isAm ? "አውርድ" : "Download"}
          </a>
          <a href="/#pricing" className="title-4 transition-colors duration-300 hover:text-white">{isAm ? "ዋጋ (ETB)" : "Pricing"}</a>
          <a href="/#faq" className="title-4 transition-colors duration-300 hover:text-white">FAQ</a>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang((l) => (l === "en" ? "am" : "en"))}
            className="caption-3 rounded-full border border-white/15 bg-[#1F1F1F] px-3 py-1.5 text-[#d4d4d8] transition-colors duration-300 hover:border-[#dce2ea]/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dce2ea]"
            title="Switch English / አማርኛ"
          >
            EN | አማ
          </button>
          <a
            href="/pair?action=signup"
            className="button-sm hidden rounded-full bg-[#dce2ea] px-3 py-1.5 text-black transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 active:scale-[0.98] sm:inline-flex"
          >
            {isAm ? "በነፃ ጀምር" : "Start free"}
          </a>
          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#1F1F1F] text-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.95] md:hidden"
          >
            <span className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${mobileMenuOpen ? "rotate-90" : "rotate-0"}`}>
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </span>
          </button>
        </div>
      </header>

      {/* Full-height mobile menu with staggered 24px entrance */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex flex-col justify-between bg-[#000000]/95 p-6 backdrop-blur-xl md:hidden">
          <div className="flex items-center justify-between">
            <a href="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 text-white">
              <BotMark size={24} />
              <span className="title-2">Mr.bot</span>
            </a>
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#181818] text-white"
            >
              <X size={18} />
            </button>
          </div>
          <nav className="flex flex-col gap-6" aria-label="Mobile">
            {[
              { href: "/#preview", label: isAm ? "ቅድመ እይታ" : "Product" },
              { href: "/#workflow", label: isAm ? "አሰራር" : "How it works" },
              { href: "/download", label: isAm ? "አውርድ" : "Download" },
              { href: "/#pricing", label: isAm ? "ዋጋ (ETB)" : "Pricing" },
              { href: "/#faq", label: "FAQ" },
            ].map((item, idx) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                style={{ animationDelay: `${Math.min(idx * 60, 400)}ms` }}
                className="heading-4 mrbot-enter text-white transition-colors hover:text-[#dce2ea]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <a
            href="/pair?action=signup"
            onClick={() => setMobileMenuOpen(false)}
            className="button-md inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#dce2ea] px-3 py-2 text-black"
          >
            {isAm ? "በነፃ ጀምር" : "Start free in browser"}
            <ArrowRight size={16} />
          </a>
        </div>
      ) : null}

      {!isDownloadRoute ? <DesktopShelf /> : null}

      <main id="main-content" className="relative mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        {isDownloadRoute ? (
          <DownloadPageView
            lang={lang}
            windows={windows}
            android={status?.android}
            windowsHref={windowsHref}
            windowsFilename={windowsFilename}
          />
        ) : (
          <>
            <section className="mrbot-showcase-hero relative grid items-center gap-4 pt-8 lg:grid-cols-[0.86fr_1.14fr] lg:gap-0 lg:pt-0">
              <div className="mrbot-hero-copy order-1 z-10 max-w-2xl">
                <div className="mrbot-enter mb-5 inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#dce2ea] shadow-[0_0_12px_rgba(62,207,142,0.7)]" />
                  <span className="caption-3 tracking-[0.18em] text-[#d4d4d8]">
                    {isAm ? "የMr.bot የAI የሥራ ቦታ" : "YOUR AI WORKSPACE · BUILT FOR ETHIOPIA"}
                  </span>
                </div>

                <h1 className="heading-1 mrbot-showcase-title mrbot-enter-delay-1 max-w-[680px] bg-gradient-to-r from-[#FFFFFF] to-[#9B9B9B] bg-clip-text text-transparent">
                  {isAm ? (
                    <>
                      ከመጀመሪያ ሀሳብ
                      <br />
                      እስከ ውጤት።
                    </>
                  ) : (
                    <>
                      Your AI desk
                      <br />
                      for finished work.
                    </>
                  )}
                </h1>

                <p className="body-3 mrbot-enter-delay-1 mt-5 max-w-[560px] text-[#a1a1aa]">
                  {isAm
                    ? "ይወያዩ፣ ድረ ገጾችን ይንደፉ እና ይገንቡ፣ ቪዲዮ ያስተካክሉ፣ በዋይትቦርድ ይማሩ እና ተደጋጋሚ ሥራዎችን በአንድ የAI የሥራ ቦታ ያከናውኑ።"
                    : "Mr.bot is a desktop AI workspace for chat, design, code, real 3D assets, live side by side video editing, learning, and routine work. Ask once and keep the work moving on your PC."}
                </p>

                <div className="mrbot-enter-delay-2 mt-7 flex flex-wrap items-center gap-4">
                  <a
                    href={windowsHref ?? "/download"}
                    download={windowsHref ? windowsFilename : undefined}
                    className="button-md inline-flex items-center gap-2 rounded-lg bg-[#dce2ea] px-3 py-2 text-black transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dce2ea]"
                  >
                    {isAm ? "የWindows መተግበሪያ ያውርዱ" : "Download for Windows"}
                    <ArrowRight size={16} />
                  </a>
                  <p className="caption-2 text-[#a1a1aa]">
                    {isAm ? "API ቁልፍ አያስፈልግም · አማርኛ እና እንግሊዝኛ" : "No API key needed · English and Amharic"}
                  </p>
                </div>
              </div>

              <div className="mrbot-showcase-stage mrbot-enter-delay-3 relative order-2 mx-auto flex w-full items-center justify-center">
                <div aria-hidden="true" className="mrbot-stage-orbit mrbot-stage-orbit--outer" />
                <div aria-hidden="true" className="mrbot-stage-orbit mrbot-stage-orbit--middle" />
                <div aria-hidden="true" className="mrbot-stage-orbit mrbot-stage-orbit--inner" />
                <div className="mrbot-mascot-float relative z-10">
                  <AnimatedBotLogo size={390} speaking={false} interactive showTile={false} className="mrbot-hero-mascot" />
                </div>
                {heroCapabilities.map(({ icon: Icon, label }, index) => (
                  <span key={label} className={`mrbot-stage-node mrbot-stage-node--${index + 1}`}>
                    <Icon aria-hidden="true" size={15} className="shrink-0 text-[#dce2ea]" />
                    <span>{label}</span>
                  </span>
                ))}
              </div>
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
                            className={`flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-all duration-300 active:scale-[0.98] md:w-full md:gap-2.5 ${isSelected ? "bg-white/[0.09] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white/90"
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
                        <Sparkles size={11} className="text-[#dce2ea]" />
                        English &amp; አማርኛ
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

                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-[12px] text-[#71717a] sm:text-[13px]">
                      <span className="truncate">
                        {isAm ? "Mr.botን በአማርኛ ወይም በእንግሊዝኛ ማንኛውንም ነገር ይጠይቁ..." : "Ask Mr.bot anything in English or አማርኛ..."}
                      </span>
                      <span className="ml-3 shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-[#a1a1aa]">Send</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8">
                <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="caption-3 tracking-widest text-[#dce2ea]">
                      {isAm ? "MR.BOT የሥራ ቦታ" : "THE MR.BOT WORKSPACE"}
                    </p>
                    <h2 className="heading-3 mt-2 text-white">
                      {isAm ? "ከMr.bot ጋር ምን ማድረግ ይችላሉ?" : "Explore what you can do with Mr.bot"}
                    </h2>
                  </div>
                  <p className="body-6 max-w-sm text-[#a1a1aa]">
                    {isAm
                      ? "ከጥያቄ፣ ከፈጠራ ሀሳብ ወይም ከሚደጋገም ሥራ ይጀምሩ።"
                      : "See the desktop tools before you download: each workspace is built for a different kind of finished result."}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {heroCapabilities.map(({ icon: Icon, label, description }, index) => (
                    <article
                      key={label}
                      className="group rounded-2xl border border-white/10 bg-[#181818]/90 p-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#dce2ea]/10 text-[#dce2ea] transition-colors duration-300 group-hover:bg-[#dce2ea]/20">
                          <Icon aria-hidden="true" size={18} />
                        </span>
                        <span className="caption-5 font-mono text-[#71717a]">{String(index + 1).padStart(2, "0")}</span>
                      </div>
                      <h3 className="title-2 mt-5 text-white">{label}</h3>
                      <p className="body-6 mt-2 text-[#a1a1aa]">{description}</p>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            {/* Outcome Strip + Collapsible Tech Stack */}
            <section className="mt-12 rounded-2xl border border-white/10 bg-[#181818] p-6">
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-[#a1a1aa] sm:gap-x-8">
                {OUTCOME_PILLS.map((item) => (
                  <span key={item} className="caption-1 transition-colors duration-300 hover:text-white">{item}</span>
                ))}
              </div>
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => setShowTechStack((v) => !v)}
                  className="caption-4 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#1F1F1F] px-3 py-1.5 text-[#a1a1aa] transition-colors duration-300 hover:border-white/25 hover:text-white"
                >
                  <span>{showTechStack ? "Hide Tech Stack & Models" : "View Tech Stack & Models"}</span>
                  <ChevronDown size={13} className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${showTechStack ? "rotate-180" : ""}`} />
                </button>
                {showTechStack ? (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    {TECH_STACK.map((tech) => (
                      <span key={tech} className="caption-4 rounded-full border border-white/10 bg-[#272727] px-3 py-1 text-[#d4d4d8]">
                        {tech}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>

            {/* Mandatory B11 Tagline Reveal */}
            <TaglineReveal lang={lang} />

            {/* Video-inspired 02 / 03 alternating parallax scroll scenes */}
            <EditorialStoryScenes lang={lang} />

            {/* How It Works */}
            <section id="workflow" className="mt-16 sm:mt-20">
              <div className="text-center">
                <h2 className="text-[26px] font-bold tracking-tight text-white sm:text-[34px]">
                  {isAm ? <>በ3 ቀላል ደረጃዎች <span className="text-[#dce2ea]">በራስ-ሰር</span> ይጀምሩ</> : <>From idea to <span className="text-[#dce2ea]">autopilot</span> in 3 steps</>}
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
                        <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#dce2ea]/15 text-[#dce2ea]">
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

            {/* Real 9:16 TikTok Video Editing: side-by-side autoplay & auto-loop */}
            <section id="demo-video" className="mt-16 sm:mt-24">
              <div className="mx-auto max-w-[680px] text-center">
                <div className="caption-3 inline-flex items-center gap-1.5 rounded-full border border-[#dce2ea]/30 bg-[#181818] px-3 py-1 text-[#dce2ea]">
                  <Video size={13} />
                  {isAm ? "የቪዲዮ አርትዖት · በፊት እና በኋላ" : "9:16 Video Editing · Before & After"}
                </div>
                <h2 className="heading-3 mt-3 text-white">
                  {isAm ? "ከራው ቪዲዮ ወደ ዝግጁ ቲክቶክ በራስ ሰር" : "Raw clip to ready TikTok, side by side"}
                </h2>
                <p className="body-6 mt-2 text-[#a1a1aa]">
                  {isAm
                    ? "ሁለቱም ቪዲዮዎች በራሳቸው ይጫወታሉ እና ይደጋገማሉ — የቀለም ማስተካከያ፣ ክሮፕ እና ጽሑፍ በFFmpeg።"
                    : "Both clips autoplay and loop automatically: unedited 9:16 footage on the left, color graded and captioned by Mr.bot on the right."}
                </p>
              </div>

              <div className="mx-auto mt-8 grid max-w-3xl gap-6 rounded-2xl border border-white/10 bg-[#181818] p-5 sm:grid-cols-2 sm:p-8">
                <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="caption-4 rounded-full bg-[#272727] px-2.5 py-0.5 text-[#d4d4d8]">
                      BEFORE · Raw Clip
                    </span>
                    <span className="caption-5 text-[#a1a1aa]">16:9 unedited</span>
                  </div>
                  <video
                    src="/landing/tiktok-before.mp4"
                    autoPlay
                    muted
                    loop
                    playsInline
                    controls
                    preload="auto"
                    aria-label="Raw unedited GTA6 clip before Mr.bot editing"
                    className="mx-auto aspect-video w-full rounded-lg border border-white/10 bg-black object-cover"
                  />
                </div>

                <div className="rounded-xl border border-[#dce2ea]/40 bg-[#1F1F1F] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="caption-4 rounded-full bg-[#dce2ea]/20 px-2.5 py-0.5 text-[#dce2ea]">
                      AFTER · Edited by Mr.bot
                    </span>
                    <span className="caption-5 text-[#dce2ea]">Color + Captions</span>
                  </div>
                  <video
                    src="/landing/tiktok-after.mp4"
                    autoPlay
                    muted
                    loop
                    playsInline
                    controls
                    preload="auto"
                    aria-label="Edited 9:16 TikTok clip with color grade and captions by Mr.bot"
                    className="mx-auto aspect-[9/16] max-h-[460px] w-full rounded-lg border border-[#dce2ea]/30 bg-black object-cover"
                  />
                </div>
              </div>
            </section>

            <StudyTutorDemo lang={lang} />

            {/* Downloads Section */}
            <section id="downloads" className="mt-16 sm:mt-24">
              <div className="mx-auto max-w-[680px] text-center">
                <h2 className="heading-3 text-white">
                  {isAm ? <><span className="text-[#dce2ea]">Mr.bot</span> አውርድ</> : <>Download <span className="text-[#dce2ea]">Mr.bot</span></>}
                </h2>
                <p className="body-6 mt-2 text-[#a1a1aa]">
                  {isAm
                    ? "በWindows ኮምፒውተር ላይ የMr.bot ዴስክቶፕ መተግበሪያን ያውርዱ፣ በስልክዎ ላይ ግን በእርስዎ ኢሜይል በመግባት የእርስዎን የኮምፒውተር ሥራ ቦታ ይክፈቱ።"
                    : "Download the Windows desktop app and run your work locally 24/7. On your phone, sign in with the same email and your PC workspace opens there too."}
                </p>
              </div>

              <DownloadCards
                lang={lang}
                windows={windows}
                android={status?.android}
                windowsHref={windowsHref}
                windowsFilename={windowsFilename}
              />
            </section>

            {/* Pricing Section (Ethiopia · ETB · CBE Birr & Telebirr) */}
            <section id="pricing" className="mt-16 sm:mt-20">
              <div className="text-center">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#dce2ea]/30 bg-[#dce2ea]/10 px-3 py-1 text-[12px] font-medium text-[#dce2ea]">
                  {isAm ? "በሲቢኢ ብር እና በቴሌብር ይክፈሉ · ቪዛ ካርድ አያስፈልግም" : "Pay with CBE Birr & Telebirr · No Visa card required"}
                </div>
                <h2 className="mt-3 text-[26px] font-bold tracking-tight text-white sm:text-[34px]">
                  {isAm ? "ቀላል የኢትዮጵያ ብር ክፍያ" : "Simple local pricing for Ethiopia"}
                </h2>
                <p className="mt-2 text-[14px] text-[#a1a1aa]">
                  {isAm
                    ? "በሲቢኢ ብር ወይም በቴሌብር QR ይክፈሉ እና የደረሰኝ ስክሪንሾት ይላኩ — ከ60 ሰከንድ ባነሰ ጊዜ በራሱ ይረጋገጣል።"
                    : "Pay with CBE Birr & Telebirr QR and upload your receipt screenshot — verified automatically in under 60 seconds."}
                </p>
                <div className="mt-5 inline-flex items-center rounded-full border border-white/15 bg-[#0d0e11] p-1 text-[12px]">
                  <button
                    type="button"
                    onClick={() => setBillingCycle("monthly")}
                    className={`rounded-full px-4 py-1.5 font-medium transition-colors ${billingCycle === "monthly" ? "bg-[#dce2ea] text-black" : "text-[#a1a1aa] hover:text-white"
                      }`}
                  >
                    {isAm ? "በወር (Monthly)" : "Monthly"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle("yearly")}
                    className={`rounded-full px-4 py-1.5 font-medium transition-colors ${billingCycle === "yearly" ? "bg-[#dce2ea] text-black" : "text-[#a1a1aa] hover:text-white"
                      }`}
                  >
                    {isAm ? "በዓመት · 20% ቅናሽ" : "Yearly · Save 20%"}
                  </button>
                </div>
              </div>

              <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {ETHIOPIA_PLANS.map((plan) => {
                  const displayPrice = billingCycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
                  const numericAmount = billingCycle === "yearly" ? plan.yearlyNumeric : plan.monthlyNumeric;
                  const periodLabel = isAm ? "/ በወር" : "/ month";
                  const features = isAm ? plan.featuresAm : plan.features;
                  return (
                    <div
                      key={plan.name}
                      className={`flex flex-col justify-between rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-1.5 ${plan.highlight
                        ? "border-[#dce2ea]/60 bg-[#0d1411] shadow-lg shadow-[#dce2ea]/10 hover:border-[#dce2ea]"
                        : "border-white/10 bg-[#0d0e11] hover:border-white/25"
                        }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[17px] font-semibold text-white">{isAm ? plan.nameAm : plan.name}</h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${plan.highlight
                              ? "bg-[#dce2ea]/20 text-[#dce2ea]"
                              : "bg-white/10 text-[#a1a1aa]"
                              }`}
                          >
                            {isAm ? plan.badgeAm : plan.badge}
                          </span>
                        </div>
                        <div className="mt-4 flex items-baseline gap-1.5">
                          <span className="text-[28px] font-bold text-white">{displayPrice}</span>
                          <span className="text-[12px] text-[#71717a]">{periodLabel}</span>
                        </div>
                        {billingCycle === "yearly" && numericAmount > 0 ? (
                          <p className="mt-1 text-[11px] font-medium text-[#dce2ea]">
                            {isAm ? "በዓመት ሲከፈል · 20% ቅናሽ" : "Billed yearly · Save 20%"}
                          </p>
                        ) : null}
                        <p className="mt-2 text-[12px] leading-relaxed text-[#a1a1aa]">{isAm ? plan.descriptionAm : plan.description}</p>
                        <ul className="mt-4 space-y-2">
                          {features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2 text-[12px] text-[#d4d4d8]">
                              <Check size={14} className="mt-0.5 shrink-0 text-[#dce2ea]" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      {numericAmount > 0 ? (
                        <button
                          type="button"
                          onClick={() => openCbeModal(plan)}
                          className={`mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[12px] font-semibold transition-all duration-200 active:scale-[0.97] ${plan.highlight
                            ? "bg-[#dce2ea] text-black"
                            : "border border-white/15 bg-white/5 text-white hover:bg-white/10"
                            }`}
                        >
                          {isAm ? plan.ctaAm : plan.cta}
                          <ArrowRight size={13} />
                        </button>
                      ) : (
                        <a
                          href={plan.href}
                          className="mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-[12px] font-semibold text-white transition-all duration-200 hover:bg-white/10 active:scale-[0.97]"
                        >
                          {isAm ? plan.ctaAm : plan.cta}
                          <ArrowRight size={13} />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Pricing Trust Bar */}
              <div className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d0e11] p-4 sm:grid-cols-3 sm:p-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#dce2ea]" />
                  <div>
                    <p className="text-[13px] font-semibold text-white">
                      {isAm ? "ፈጣን የክፍያ ማረጋገጫ" : "Fast Receipt Verification"}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                      {isAm
                        ? "የሲቢኢ ብር እና የቴሌብር QR የክፍያ ደረሰኝዎ ከ60 ሰከንድ ባነሰ ጊዜ በራሱ ተረጋግጦ ፓኬጅዎ ይከፈታል።"
                        : "Your CBE Birr and Telebirr QR receipts are verified automatically in under 60 seconds so your plan activates right away."}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MessageCircle size={18} className="mt-0.5 shrink-0 text-[#dce2ea]" />
                  <div>
                    <p className="text-[13px] font-semibold text-white">
                      {isAm ? "ቀጥተኛ የሰው ድጋፍ" : "Direct Human Backup"}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                      {isAm
                        ? "ደረሰኝዎ ባይነበብ ወይም ማንኛውም ችግር ቢያጋጥምዎ፣ የድጋፍ ቡድናችን በፍጥነት ገብቶ ያስተካክልልዎታል።"
                        : "Blurry screenshot or stuck verification? Reach out to our support team and we'll review and activate it quickly."}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#dce2ea]" />
                  <div>
                    <p className="text-[13px] font-semibold text-white">
                      {isAm ? "ደህንነቱ የተጠበቀ እና ሚስጥራዊ" : "Private & Isolated"}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                      {isAm
                        ? "ፋይሎችዎ እና በፍላጎትዎ የሚያስገቧቸው API ቁልፎች በምስጠራ (Encryption) ተጠብቀው ለብቻቸው ይቀመጣሉ።"
                        : "Your uploaded files and optional custom API keys stay encrypted and isolated to your account."}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* About Us Section */}
            <section id="about" className="mt-16 sm:mt-20">
              <div className="rounded-2xl border border-white/10 bg-[#0d0e11] p-5 sm:p-10">
                <div className="max-w-3xl">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#dce2ea]/30 bg-[#dce2ea]/10 px-3 py-1 text-[12px] font-medium text-[#dce2ea]">
                    {isAm ? "ስለ እኛ · ለኢትዮጵያ የተሰራ" : "About Us · Built for Ethiopia"}
                  </div>
                  <h2 className="mt-3 text-[24px] font-bold tracking-tight text-white sm:text-[32px]">
                    {isAm ? <>በ<span className="text-[#dce2ea]">Biruk (Mr.cute)</span> የተሰራ</> : <>Created by <span className="text-[#dce2ea]">Biruk (Mr.cute)</span></>}
                  </h2>
                  <p className="mt-4 text-[14px] leading-relaxed text-[#d4d4d8]">
                    <strong className="text-white">Mr.bot</strong> was built by <strong className="text-white">Biruk (Mr.cute)</strong> with one clear mission: Ethiopians need powerful AI tools, video automation, and online business assistants more than anyone — yet global platforms lock us out by requiring international Mastercard/Visa cards and USD ($).
                  </p>
                  <p className="mt-3 text-[14px] leading-relaxed text-[#a1a1aa]">
                    With Mr.bot, you don&apos;t need a foreign card or dollars. Start free or pay locally in <strong className="text-white">ETB (ብር)</strong> using <strong className="text-white">CBE Birr &amp; Telebirr</strong>, chat in <strong className="text-white">English or አማርኛ</strong>, generate &amp; edit videos with Amharic captions for TikTok, Instagram, and YouTube, and let your AI team work 24/7 even when your PC is off.
                  </p>
                </div>

                <div className="mt-7 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                    <h3 className="text-[14px] font-semibold text-white">No Mastercard or USD Needed</h3>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                      Pay directly in ETB with CBE Birr &amp; Telebirr QR verification, or start free with zero API key setup.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                    <div className="flex items-center gap-2">
                      <Globe size={15} className="text-[#dce2ea]" />
                      <h3 className="text-[14px] font-semibold text-white">English &amp; አማርኛ Native</h3>
                    </div>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                      Replies cleanly in English and Amharic, with accurate Amharic (Ge&apos;ez) video captions and voice tutoring.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                    <h3 className="text-[14px] font-semibold text-white">24/7 Video &amp; Social Autopilot</h3>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-[#a1a1aa]">
                      Auto-crop to 9:16 TikTok, Reels &amp; Shorts, burn in captions, and autopost 24/7 even when your PC is off.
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
                      className="inline-flex items-center gap-2 rounded-full bg-[#dce2ea] px-4 py-2 text-[12px] font-semibold text-black transition-transform duration-200 active:scale-[0.97]"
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
                      <Code2 size={15} className="text-[#dce2ea]" />
                      <span>GitHub · Mrcutekiller</span>
                      <ExternalLink size={12} />
                    </a>
                    <a
                      href="https://t.me/mrcute_killer"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[12px] font-medium text-white transition-colors hover:border-white/35 active:scale-[0.97]"
                    >
                      <MessageCircle size={15} className="text-[#dce2ea]" />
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
                  {isAm ? "ተደጋጋሚ ጥያቄዎች" : "Frequently asked questions"}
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
                        <span>{isAm ? item.qAm : item.q}</span>
                        <Plus size={16} className={`shrink-0 text-[#dce2ea] transition-transform duration-200 ${isOpen ? "rotate-45" : ""}`} />
                      </button>
                      {isOpen ? (
                        <div className="mrbot-enter border-t border-white/[0.06] px-5 py-3.5 text-[13px] leading-relaxed text-[#a1a1aa]">
                          {isAm ? item.aAm : item.a}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Feature Requests & Feedback Section */}
            <section id="feedback" className="mt-16 sm:mt-20">
              <div className="text-center">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#dce2ea]/30 bg-[#dce2ea]/10 px-3 py-1 text-[12px] font-medium text-[#dce2ea]">
                  {isAm ? "የማሻሻያ ሀሳቦች እና አስተያየት" : "Feature Requests & Feedback"}
                </div>
                <h2 className="mt-3 text-[26px] font-bold tracking-tight text-white sm:text-[32px]">
                  {isAm ? "ቀጥሎ ምን እንድንገነባ ይፈልጋሉ?" : "Feature Requests & Feedback"}
                </h2>
                <p className="mt-2 text-[14px] text-[#a1a1aa]">
                  {isAm ? "ሀሳብዎን ወይም ማሻሻያ የሚፈልግ ነገር እዚህ ይጻፉ።" : "Tell us what you love or what feature we should build next."}
                </p>
              </div>

              <div className={`mt-8 grid gap-6 ${feedbackList.length > 0 ? "lg:grid-cols-[1fr_1.1fr]" : "mx-auto max-w-xl"}`}>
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
                            className={star <= fbRating ? "fill-[#dce2ea] text-[#dce2ea]" : "text-[#52525b]"}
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
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-[13px] text-white outline-none focus:border-[#dce2ea]"
                  />

                  <label className="mt-4 block text-[12px] text-[#a1a1aa]" htmlFor="fb-msg">
                    {isAm ? "ሀሳብዎ ወይም አስተያየትዎ" : "Feedback or Feature Request"}
                  </label>
                  <textarea
                    id="fb-msg"
                    rows={3}
                    value={fbMessage}
                    onChange={(e) => setFbMessage(e.target.value)}
                    placeholder={isAm ? "ሀሳብዎን እዚህ ይጻፉ..." : "Write your feedback or feature request..."}
                    maxLength={1000}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-[13px] text-white outline-none focus:border-[#dce2ea]"
                  />

                  {fbStatus ? (
                    <p className="mt-2.5 text-[12px] text-[#dce2ea]">{fbStatus}</p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={fbBusy || !fbMessage.trim()}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#dce2ea] px-5 py-2.5 text-[13px] font-semibold text-black transition-all duration-200 disabled:opacity-50 active:scale-[0.97]"
                  >
                    {fbBusy ? "Sending..." : isAm ? "አስተያየት ላክ" : "Send Feedback"}
                  </button>
                </form>

                {feedbackList.length > 0 ? (
                  <div className="space-y-3">
                    {feedbackList.slice(0, 4).map((item) => (
                      <div key={item.id} className="rounded-2xl border border-white/10 bg-[#0d0e11] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-white">{item.name}</span>
                          <div className="flex items-center gap-0.5">
                            {Array.from({ length: item.rating }).map((_, idx) => (
                              <Star key={idx} size={12} className="fill-[#dce2ea] text-[#dce2ea]" />
                            ))}
                          </div>
                        </div>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[#d4d4d8]">{item.message}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>

            <LandingFaqSection lang={lang} />
          </>
        )}
        <LandingFooter lang={lang} onOpenLegal={setLegalDoc} />
      </main>

      {legalDoc ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#181818] p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="title-1 text-white">
                {legalDoc === "privacy" ? "Privacy Policy" : "Terms of Service"}
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setLegalDoc(null)}
                className="rounded-full p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <p className="body-6 mt-3 text-[#d4d4d8]">
              {legalDoc === "privacy"
                ? "Uploaded files, study notes, and optional API keys stay encrypted and scoped to your workspace. CBE Birr receipts are used solely to verify plan payments."
                : "Mr.bot provides AI chat, study tools, video editing, and scheduled automation. You can switch or cancel your plan anytime with no lock in."}
            </p>
          </div>
        </div>
      ) : null}

      {/* CBE & Telebirr Payment Verification Modal */}
      {selectedPlan ? (
        <PaymentCheckoutModal
          selectedPlan={selectedPlan}
          billingCycle={billingCycle}
          signedIn={isConnected(session)}
          isAm={isAm}
          serverFetch={serverFetch}
          copyText={copyText}
          onClose={() => setSelectedPlan(null)}
        />
      ) : null}
    </div>
  );
}
