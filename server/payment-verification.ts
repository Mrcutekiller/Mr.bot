import {
  ALLOWED_RECEIPT_MIME_TYPES,
  MAX_RECEIPT_BYTES,
  TRUSTED_CBE_HOSTS,
  TRUSTED_TELEBIRR_HOSTS,
  getReceivingAccounts,
  type PaymentProvider,
} from "./payment-config.ts";
import { normalizeTin } from "./cbe-verify.ts";

export type VerificationStatus = "PENDING" | "PROCESSING" | "VERIFIED" | "REJECTED" | "INCONCLUSIVE";

export const STATUS_MESSAGES: Record<VerificationStatus, string> = {
  PENDING: "Waiting for your payment receipt upload.",
  PROCESSING: "Your payment receipt is being verified. Please wait.",
  VERIFIED: "Payment successfully verified. Your subscription is now active.",
  INCONCLUSIVE: "We received your receipt, but some information could not be confirmed. Your payment is awaiting further verification.",
  REJECTED: "Payment verification failed. Please check your receipt and payment details.",
};

export interface ReceiptResourceCheck {
  accessible: boolean;
  statusCode: number | null;
  contentType: string;
  format: "pdf" | "html" | "unsupported";
  errorDetail?: string;
}

export interface ProviderReceiptData {
  provider: PaymentProvider;
  receiptUrl: string;
  reachable: boolean;
  renderedTextAvailable: boolean;
  transactionId: string;
  amount: number | null;
  senderName: string;
  receiverName: string;
  transactionDate: string;
  errorDetail?: string;
}

export interface ExtractedScreenshotData {
  providerHint: PaymentProvider | null;
  qrUrl: string;
  transactionId: string;
  amount: number | null;
  senderName: string;
  receiverName: string;
  transactionDate: string;
}

export interface VerifyPaymentInput {
  provider: PaymentProvider;
  expectedAmount: number;
  expiresAt: string | number;
  fileMimeType: string;
  fileSizeBytes: number;
  fileBuffer?: Buffer;
  imageBase64?: string;
  qrUrl?: string;
  transactionIdHint?: string;
  isTransactionUsed: (provider: PaymentProvider, normalizedTxnId: string) => Promise<boolean>;
  extractWithAi?: (input: { imageBase64?: string; mimeType: string; pdfText?: string }) => Promise<Partial<ExtractedScreenshotData>>;
  renderCbeSpaText?: (url: string) => Promise<string | null>;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export interface VerifyPaymentOutcome {
  status: "VERIFIED" | "REJECTED" | "INCONCLUSIVE";
  message: string;
  mismatches: string[];
  detectedProvider: PaymentProvider | null;
  receiptFormat: "image" | "pdf" | "html";
  qrUrl: string | null;
  transactionId: string;
  normalizedTransactionId: string;
  senderName: string;
  receiverName: string;
  detectedAmount: number | null;
  transactionDate: string;
  providerReceipt: ProviderReceiptData | null;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function beneficiaryMatches(extractedReceiver: string, aliases: readonly string[]): boolean {
  const norm = normalizeText(extractedReceiver);
  if (!norm) return false;
  return aliases.some((alias) => {
    const target = normalizeText(alias);
    if (!target) return false;
    if (norm === target || norm.includes(target) || target.includes(norm)) return true;
    const normTokens = norm.split(" ").filter((t) => t.length > 1);
    const targetTokens = target.split(" ").filter((t) => t.length > 1);
    return targetTokens.length > 0 && targetTokens.every((t) => normTokens.includes(t));
  });
}

export function isTrustedProviderUrl(rawUrl: string, provider?: PaymentProvider): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    const isCbe = TRUSTED_CBE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
    const isTelebirr = TRUSTED_TELEBIRR_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
    if (provider === "cbe") return isCbe;
    if (provider === "telebirr") return isTelebirr;
    return isCbe || isTelebirr;
  } catch {
    return false;
  }
}

export function detectProviderFromInput(input: {
  qrUrl?: string;
  transactionId?: string;
  textHint?: string;
}): PaymentProvider | null {
  const url = (input.qrUrl ?? "").trim();
  if (url) {
    if (isTrustedProviderUrl(url, "cbe")) return "cbe";
    if (isTrustedProviderUrl(url, "telebirr")) return "telebirr";
  }
  const txn = normalizeTin(input.transactionId ?? "");
  if (/^FT[A-Z0-9]{6,}/i.test(txn)) return "cbe";
  const text = (input.textHint ?? "").toLowerCase();
  if (text.includes("telebirr") || text.includes("ethiotelecom")) return "telebirr";
  if (text.includes("commercial bank of ethiopia") || text.includes("cbe")) return "cbe";
  return null;
}

/**
 * Port of `pdf_verification.dart`:
 * Strictly checks URL safety, reachability, and format (PDF vs HTML).
 * NEVER marks a payment verified based on HTTP 200 or PDF content-type.
 */
export async function checkReceiptResource(
  qrUrl: string,
  provider: PaymentProvider,
  fetchImpl: typeof fetch = fetch,
): Promise<ReceiptResourceCheck> {
  if (!isTrustedProviderUrl(qrUrl, provider)) {
    return {
      accessible: false,
      statusCode: null,
      contentType: "",
      format: "unsupported",
      errorDetail: `Untrusted receipt URL host for ${provider.toUpperCase()}.`,
    };
  }
  try {
    let res = await fetchImpl(qrUrl, { method: "HEAD", signal: AbortSignal.timeout(15_000) });
    if (res.status === 405) {
      res = await fetchImpl(qrUrl, { method: "GET", signal: AbortSignal.timeout(15_000) });
    }
    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    const isPdf = contentType.includes("application/pdf");
    const isHtml = contentType.includes("text/html") || contentType.includes("charset=utf-8");
    const format: ReceiptResourceCheck["format"] = isPdf ? "pdf" : isHtml ? "html" : "unsupported";
    if (res.status !== 200) {
      return {
        accessible: false,
        statusCode: res.status,
        contentType,
        format,
        errorDetail: `Provider receipt endpoint returned HTTP ${res.status}.`,
      };
    }
    return {
      accessible: format !== "unsupported",
      statusCode: res.status,
      contentType,
      format,
      ...(format === "unsupported" ? { errorDetail: `Unsupported receipt content-type "${contentType}".` } : {}),
    };
  } catch (error) {
    return {
      accessible: false,
      statusCode: null,
      contentType: "",
      format: "unsupported",
      errorDetail: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Port of `cbe_verification.dart` `_parsePageText`:
 * Extracts transactionId, amount, fromName, toName, and date from rendered CBE receipt text.
 */
export function parseCbePageText(pageText: string, receiptUrl: string): ProviderReceiptData {
  let text = pageText.trim();
  if (text.startsWith('"') && text.endsWith('"')) {
    text = text.slice(1, -1);
  }
  text = text.replace(/\\n/g, "\n").replace(/\\t/g, " ").replace(/\\"/g, '"');

  const txnIdMatch = text.match(/transaction\s*ID[:\s]*([A-Z0-9]{6,})/i) ?? text.match(/\b(FT[A-Z0-9]{8,16})\b/i);
  const transactionId = txnIdMatch?.[1]?.trim() ?? "";

  const primaryAmount = text.match(/ETB\s+([0-9][0-9,]*\.?\d*)\s+has\s+been\s+debited/i);
  const fallbackAmount = text.match(/Total\s+Amount\s+Debited[:\s]*([0-9][0-9,]*\.?\d*)\s*ETB/i);
  const rawAmount = (primaryAmount?.[1] ?? fallbackAmount?.[1])?.replaceAll(",", "");
  const amount = rawAmount && Number.isFinite(Number(rawAmount)) ? Number(rawAmount) : null;

  const fromMatch = text.match(/debited\s+from\s+(.+?)\s+ETB-\d+/i);
  const toMatch = text.match(/\bfor\s+(.+?)\s+ETB-\d+/i);
  const dateMatch = text.match(/\bon\s+(.+?)\s+with\s+transaction/i);

  const lower = text.toLowerCase();
  const hasError = !transactionId && !amount && (
    lower.includes("not found") || lower.includes("invalid") || lower.includes("error") || lower.includes("expired")
  );

  return {
    provider: "cbe",
    receiptUrl,
    reachable: !hasError,
    renderedTextAvailable: Boolean(transactionId || amount !== null),
    transactionId,
    amount,
    senderName: fromMatch?.[1]?.trim() ?? "",
    receiverName: toMatch?.[1]?.trim() ?? "",
    transactionDate: dateMatch?.[1]?.trim() ?? "",
    ...(hasError ? { errorDetail: "The CBE server reported this receipt as invalid, expired, or not found." } : {}),
  };
}

export function buildLegacyCbeReceiptUrl(transactionId: string): string {
  return `https://apps.cbe.com.et:100/?id=${encodeURIComponent(transactionId.trim())}20196267`;
}

export async function verifyCbeReceipt(options: {
  qrUrl?: string;
  transactionId?: string;
  renderCbeSpaText?: (url: string) => Promise<string | null>;
  fetchImpl?: typeof fetch;
}): Promise<ProviderReceiptData> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const candidateUrl = options.qrUrl?.trim()
    ? options.qrUrl.trim()
    : options.transactionId?.trim()
      ? buildLegacyCbeReceiptUrl(options.transactionId.trim())
      : "";

  if (!candidateUrl || !isTrustedProviderUrl(candidateUrl, "cbe")) {
    return {
      provider: "cbe",
      receiptUrl: candidateUrl,
      reachable: false,
      renderedTextAvailable: false,
      transactionId: "",
      amount: null,
      senderName: "",
      receiverName: "",
      transactionDate: "",
      errorDetail: "Missing or untrusted CBE receipt URL.",
    };
  }

  // If a headless browser worker is configured or injected, use it for Nuxt.js SPA pages.
  const spaWorkerUrl = (process.env.MRBOT_CBE_BROWSER_RENDER_URL ?? "").trim();
  if (options.renderCbeSpaText) {
    try {
      const rendered = await options.renderCbeSpaText(candidateUrl);
      if (rendered && rendered.trim()) {
        return parseCbePageText(rendered, candidateUrl);
      }
    } catch (error) {
      return {
        provider: "cbe",
        receiptUrl: candidateUrl,
        reachable: false,
        renderedTextAvailable: false,
        transactionId: "",
        amount: null,
        senderName: "",
        receiverName: "",
        transactionDate: "",
        errorDetail: error instanceof Error ? error.message : String(error),
      };
    }
  } else if (spaWorkerUrl) {
    try {
      const workerRes = await fetchImpl(spaWorkerUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: candidateUrl }),
        signal: AbortSignal.timeout(25_000),
      });
      if (workerRes.ok) {
        const data = (await workerRes.json()) as { text?: string };
        if (typeof data.text === "string" && data.text.trim()) {
          return parseCbePageText(data.text, candidateUrl);
        }
      }
    } catch {
      // Fall through to direct fetch & safe INCONCLUSIVE if Nuxt SPA requires JS.
    }
  }

  const resource = await checkReceiptResource(candidateUrl, "cbe", fetchImpl);
  if (!resource.accessible) {
    return {
      provider: "cbe",
      receiptUrl: candidateUrl,
      reachable: false,
      renderedTextAvailable: false,
      transactionId: "",
      amount: null,
      senderName: "",
      receiverName: "",
      transactionDate: "",
      errorDetail: resource.errorDetail ?? "Could not reach CBE receipt server.",
    };
  }

  if (resource.format === "html") {
    try {
      const res = await fetchImpl(candidateUrl, { method: "GET", signal: AbortSignal.timeout(20_000) });
      if (!res.ok) {
        return {
          provider: "cbe",
          receiptUrl: candidateUrl,
          reachable: false,
          renderedTextAvailable: false,
          transactionId: "",
          amount: null,
          senderName: "",
          receiverName: "",
          transactionDate: "",
          errorDetail: `CBE receipt page returned HTTP ${res.status}.`,
        };
      }
      const html = await res.text();
      const plain = html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
      const parsed = parseCbePageText(plain, candidateUrl);
      if (!parsed.renderedTextAvailable) {
        return {
          ...parsed,
          reachable: true,
          renderedTextAvailable: false,
          errorDetail: "CBE receipt page requires client-side JavaScript rendering; configure MRBOT_CBE_BROWSER_RENDER_URL or review manually.",
        };
      }
      return parsed;
    } catch (error) {
      return {
        provider: "cbe",
        receiptUrl: candidateUrl,
        reachable: false,
        renderedTextAvailable: false,
        transactionId: "",
        amount: null,
        senderName: "",
        receiverName: "",
        transactionDate: "",
        errorDetail: error instanceof Error ? error.message : String(error),
      };
    }
  }

  // Legacy PDF endpoint without browser/PDF text extraction cannot confirm beneficiary/amount on its own.
  return {
    provider: "cbe",
    receiptUrl: candidateUrl,
    reachable: true,
    renderedTextAvailable: false,
    transactionId: options.transactionId?.trim() ?? "",
    amount: null,
    senderName: "",
    receiverName: "",
    transactionDate: "",
    errorDetail: "Legacy CBE PDF reached, but transaction amount and beneficiary could not be extracted automatically.",
  };
}

function cleanHtmlCell(raw: string | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/&nbsp;/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Port & enhancement of `tele_verification.dart`:
 * Extracts Payer Name, Credited Party Name, Transaction ID, Amount, and Date from Telebirr SSR HTML.
 */
export function parseTelebirrHtml(html: string, receiptUrl: string): ProviderReceiptData {
  const extract = (patterns: RegExp[]): string => {
    for (const pattern of patterns) {
      const match = html.match(pattern);
      const cleaned = cleanHtmlCell(match?.[1]);
      if (cleaned) return cleaned;
    }
    return "";
  };

  const payerName = extract([
    /Payer\s*Name\s*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*([^<]+)/i,
    /Payer\s*Name[^<]*<\/td>[^<]*<td[^>]*>\s*([A-Za-z][^<]+)/i,
  ]);
  const creditedParty = extract([
    /Credited\s*Party\s*name\s*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*([^<]+)/i,
    /Credited\s*Party\s*name[^<]*<\/td>[^<]*<td[^>]*>\s*([A-Za-z][^<]+)/i,
  ]);
  const transactionId = extract([
    /(?:Receipt\s*No\.?|Transaction\s*(?:ID|No\.?|Number)|Invoice\s*No\.?)[^<]*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*([A-Z0-9-]{6,32})/i,
  ]) || (receiptUrl.split("/").pop()?.split("?")[0] ?? "");
  const rawAmount = extract([
    /(?:Settled\s*Amount|Total\s*Paid\s*Amount|Paid\s*Amount|Amount)\s*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*(?:ETB|Birr)?\s*([0-9][0-9,]*\.?\d*)/i,
  ]).replaceAll(",", "");
  const amount = rawAmount && Number.isFinite(Number(rawAmount)) ? Number(rawAmount) : null;
  const transactionDate = extract([
    /(?:Payment\s*Date|Transaction\s*(?:Date|Time)|Date)\s*<\/td>\s*(?:<\/td>\s*)?<td[^>]*>\s*([^<]{4,40})/i,
  ]);

  const hasData = Boolean(payerName || creditedParty || amount !== null);
  return {
    provider: "telebirr",
    receiptUrl,
    reachable: true,
    renderedTextAvailable: hasData,
    transactionId,
    amount,
    senderName: payerName,
    receiverName: creditedParty,
    transactionDate,
    ...(hasData ? {} : { errorDetail: "Could not extract Telebirr receipt fields from HTML." }),
  };
}

export async function verifyTelebirrReceipt(options: {
  qrUrl?: string;
  transactionId?: string;
  fetchImpl?: typeof fetch;
}): Promise<ProviderReceiptData> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let receiptUrl = "";
  if (options.qrUrl?.trim()) {
    if (!isTrustedProviderUrl(options.qrUrl.trim(), "telebirr")) {
      return {
        provider: "telebirr",
        receiptUrl: options.qrUrl.trim(),
        reachable: false,
        renderedTextAvailable: false,
        transactionId: "",
        amount: null,
        senderName: "",
        receiverName: "",
        transactionDate: "",
        errorDetail: "Untrusted Telebirr receipt URL.",
      };
    }
    receiptUrl = options.qrUrl.trim();
  } else {
    const cleanTxn = (options.transactionId ?? "").trim().replace(/[^A-Za-z0-9_-]/g, "");
    if (!cleanTxn || cleanTxn.length < 6) {
      return {
        provider: "telebirr",
        receiptUrl: "",
        reachable: false,
        renderedTextAvailable: false,
        transactionId: "",
        amount: null,
        senderName: "",
        receiverName: "",
        transactionDate: "",
        errorDetail: "Missing or invalid Telebirr transaction ID.",
      };
    }
    receiptUrl = `https://transactioninfo.ethiotelecom.et/receipt/${encodeURIComponent(cleanTxn)}`;
  }

  try {
    const res = await fetchImpl(receiptUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36",
        Accept: "text/html,*/*",
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      return {
        provider: "telebirr",
        receiptUrl,
        reachable: false,
        renderedTextAvailable: false,
        transactionId: "",
        amount: null,
        senderName: "",
        receiverName: "",
        transactionDate: "",
        errorDetail: `Telebirr receipt server returned HTTP ${res.status}.`,
      };
    }
    const html = await res.text();
    if (!html.trim()) {
      return {
        provider: "telebirr",
        receiptUrl,
        reachable: false,
        renderedTextAvailable: false,
        transactionId: "",
        amount: null,
        senderName: "",
        receiverName: "",
        transactionDate: "",
        errorDetail: "Empty response from Telebirr receipt page.",
      };
    }
    return parseTelebirrHtml(html, receiptUrl);
  } catch (error) {
    return {
      provider: "telebirr",
      receiptUrl,
      reachable: false,
      renderedTextAvailable: false,
      transactionId: "",
      amount: null,
      senderName: "",
      receiverName: "",
      transactionDate: "",
      errorDetail: error instanceof Error ? error.message : String(error),
    };
  }
}

export function extractPdfReceiptText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const runs = raw.match(/[A-Za-z0-9][A-Za-z0-9 ,.:;/\-()]{6,}/g) ?? [];
  return runs.slice(0, 80).join(" ").trim();
}

export async function verifyPaymentReceipt(input: VerifyPaymentInput): Promise<VerifyPaymentOutcome> {
  const now = input.now?.() ?? Date.now();
  const mime = input.fileMimeType.trim().toLowerCase();
  const receiptFormat: VerifyPaymentOutcome["receiptFormat"] = mime === "application/pdf" ? "pdf" : "image";

  const fail = (
    status: "REJECTED" | "INCONCLUSIVE",
    reason: string,
    extra: Partial<VerifyPaymentOutcome> = {},
  ): VerifyPaymentOutcome => ({
    status,
    message: reason,
    mismatches: extra.mismatches ?? [reason],
    detectedProvider: extra.detectedProvider ?? null,
    receiptFormat,
    qrUrl: extra.qrUrl ?? null,
    transactionId: extra.transactionId ?? "",
    normalizedTransactionId: extra.normalizedTransactionId ?? "",
    senderName: extra.senderName ?? "",
    receiverName: extra.receiverName ?? "",
    detectedAmount: extra.detectedAmount ?? null,
    transactionDate: extra.transactionDate ?? "",
    providerReceipt: extra.providerReceipt ?? null,
  });

  if (!ALLOWED_RECEIPT_MIME_TYPES.has(mime)) {
    return fail("REJECTED", `Unsupported receipt file type "${input.fileMimeType}". Upload JPG, JPEG, PNG, or PDF.`);
  }
  if (input.fileSizeBytes <= 0 || input.fileSizeBytes > MAX_RECEIPT_BYTES) {
    return fail("REJECTED", `Receipt file size must be between 1 byte and ${MAX_RECEIPT_BYTES / (1024 * 1024)} MB.`);
  }

  const expiryMs = typeof input.expiresAt === "number" ? input.expiresAt : Date.parse(input.expiresAt);
  if (Number.isFinite(expiryMs) && now > expiryMs) {
    return fail("REJECTED", "This payment request has expired. Please start a new payment.");
  }

  let pdfText = "";
  if (receiptFormat === "pdf" && input.fileBuffer) {
    pdfText = extractPdfReceiptText(input.fileBuffer);
  }

  let aiExtracted: Partial<ExtractedScreenshotData> = {};
  if (input.extractWithAi) {
    try {
      aiExtracted = await input.extractWithAi({
        imageBase64: input.imageBase64,
        mimeType: mime,
        ...(pdfText ? { pdfText } : {}),
      });
    } catch {
      aiExtracted = {};
    }
  }

  const qrUrl = (input.qrUrl?.trim() || aiExtracted.qrUrl?.trim() || "").trim();
  const candidateTxn = (input.transactionIdHint?.trim() || aiExtracted.transactionId?.trim() || "").trim();
  const detectedProvider = detectProviderFromInput({
    qrUrl,
    transactionId: candidateTxn,
    textHint: `${pdfText} ${aiExtracted.receiverName ?? ""}`,
  });

  if (qrUrl && !isTrustedProviderUrl(qrUrl, input.provider)) {
    return fail("REJECTED", `The QR code URL is not a trusted ${input.provider.toUpperCase()} receipt domain.`, {
      detectedProvider,
      qrUrl,
    });
  }
  if (detectedProvider && detectedProvider !== input.provider) {
    return fail(
      "REJECTED",
      `Uploaded receipt appears to be ${detectedProvider.toUpperCase()}, but you selected ${input.provider.toUpperCase()}.`,
      { detectedProvider, qrUrl: qrUrl || null },
    );
  }

  if (!qrUrl && !candidateTxn) {
    return fail("INCONCLUSIVE", "Could not detect a valid QR code or transaction ID from the uploaded receipt.", {
      detectedProvider,
    });
  }

  const providerReceipt = input.provider === "cbe"
    ? await verifyCbeReceipt({
        qrUrl: qrUrl || undefined,
        transactionId: candidateTxn || undefined,
        renderCbeSpaText: input.renderCbeSpaText,
        fetchImpl: input.fetchImpl,
      })
    : await verifyTelebirrReceipt({
        qrUrl: qrUrl || undefined,
        transactionId: candidateTxn || undefined,
        fetchImpl: input.fetchImpl,
      });

  const finalTxnId = providerReceipt.transactionId || candidateTxn;
  const normTxn = normalizeTin(finalTxnId);

  if (!providerReceipt.reachable) {
    return fail("INCONCLUSIVE", providerReceipt.errorDetail ?? "Provider receipt server is currently unavailable.", {
      detectedProvider: input.provider,
      qrUrl: providerReceipt.receiptUrl || qrUrl || null,
      transactionId: finalTxnId,
      normalizedTransactionId: normTxn,
      providerReceipt,
    });
  }

  if (!providerReceipt.renderedTextAvailable) {
    return fail("INCONCLUSIVE", providerReceipt.errorDetail ?? "Provider receipt could not be parsed automatically.", {
      detectedProvider: input.provider,
      qrUrl: providerReceipt.receiptUrl || qrUrl || null,
      transactionId: finalTxnId,
      normalizedTransactionId: normTxn,
      providerReceipt,
    });
  }

  const mismatches: string[] = [];
  if (!normTxn) {
    mismatches.push("Missing verified transaction ID from provider receipt.");
  } else if (await input.isTransactionUsed(input.provider, normTxn)) {
    mismatches.push(`Transaction ID "${finalTxnId}" has already been used.`);
  }

  if (providerReceipt.amount === null) {
    mismatches.push("Could not confirm the paid amount on the provider receipt.");
  } else if (Math.abs(providerReceipt.amount - input.expectedAmount) > 0.01) {
    mismatches.push(`Paid amount (${providerReceipt.amount} ETB) does not match expected plan price (${input.expectedAmount} ETB).`);
  }

  const accountConfig = getReceivingAccounts()[input.provider];
  if (!providerReceipt.receiverName) {
    mismatches.push("Could not confirm the receiving account holder on the provider receipt.");
  } else if (!beneficiaryMatches(providerReceipt.receiverName, accountConfig.acceptedBeneficiaryAliases)) {
    mismatches.push(
      `Receiving account "${providerReceipt.receiverName}" does not match configured beneficiary "${accountConfig.accountHolder}".`,
    );
  }

  if (!providerReceipt.transactionDate) {
    mismatches.push("Could not confirm the transaction date on the provider receipt.");
  }

  if (mismatches.length > 0) {
    const hardReject = mismatches.some(
      (m) => m.includes("does not match") || m.includes("already been used"),
    );
    return fail(hardReject ? "REJECTED" : "INCONCLUSIVE", mismatches.join(" "), {
      detectedProvider: input.provider,
      mismatches,
      qrUrl: providerReceipt.receiptUrl || qrUrl || null,
      transactionId: finalTxnId,
      normalizedTransactionId: normTxn,
      senderName: providerReceipt.senderName || aiExtracted.senderName || "",
      receiverName: providerReceipt.receiverName || aiExtracted.receiverName || "",
      detectedAmount: providerReceipt.amount,
      transactionDate: providerReceipt.transactionDate || aiExtracted.transactionDate || "",
      providerReceipt,
    });
  }

  return {
    status: "VERIFIED",
    message: STATUS_MESSAGES.VERIFIED,
    mismatches: [],
    detectedProvider: input.provider,
    receiptFormat,
    qrUrl: providerReceipt.receiptUrl || qrUrl || null,
    transactionId: finalTxnId,
    normalizedTransactionId: normTxn,
    senderName: providerReceipt.senderName || aiExtracted.senderName || "",
    receiverName: providerReceipt.receiverName,
    detectedAmount: providerReceipt.amount,
    transactionDate: providerReceipt.transactionDate,
    providerReceipt,
  };
}
