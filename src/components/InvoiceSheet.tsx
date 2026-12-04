import { Building2, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import {
  calculateInvoiceTotals,
  formatMoney,
  type CurrencyCode,
  type DiscountType,
  type InvoiceStatus,
} from '../types/invoice.ts';
import { StatusBadge } from './StatusBadge.tsx';

export interface InvoiceSheetData {
  invoiceNumber: string;
  status: InvoiceStatus;
  currency: CurrencyCode;
  issueDate: string;
  dueDate: string;
  businessName: string;
  businessEmail: string;
  businessAddress: string;
  businessLogoUrl?: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  lineItems: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
  }>;
  taxRatePercent: number;
  discountType: DiscountType;
  discountValue: number;
  notes?: string;
  paystackRequestCode?: string | null;
  paystackOfflineReference?: string | null;
  paystackTransactionRef?: string | null;
  paidAt?: string | null;
  isTestMode?: boolean;
}

export function InvoiceSheet({ data }: { data: InvoiceSheetData }) {
  const [logoError, setLogoError] = useState(false);

  const totals = calculateInvoiceTotals({
    lineItems: data.lineItems,
    taxRatePercent: data.taxRatePercent,
    discountType: data.discountType,
    discountValue: data.discountValue,
  });

  const isPaid = data.status === 'Paid';

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden text-slate-900">
      {/* Top Document Header */}
      <div className="px-6 py-6 sm:px-8 sm:py-8 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-6">
        <div className="flex items-start gap-4">
          {data.businessLogoUrl && !logoError ? (
            <img
              src={data.businessLogoUrl}
              alt={`${data.businessName || 'Business'} logo`}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="h-12 w-12 rounded-md object-contain border border-slate-200 bg-slate-50 shrink-0"
            />
          ) : (
            <div className="h-12 w-12 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-slate-900 break-words">
              {data.businessName || 'Your Business Name'}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 break-all">
              {data.businessEmail || 'billing@yourbusiness.com'}
            </p>
            {data.businessAddress && (
              <p className="text-xs text-slate-500 mt-1 whitespace-pre-line leading-relaxed">
                {data.businessAddress}
              </p>
            )}
          </div>
        </div>

        <div className="sm:text-right flex flex-col sm:items-end gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium text-slate-500 tracking-wide">
              {isPaid ? 'Receipt' : 'Invoice'}
            </span>
            <StatusBadge status={data.status} />
          </div>
          <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
            {data.invoiceNumber || 'INV-2026-001'}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
            <span>Issued {data.issueDate || '—'}</span>
            <span aria-hidden="true">·</span>
            <span>Due {data.dueDate || '—'}</span>
          </div>
        </div>
      </div>

      {/* Paid Stamp Banner */}
      {isPaid && (
        <div className="px-6 py-4 sm:px-8 bg-emerald-50 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2 text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold">Payment Received &amp; Verified</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-700 font-mono tabular-nums">
            {data.paystackTransactionRef && (
              <span>Ref: {data.paystackTransactionRef}</span>
            )}
            {data.paystackTransactionRef && data.paidAt && <span aria-hidden="true">·</span>}
            {data.paidAt && (
              <span>{new Date(data.paidAt).toLocaleString()}</span>
            )}
          </div>
        </div>
      )}

      {/* Bill To & Paystack Metadata */}
      <div className="px-6 py-5 sm:px-8 grid grid-cols-1 sm:grid-cols-2 gap-6 border-b border-slate-100">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1.5">Billed To</p>
          <p className="text-sm font-semibold text-slate-900">
            {data.clientName || 'Client Name'}
          </p>
          <p className="text-xs text-slate-600 mt-0.5 break-all">
            {data.clientEmail || 'client@company.com'}
          </p>
          {data.clientPhone && (
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {data.clientPhone}
            </p>
          )}
        </div>

        <div className="sm:text-right">
          <p className="text-xs font-medium text-slate-500 mb-1.5">Payment Summary</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatMoney(totals.totalSubunit, data.currency)}
          </p>
          <div className="flex flex-wrap sm:justify-end items-center gap-2 text-xs text-slate-500 mt-1">
            <span>Currency: {data.currency}</span>
            {data.paystackRequestCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{data.paystackRequestCode}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Itemized Charges Table */}
      <div className="px-6 py-5 sm:px-8 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
              <th className="pb-2.5 pr-4 font-medium">Description</th>
              <th className="pb-2.5 px-3 text-right font-medium whitespace-nowrap">Qty</th>
              <th className="pb-2.5 px-3 text-right font-medium whitespace-nowrap">Unit Price</th>
              <th className="pb-2.5 pl-3 text-right font-medium whitespace-nowrap">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {data.lineItems.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-xs text-slate-400">
                  Add line items to preview invoice breakdown
                </td>
              </tr>
            ) : (
              data.lineItems.map((item, index) => {
                const computed = totals.computedItems[index];
                return (
                  <tr key={index}>
                    <td className="py-3 pr-4 text-slate-800 font-medium">
                      {item.name || 'Untitled item'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {computed?.quantity ?? 1}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatMoney(computed?.unitPriceSubunit ?? 0, data.currency)}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {formatMoney(computed?.lineTotalSubunit ?? 0, data.currency)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Subtotal / Discount / Tax / Total */}
      <div className="px-6 py-5 sm:px-8 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
        <div className="max-w-sm">
          {data.notes ? (
            <>
              <p className="text-xs font-medium text-slate-500 mb-1">Notes &amp; Payment Terms</p>
              <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                {data.notes}
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-400">Thank you for your business.</p>
          )}
          {data.paystackOfflineReference && (
            <p className="text-xs text-slate-500 font-mono mt-2">
              Paystack Offline Ref: {data.paystackOfflineReference}
            </p>
          )}
        </div>

        <div className="w-full sm:w-64 space-y-2 text-sm">
          <div className="flex items-center justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">
              {formatMoney(totals.subtotalSubunit, data.currency)}
            </span>
          </div>
          {totals.discountSubunit > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>
                Discount
                {data.discountType === 'percent' ? ` (${data.discountValue}%)` : ''}
              </span>
              <span className="font-mono tabular-nums text-emerald-700">
                -{formatMoney(totals.discountSubunit, data.currency)}
              </span>
            </div>
          )}
          {totals.taxSubunit > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>Tax ({data.taxRatePercent}%)</span>
              <span className="font-mono tabular-nums">
                {formatMoney(totals.taxSubunit, data.currency)}
              </span>
            </div>
          )}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-semibold text-slate-900 text-base">
            <span>{isPaid ? 'Total Paid' : 'Total Due'}</span>
            <span className="font-mono tabular-nums">
              {formatMoney(totals.totalSubunit, data.currency)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
