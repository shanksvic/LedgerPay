import type {
  BusinessProfileDTO,
  ClientDTO,
  InvoiceDraftInput,
  InvoiceDTO,
  NeonInvoiceResponse,
  NeonProgressEvent,
} from '../types/invoice.ts';

function formatFriendlyApiError(raw: unknown, status?: number): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  const lower = text.toLowerCase();

  if (
    status === 401 ||
    lower.includes('unauthorized') ||
    lower.includes('missing token') ||
    lower.includes('invalid token')
  ) {
    return 'Your session has expired. Please sign out and sign back in to continue.';
  }
  if (lower.includes('api_key') || lower.includes('api key') || lower.includes('permission_denied')) {
    return 'Neon could not authenticate with the Gemini API. Please check your Gemini API key in Settings > Secrets.';
  }
  if (status === 429 || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'Too many requests right now. Please wait a moment and try again.';
  }
  if (
    !text ||
    text.startsWith('{') ||
    text.startsWith('<') ||
    lower.includes('syntaxerror') ||
    lower.includes('typeerror') ||
    lower.includes('got status:') ||
    lower.includes('unexpected token') ||
    lower.includes('<!doctype')
  ) {
    if (status && status >= 500) {
      return 'The server encountered a temporary error. Please try again in a moment.';
    }
    return 'Unable to complete this request right now. Please try again.';
  }

  return text;
}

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

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new Error('Could not reach the server. Please check your connection and try again.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(formatFriendlyApiError(data.error, res.status));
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
  let res: Response;
  try {
    res = await fetch('/api/ai/neon-invoice/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ messages }),
    });
  } catch {
    throw new Error('Could not connect to Neon. Please check your connection and try again.');
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(formatFriendlyApiError(data.error, res.status));
  }

  if (contentType.includes('application/json')) {
    const data = (await res.json()) as NeonInvoiceResponse;
    onProgress({ percentComplete: 100, percentLeft: 0, label: 'Invoice ready' });
    return data;
  }

  if (!contentType.includes('text/event-stream') || !res.body) {
    throw new Error('Neon could not start a live response stream. Please try again.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: NeonInvoiceResponse | null = null;

  const handleSseLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) return;
    const jsonStr = line.slice(5).trim();
    if (!jsonStr) return;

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
      return;
    }

    if (event.type === 'progress') {
      onProgress({
        percentComplete: Math.max(0, Math.min(99, Number(event.percentComplete) || 0)),
        percentLeft: Math.max(1, Math.min(100, Number(event.percentLeft) || 100)),
        label: event.label || 'Drafting invoice...',
      });
    } else if (event.type === 'error') {
      throw new Error(formatFriendlyApiError(event.error));
    } else if (event.type === 'done' && event.result) {
      onProgress({
        percentComplete: 100,
        percentLeft: 0,
        label: 'Invoice ready',
      });
      finalResult = event.result;
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      handleSseLine(rawLine);
    }
  }

  if (buffer.trim()) {
    for (const trailing of buffer.split('\n')) {
      handleSseLine(trailing);
    }
  }

  if (!finalResult) {
    throw new Error('Neon stopped responding before finishing the invoice. Please try again.');
  }

  return finalResult;
}
