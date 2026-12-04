import crypto from 'node:crypto';
import type { CurrencyCode } from '../types/invoice.ts';

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

// Ephemeral in-memory signing secret used strictly for Built-in Test Mode webhook verification
const TEST_WEBHOOK_SECRET = crypto.randomBytes(32).toString('hex');

export class PaystackConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaystackConfigError';
  }
}

export function getPaystackSecretKey(): string | null {
  let key = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!key) return null;

  // Strip surrounding quotes if pasted from .env or JSON
  key = key.replace(/^["'`]+|["'`]+$/g, '').trim();

  // Strip accidental "PAYSTACK_SECRET_KEY=" prefix
  if (/^PAYSTACK_SECRET_KEY\s*=/i.test(key)) {
    key = key
      .replace(/^PAYSTACK_SECRET_KEY\s*=/i, '')
      .trim()
      .replace(/^["'`]+|["'`]+$/g, '');
  }

  // Strip accidental "Authorization:" or "Bearer " prefix
  key = key.replace(/^authorization\s*:\s*/i, '').trim();
  key = key.replace(/^bearer\s+/i, '').trim();

  // Remove any stray whitespace or newlines inside the secret
  key = key.replace(/\s+/g, '');

  if (
    !key ||
    key === 'MY_PAYSTACK_SECRET_KEY' ||
    key === 'YOUR_PAYSTACK_SECRET_KEY'
  ) {
    return null;
  }

  if (/^pk_(test|live)_/i.test(key)) {
    throw new PaystackConfigError(
      'PAYSTACK_SECRET_KEY is set to a Paystack public key (pk_*). Please update it to your secret key (sk_test_* or sk_live_*) in Settings → Secrets.',
    );
  }

  // Real Paystack secret keys follow sk_test_<24+ alphanumeric> or sk_live_<24+ alphanumeric>.
  // Short/placeholder values fall back cleanly to Built-in Test Mode.
  if (!/^sk_(test|live)_[a-zA-Z0-9]{24,}$/.test(key)) {
    return null;
  }

  return key;
}

export function isPaystackLiveConfigured(): boolean {
  try {
    return Boolean(getPaystackSecretKey());
  } catch {
    return false;
  }
}

export function hasPaystackPublicKey(): boolean {
  const pub = process.env.PAYSTACK_PUBLIC_KEY?.trim().replace(/^["'`]+|["'`]+$/g, '');
  return Boolean(pub && pub !== 'MY_PAYSTACK_PUBLIC_KEY');
}

export function getActiveWebhookSigningSecret(): string {
  try {
    return getPaystackSecretKey() ?? TEST_WEBHOOK_SECRET;
  } catch {
    return TEST_WEBHOOK_SECRET;
  }
}

export function signPaystackPayload(rawBody: string | Buffer): string {
  const secret = getActiveWebhookSigningSecret();
  return crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
}

export function verifyPaystackSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
): boolean {
  if (!signatureHeader || typeof signatureHeader !== 'string') return false;
  const expected = signPaystackPayload(rawBody);
  try {
    const expectedBuf = Buffer.from(expected, 'hex');
    const actualBuf = Buffer.from(signatureHeader.trim(), 'hex');
    if (expectedBuf.length === 0 || expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
}

function splitCustomerName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { firstName: 'Valued', lastName: 'Client' };
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: 'Client' };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  };
}

export async function findOrCreatePaystackCustomer(params: {
  email: string;
  name: string;
  phone?: string;
}): Promise<{ customerCode: string; isTestMode: boolean }> {
  const secretKey = getPaystackSecretKey();

  if (!secretKey) {
    const hash = crypto
      .createHash('sha256')
      .update(params.email.toLowerCase())
      .digest('hex')
      .slice(0, 10);
    return {
      customerCode: `CUS_test_${hash}`,
      isTestMode: true,
    };
  }

  const { firstName, lastName } = splitCustomerName(params.name);

  // 1. Lookup existing customer by email
  const lookupRes = await fetch(
    `${PAYSTACK_BASE_URL}/customer/${encodeURIComponent(params.email)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
    },
  );

  if (lookupRes.ok) {
    const lookupJson = (await lookupRes.json()) as {
      status: boolean;
      data?: { customer_code?: string };
    };
    if (lookupJson.status && lookupJson.data?.customer_code) {
      return {
        customerCode: lookupJson.data.customer_code,
        isTestMode: false,
      };
    }
  }

  // 2. Create customer via POST /customer
  const createRes = await fetch(`${PAYSTACK_BASE_URL}/customer`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email,
      first_name: firstName,
      last_name: lastName,
      phone: params.phone || undefined,
    }),
  });

  const createJson = (await createRes.json()) as {
    status: boolean;
    message?: string;
    data?: { customer_code?: string };
  };

  if (!createRes.ok || !createJson.status || !createJson.data?.customer_code) {
    const rawMsg = createJson.message || 'Paystack customer creation failed.';
    if (
      /format is authorization bearer|invalid key/i.test(rawMsg) ||
      createRes.status === 401
    ) {
      throw new PaystackConfigError(
        'Paystack rejected PAYSTACK_SECRET_KEY. Verify your active sk_test_... or sk_live_... secret key in Settings → Secrets.',
      );
    }
    throw new Error(rawMsg);
  }

  return {
    customerCode: createJson.data.customer_code,
    isTestMode: false,
  };
}

export async function createPaystackPaymentRequest(params: {
  customerCode: string;
  currency: CurrencyCode;
  dueDate: string;
  invoiceNumber: string;
  publicId: string;
  description: string;
  lineItems: Array<{ name: string; quantity: number; lineTotalSubunit: number }>;
  taxSubunit: number;
  discountSubunit: number;
  totalSubunit: number;
  appUrl: string;
}): Promise<{
  requestId: string;
  requestCode: string;
  offlineReference: string;
  paymentUrl: string;
  isTestMode: boolean;
}> {
  const secretKey = getPaystackSecretKey();
  const baseUrl = params.appUrl.replace(/\/+$/, '');
  const publicPortalUrl = `${baseUrl}/invoice/${params.publicId}`;

  if (!secretKey) {
    const randomCode = crypto.randomBytes(6).toString('hex');
    const offlineRef = String(Math.floor(1000000000000 + Math.random() * 8999999999999));
    return {
      requestId: String(Math.floor(10000000 + Math.random() * 89999999)),
      requestCode: `PRQ_test_${randomCode}`,
      offlineReference: offlineRef,
      paymentUrl: publicPortalUrl,
      isTestMode: true,
    };
  }

  // Paystack Payment Request API converts amounts in smallest currency unit (e.g., Kobo = NGN * 100).
  // When no discount is present, pass itemized line_items + tax directly; when a discount is applied,
  // pass the exact post-discount totalSubunit via `amount` so Paystack charges the exact net total.
  const payload: Record<string, unknown> = {
    customer: params.customerCode,
    currency: params.currency,
    due_date: params.dueDate,
    description: params.description || `Invoice ${params.invoiceNumber}`,
    send_notification: false,
    has_invoice: true,
    metadata: JSON.stringify({
      invoice_number: params.invoiceNumber,
      public_id: params.publicId,
    }),
  };

  if (params.discountSubunit > 0) {
    payload.amount = params.totalSubunit;
  } else {
    payload.line_items = params.lineItems.map((item) => ({
      name: item.name,
      amount: item.lineTotalSubunit,
      quantity: item.quantity,
    }));
    if (params.taxSubunit > 0) {
      payload.tax = [{ name: 'Tax', amount: params.taxSubunit }];
    }
  }

  const res = await fetch(`${PAYSTACK_BASE_URL}/paymentrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = (await res.json()) as {
    status: boolean;
    message?: string;
    data?: {
      id?: number | string;
      request_code?: string;
      offline_reference?: string;
    };
  };

  if (!res.ok || !json.status || !json.data?.request_code) {
    const rawMsg = json.message || 'Paystack payment request creation failed.';
    if (
      /format is authorization bearer|invalid key/i.test(rawMsg) ||
      res.status === 401
    ) {
      throw new PaystackConfigError(
        'Paystack rejected PAYSTACK_SECRET_KEY. Verify your active sk_test_... or sk_live_... secret key in Settings → Secrets.',
      );
    }
    throw new Error(rawMsg);
  }

  const requestCode = json.data.request_code;
  return {
    requestId: String(json.data.id ?? ''),
    requestCode,
    offlineReference: json.data.offline_reference ?? '',
    paymentUrl: `https://paystack.com/pay/${requestCode}`,
    isTestMode: false,
  };
}

export async function initializePaystackTransaction(params: {
  email: string;
  amountSubunit: number;
  currency: CurrencyCode;
  publicId: string;
  invoiceNumber: string;
  requestCode: string | null;
  callbackUrl: string;
}): Promise<{ authorizationUrl: string; reference: string }> {
  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    throw new Error('Live Paystack secret key is not configured.');
  }

  const reference = `LP-${params.invoiceNumber}-${crypto.randomBytes(4).toString('hex')}`;
  const res = await fetch(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email,
      amount: params.amountSubunit,
      currency: params.currency,
      reference,
      callback_url: params.callbackUrl,
      metadata: {
        public_id: params.publicId,
        invoice_number: params.invoiceNumber,
        request_code: params.requestCode,
      },
    }),
  });

  const json = (await res.json()) as {
    status: boolean;
    message?: string;
    data?: { authorization_url?: string; reference?: string };
  };

  if (!res.ok || !json.status || !json.data?.authorization_url) {
    const rawMsg = json.message || 'Failed to initialize Paystack transaction.';
    if (
      /format is authorization bearer|invalid key/i.test(rawMsg) ||
      res.status === 401
    ) {
      throw new PaystackConfigError(
        'Paystack rejected PAYSTACK_SECRET_KEY. Verify your active sk_test_... or sk_live_... secret key in Settings → Secrets.',
      );
    }
    throw new Error(rawMsg);
  }

  return {
    authorizationUrl: json.data.authorization_url,
    reference: json.data.reference || reference,
  };
}

export async function verifyPaystackTransaction(reference: string): Promise<{
  paid: boolean;
  amountSubunit: number;
  currency: string;
  reference: string;
  paidAt: string | null;
  metadata?: Record<string, unknown>;
}> {
  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    throw new Error('Live Paystack secret key is not configured.');
  }

  const res = await fetch(
    `${PAYSTACK_BASE_URL}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
    },
  );

  const json = (await res.json()) as {
    status: boolean;
    message?: string;
    data?: {
      status?: string;
      amount?: number;
      currency?: string;
      reference?: string;
      paid_at?: string | null;
      metadata?: Record<string, unknown>;
    };
  };

  if (!res.ok || !json.status || !json.data) {
    const rawMsg = json.message || 'Failed to verify Paystack transaction.';
    if (
      /format is authorization bearer|invalid key/i.test(rawMsg) ||
      res.status === 401
    ) {
      throw new PaystackConfigError(
        'Paystack rejected PAYSTACK_SECRET_KEY. Verify your active sk_test_... or sk_live_... secret key in Settings → Secrets.',
      );
    }
    throw new Error(rawMsg);
  }

  return {
    paid: json.data.status === 'success',
    amountSubunit: Number(json.data.amount ?? 0),
    currency: json.data.currency ?? '',
    reference: json.data.reference ?? reference,
    paidAt: json.data.paid_at ?? null,
    metadata: json.data.metadata,
  };
}
