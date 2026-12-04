export type CurrencyCode = 'NGN' | 'GHS' | 'KES' | 'ZAR' | 'USD';

export type InvoiceStatus = 'Draft' | 'Pending' | 'Paid' | 'Overdue';

export type DiscountType = 'percent' | 'fixed';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  locale: string;
}

export const SUPPORTED_CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  NGN: { code: 'NGN', symbol: '₦', label: 'Nigerian Naira (NGN)', locale: 'en-NG' },
  GHS: { code: 'GHS', symbol: 'GH₵', label: 'Ghanaian Cedi (GHS)', locale: 'en-GH' },
  KES: { code: 'KES', symbol: 'KSh', label: 'Kenyan Shilling (KES)', locale: 'en-KE' },
  ZAR: { code: 'ZAR', symbol: 'R', label: 'South African Rand (ZAR)', locale: 'en-ZA' },
  USD: { code: 'USD', symbol: '$', label: 'US Dollar (USD)', locale: 'en-US' },
};

export interface LineItemDTO {
  id?: number;
  name: string;
  quantity: number;
  unitPrice: number; // major currency units (e.g. 250.50)
  unitPriceSubunit: number; // smallest currency unit (e.g. 25050)
  lineTotalSubunit: number;
}

export interface BusinessProfileDTO {
  businessName: string;
  businessEmail: string;
  businessAddress: string;
  logoUrl: string;
}

export interface ClientDTO {
  id: number;
  name: string;
  email: string;
  phone: string;
  paystackCustomerCode: string | null;
  createdAt: string;
}

export interface InvoiceDTO {
  id: number;
  publicId: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  currency: CurrencyCode;
  issueDate: string;
  dueDate: string;
  taxRatePercent: number;
  discountType: DiscountType;
  discountValue: number; // percent (e.g. 10) or major currency units (e.g. 500)
  subtotalSubunit: number;
  discountSubunit: number;
  taxSubunit: number;
  totalSubunit: number;
  notes: string;
  businessName: string;
  businessEmail: string;
  businessAddress: string;
  businessLogoUrl: string;
  clientId: number;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  paystackRequestId: string | null;
  paystackRequestCode: string | null;
  paystackOfflineReference: string | null;
  paystackPaymentUrl: string | null;
  paystackTransactionRef: string | null;
  isTestMode: boolean;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  lineItems: LineItemDTO[];
}

export interface InvoiceDraftInput {
  id?: number;
  invoiceNumber: string;
  status: 'Draft' | 'Pending';
  currency: CurrencyCode;
  issueDate: string;
  dueDate: string;
  taxRatePercent: number;
  discountType: DiscountType;
  discountValue: number;
  notes: string;
  businessName: string;
  businessEmail: string;
  businessAddress: string;
  businessLogoUrl: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  lineItems: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
  }>;
}

export interface NeonChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  missingFields?: string[];
  draft?: InvoiceDraftInput | null;
}

export interface NeonInvoiceResponse {
  assistantMessage: string;
  needsMoreInfo: boolean;
  missingFields: string[];
  invoiceDraft: InvoiceDraftInput | null;
}

export interface NeonProgressEvent {
  percentComplete: number;
  percentLeft: number;
  label: string;
}

export function toSubunits(majorAmount: number): number {
  if (!Number.isFinite(majorAmount) || majorAmount < 0) return 0;
  return Math.round(majorAmount * 100);
}

export function fromSubunits(subunitAmount: number): number {
  if (!Number.isFinite(subunitAmount)) return 0;
  return subunitAmount / 100;
}

export function formatMoney(subunitAmount: number, currency: CurrencyCode): string {
  const cfg = SUPPORTED_CURRENCIES[currency] || SUPPORTED_CURRENCIES.NGN;
  const major = fromSubunits(subunitAmount);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major);
  return `${cfg.symbol}${formatted}`;
}

export function calculateInvoiceTotals(params: {
  lineItems: Array<{ quantity: number; unitPrice: number }>;
  taxRatePercent: number;
  discountType: DiscountType;
  discountValue: number;
}): {
  subtotalSubunit: number;
  discountSubunit: number;
  taxSubunit: number;
  totalSubunit: number;
  computedItems: Array<{ quantity: number; unitPriceSubunit: number; lineTotalSubunit: number }>;
} {
  const computedItems = params.lineItems.map((item) => {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unitPriceSubunit = toSubunits(Number(item.unitPrice) || 0);
    return {
      quantity: qty,
      unitPriceSubunit,
      lineTotalSubunit: qty * unitPriceSubunit,
    };
  });

  const subtotalSubunit = computedItems.reduce((sum, item) => sum + item.lineTotalSubunit, 0);

  let discountSubunit = 0;
  const rawDiscount = Math.max(0, Number(params.discountValue) || 0);
  if (params.discountType === 'percent') {
    const clampedPct = Math.min(100, rawDiscount);
    discountSubunit = Math.round((subtotalSubunit * clampedPct) / 100);
  } else {
    discountSubunit = Math.min(subtotalSubunit, toSubunits(rawDiscount));
  }

  const taxableBase = Math.max(0, subtotalSubunit - discountSubunit);
  const clampedTaxPct = Math.max(0, Math.min(100, Number(params.taxRatePercent) || 0));
  const taxSubunit = Math.round((taxableBase * clampedTaxPct) / 100);
  const totalSubunit = taxableBase + taxSubunit;

  return {
    subtotalSubunit,
    discountSubunit,
    taxSubunit,
    totalSubunit,
    computedItems,
  };
}
