import type {
  BusinessProfileDTO,
  ClientDTO,
  InvoiceDraftInput,
  InvoiceDTO,
  NeonInvoiceResponse,
  NeonProgressEvent,
} from '../types/invoice.ts';

async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchConfigStatus() {
  return apiFetch<{ paystackConfigured: boolean; hasPublicKey: boolean }>(
    '/api/config/status',
  );
}

export async function fetchWorkspaceMe(token: string) {
  return apiFetch<{
    user: { id: number; uid: string; email: string; displayName: string | null };
    businessProfile: BusinessProfileDTO | null;
    nextInvoiceNumber: string;
  }>('/api/me', {}, token);
}

export async function saveBusinessProfile(token: string, profile: BusinessProfileDTO) {
  return apiFetch<{ businessProfile: BusinessProfileDTO }>(
    '/api/profile',
    {
      method: 'PUT',
      body: JSON.stringify(profile),
    },
    token,
  );
}

export async function fetchInvoices(token: string) {
  return apiFetch<{ invoices: InvoiceDTO[]; nextInvoiceNumber: string }>(
    '/api/invoices',
    {},
    token,
  );
}

export async function saveInvoice(token: string, draft: InvoiceDraftInput) {
  return apiFetch<{ invoice: InvoiceDTO; nextInvoiceNumber: string }>(
    '/api/invoices',
    {
      method: 'POST',
      body: JSON.stringify(draft),
    },
    token,
  );
}

export async function finalizeInvoice(token: string, invoiceId: number) {
  return apiFetch<{ invoice: InvoiceDTO }>(
    `/api/invoices/${invoiceId}/finalize`,
    { method: 'POST' },
    token,
  );
}

export async function deleteInvoice(token: string, invoiceId: number) {
  return apiFetch<{ deleted: boolean; nextInvoiceNumber: string }>(
    `/api/invoices/${invoiceId}`,
    { method: 'DELETE' },
    token,
  );
}

export async function fetchClients(token: string) {
  return apiFetch<{ clients: ClientDTO[] }>('/api/clients', {}, token);
}

export async function deleteClient(token: string, clientId: number) {
  return apiFetch<{ deleted: boolean }>(
    `/api/clients/${clientId}`,
    { method: 'DELETE' },
    token,
  );
}

export async function fetchPublicInvoice(publicId: string) {
  return apiFetch<{ invoice: InvoiceDTO; paystackLiveConfigured: boolean }>(
    `/api/public/invoices/${encodeURIComponent(publicId)}`,
  );
}

export async function startPublicCheckout(publicId: string) {
  return apiFetch<
    | { mode: 'live'; authorizationUrl: string; reference: string }
    | { mode: 'test'; reference: string }
  >(`/api/public/invoices/${encodeURIComponent(publicId)}/checkout`, {
    method: 'POST',
  });
}

export async function verifyPublicPayment(publicId: string, reference: string) {
  return apiFetch<{ invoice: InvoiceDTO }>(
    `/api/public/invoices/${encodeURIComponent(publicId)}/verify`,
    {
      method: 'POST',
      body: JSON.stringify({ reference }),
    },
  );
}

export async function simulatePublicPayment(publicId: string, reference: string) {
  return apiFetch<{ invoice: InvoiceDTO; reference: string }>(
    `/api/public/invoices/${encodeURIComponent(publicId)}/simulate-payment`,
    {
      method: 'POST',
      body: JSON.stringify({ reference }),
    },
  );
}

export async function askNeonInvoice(
  token: string,
  messages: Array<{ role: 'user' | 'assistant'; text: string }>,
) {
  return apiFetch<NeonInvoiceResponse>(
    '/api/ai/neon-invoice',
    {
      method: 'POST',
      body: JSON.stringify({ messages }),
    },
    token,
  );
}

export async function askNeonInvoiceStream(
  token: string,
  messages: Array<{ role: 'user' | 'assistant'; text: string }>,
  onProgress: (progress: NeonProgressEvent) => void,
): Promise<NeonInvoiceResponse> {
  const res = await fetch('/api/ai/neon-invoice/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ messages }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: NeonInvoiceResponse | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;

      let event: {
        type?: string;
        percentComplete?: number;
        percentLeft?: number;
        label?: string;
        result?: NeonInvoiceResponse;
        error?: string;
      };
      try {
        event = JSON.parse(jsonStr);
      } catch {
        continue;
      }

      if (event.type === 'progress') {
        onProgress({
          percentComplete: Math.max(0, Math.min(99, Number(event.percentComplete) || 0)),
          percentLeft: Math.max(1, Math.min(100, Number(event.percentLeft) || 100)),
          label: event.label || 'Drafting invoice...',
        });
      } else if (event.type === 'error') {
        throw new Error(event.error || 'Neon could not generate an invoice right now.');
      } else if (event.type === 'done' && event.result) {
        onProgress({
          percentComplete: 100,
          percentLeft: 0,
          label: 'Invoice ready',
        });
        finalResult = event.result;
      }
    }
  }

  if (!finalResult) {
    throw new Error('Neon connection ended before completing the invoice.');
  }

  return finalResult;
}
