import { AlertCircle, CheckCircle2, Clock, FileEdit } from 'lucide-react';
import type { InvoiceStatus } from '../types/invoice.ts';

const STATUS_STYLES: Record<
  InvoiceStatus,
  { container: string; icon: typeof CheckCircle2; label: string }
> = {
  Paid: {
    container: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
    label: 'Paid',
  },
  Pending: {
    container: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Clock,
    label: 'Pending',
  },
  Overdue: {
    container: 'bg-red-50 text-red-700 border-red-200',
    icon: AlertCircle,
    label: 'Overdue',
  },
  Draft: {
    container: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: FileEdit,
    label: 'Draft',
  },
};

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.Draft;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${cfg.container}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
