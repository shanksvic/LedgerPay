import { ArrowLeft, Bot, Eye, PenLine, Plus, Send, Save, Trash2, Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import {
  SUPPORTED_CURRENCIES,
  calculateInvoiceTotals,
  formatMoney,
  type BusinessProfileDTO,
  type ClientDTO,
  type CurrencyCode,
  type DiscountType,
  type InvoiceDraftInput,
  type InvoiceDTO,
} from '../types/invoice.ts';
import { InvoiceSheet } from './InvoiceSheet.tsx';

interface InvoiceBuilderProps {
  initialInvoice: InvoiceDTO | null;
  aiDraft?: InvoiceDraftInput | null;
  defaultInvoiceNumber: string;
  businessProfile: BusinessProfileDTO | null;
  clients: ClientDTO[];
  preselectedClient?: ClientDTO | null;
  userEmail: string;
  onCancel: () => void;
  onDraftWithNeon?: () => void;
  onSubmit: (draft: InvoiceDraftInput) => Promise<InvoiceDTO>;
  onOpenPublicLink: (publicId: string) => void;
  onNotify: (message: string) => void;
  onError: (message: string, title?: string) => void;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function plusDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function InvoiceBuilder({
  initialInvoice,
  aiDraft,
  defaultInvoiceNumber,
  businessProfile,
  clients,
  preselectedClient,
  userEmail,
  onCancel,
  onDraftWithNeon,
  onSubmit,
  onOpenPublicLink,
  onNotify,
  onError,
}: InvoiceBuilderProps) {
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [submitting, setSubmitting] = useState<'Draft' | 'Pending' | null>(null);

  const [invoiceNumber, setInvoiceNumber] = useState(
    initialInvoice?.invoiceNumber ?? aiDraft?.invoiceNumber ?? defaultInvoiceNumber,
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialInvoice?.currency ?? aiDraft?.currency ?? 'NGN',
  );
  const [issueDate, setIssueDate] = useState(
    initialInvoice?.issueDate ?? aiDraft?.issueDate ?? todayISO(),
  );
  const [dueDate, setDueDate] = useState(
    initialInvoice?.dueDate ?? aiDraft?.dueDate ?? plusDaysISO(14),
  );

  const [businessName, setBusinessName] = useState(
    initialInvoice?.businessName ?? aiDraft?.businessName ?? businessProfile?.businessName ?? '',
  );
  const [businessEmail, setBusinessEmail] = useState(
    initialInvoice?.businessEmail ??
      aiDraft?.businessEmail ??
      businessProfile?.businessEmail ??
      userEmail,
  );
  const [businessAddress, setBusinessAddress] = useState(
    initialInvoice?.businessAddress ??
      aiDraft?.businessAddress ??
      businessProfile?.businessAddress ??
      '',
  );
  const [businessLogoUrl, setBusinessLogoUrl] = useState(
    initialInvoice?.businessLogoUrl ?? aiDraft?.businessLogoUrl ?? businessProfile?.logoUrl ?? '',
  );

  const [clientName, setClientName] = useState(
    initialInvoice?.clientName ?? aiDraft?.clientName ?? preselectedClient?.name ?? '',
  );
  const [clientEmail, setClientEmail] = useState(
    initialInvoice?.clientEmail ?? aiDraft?.clientEmail ?? preselectedClient?.email ?? '',
  );
  const [clientPhone, setClientPhone] = useState(
    initialInvoice?.clientPhone ?? aiDraft?.clientPhone ?? preselectedClient?.phone ?? '',
  );

  const [lineItems, setLineItems] = useState<
    Array<{ name: string; quantity: number; unitPrice: number }>
  >(
    initialInvoice?.lineItems.length
      ? initialInvoice.lineItems.map((li) => ({
          name: li.name,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
        }))
      : aiDraft?.lineItems.length
        ? aiDraft.lineItems.map((li) => ({
            name: li.name,
            quantity: li.quantity,
            unitPrice: li.unitPrice,
          }))
        : [{ name: 'Consulting & Development Services', quantity: 1, unitPrice: 150000 }],
  );

  const [taxRatePercent, setTaxRatePercent] = useState<number>(
    initialInvoice?.taxRatePercent ?? aiDraft?.taxRatePercent ?? 7.5,
  );
  const [discountType, setDiscountType] = useState<DiscountType>(
    initialInvoice?.discountType ?? aiDraft?.discountType ?? 'percent',
  );
  const [discountValue, setDiscountValue] = useState<number>(
    initialInvoice?.discountValue ?? aiDraft?.discountValue ?? 0,
  );
  const [notes, setNotes] = useState<string>(
    initialInvoice?.notes ??
      aiDraft?.notes ??
      'Payment is due within 14 days of invoice issue.',
  );

  const totals = calculateInvoiceTotals({
    lineItems,
    taxRatePercent,
    discountType,
    discountValue,
  });

  const handleSelectExistingClient = (clientIdStr: string) => {
    const id = Number.parseInt(clientIdStr, 10);
    const match = clients.find((c) => c.id === id);
    if (match) {
      setClientName(match.name);
      setClientEmail(match.email);
      setClientPhone(match.phone);
    }
  };

  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSize = 220;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setBusinessLogoUrl(canvas.toDataURL('image/png'));
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const addLineItem = () => {
    setLineItems((prev) => [...prev, { name: '', quantity: 1, unitPrice: 0 }]);
  };

  const updateLineItem = (
    index: number,
    patch: Partial<{ name: string; quantity: number; unitPrice: number }>,
  ) => {
    setLineItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const removeLineItem = (index: number) => {
    if (lineItems.length <= 1) return;
    setLineItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (targetStatus: 'Draft' | 'Pending') => {
    if (!businessName.trim() || !businessEmail.trim()) {
      onError('Please enter your business name and email.', 'Missing Business Details');
      return;
    }
    if (!clientName.trim() || !clientEmail.trim()) {
      onError('Please enter the client name and email.', 'Missing Client Details');
      return;
    }
    if (lineItems.every((li) => !li.name.trim())) {
      onError('Please add at least one line item with a description.', 'Missing Line Items');
      return;
    }
    if (targetStatus === 'Pending' && totals.totalSubunit <= 0) {
      onError(
        'Total due must be greater than zero to generate a Paystack link.',
        'Invalid Invoice Total',
      );
      return;
    }

    setSubmitting(targetStatus);
    try {
      const saved = await onSubmit({
        id: initialInvoice?.id,
        invoiceNumber: invoiceNumber.trim(),
        status: targetStatus,
        currency,
        issueDate,
        dueDate,
        taxRatePercent,
        discountType,
        discountValue,
        notes,
        businessName: businessName.trim(),
        businessEmail: businessEmail.trim(),
        businessAddress: businessAddress.trim(),
        businessLogoUrl: businessLogoUrl.trim(),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        clientPhone: clientPhone.trim(),
        lineItems: lineItems.filter((li) => li.name.trim().length > 0),
      });

      if (targetStatus === 'Pending') {
        const link = `${window.location.origin}/invoice/${saved.publicId}`;
        try {
          await navigator.clipboard.writeText(link);
          onNotify(`Invoice ${saved.invoiceNumber} created & payment link copied!`);
        } catch {
          onNotify(`Invoice ${saved.invoiceNumber} created!`);
        }
        onOpenPublicLink(saved.publicId);
      } else {
        onNotify(`Saved draft ${saved.invoiceNumber}`);
        onCancel();
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save invoice.', 'Save Failed');
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Invoices</span>
          </button>

          {!initialInvoice && onDraftWithNeon && (
            <button
              type="button"
              onClick={onDraftWithNeon}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Draft with Neon</span>
            </button>
          )}
        </div>

        {/* Mobile Edit / Preview Switch */}
        <div className="flex xl:hidden items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setMobilePane('edit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              mobilePane === 'edit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Editor</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              mobilePane === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Live Preview</span>
          </button>
        </div>
      </div>

      {/* Split-Screen Editor + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Form Editor */}
        <div
          className={`xl:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 ${
            mobilePane === 'preview' ? 'hidden xl:block' : 'block'
          }`}
        >

          {/* Section 1: Invoice Metadata */}
          <div className="p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Invoice Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Invoice Number
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Issue Date
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Business Details */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Your Business</h3>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Business Name
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Acme Studio Ltd"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Business Email
                </label>
                <input
                  type="email"
                  value={businessEmail}
                  onChange={(e) => setBusinessEmail(e.target.value)}
                  placeholder="billing@acmestudio.com"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Business Address
              </label>
              <textarea
                rows={2}
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                placeholder="14 Adeola Odeku Street, Victoria Island, Lagos"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Section 3: Client Details */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Client Details</h3>
              {clients.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => handleSelectExistingClient(e.target.value)}
                  className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-emerald-600"
                >
                  <option value="" disabled>
                    Quick-fill saved client...
                  </option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.email})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Client Full Name
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Adaeze Okafor"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Client Email
                </label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="adaeze@clientcorp.com"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Client Phone (Optional)
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="+234 801 234 5678"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Dynamic Line Items */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Line Items</h3>
              <button
                type="button"
                onClick={addLineItem}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="space-y-3">
              {lineItems.map((item, idx) => {
                const lineTotalSubunit = totals.computedItems[idx]?.lineTotalSubunit ?? 0;
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      <label className="block text-[11px] text-slate-500 mb-1 sm:hidden">
                        Item Description
                      </label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateLineItem(idx, { name: e.target.value })}
                        placeholder="Service or product name"
                        className="w-full px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1 sm:hidden">
                        Qty
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={item.quantity}
                        onChange={(e) =>
                          updateLineItem(idx, {
                            quantity: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                          })
                        }
                        className="w-full px-2.5 py-2 text-sm font-mono text-right tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <label className="block text-[11px] text-slate-500 mb-1 sm:hidden">
                        Unit Price
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateLineItem(idx, {
                            unitPrice: Math.max(0, Number.parseFloat(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-2 text-sm font-mono text-right tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-1">
                      <span className="text-xs font-mono font-medium text-slate-700 tabular-nums truncate">
                        {formatMoney(lineTotalSubunit, currency)}
                      </span>
                      <button
                        type="button"
                        disabled={lineItems.length <= 1}
                        onClick={() => removeLineItem(idx)}
                        title="Remove line item"
                        className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 5: Tax, Discount & Notes */}
          <div className="p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Tax, Discount &amp; Terms</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tax Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={taxRatePercent}
                  onChange={(e) =>
                    setTaxRatePercent(
                      Math.max(0, Math.min(100, Number.parseFloat(e.target.value) || 0)),
                    )
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Discount
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={discountValue}
                    onChange={(e) =>
                      setDiscountValue(Math.max(0, Number.parseFloat(e.target.value) || 0))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
                  />
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                    className="px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
                  >
                    <option value="percent">%</option>
                    <option value="fixed">{currency}</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Notes &amp; Payment Terms
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Thank you for your business. Please settle via the Paystack link."
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Action Footer */}
          <div className="p-5 sm:p-6 bg-slate-50 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => handleSave('Draft')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{submitting === 'Draft' ? 'Saving...' : 'Save as Draft'}</span>
            </button>
            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => handleSave('Pending')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting === 'Pending'
                  ? 'Creating Paystack Link...'
                  : 'Create & Generate Paystack Link'}
              </span>
            </button>
          </div>
        </div>

        {/* Right: Real-Time Live Preview */}
        <div
          className={`xl:col-span-6 xl:sticky xl:top-6 ${
            mobilePane === 'edit' ? 'hidden xl:block' : 'block'
          }`}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Live Client Preview</span>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              Total: {formatMoney(totals.totalSubunit, currency)}
            </span>
          </div>
          <InvoiceSheet
            data={{
              invoiceNumber,
              status: initialInvoice?.status ?? 'Pending',
              currency,
              issueDate,
              dueDate,
              businessName,
              businessEmail,
              businessAddress,
              businessLogoUrl,
              clientName,
              clientEmail,
              clientPhone,
              lineItems,
              taxRatePercent,
              discountType,
              discountValue,
              notes,
              paystackRequestCode: initialInvoice?.paystackRequestCode,
              paystackOfflineReference: initialInvoice?.paystackOfflineReference,
              paystackTransactionRef: initialInvoice?.paystackTransactionRef,
              paidAt: initialInvoice?.paidAt,
              isTestMode: initialInvoice?.isTestMode,
            }}
          />
        </div>
      </div>
    </div>
  );
}
