import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export interface ReceiptFields {
  tin: string;
  fullName: string;
  amount: number | null;
  date: string;
}

export interface CbeVerifyInput {
  imageBase64: string;
  mimeType: string;
  qrUrl?: string;
  expectedAmount?: number;
  planName?: string;
  dataDir: string;
  geminiApiKey?: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export interface CbeVerifyResult {
  approved: boolean;
  reason: string;
  mismatches: string[];
  qrUrl: string | null;
  screenshot: ReceiptFields;
  receipt: ReceiptFields;
}

export function normalizeTin(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function namesMatch(a: string, b: string): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.includes(nb) || nb.includes(na)) return true;
  const tokensA = na.split(" ").filter((t) => t.length > 1);
  const tokensB = nb.split(" ").filter((t) => t.length > 1);
  if (!tokensA.length || !tokensB.length) return false;
  const overlap = tokensA.filter((t) => tokensB.includes(t));
  return overlap.length >= Math.min(2, tokensA.length, tokensB.length);
}

function normalizeDate(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  // Handle YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, DD-MM-YYYY
  const iso = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2]!.padStart(2, "0")}-${iso[3]!.padStart(2, "0")}`;
  }
  const dmy = raw.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  }
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return raw.toLowerCase();
}

export function isAllowedCbeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    return host.endsWith("cbe.com.et") || host === "cbe.com.et";
  } catch {
    return false;
  }
}

export function parseReceiptHtmlText(htmlOrText: string): ReceiptFields {
  const text = htmlOrText
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  const tinMatch =
    text.match(/(?:Reference\s*No\.?|Transaction\s*ID|Txn\s*ID|TIN|FT\s*No\.?|Payment\s*Reference)\s*[:#-]?\s*([A-Z0-9]{6,24})/i) ??
    text.match(/\b(FT[A-Z0-9]{8,16})\b/i);
  const amountMatch =
    text.match(/(?:Transferred\s*Amount|Total\s*Amount|Amount|Paid\s*Amount)\s*[:#-]?\s*(?:ETB|Birr|Br)?\s*([\d,]+(?:\.\d{1,2})?)/i) ??
    text.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:ETB|Birr)\b/i);
  const nameMatch = text.match(
    /(?:Payer|Sender|Customer\s*Name|Receiver|Account\s*Name|Full\s*Name|Name)\s*[:#-]?\s*([A-Za-z][A-Za-z\s.'-]{2,60}?)(?=\s+(?:Account|Receiver|Date|Transferred|Total|Paid|Amount|Payment|Reference|Txn|Status|ETB|Birr|$))/i,
  );
  const dateMatch = text.match(
    /(?:Payment\s*Date|Transaction\s*Date|Date\s*(?:&|and)?\s*Time|Date)\s*[:#-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i,
  );

  const rawAmount = amountMatch?.[1]?.replaceAll(",", "");
  const amount = rawAmount && Number.isFinite(Number(rawAmount)) ? Number(rawAmount) : null;

  return {
    tin: tinMatch?.[1]?.trim() ?? "",
    fullName: nameMatch?.[1]?.trim() ?? "",
    amount,
    date: dateMatch?.[1]?.trim() ?? "",
  };
}

async function extractWithGeminiVision(input: {
  imageBase64?: string;
  mimeType?: string;
  receiptText?: string;
  apiKey: string;
  fetchImpl: typeof fetch;
  signal?: AbortSignal;
}): Promise<ReceiptFields & { qrUrl?: string }> {
  const prompt = input.imageBase64
    ? `You are verifying a Commercial Bank of Ethiopia (CBE / CBE Birr) payment screenshot.
Extract these exact fields as JSON only (no markdown):
{
  "tin": "transaction reference / FT / TIN code",
  "fullName": "payer or customer full name shown on receipt",
  "amount": number (numeric ETB amount, e.g. 1500),
  "date": "date in YYYY-MM-DD format if visible",
  "qrUrl": "if a receipt URL text is printed, include it, else empty string"
}`
    : `Extract the CBE Birr receipt fields from this official CBE receipt page text as JSON only (no markdown):
{
  "tin": "transaction reference / FT / TIN code",
  "fullName": "payer or customer full name",
  "amount": number (numeric ETB amount),
  "date": "date in YYYY-MM-DD format"
}

Receipt text:
${(input.receiptText ?? "").slice(0, 6000)}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (input.imageBase64 && input.mimeType) {
    parts.push({
      inline_data: {
        mime_type: input.mimeType,
        data: input.imageBase64.replace(/^data:[^;]+;base64,/, ""),
      },
    });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(input.apiKey)}`;
  const res = await input.fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    }),
    signal: input.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini Vision failed (HTTP ${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(cleaned) as Partial<ReceiptFields & { qrUrl?: string }>;
  return {
    tin: typeof parsed.tin === "string" ? parsed.tin.trim() : "",
    fullName: typeof parsed.fullName === "string" ? parsed.fullName.trim() : "",
    amount: typeof parsed.amount === "number" && Number.isFinite(parsed.amount) ? parsed.amount : null,
    date: typeof parsed.date === "string" ? parsed.date.trim() : "",
    ...(typeof parsed.qrUrl === "string" && parsed.qrUrl.trim() ? { qrUrl: parsed.qrUrl.trim() } : {}),
  };
}

function loadUsedTins(filePath: string): Set<string> {
  if (!existsSync(filePath)) return new Set();
  try {
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as { usedTins?: string[] };
    return new Set(Array.isArray(parsed.usedTins) ? parsed.usedTins : []);
  } catch {
    return new Set();
  }
}

function saveUsedTin(filePath: string, tin: string): void {
  const existing = loadUsedTins(filePath);
  existing.add(tin);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify({ usedTins: [...existing] }, null, 2), "utf8");
}

export function compareCbeFields(input: {
  screenshot: ReceiptFields;
  receipt: ReceiptFields;
  expectedAmount?: number;
}): string[] {
  const mismatches: string[] = [];

  const sTin = normalizeTin(input.screenshot.tin);
  const rTin = normalizeTin(input.receipt.tin);
  if (!sTin || !rTin) {
    mismatches.push(`Missing Transaction ID (TIN): screenshot="${input.screenshot.tin || "none"}", CBE receipt="${input.receipt.tin || "none"}".`);
  } else if (sTin !== rTin) {
    mismatches.push(`Transaction ID (TIN) does not match: screenshot shows "${input.screenshot.tin}", CBE receipt page shows "${input.receipt.tin}".`);
  }

  if (!input.screenshot.fullName || !input.receipt.fullName) {
    mismatches.push(`Missing Full Name: screenshot="${input.screenshot.fullName || "none"}", CBE receipt="${input.receipt.fullName || "none"}".`);
  } else if (!namesMatch(input.screenshot.fullName, input.receipt.fullName)) {
    mismatches.push(`Full Name does not match: screenshot shows "${input.screenshot.fullName}", CBE receipt page shows "${input.receipt.fullName}".`);
  }

  if (input.screenshot.amount === null || input.receipt.amount === null) {
    mismatches.push(`Missing Amount: screenshot="${input.screenshot.amount ?? "none"}", CBE receipt="${input.receipt.amount ?? "none"}".`);
  } else {
    if (Math.abs(input.screenshot.amount - input.receipt.amount) > 0.01) {
      mismatches.push(`Amount does not match: screenshot shows ${input.screenshot.amount} ETB, CBE receipt page shows ${input.receipt.amount} ETB.`);
    }
    if (input.expectedAmount !== undefined && input.receipt.amount + 0.01 < input.expectedAmount) {
      mismatches.push(`Paid amount (${input.receipt.amount} ETB) is less than the required plan price (${input.expectedAmount} ETB).`);
    }
  }

  const sDate = normalizeDate(input.screenshot.date);
  const rDate = normalizeDate(input.receipt.date);
  if (!sDate || !rDate) {
    mismatches.push(`Missing Date: screenshot="${input.screenshot.date || "none"}", CBE receipt="${input.receipt.date || "none"}".`);
  } else if (sDate !== rDate) {
    mismatches.push(`Payment Date does not match: screenshot shows "${input.screenshot.date}", CBE receipt page shows "${input.receipt.date}".`);
  }

  return mismatches;
}

export async function verifyCbeBirrPayment(input: CbeVerifyInput): Promise<CbeVerifyResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const geminiKey = (input.geminiApiKey ?? process.env.OMB_GEMINI_CHAT_API_KEY ?? process.env.GEMINI_API_KEY ?? "").trim();

  if (!geminiKey) {
    throw new Error("Gemini API key is not configured on the server for AI screenshot verification.");
  }

  const screenshotExtracted = await extractWithGeminiVision({
    imageBase64: input.imageBase64,
    mimeType: input.mimeType,
    apiKey: geminiKey,
    fetchImpl,
    signal: input.signal,
  });

  const qrUrl = (input.qrUrl?.trim() || screenshotExtracted.qrUrl?.trim() || "").trim();
  const emptyReceipt: ReceiptFields = { tin: "", fullName: "", amount: null, date: "" };

  if (!qrUrl) {
    return {
      approved: false,
      reason: "Could not read a QR code from the uploaded screenshot. Please upload a clear CBE Birr receipt screenshot showing the full QR code.",
      mismatches: ["No QR code detected on the screenshot."],
      qrUrl: null,
      screenshot: screenshotExtracted,
      receipt: emptyReceipt,
    };
  }

  if (!isAllowedCbeUrl(qrUrl)) {
    return {
      approved: false,
      reason: `The QR code does not point to an official CBE receipt page (${qrUrl}). Only CBE Birr receipts are accepted.`,
      mismatches: [`Invalid QR domain: ${qrUrl}`],
      qrUrl,
      screenshot: screenshotExtracted,
      receipt: emptyReceipt,
    };
  }

  let receiptPageText = "";
  try {
    const receiptRes = await fetchImpl(qrUrl, {
      method: "GET",
      signal: input.signal ? AbortSignal.any([input.signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000),
    });
    if (!receiptRes.ok) {
      return {
        approved: false,
        reason: `Could not open the CBE receipt page (HTTP ${receiptRes.status}). Please try again.`,
        mismatches: [`CBE receipt page returned HTTP ${receiptRes.status}.`],
        qrUrl,
        screenshot: screenshotExtracted,
        receipt: emptyReceipt,
      };
    }
    receiptPageText = await receiptRes.text();
  } catch (error) {
    return {
      approved: false,
      reason: `Failed to reach the official CBE receipt page: ${error instanceof Error ? error.message : String(error)}`,
      mismatches: ["CBE receipt page could not be reached."],
      qrUrl,
      screenshot: screenshotExtracted,
      receipt: emptyReceipt,
    };
  }

  let receiptFields = parseReceiptHtmlText(receiptPageText);
  if (!receiptFields.tin || !receiptFields.fullName || receiptFields.amount === null || !receiptFields.date) {
    const aiReceipt = await extractWithGeminiVision({
      receiptText: receiptPageText,
      apiKey: geminiKey,
      fetchImpl,
      signal: input.signal,
    }).catch(() => emptyReceipt);
    receiptFields = {
      tin: receiptFields.tin || aiReceipt.tin,
      fullName: receiptFields.fullName || aiReceipt.fullName,
      amount: receiptFields.amount ?? aiReceipt.amount,
      date: receiptFields.date || aiReceipt.date,
    };
  }

  const mismatches = compareCbeFields({
    screenshot: screenshotExtracted,
    receipt: receiptFields,
    expectedAmount: input.expectedAmount,
  });

  const ledgerFile = join(input.dataDir, "cbe-payments.json");
  const normalizedTin = normalizeTin(receiptFields.tin);
  if (normalizedTin && loadUsedTins(ledgerFile).has(normalizedTin)) {
    mismatches.push(`Transaction ID "${receiptFields.tin}" has already been used for another activation.`);
  }

  if (mismatches.length > 0) {
    return {
      approved: false,
      reason: mismatches.join(" "),
      mismatches,
      qrUrl,
      screenshot: screenshotExtracted,
      receipt: receiptFields,
    };
  }

  if (normalizedTin) saveUsedTin(ledgerFile, normalizedTin);

  return {
    approved: true,
    reason: `Verified CBE Birr payment of ${receiptFields.amount} ETB (${receiptFields.tin}) for ${receiptFields.fullName} on ${receiptFields.date}.`,
    mismatches: [],
    qrUrl,
    screenshot: screenshotExtracted,
    receipt: receiptFields,
  };
}
