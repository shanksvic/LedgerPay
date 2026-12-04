import {
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatMoney, type CurrencyCode, type InvoiceDTO, type InvoiceStatus } from '../types/invoice.ts';
import { downloadInvoicePdf } from '../utils/pdf.ts';
import { StatusBadge } from './StatusBadge.tsx';

type FilterTab = 'All' | InvoiceStatus;

interface DashboardViewProps {
  invoices: InvoiceDTO[];
  loading: boolean;
  onCreateNew: () => void;
  onEditInvoice: (invoice: InvoiceDTO) => void;
  onOpenPublicLink: (publicId: string) => void;
  onFinalizeInvoice: (invoiceId: number) => Promise<void>;
  onDeleteInvoice: (invoiceId: number) => Promise<void>;
  onNotify: (message: string) => void;
  onError: (message: string, title?: string) => void;
}

export function DashboardView({
  invoices,
  loading,
  onCreateNew,
  onEditInvoice,
  onOpenPublicLink,
  onFinalizeInvoice,
  onDeleteInvoice,
  onNotify,
  onError,
}: DashboardViewProps) {
  const [filter, setFilter] = useState<FilterTab>('All');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const primaryCurrency: CurrencyCode = invoices[0]?.currency ?? 'NGN';

  const summary = useMemo(() => {
    const collectedByCurrency = new Map<CurrencyCode, number>();
    const pendingByCurrency = new Map<CurrencyCode, number>();
    let overdueCount = 0;

    for (const inv of invoices) {
      if (inv.status === 'Paid') {
        collectedByCurrency.set(
          inv.currency,
          (collectedByCurrency.get(inv.currency) ?? 0) + inv.totalSubunit,
        );
      } else if (inv.status === 'Pending' || inv.status === 'Overdue') {
        pendingByCurrency.set(
          inv.currency,
          (pendingByCurrency.get(inv.currency) ?? 0) + inv.totalSubunit,
        );
        if (inv.status === 'Overdue') overdueCount += 1;
      }
    }

    const formatBreakdown = (map: Map<CurrencyCode, number>) => {
      if (map.size === 0) return formatMoney(0, primaryCurrency);
      return Array.from(map.entries())
        .map(([curr, amt]) => formatMoney(amt, curr))
        .join(' · ');
    };

    return {
      collectedText: formatBreakdown(collectedByCurrency),
      pendingText: formatBreakdown(pendingByCurrency),
      overdueCount,
    };
  }, [invoices, primaryCurrency]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (filter !== 'All' && inv.status !== filter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        inv.clientEmail.toLowerCase().includes(q)
      );
    });
  }, [invoices, filter, search]);

  const handleCopyLink = async (inv: InvoiceDTO) => {
    const url = `${window.location.origin}/invoice/${inv.publicId}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify(`Copied payment link for ${inv.invoiceNumber}`);
    } catch {
      onNotify(`Payment link: ${url}`);
    }
  };

  const handleFinalize = async (inv: InvoiceDTO) => {
    setBusyId(inv.id);
    try {
      await onFinalizeInvoice(inv.id);
      onNotify(`Paystack Payment Request synced for ${inv.invoiceNumber}`);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'Failed to sync Paystack request',
        'Paystack Sync Failed',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (inv: InvoiceDTO) => {
    setBusyId(inv.id);
    try {
      await onDeleteInvoice(inv.id);
      setConfirmDeleteId(null);
      onNotify(`Deleted ${inv.invoiceNumber}`);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'Failed to delete invoice',
        'Delete Failed',
      );
    } finally {
      setBusyId(null);
    }
  };

  const tabs: FilterTab[] = ['All', 'Draft', 'Pending', 'Paid', 'Overdue'];

  return (
    <div className="space-y-6">
      {/* Top Metric Strip (Single-Elevation Hairline Grid) */}
      <div className="grid grid-cols-1 md:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Collected Revenue</p>
          <p className="mt-2 text-xl font-bold font-mono tabular-nums text-emerald-700 truncate">
            {summary.collectedText}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Pending &amp; Unpaid</p>
          <p className="mt-2 text-xl font-bold font-mono tabular-nums text-slate-900 truncate">
            {summary.pendingText}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Overdue Invoices</p>
          <p className="mt-2 text-xl font-bold font-mono tabular-nums text-slate-900">
            {summary.overdueCount}
          </p>
        </div>
      </div>

      {/* Filter Tabs + Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {tabs.map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice # or client..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="h-4 w-28 bg-slate-100 rounded animate-pulse" />
                <div className="h-4 w-40 bg-slate-100 rounded animate-pulse" />
                <div className="h-4 w-24 bg-slate-100 rounded animate-pulse" />
                <div className="h-4 w-20 bg-slate-100 rounded animate-pulse" />
              </div>
            ))}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="text-sm font-medium text-slate-900">
              {invoices.length === 0
                ? 'No invoices created yet'
                : 'No invoices match your filter'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {invoices.length === 0
                ? 'Create your first invoice to generate a shareable Paystack payment link and downloadable PDF.'
                : 'Try clearing your search query or switching the status filter above.'}
            </p>
            {invoices.length === 0 && (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>Create First Invoice</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">Invoice</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">Client</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">Dates</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">Amount</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredInvoices.map((inv) => {
                  const isBusy = busyId === inv.id;
                  const isConfirmingDelete = confirmDeleteId === inv.id;

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenPublicLink(inv.publicId)}
                          className="hover:text-emerald-700 hover:underline cursor-pointer"
                        >
                          {inv.invoiceNumber}
                        </button>
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <div className="font-medium text-slate-900 truncate max-w-[220px]">
                          {inv.clientName}
                        </div>
                        <div className="text-xs text-slate-500 truncate max-w-[220px]">
                          {inv.clientEmail}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                        <span>{inv.issueDate}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>Due {inv.dueDate}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoney(inv.totalSubunit, inv.currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(inv)}
                              className="px-2.5 py-1 text-xs font-medium bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              title="Open public client invoice"
                              onClick={() => onOpenPublicLink(inv.publicId)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            >
                              <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="Copy payment link"
                              onClick={() => handleCopyLink(inv)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            >
                              <Copy className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="Download PDF"
                              onClick={() => downloadInvoicePdf(inv)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            >
                              <Download className="h-4 w-4" aria-hidden="true" />
                            </button>
                            {inv.status !== 'Paid' && (
                              <>
                                <button
                                  type="button"
                                  title={
                                    inv.status === 'Draft'
                                      ? 'Generate Paystack Request'
                                      : 'Resend / Sync Paystack Request'
                                  }
                                  disabled={isBusy}
                                  onClick={() => handleFinalize(inv)}
                                  className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                  <RefreshCw
                                    className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`}
                                    aria-hidden="true"
                                  />
                                </button>
                                <button
                                  type="button"
                                  title="Edit invoice"
                                  onClick={() => onEditInvoice(inv)}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                                >
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              title="Delete invoice"
                              onClick={() => setConfirmDeleteId(inv.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
