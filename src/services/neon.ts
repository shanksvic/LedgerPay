import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  SUPPORTED_CURRENCIES,
  type BusinessProfileDTO,
  type CurrencyCode,
  type DiscountType,
  type InvoiceDraftInput,
  type NeonInvoiceResponse,
} from '../types/invoice.ts';

export class NeonAiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'NeonAiError';
    this.status = status;
  }
}

export interface NeonTurnInputMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface NeonProgressEvent {
  percentComplete: number;
  percentLeft: number;
  label: string;
}

interface RawGeminiDraft {
  invoiceNumber?: string;
  currency?: string;
  issueDate?: string;
  dueDate?: string;
  businessName?: string;
  businessEmail?: string;
  businessAddress?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  taxRatePercent?: number;
  discountType?: string;
  discountValue?: number;
  notes?: string;
  lineItems?: Array<{
    name?: string;
    quantity?: number;
    unitPrice?: number;
  }>;
}

interface RawGeminiNeonOutput {
  assistantMessage?: string;
  needsMoreInfo?: boolean;
  missingFields?: string[];
  hasDraft?: boolean;
  draft?: RawGeminiDraft;
}

let cachedClient: { key: string; ai: GoogleGenAI } | null = null;

function getGeminiClient(): GoogleGenAI {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY' || raw === 'YOUR_GEMINI_API_KEY') {
    throw new NeonAiError(
      'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets to use Neon.',
      400,
    );
  }
  if (cachedClient && cachedClient.key === raw) {
    return cachedClient.ai;
  }
  const ai = new GoogleGenAI({
    apiKey: raw,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedClient = { key: raw, ai };
  return ai;
}

function isValidEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isIsoDate(value: string | undefined | null): value is string {
  if (!value) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function plusDaysISO(baseIso: string, days: number): string {
  const date = new Date(`${baseIso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function normalizeCurrency(raw: string | undefined): CurrencyCode {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper in SUPPORTED_CURRENCIES) {
    return upper as CurrencyCode;
  }
  return 'NGN';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('unavailable') ||
    msg.includes('econnreset') ||
    msg.includes('timeout')
  );
}

function mapGeminiError(err: unknown): NeonAiError {
  if (err instanceof NeonAiError) return err;
  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return new NeonAiError(
      'Gemini API authentication failed. Please check your GEMINI_API_KEY in Settings > Secrets.',
      400,
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return new NeonAiError(
      'Gemini API quota limit reached right now. Please wait a moment or check your billing quota in Settings > Secrets.',
      429,
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new NeonAiError(
      'The configured Gemini model could not be reached. Please try again shortly.',
      502,
    );
  }
  return new NeonAiError(rawMsg || 'Neon could not process your request right now.', 500);
}

function sanitizeDraft(params: {
  rawDraft: RawGeminiDraft | undefined;
  profile: BusinessProfileDTO | null;
  fallbackEmail: string;
  nextInvoiceNumber: string;
  today: string;
}): { draft: InvoiceDraftInput | null; missingFields: string[] } {
  const raw = params.rawDraft ?? {};
  const missing: string[] = [];

  const businessName = (params.profile?.businessName || raw.businessName || '').trim();
  const businessEmail = (
    params.profile?.businessEmail ||
    raw.businessEmail ||
    params.fallbackEmail ||
    ''
  ).trim();
  const businessAddress = (params.profile?.businessAddress || raw.businessAddress || '').trim();
  const businessLogoUrl = (params.profile?.logoUrl || '').trim();

  if (!businessName) {
    missing.push('Your business name (not saved in Settings yet)');
  }
  if (!isValidEmail(businessEmail)) {
    missing.push('Your business billing email');
  }

  const clientName = (raw.clientName || '').trim();
  const clientEmail = (raw.clientEmail || '').trim();
  const clientPhone = (raw.clientPhone || '').trim();

  if (!clientName) {
    missing.push('Client full name or company name');
  }
  if (!isValidEmail(clientEmail)) {
    missing.push('Client email address');
  }

  const lineItems = Array.isArray(raw.lineItems)
    ? raw.lineItems
        .map((item) => ({
          name: typeof item?.name === 'string' ? item.name.trim() : '',
          quantity: Math.max(1, Math.floor(Number(item?.quantity) || 1)),
          unitPrice: Math.max(0, Number(item?.unitPrice) || 0),
        }))
        .filter((item) => item.name.length > 0 && item.unitPrice > 0)
    : [];

  if (lineItems.length === 0) {
    missing.push('At least one line item with a description and price');
  }

  if (missing.length > 0) {
    return { draft: null, missingFields: missing };
  }

  const issueDate = isIsoDate(raw.issueDate) ? raw.issueDate.trim() : params.today;
  const dueDate = isIsoDate(raw.dueDate) ? raw.dueDate.trim() : plusDaysISO(issueDate, 14);
  const discountType: DiscountType = raw.discountType === 'fixed' ? 'fixed' : 'percent';
  const rawTax = Number(raw.taxRatePercent);
  const taxRatePercent = Number.isFinite(rawTax) ? Math.max(0, Math.min(100, rawTax)) : 0;
  const rawDiscountVal = Number(raw.discountValue);
  const discountValue = Number.isFinite(rawDiscountVal) ? Math.max(0, rawDiscountVal) : 0;

  return {
    missingFields: [],
    draft: {
      invoiceNumber: (raw.invoiceNumber || '').trim() || params.nextInvoiceNumber,
      status: 'Draft',
      currency: normalizeCurrency(raw.currency),
      issueDate,
      dueDate,
      taxRatePercent,
      discountType,
      discountValue,
      notes:
        (raw.notes || '').trim() ||
        'Thank you for your business. Please settle via the Paystack payment link.',
      businessName,
      businessEmail,
      businessAddress,
      businessLogoUrl,
      clientName,
      clientEmail,
      clientPhone,
      lineItems,
    },
  };
}

const NEON_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    assistantMessage: { type: Type.STRING },
    needsMoreInfo: { type: Type.BOOLEAN },
    missingFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    hasDraft: { type: Type.BOOLEAN },
    draft: {
      type: Type.OBJECT,
      properties: {
        invoiceNumber: { type: Type.STRING },
        currency: { type: Type.STRING },
        issueDate: { type: Type.STRING },
        dueDate: { type: Type.STRING },
        businessName: { type: Type.STRING },
        businessEmail: { type: Type.STRING },
        businessAddress: { type: Type.STRING },
        clientName: { type: Type.STRING },
        clientEmail: { type: Type.STRING },
        clientPhone: { type: Type.STRING },
        taxRatePercent: { type: Type.NUMBER },
        discountType: { type: Type.STRING },
        discountValue: { type: Type.NUMBER },
        notes: { type: Type.STRING },
        lineItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              quantity: { type: Type.NUMBER },
              unitPrice: { type: Type.NUMBER },
            },
            required: ['name', 'quantity', 'unitPrice'],
          },
        },
      },
    },
  },
  required: ['assistantMessage', 'needsMoreInfo', 'missingFields', 'hasDraft'],
};

function inferStageLabel(accumulatedJson: string): string {
  if (accumulatedJson.includes('"lineItems"')) {
    return 'Structuring line items and totals...';
  }
  if (accumulatedJson.includes('"draft"')) {
    return 'Filling client and invoice fields...';
  }
  if (accumulatedJson.includes('"missingFields"')) {
    return 'Checking required invoice details...';
  }
  return 'Analyzing your invoice prompt...';
}

export async function generateNeonInvoiceTurn(params: {
  messages: NeonTurnInputMessage[];
  profile: BusinessProfileDTO | null;
  fallbackUserEmail: string;
  nextInvoiceNumber: string;
  onProgress?: (progress: NeonProgressEvent) => void;
}): Promise<NeonInvoiceResponse> {
  const ai = getGeminiClient();

  const today = todayISO();
  const defaultDue = plusDaysISO(today, 14);
  const profileSummary = {
    businessName: params.profile?.businessName || '',
    businessEmail: params.profile?.businessEmail || params.fallbackUserEmail || '',
    businessAddress: params.profile?.businessAddress || '',
  };

  const systemInstruction = [
    `You are Neon, LedgerPay's concise AI invoicing assistant.`,
    `Today: ${today}. Default issueDate: ${today}. Default dueDate: ${defaultDue}. Next invoiceNumber: ${params.nextInvoiceNumber}.`,
    `Merchant Business Profile: ${JSON.stringify(profileSummary)}.`,
    `Rules:`,
    `1. Use the Merchant Business Profile for businessName, businessEmail, and businessAddress. Ask if businessName or businessEmail is empty.`,
    `2. Never invent client details or prices. If clientName, valid clientEmail, or priced line items are missing, set needsMoreInfo=true, hasDraft=false, list missingFields (and optionally mention optional clientPhone when asking for contact info).`,
    `3. Default currency is NGN unless NGN, GHS, KES, ZAR, or USD is specified. Calculate relative dates to YYYY-MM-DD.`,
    `4. When all required fields are present, set needsMoreInfo=false, hasDraft=true, and fill draft completely.`,
    `5. Keep assistantMessage short (1-2 sentences) with zero code blocks or markdown backticks.`,
  ].join('\n');

  const contents = params.messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text }],
  }));

  params.onProgress?.({
    percentComplete: 30,
    percentLeft: 70,
    label: 'Understanding your request...',
  });

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const stream = await ai.models.generateContentStream({
        model: 'gemini-3.1-flash-lite',
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: NEON_RESPONSE_SCHEMA,
        },
      });

      let rawText = '';
      let lastReportedPct = 30;

      for await (const chunk of stream) {
        const chunkText = chunk.text ?? '';
        if (!chunkText) continue;
        rawText += chunkText;

        const computedPct = Math.min(
          92,
          30 + Math.round((1 - Math.exp(-rawText.length / 220)) * 62),
        );
        if (computedPct > lastReportedPct) {
          lastReportedPct = computedPct;
          params.onProgress?.({
            percentComplete: computedPct,
            percentLeft: 100 - computedPct,
            label: inferStageLabel(rawText),
          });
        }
      }

      params.onProgress?.({
        percentComplete: 96,
        percentLeft: 4,
        label: 'Verifying totals and dates...',
      });

      const trimmed = rawText.trim() || '{}';
      const parsed = JSON.parse(trimmed) as RawGeminiNeonOutput;

      const baseMessage =
        typeof parsed.assistantMessage === 'string' && parsed.assistantMessage.trim()
          ? parsed.assistantMessage.trim()
          : 'Here is what I put together for your invoice.';

      const rawMissing = Array.isArray(parsed.missingFields)
        ? parsed.missingFields.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        : [];

      if (parsed.needsMoreInfo || !parsed.hasDraft || !parsed.draft) {
        return {
          assistantMessage: baseMessage,
          needsMoreInfo: true,
          missingFields: rawMissing,
          invoiceDraft: null,
        };
      }

      const sanitized = sanitizeDraft({
        rawDraft: parsed.draft,
        profile: params.profile,
        fallbackEmail: params.fallbackUserEmail,
        nextInvoiceNumber: params.nextInvoiceNumber,
        today,
      });

      if (!sanitized.draft) {
        return {
          assistantMessage:
            baseMessage ||
            'I just need a few more details before I can finish this invoice draft.',
          needsMoreInfo: true,
          missingFields: sanitized.missingFields,
          invoiceDraft: null,
        };
      }

      return {
        assistantMessage: baseMessage,
        needsMoreInfo: false,
        missingFields: [],
        invoiceDraft: sanitized.draft,
      };
    } catch (err) {
      lastError = err;
      if (attempt < 1 && isRetryableError(err)) {
        await sleep(300);
        continue;
      }
      throw mapGeminiError(err);
    }
  }

  throw mapGeminiError(lastError);
}
