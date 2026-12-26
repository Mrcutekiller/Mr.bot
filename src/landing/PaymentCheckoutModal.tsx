import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Clock, Copy, FileText, Loader2, ShieldCheck, Upload, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { decodeQrFromImageFile } from "../lib/qr-decode";

type ProviderId = "cbe" | "telebirr";
type PaymentStatus = "PENDING" | "PROCESSING" | "VERIFIED" | "REJECTED" | "INCONCLUSIVE";

interface ReceivingAccount {
  bankOrProviderName: string;
  accountNumber: string;
  accountHolder: string;
}

interface PaymentConfigResponse {
  receivingAccounts: Record<ProviderId, ReceivingAccount>;
}

interface VerifyResponsePayload {
  status: PaymentStatus;
  approved: boolean;
  message: string;
  mismatches?: string[];
  verification?: {
    transactionId?: string;
    senderName?: string;
    receiverName?: string;
    detectedAmount?: number | null;
    transactionDate?: string;
  } | null;
  error?: string;
}

const DEFAULT_ACCOUNTS: Record<ProviderId, ReceivingAccount> = {
  cbe: {
    bankOrProviderName: "Commercial Bank of Ethiopia",
    accountNumber: "1000724852177",
    accountHolder: "Biruk",
  },
  telebirr: {
    bankOrProviderName: "Telebirr",
    accountNumber: "0991721895",
    accountHolder: "Biruk",
  },
};

function readFileAsDataUrl(file: File, onProgress: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    reader.onload = () => {
      onProgress(100);
      resolve(typeof reader.result === "string" ? reader.result : "");
    };
    reader.onerror = () => reject(new Error("Could not read selected receipt file."));
    reader.readAsDataURL(file);
  });
}

export function PaymentCheckoutModal({
  selectedPlan,
  billingCycle,
  signedIn,
  isAm,
  serverFetch,
  copyText,
  onClose,
}: {
  selectedPlan: {
    name: string;
    monthlyPrice: string;
    yearlyPrice: string;
    monthlyNumeric: number;
    yearlyNumeric: number;
  };
  billingCycle: "monthly" | "yearly";
  signedIn: boolean;
  isAm: boolean;
  serverFetch: (path: string, init?: RequestInit) => Promise<Response>;
  copyText: (text: string) => Promise<unknown> | void;
  onClose: () => void;
}) {
  const [provider, setProvider] = useState<ProviderId>("cbe");
  const [accounts, setAccounts] = useState<Record<ProviderId, ReceivingAccount>>(DEFAULT_ACCOUNTS);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [detectedQr, setDetectedQr] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [status, setStatus] = useState<PaymentStatus>("PENDING");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [mismatches, setMismatches] = useState<string[]>([]);
  const [extractedInfo, setExtractedInfo] = useState<VerifyResponsePayload["verification"]>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void serverFetch("/api/payments/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaymentConfigResponse | null) => {
        if (active && data?.receivingAccounts?.cbe && data?.receivingAccounts?.telebirr) {
          setAccounts(data.receivingAccounts);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [serverFetch]);

  const expectedAmount = billingCycle === "yearly" ? selectedPlan.yearlyNumeric : selectedPlan.monthlyNumeric;
  const activeAccount = accounts[provider];

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    const allowedTypes = new Set(["image/jpeg", "image/jpg", "image/png", "application/pdf"]);
    if (!allowedTypes.has(file.type.toLowerCase())) {
      setStatus("REJECTED");
      setStatusMessage("Unsupported file type. Please upload JPG, JPEG, PNG, or PDF.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setStatus("REJECTED");
      setStatusMessage("Receipt file size must be 8 MB or smaller.");
      return;
    }

    setSelectedFile(file);
    setBusy(true);
    setUploadProgress(10);
    setStatus("PROCESSING");
    setStatusMessage("Your payment receipt is being verified. Please wait.");
    setMismatches([]);
    setExtractedInfo(null);

    try {
      let base64 = "";
      let mimeType = file.type.toLowerCase();
      let qrUrl: string | null = null;

      if (mimeType.startsWith("image/")) {
        const decoded = await decodeQrFromImageFile(file);
        base64 = decoded.base64;
        mimeType = decoded.mimeType;
        qrUrl = decoded.qrUrl;
        setPreviewUrl(base64);
        setDetectedQr(qrUrl);
        setUploadProgress(45);
      } else {
        base64 = await readFileAsDataUrl(file, (pct) => setUploadProgress(Math.max(15, Math.round(pct * 0.45))));
        setPreviewUrl(null);
        setDetectedQr(null);
      }

      // 1. Create server-authoritative payment intent
      const intentRes = await serverFetch("/api/payments/intents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          planName: selectedPlan.name,
          billingCycle,
          provider,
        }),
      });
      const intentData = (await intentRes.json()) as { intent?: { id: string }; error?: string };
      if (!intentRes.ok || !intentData.intent?.id) {
        throw new Error(intentData.error ?? "Could not create payment request.");
      }
      setUploadProgress(65);

      // 2. Upload receipt to private storage
      const uploadRes = await serverFetch("/api/payments/receipts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          intentId: intentData.intent.id,
          fileBase64: base64,
          mimeType,
        }),
      });
      if (!uploadRes.ok) {
        const errData = (await uploadRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? "Receipt upload failed.");
      }
      setUploadProgress(85);

      // 3. Run independent provider verification + automatic activation
      const verifyRes = await serverFetch("/api/payments/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          intentId: intentData.intent.id,
          qrUrl: qrUrl ?? undefined,
        }),
      });
      setUploadProgress(100);
      const verifyData = (await verifyRes.json()) as VerifyResponsePayload;

      if (!verifyRes.ok && verifyData.error) {
        setStatus("REJECTED");
        setStatusMessage(verifyData.error);
      } else {
        setStatus(verifyData.status ?? (verifyData.approved ? "VERIFIED" : "REJECTED"));
        setStatusMessage(verifyData.message ?? "");
        setMismatches(Array.isArray(verifyData.mismatches) ? verifyData.mismatches : []);
        setExtractedInfo(verifyData.verification ?? null);
      }
    } catch (error) {
      setStatus("REJECTED");
      setStatusMessage(error instanceof Error ? error.message : "Payment verification failed. Please check your receipt and payment details.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="mrbot-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#0f1115] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3ecf8e]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#3ecf8e]">
              <ShieldCheck size={12} />
              CBE &amp; Telebirr · Ethiopia
            </span>
            <h3 className="mt-2 text-[20px] font-bold text-white">
              {selectedPlan.name} — {expectedAmount.toLocaleString()} ETB
            </h3>
            <p className="text-[12px] text-[#a1a1aa]">
              {billingCycle === "yearly" ? `${selectedPlan.yearlyPrice}/mo billed yearly` : `${selectedPlan.monthlyPrice}/mo billed monthly`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close payment modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {!signedIn ? (
          <div className="mt-5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-5 text-[13px]">
            <p className="font-semibold text-white">
              {isAm ? "ከመክፈልዎ በፊት መግባት (Sign in) አለብዎት" : "Sign in or create an account before paying"}
            </p>
            <p className="mt-1.5 leading-relaxed text-[#d4d4d8]">
              {isAm
                ? "ክፍያዎ ከተረጋገጠ በኋላ መለያዎን ወዲያውኑ ለማሳደግ መግባት አለብዎት።"
                : "We tie every payment intent and receipt to your signed-in account so your subscription activates automatically."}
            </p>
            <a
              href="/pair?action=signup"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#3ecf8e] px-5 py-2 text-[13px] font-semibold text-black"
            >
              {isAm ? "ይግቡ ወይም መለያ ይፍጠሩ" : "Sign in / Create Account"}
              <ArrowRight size={14} />
            </a>
          </div>
        ) : (
          <>
            {/* Step 1: Select Payment Method */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              {(["cbe", "telebirr"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setProvider(id);
                    setCopiedAccount(false);
                  }}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    provider === id
                      ? "border-[#3ecf8e] bg-[#3ecf8e]/12 text-white"
                      : "border-white/10 bg-black/40 text-[#a1a1aa] hover:border-white/25 hover:text-white"
                  }`}
                >
                  <p className="text-[13px] font-semibold">{id === "cbe" ? "CBE" : "Telebirr"}</p>
                  <p className="text-[11px] opacity-80">{accounts[id].bankOrProviderName}</p>
                </button>
              ))}
            </div>

            {/* Step 2: Payment Instructions */}
            <div className="mt-4 flex flex-col items-center gap-4 rounded-xl border border-white/10 bg-black/50 p-4 sm:flex-row">
              <div className="rounded-xl bg-white p-2.5">
                <QRCodeSVG
                  value={`${provider.toUpperCase()}:${activeAccount.accountNumber}:${activeAccount.accountHolder}:${expectedAmount}-ETB`}
                  size={100}
                  level="M"
                />
              </div>
              <div className="min-w-0 flex-1 text-[13px] text-[#d4d4d8]">
                <p className="font-semibold text-white">
                  Transfer exactly <span className="text-[#3ecf8e]">{expectedAmount.toLocaleString()} ETB</span>
                </p>
                <div className="mt-2 rounded-lg border border-white/10 bg-[#12151a] p-2.5 text-[12px]">
                  <p className="text-[#a1a1aa]">
                    Account Name: <strong className="text-white">{activeAccount.accountHolder}</strong>
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-semibold text-[#3ecf8e]">{activeAccount.accountNumber}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void copyText(activeAccount.accountNumber);
                        setCopiedAccount(true);
                        window.setTimeout(() => setCopiedAccount(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[11px] text-white hover:bg-white/20"
                    >
                      <Copy size={11} />
                      {copiedAccount ? "Copied!" : "Copy"}
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-[#a1a1aa]">
                  Selected provider: <strong className="text-white">{provider === "cbe" ? "CBE" : "Telebirr"}</strong>
                </p>
              </div>
            </div>

            {/* Step 3: Screenshot / PDF Upload */}
            <div className="mt-4">
              <p className="text-[13px] font-semibold text-white">Upload Payment Receipt (JPG, JPEG, PNG, PDF)</p>
              <label className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-black/40 p-5 text-center transition-colors hover:border-[#3ecf8e]/60">
                <Upload size={20} className="text-[#3ecf8e]" />
                <span className="text-[13px] text-[#d4d4d8]">
                  {busy ? "Uploading & verifying receipt..." : "Select screenshot or PDF receipt"}
                </span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  disabled={busy}
                  onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>

            {selectedFile && (
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-black/40 p-2.5">
                {previewUrl ? (
                  <img src={previewUrl} alt="Uploaded receipt preview" className="h-14 w-14 rounded-lg object-cover" />
                ) : (
                  <div className="grid h-14 w-14 place-items-center rounded-lg bg-white/5 text-[#3ecf8e]">
                    <FileText size={22} />
                  </div>
                )}
                <div className="min-w-0 flex-1 text-[12px]">
                  <p className="truncate font-medium text-white">{selectedFile.name}</p>
                  <p className="truncate text-[#a1a1aa]">
                    {provider.toUpperCase()} · {expectedAmount.toLocaleString()} ETB
                    {detectedQr ? ` · QR detected` : ""}
                  </p>
                  {busy && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div className="h-full bg-[#3ecf8e] transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 4: Verification Status */}
            {status !== "PENDING" && (
              <div
                className={`mt-4 rounded-xl border p-4 text-[13px] ${
                  status === "VERIFIED"
                    ? "border-[#3ecf8e]/50 bg-[#3ecf8e]/10 text-[#d1fae5]"
                    : status === "PROCESSING"
                      ? "border-sky-400/40 bg-sky-500/10 text-sky-100"
                      : status === "INCONCLUSIVE"
                        ? "border-amber-400/40 bg-amber-500/10 text-amber-100"
                        : "border-red-500/40 bg-red-500/10 text-red-200"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {status === "VERIFIED" ? (
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#3ecf8e]" />
                  ) : status === "PROCESSING" ? (
                    <Loader2 size={18} className="mt-0.5 shrink-0 animate-spin text-sky-400" />
                  ) : status === "INCONCLUSIVE" ? (
                    <Clock size={18} className="mt-0.5 shrink-0 text-amber-400" />
                  ) : (
                    <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-400" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white">Status: {status}</p>
                    <p className="mt-1 leading-relaxed">{statusMessage}</p>
                    {extractedInfo?.transactionId && (
                      <p className="mt-1.5 font-mono text-[11px] text-white/80">
                        Txn: {extractedInfo.transactionId}
                        {extractedInfo.detectedAmount !== null && extractedInfo.detectedAmount !== undefined
                          ? ` · ${extractedInfo.detectedAmount} ETB`
                          : ""}
                        {extractedInfo.receiverName ? ` · To: ${extractedInfo.receiverName}` : ""}
                      </p>
                    )}
                    {mismatches.length > 0 && (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px]">
                        {mismatches.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    )}
                    {status === "VERIFIED" && (
                      <a
                        href="/pair?action=signup"
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#3ecf8e] px-4 py-1.5 text-[12px] font-semibold text-black"
                      >
                        Continue to Mr.bot
                        <ArrowRight size={13} />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
