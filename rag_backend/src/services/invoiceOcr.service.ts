import axios from "axios";

import { assertExternalAiAllowed } from "../config/externalAi";
/**
 * Invoice OCR: extract billing fields from an uploaded invoice / billing
 * document using the OpenRouter vision model already configured for the
 * RAG image pipeline (OPENROUTER_VISION_MODEL). No new provider or key.
 */

export interface ExtractedInvoice {
  invoiceNumber: string | null;
  /** ISO 8601 date (YYYY-MM-DD) when the model's value could be parsed. */
  date: string | null;
  particulars: string | null;
  amount: number | null;
  /** Full model response, stored on the record for provenance / audit. */
  raw: unknown;
}

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = process.env.OPENROUTER_VISION_MODEL || "openai/gpt-4o-mini";

const PROMPT = `You are an accounts-payable data-extraction assistant. Read this invoice or billing document and extract exactly these fields.

Return ONLY a JSON object, no markdown fences, no commentary:
{
  "invoiceNumber": string | null,
  "date": string | null,        // the invoice date, ISO 8601 YYYY-MM-DD
  "particulars": string | null, // a short description of the goods/services billed
  "amount": number | null       // the final total payable as a plain number: no currency symbol, no thousands separators
}
Use null for any field not clearly present in the document.`;

const stripFences = (s: string): string =>
  s.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "").trim();

const asString = (v: unknown): string | null => {
  if (typeof v === "string" && v.trim()) return v.trim();
  return null;
};

const asNumber = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/[^0-9.\-]/g, ""));
    if (Number.isFinite(n) && v.replace(/[^0-9]/g, "").length > 0) return n;
  }
  return null;
};

const asIsoDate = (v: unknown): string | null => {
  const s = asString(v);
  if (!s) return null;
  // Prefer an explicit ISO prefix (what the prompt asks the model for).
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  // dd/mm/yyyy or dd-mm-yy(yy): assume day-first (Indian invoices), and
  // build the string directly so a local-timezone Date never shifts it.
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const t = Date.parse(s);
  if (!Number.isNaN(t)) return new Date(t).toISOString().slice(0, 10);
  return null;
};

export async function extractInvoiceFields(
  fileBuffer: Buffer,
  mimeType: string
): Promise<ExtractedInvoice> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");

  const dataUri = `data:${mimeType};base64,${fileBuffer.toString("base64")}`;
  const isPdf = mimeType === "application/pdf";

  const content: any[] = [{ type: "text", text: PROMPT }];
  if (isPdf) {
    content.push({ type: "file", file: { filename: "invoice.pdf", file_data: dataUri } });
  } else {
    content.push({ type: "image_url", image_url: { url: dataUri } });
  }

  assertExternalAiAllowed("invoiceOcr.service.ts");

  const resp = await axios.post(
    OPENROUTER_URL,
    {
      model: MODEL,
      messages: [{ role: "user", content }],
      temperature: 0,
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://global-erp.app",
        "X-Title": "Global-ERP",
      },
      timeout: 60000,
    }
  );

  const raw = resp.data;
  const text: string = raw?.choices?.[0]?.message?.content ?? "{}";

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(stripFences(text));
  } catch {
    // Leave parsed empty -> all-null result; the client verifies/fills in.
  }

  return {
    invoiceNumber: asString(parsed.invoiceNumber),
    date: asIsoDate(parsed.date),
    particulars: asString(parsed.particulars),
    amount: asNumber(parsed.amount),
    raw,
  };
}
