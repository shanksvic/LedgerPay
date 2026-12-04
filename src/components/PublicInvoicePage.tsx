import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  Landmark,
  Lock,
  Smartphone,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  fetchPublicInvoice,
  simulatePublicPayment,
  startPublicCheckout,
  verifyPublicPayment,
} from '../lib/api.ts';
import { formatMoney, type InvoiceDTO } from '../types/invoice.ts';
import { downloadInvoicePdf } from '../utils/pdf.ts';
import { ErrorPopup } from './ErrorPopup.tsx';
import { InvoiceSheet } from './InvoiceSheet.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface PublicInvoicePageProps {
  publicId: string;
  onBackToDashboard?: () => void;
  showBackToDashboard: boolean;
}

export function PublicInvoicePage({
  publicId,
  onBackToDashboard,
  showBackToDashboard,
}: PublicInvoicePageProps) {
  const [invoice, setInvoice] = useState<InvoiceDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [popupError, setPopupError] = useState<{ title: string; message: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Built-in Test Mode Checkout Modal state
  const [testCheckoutRef, setTestCheckoutRef] = useState<string | null>(null);
  const [testChannel, setTestChannel] = useState<'card' | 'bank' | 'ussd'>('card');

  const loadInvoice = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPublicInvoice(publicId);
      setInvoice(data.invoice);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load invoice.';
      setLoadError(msg);
      setPopupError({ title: 'Invoice Unavailable', message: msg });
    } finally {
      setLoading(false);
    }
  }, [publicId]);

  useEffect(() => {
    loadInvoice();
  }, [loadInvoice]);

  // Verify Paystack return callback (?reference=... or ?trxref=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('reference') || params.get('trxref');
    if (!ref || !invoice || invoice.status === 'Paid') return;

    let cancelled = false;
    setVerifying(true);
    verifyPublicPayment(publicId, ref)
      .then((res) => {
        if (!cancelled) {
          setInvoice(res.invoice);
          window.history.replaceState({}, '', `/invoice/${publicId}`);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPopupError({
            title: 'Payment Verification Failed',
            message: err instanceof Error ? err.message : 'Payment verification failed.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [publicId, invoice]);

  const handlePayNow = async () => {
    if (!invoice) return;
    setPopupError(null);
    setPaying(true);
    try {
      const res = await startPublicCheckout(invoice.publicId);
      if (res.mode === 'live') {
        window.location.assign(res.authorizationUrl);
        return;
      }
      setTestCheckoutRef(res.reference);
    } catch (err) {
      setPopupError({
        title: 'Checkout Error',
        message: err instanceof Error ? err.message : 'Unable to initiate payment.',
      });
    } finally {
      setPaying(false);
    }
  };

  const handleConfirmTestPayment = async () => {
    if (!invoice || !testCheckoutRef) return;
    setPaying(true);
    setPopupError(null);
    try {
      const res = await simulatePublicPayment(invoice.publicId, testCheckoutRef);
      setInvoice(res.invoice);
      setTestCheckoutRef(null);
    } catch (err) {
      setPopupError({
        title: 'Payment Error',
        message: err instanceof Error ? err.message : 'Test payment failed.',
      });
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4">
        <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-lg p-8 space-y-4">
          <div className="h-6 w-48 bg-slate-100 rounded animate-pulse" />
          <div className="h-4 w-72 bg-slate-100 rounded animate-pulse" />
          <div className="h-48 w-full bg-slate-50 rounded animate-pulse mt-6" />
        </div>
      </div>
    );
  }

  if (loadError && !invoice) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 text-center space-y-3">
          <h1 className="text-base font-semibold text-slate-900">Invoice Unavailable</h1>
          <p className="text-xs text-slate-500">
            This invoice link may have expired or been removed.
          </p>
          {showBackToDashboard && onBackToDashboard && (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Return to Dashboard</span>
            </button>
          )}
        </div>
        <ErrorPopup
          open={Boolean(popupError)}
          title={popupError?.title}
          message={popupError?.message ?? null}
          onClose={() => setPopupError(null)}
        />
      </div>
    );
  }

  if (!invoice) return null;

  const isPayable = invoice.status === 'Pending' || invoice.status === 'Overdue';
  const isPaid = invoice.status === 'Paid';

  return (
    <div className="min-h-screen bg-slate-50 py-6 sm:py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Top Action Bar */}
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {showBackToDashboard && onBackToDashboard && (
              <button
                type="button"
                onClick={onBackToDashboard}
                title="Back to merchant workspace"
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono text-sm font-semibold text-slate-900 truncate">
                {invoice.invoiceNumber}
              </span>
              <StatusBadge status={invoice.status} />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => downloadInvoicePdf(invoice)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download PDF</span>
            </button>

            {isPaid ? (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md whitespace-nowrap shrink-0">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>Paid</span>
              </div>
            ) : isPayable ? (
              <button
                type="button"
                disabled={paying || verifying}
                onClick={handlePayNow}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {verifying
                    ? 'Verifying Payment...'
                    : paying
                      ? 'Starting Checkout...'
                      : 'Pay Now with Paystack'}
                </span>
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-500 px-2">
                Draft — Not Yet Sent
              </span>
            )}
          </div>
        </div>

        {/* Branded Invoice Sheet */}
        <InvoiceSheet
          data={{
            invoiceNumber: invoice.invoiceNumber,
            status: invoice.status,
            currency: invoice.currency,
            issueDate: invoice.issueDate,
            dueDate: invoice.dueDate,
            businessName: invoice.businessName,
            businessEmail: invoice.businessEmail,
            businessAddress: invoice.businessAddress,
            businessLogoUrl: invoice.businessLogoUrl,
            clientName: invoice.clientName,
            clientEmail: invoice.clientEmail,
            clientPhone: invoice.clientPhone,
            lineItems: invoice.lineItems.map((li) => ({
              name: li.name,
              quantity: li.quantity,
              unitPrice: li.unitPrice,
            })),
            taxRatePercent: invoice.taxRatePercent,
            discountType: invoice.discountType,
            discountValue: invoice.discountValue,
            notes: invoice.notes,
            paystackRequestCode: invoice.paystackRequestCode,
            paystackOfflineReference: invoice.paystackOfflineReference,
            paystackTransactionRef: invoice.paystackTransactionRef,
            paidAt: invoice.paidAt,
            isTestMode: invoice.isTestMode,
          }}
        />

        {/* Quiet Attribution Footer */}
        <div className="text-center text-xs text-slate-400 pt-2">
          <span>{invoice.businessName}</span>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          <span>Secured by Paystack</span>
        </div>
      </div>

      {/* Built-in Paystack Test Mode Checkout Modal */}
      {testCheckoutRef && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full overflow-hidden shadow-lg">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-300">Paystack Test Checkout</p>
                <p className="text-sm font-semibold mt-0.5">{invoice.businessName}</p>
              </div>
              <button
                type="button"
                onClick={() => setTestCheckoutRef(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs text-slate-500">{invoice.clientEmail}</p>
                  <p className="text-xs font-mono text-slate-400 mt-0.5">
                    Ref: {testCheckoutRef}
                  </p>
                </div>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-900">
                  {formatMoney(invoice.totalSubunit, invoice.currency)}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600">Select Test Payment Method</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'card' as const, label: 'Card', icon: CreditCard },
                    { id: 'bank' as const, label: 'Transfer', icon: Landmark },
                    { id: 'ussd' as const, label: 'USSD', icon: Smartphone },
                  ].map((ch) => {
                    const Icon = ch.icon;
                    const active = testChannel === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setTestChannel(ch.id)}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        <span>{ch.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Confirming sends a verified payment confirmation event and marks this invoice Paid
                with a receipt.
              </p>

              <button
                type="button"
                disabled={paying}
                onClick={handleConfirmTestPayment}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
              >
                {paying
                  ? 'Confirming Payment...'
                  : `Pay ${formatMoney(invoice.totalSubunit, invoice.currency)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ErrorPopup
        open={Boolean(popupError)}
        title={popupError?.title}
        message={popupError?.message ?? null}
        onClose={() => setPopupError(null)}
      />
    </div>
  );
}
