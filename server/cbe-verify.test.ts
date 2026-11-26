import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { compareCbeFields, parseReceiptHtmlText, verifyCbeBirrPayment } from "./cbe-verify.ts";

describe("CBE Birr verification", () => {
  const dirs: string[] = [];

  afterEach(() => {
    while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
  });

  it("parses CBE receipt HTML fields and approves matching screenshot + receipt", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mrbot-cbe-"));
    dirs.push(dir);

    const parsed = parseReceiptHtmlText(
      "<div>Reference No: FT26330ABC12</div><div>Payer: Biruk Fekadu</div><div>Transferred Amount: 1,500.00 ETB</div><div>Payment Date: 2026-11-26</div>",
    );
    expect(parsed.tin).toBe("FT26330ABC12");
    expect(parsed.fullName).toBe("Biruk Fekadu");
    expect(parsed.amount).toBe(1500);
    expect(parsed.date).toBe("2026-11-26");

    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes("generativelanguage.googleapis.com")) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        tin: "FT26330ABC12",
                        fullName: "Biruk Fekadu",
                        amount: 1500,
                        date: "2026-11-26",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        "<html><body>Reference No: FT26330ABC12 Payer: Biruk Fekadu Transferred Amount: 1,500.00 ETB Payment Date: 2026-11-26</body></html>",
        { status: 200, headers: { "content-type": "text/html" } },
      );
    }) as unknown as typeof fetch;

    const ok = await verifyCbeBirrPayment({
      imageBase64: "ZmFrZQ==",
      mimeType: "image/png",
      qrUrl: "https://apps.cbe.com.et:100/?id=FT26330ABC12",
      expectedAmount: 1500,
      dataDir: dir,
      geminiApiKey: "test-key",
      fetchImpl,
    });
    expect(ok.approved).toBe(true);
    expect(ok.mismatches).toHaveLength(0);

    // Second attempt with the same TIN must be rejected as duplicate
    const dup = await verifyCbeBirrPayment({
      imageBase64: "ZmFrZQ==",
      mimeType: "image/png",
      qrUrl: "https://apps.cbe.com.et:100/?id=FT26330ABC12",
      expectedAmount: 1500,
      dataDir: dir,
      geminiApiKey: "test-key",
      fetchImpl,
    });
    expect(dup.approved).toBe(false);
    expect(dup.reason).toContain("already been used");
  });

  it("explains exact mismatches when TIN, full name, amount, or date differ", () => {
    const mismatches = compareCbeFields({
      screenshot: { tin: "FT111", fullName: "Abebe Bikila", amount: 1500, date: "2026-11-26" },
      receipt: { tin: "FT222", fullName: "Kebede Alemu", amount: 500, date: "2026-11-25" },
      expectedAmount: 1500,
    });
    expect(mismatches).toHaveLength(5);
    expect(mismatches.join(" ")).toContain("Transaction ID (TIN)");
    expect(mismatches.join(" ")).toContain("Full Name");
    expect(mismatches.join(" ")).toContain("Amount");
    expect(mismatches.join(" ")).toContain("Payment Date");
  });
});
