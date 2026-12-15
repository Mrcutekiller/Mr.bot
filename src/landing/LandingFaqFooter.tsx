import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQ_ITEMS = [
  {
    q: "Do I need a Visa or Mastercard to pay in Ethiopia?",
    amQ: "በኢትዮጵያ ለመክፈል ቪዛ ወይም ማስተርካርድ ያስፈልጋል?",
    a: "No. You can pay in Ethiopian Birr using CBE Birr or Telebirr QR and upload your receipt screenshot for automatic verification.",
    amA: "አያስፈልግም። በሲቢኢ ብር ወይም በቴሌብር QR በብር ከፍለው የደረሰኝ ስክሪንሾት በመላክ በራሱ እንዲረጋገጥ ማድረግ ይችላሉ።",
  },
  {
    q: "Can I use Mr.bot without a Windows PC?",
    amQ: "ያለ ኮምፒውተር በስልክ ብቻ መጠቀም እችላለሁ?",
    a: "Yes. Install the Android APK or open Mr.bot in any browser, then sign in with the same email as your PC and your PC workspace opens on that device. No account yet? Create one in the Windows app first.",
    amA: "አዎ። የአንድሮይድ APK መተግበሪያውን በመጫን ወይም በስልክ ብራውዘር በመክፈት፣ ከኮምፒውተርዎ ጋር ተመሳሳይ ኢሜይል በመጠቀም ይግቡ — የእርስዎ የኮምፒውተር ሥራ ቦታ በእርስዎ መሣሪያ ላይ ይከፍታል። መለያ የሌለ በመጀመሪያ በክፍል ሶፍትዌሩ ይመዝገቡ።",
  },
  {
    q: "How fast is CBE Birr receipt verification?",
    amQ: "የሲቢኢ ብር ደረሰኝ ማረጋገጫ ምን ያህል ጊዜ ይወስዳል?",
    a: "Verification reads the receipt QR code and confirms account details automatically, typically in under 60 seconds.",
    amA: "የደረሰኙን QR ኮድ በመመርመር አብዛኛውን ጊዜ ከ60 ሰከንድ ባነሰ ጊዜ ውስጥ በራሱ ያረጋግጣል።",
  },
  {
    q: "Does the Study Tutor support Amharic and English?",
    amQ: "የጥናት አጋዥ (Study Tutor) በአማርኛ እና በእንግሊዝኛ ይሰራል?",
    a: "Yes. You can switch between English and Amharic anytime and ask questions by text, image, or interactive whiteboard.",
    amA: "አዎ። በማንኛውም ጊዜ በእንግሊዝኛ እና በአማርኛ እየቀያየሩ በጽሑፍ፣ በምስል እና በዋይትቦርድ መጠየቅ ይችላሉ።",
  },
  {
    q: "Can I start for free before upgrading?",
    amQ: "ሳልከፍል በነፃ መሞከር እችላለሁ?",
    a: "Yes. The Starter plan is free with no credit card required so you can test chat, study tools, and downloads first.",
    amA: "አዎ። ምንም ካርድ ሳያስገቡ በነፃው ዕቅድ መጀመር እና መሞከር ይችላሉ።",
  },
  {
    q: "Can I cancel or switch plans later?",
    amQ: "ዕቅዴን በኋላ መቀየር ወይም ማቋረጥ እችላለሁ?",
    a: "Yes. You can change or stop your plan at any time from your account settings with no hidden lock in.",
    amA: "አዎ። በማንኛውም ጊዜ ከመለያ ቅንብሮች ዕቅድዎን መቀየር ወይም ማቋረጥ ይችላሉ።",
  },
];

export function LandingFaqSection({ lang }: { lang: "en" | "am" }) {
  const isAm = lang === "am";
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section id="faq" className="mt-16 sm:mt-24">
      <div className="mx-auto max-w-[680px] text-center">
        <p className="caption-3 uppercase tracking-widest text-[#3ecf8e]">FAQ</p>
        <h2 className="heading-3 mt-2 text-white">
          {isAm ? "ተደጋጋሚ ጥያቄዎች" : "Common questions answered"}
        </h2>
        <p className="body-6 mt-2 text-[#a1a1aa]">
          {isAm
            ? "ስለ ክፍያ፣ ስለ አንድሮይድ እና ስለ 24/7 አሰራር ግልጽ መልሶች።"
            : "Clear answers about ETB payments, Android and Windows apps, and free access."}
        </p>
      </div>

      <div className="mx-auto mt-8 max-w-3xl space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={item.q} className="rounded-2xl border border-white/10 bg-[#181818] p-4">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3ecf8e] rounded-lg p-1"
              >
                <span className="title-3 text-white">{isAm ? item.amQ : item.q}</span>
                <ChevronDown
                  size={18}
                  className={`shrink-0 text-[#a1a1aa] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isOpen ? "rotate-180 text-[#3ecf8e]" : ""
                  }`}
                />
              </button>
              {isOpen ? (
                <p className="body-6 mt-3 px-1 text-[#d4d4d8]">{isAm ? item.amA : item.a}</p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function LandingFooter({
  lang,
  onOpenLegal,
}: {
  lang: "en" | "am";
  onOpenLegal: (doc: "privacy" | "terms") => void;
}) {
  const isAm = lang === "am";
  return (
    <footer className="mt-20 rounded-2xl border border-white/10 bg-[#181818] p-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="title-3 text-white">Mr.bot</p>
          <p className="caption-2 mt-1 text-[#a1a1aa]">
            {isAm
              ? "የኢትዮጵያ AI ስቱዲዮ — ለአንድሮይድ፣ ለWindows እና ለድር።"
              : "AI workspace for Ethiopia across Android, Windows, and browser."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <a href="/download" className="caption-1 text-[#a1a1aa] transition-colors hover:text-white">
            {isAm ? "አውርድ" : "Downloads"}
          </a>
          <button
            type="button"
            onClick={() => onOpenLegal("privacy")}
            className="caption-1 text-[#a1a1aa] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded"
          >
            {isAm ? "የግላዊነት ፖሊሲ" : "Privacy"}
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal("terms")}
            className="caption-1 text-[#a1a1aa] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded"
          >
            {isAm ? "የአጠቃቀም ደንብ" : "Terms"}
          </button>
          <a
            href="#top"
            className="caption-1 text-[#3ecf8e] transition-opacity hover:opacity-80"
          >
            {isAm ? "ወደ ላይ" : "Back to top"}
          </a>
        </div>
      </div>
    </footer>
  );
}
