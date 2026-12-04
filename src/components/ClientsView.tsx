import { FilePlus2, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import type { ClientDTO, InvoiceDTO } from '../types/invoice.ts';

interface ClientsViewProps {
  clients: ClientDTO[];
  invoices: InvoiceDTO[];
  onCreateInvoiceForClient: (client: ClientDTO) => void;
  onDeleteClient: (clientId: number) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string, title?: string) => void;
}

export function ClientsView({
  clients,
  invoices,
  onCreateInvoiceForClient,
  onDeleteClient,
  onNotify,
  onError,
}: ClientsViewProps) {
  const [busyId, setBusyId] = useState<number | null>(null);

  const invoiceCounts = new Map<number, number>();
  for (const inv of invoices) {
    invoiceCounts.set(inv.clientId, (invoiceCounts.get(inv.clientId) ?? 0) + 1);
  }

  const handleDelete = async (client: ClientDTO) => {
    setBusyId(client.id);
    try {
      await onDeleteClient(client.id);
      onNotify(`Removed client ${client.name}`);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'Unable to delete client',
        'Client Error',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Client Directory</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Clients are saved automatically and synced with Paystack Customer records.
          </p>
        </div>
      </div>

      {clients.length === 0 ? (
        <div className="py-16 px-6 text-center">
          <Users className="h-8 w-8 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-900">No clients saved yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Clients you bill on an invoice will appear here for one-click reuse.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4 font-medium">Client</th>
                <th className="py-2.5 px-4 font-medium">Phone</th>
                <th className="py-2.5 px-4 font-medium">Paystack Customer</th>
                <th className="py-2.5 px-4 font-medium text-right">Invoices</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {clients.map((client) => {
                const count = invoiceCounts.get(client.id) ?? 0;
                return (
                  <tr key={client.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{client.name}</div>
                      <div className="text-xs text-slate-500">{client.email}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      {client.phone || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {client.paystackCustomerCode || 'Pending sync'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 tabular-nums">
                      {count}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onCreateInvoiceForClient(client)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#171726] hover:bg-[#25243d] rounded-full transition-colors cursor-pointer"
                        >
                          <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>New Invoice</span>
                        </button>
                        {count === 0 && (
                          <button
                            type="button"
                            disabled={busyId === client.id}
                            onClick={() => handleDelete(client)}
                            title="Delete client"
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
