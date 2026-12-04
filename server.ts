import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import {
  attachPaystackMetadata,
  deleteClientById,
  deleteInvoiceById,
  findOrCreateLocalClient,
  getBusinessProfile,
  getInvoiceByIdForUser,
  getInvoiceByPublicId,
  getNextInvoiceNumber,
  getOrCreateUser,
  listClients,
  listInvoicesForUser,
  markInvoicePaidByReference,
  saveCheckoutReference,
  saveInvoiceWithItems,
  updateClientPaystackCode,
  upsertBusinessProfile,
} from './src/db/queries.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createPaystackPaymentRequest,
  findOrCreatePaystackCustomer,
  hasPaystackPublicKey,
  initializePaystackTransaction,
  isPaystackLiveConfigured,
  PaystackConfigError,
  signPaystackPayload,
  verifyPaystackSignature,
  verifyPaystackTransaction,
} from './src/services/paystack.ts';
import {
  generateNeonInvoiceTurn,
  NeonAiError,
  type NeonTurnInputMessage,
} from './src/services/neon.ts';
import {
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
  type InvoiceDraftInput,
} from './src/types/invoice.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function sanitizeImageUrl(url: string | undefined | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    return trimmed;
  }
  return '';
}

function resolveAppUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function processPaystackWebhookBuffer(rawBody: Buffer, signatureHeader: string | undefined) {
  if (!verifyPaystackSignature(rawBody, signatureHeader)) {
    return { status: 401, body: { error: 'Invalid Paystack signature' } };
  }

  let payload: {
    event?: string;
    data?: {
      request_code?: string;
      reference?: string;
      paid_at?: string;
      status?: string;
      metadata?: string | Record<string, unknown>;
      transaction?: {
        reference?: string;
      };
    };
  };

  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return { status: 400, body: { error: 'Invalid JSON payload' } };
  }

  const event = payload.event;
  if (event !== 'paymentrequest.success' && event !== 'charge.success') {
    return { status: 200, body: { received: true, ignored: event ?? 'unknown' } };
  }

  const data = payload.data ?? {};
  let parsedMeta: Record<string, unknown> = {};
  if (typeof data.metadata === 'string') {
    try {
      parsedMeta = JSON.parse(data.metadata);
    } catch {
      parsedMeta = {};
    }
  } else if (data.metadata && typeof data.metadata === 'object') {
    parsedMeta = data.metadata;
  }

  const requestCode =
    data.request_code ||
    (typeof parsedMeta.request_code === 'string' ? parsedMeta.request_code : null);
  const publicId =
    typeof parsedMeta.public_id === 'string' ? parsedMeta.public_id : null;
  const transactionRef = data.transaction?.reference || data.reference || null;
  const paidAt = data.paid_at ? new Date(data.paid_at) : new Date();

  const updated = await markInvoicePaidByReference({
    requestCode,
    publicId,
    transactionRef,
    paidAt: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
  });

  return {
    status: 200,
    body: {
      received: true,
      matched: Boolean(updated),
      invoicePublicId: updated?.publicId ?? null,
    },
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  // Paystack Webhook Listener MUST receive unparsed raw Buffer for HMAC-SHA512 verification
  app.post(
    '/api/webhooks/paystack',
    express.raw({ type: 'application/json' }),
    async (req: Request, res: Response) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
        const signature = req.headers['x-paystack-signature'] as string | undefined;
        const result = await processPaystackWebhookBuffer(rawBody, signature);
        return res.status(result.status).json(result.body);
      } catch (error) {
        console.error('Webhook processing error:', error);
        return res.status(500).json({ error: 'Webhook processing failed' });
      }
    },
  );

  app.use(express.json({ limit: '5mb' }));

  // Public system capability check (never exposes secret values)
  app.get('/api/config/status', (_req: Request, res: Response) => {
    res.json({
      paystackConfigured: isPaystackLiveConfigured(),
      hasPublicKey: hasPaystackPublicKey(),
    });
  });

  // Authenticated Merchant Account & Profile
  app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || 'merchant@example.com';
      const displayName = (req.user!.name as string | undefined) ?? null;

      const user = await getOrCreateUser(uid, email, displayName);
      const [profile, nextInvoiceNumber] = await Promise.all([
        getBusinessProfile(user.id),
        getNextInvoiceNumber(user.id),
      ]);

      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
        },
        businessProfile: profile,
        nextInvoiceNumber,
      });
    } catch (error) {
      console.error('Error in GET /api/me:', error);
      res.status(500).json({ error: 'Failed to load workspace profile.' });
    }
  });

  app.put('/api/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || 'merchant@example.com',
        (req.user!.name as string | undefined) ?? null,
      );

      const { businessName, businessEmail, businessAddress, logoUrl } = req.body ?? {};
      if (!businessName || typeof businessName !== 'string' || !businessName.trim()) {
        return res.status(400).json({ error: 'Business name is required.' });
      }
      if (!businessEmail || typeof businessEmail !== 'string' || !isValidEmail(businessEmail)) {
        return res.status(400).json({ error: 'Valid business email is required.' });
      }

      const saved = await upsertBusinessProfile(user.id, {
        businessName: businessName.trim(),
        businessEmail: businessEmail.trim(),
        businessAddress: typeof businessAddress === 'string' ? businessAddress.trim() : '',
        logoUrl: sanitizeImageUrl(logoUrl),
      });

      res.json({ businessProfile: saved });
    } catch (error) {
      console.error('Error in PUT /api/profile:', error);
      res.status(500).json({ error: 'Failed to save business profile.' });
    }
  });

  // Clients Directory
  app.get('/api/clients', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || 'merchant@example.com',
      );
      const rows = await listClients(user.id);
      res.json({ clients: rows });
    } catch (error) {
      console.error('Error in GET /api/clients:', error);
      res.status(500).json({ error: 'Failed to load clients.' });
    }
  });

  app.delete('/api/clients/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const clientId = Number.parseInt(String(req.params.id), 10);
      if (!Number.isFinite(clientId)) {
        return res.status(400).json({ error: 'Invalid client ID.' });
      }
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || 'merchant@example.com',
      );
      const deleted = await deleteClientById(clientId, user.id);
      if (!deleted) {
        return res.status(409).json({
          error: 'Cannot delete a client with existing invoices.',
        });
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('Error in DELETE /api/clients/:id:', error);
      res.status(500).json({ error: 'Failed to delete client.' });
    }
  });

  // Invoices CRUD & Paystack Payment Request Generation
  app.get('/api/invoices', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || 'merchant@example.com',
      );
      const [rows, nextInvoiceNumber] = await Promise.all([
        listInvoicesForUser(user.id),
        getNextInvoiceNumber(user.id),
      ]);
      res.json({ invoices: rows, nextInvoiceNumber });
    } catch (error) {
      console.error('Error in GET /api/invoices:', error);
      res.status(500).json({ error: 'Failed to load invoices.' });
    }
  });

  app.post('/api/invoices', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || 'merchant@example.com',
      );
      const body = req.body as Partial<InvoiceDraftInput>;

      if (!body.businessName?.trim() || !body.businessEmail || !isValidEmail(body.businessEmail)) {
        return res.status(400).json({ error: 'Business name and valid business email are required.' });
      }
      if (!body.clientName?.trim() || !body.clientEmail || !isValidEmail(body.clientEmail)) {
        return res.status(400).json({ error: 'Client name and valid client email are required.' });
      }
      if (!body.invoiceNumber?.trim() || !body.issueDate || !body.dueDate) {
        return res.status(400).json({ error: 'Invoice number, issue date, and due date are required.' });
      }
      if (!Array.isArray(body.lineItems) || body.lineItems.length === 0) {
        return res.status(400).json({ error: 'At least one line item is required.' });
      }

      const validItems = body.lineItems.filter(
        (item) => item && typeof item.name === 'string' && item.name.trim().length > 0,
      );
      if (validItems.length === 0) {
        return res.status(400).json({ error: 'Line items must include an item name.' });
      }

      const currency: CurrencyCode =
        body.currency && body.currency in SUPPORTED_CURRENCIES
          ? (body.currency as CurrencyCode)
          : 'NGN';

      const sanitizedInput: InvoiceDraftInput = {
        id: typeof body.id === 'number' ? body.id : undefined,
        invoiceNumber: body.invoiceNumber.trim(),
        status: body.status === 'Pending' ? 'Pending' : 'Draft',
        currency,
        issueDate: body.issueDate,
        dueDate: body.dueDate,
        taxRatePercent: Math.max(0, Math.min(100, Number(body.taxRatePercent) || 0)),
        discountType: body.discountType === 'fixed' ? 'fixed' : 'percent',
        discountValue: Math.max(0, Number(body.discountValue) || 0),
        notes: typeof body.notes === 'string' ? body.notes.trim() : '',
        businessName: body.businessName.trim(),
        businessEmail: body.businessEmail.trim(),
        businessAddress: (body.businessAddress ?? '').trim(),
        businessLogoUrl: sanitizeImageUrl(body.businessLogoUrl),
        clientName: body.clientName.trim(),
        clientEmail: body.clientEmail.trim(),
        clientPhone: (body.clientPhone ?? '').trim(),
        lineItems: validItems.map((item) => ({
          name: item.name.trim(),
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
          unitPrice: Math.max(0, Number(item.unitPrice) || 0),
        })),
      };

      const localClient = await findOrCreateLocalClient(user.id, {
        name: sanitizedInput.clientName,
        email: sanitizedInput.clientEmail,
        phone: sanitizedInput.clientPhone,
      });

      const wantsPaystackFinalize = sanitizedInput.status === 'Pending';

      let savedInvoice = await saveInvoiceWithItems({
        userId: user.id,
        clientId: localClient.id,
        input: {
          ...sanitizedInput,
          status: 'Draft',
        },
      });

      // If finalized/sent (Pending), call Paystack Customer + Payment Request APIs
      if (wantsPaystackFinalize) {
        if (savedInvoice.totalSubunit <= 0) {
          return res.status(400).json({
            error: 'Invoice total must be greater than zero before generating a Paystack link.',
          });
        }

        const customerResult = await findOrCreatePaystackCustomer({
          email: sanitizedInput.clientEmail,
          name: sanitizedInput.clientName,
          phone: sanitizedInput.clientPhone,
        });

        await updateClientPaystackCode(
          localClient.id,
          user.id,
          customerResult.customerCode,
        );

        const paymentRequest = await createPaystackPaymentRequest({
          customerCode: customerResult.customerCode,
          currency: savedInvoice.currency,
          dueDate: savedInvoice.dueDate,
          invoiceNumber: savedInvoice.invoiceNumber,
          publicId: savedInvoice.publicId,
          description:
            savedInvoice.notes ||
            `Invoice ${savedInvoice.invoiceNumber} from ${savedInvoice.businessName}`,
          lineItems: savedInvoice.lineItems.map((li) => ({
            name: li.name,
            quantity: li.quantity,
            lineTotalSubunit: li.lineTotalSubunit,
          })),
          taxSubunit: savedInvoice.taxSubunit,
          discountSubunit: savedInvoice.discountSubunit,
          totalSubunit: savedInvoice.totalSubunit,
          appUrl: resolveAppUrl(req),
        });

        savedInvoice = await attachPaystackMetadata({
          invoiceId: savedInvoice.id,
          userId: user.id,
          paystackRequestId: paymentRequest.requestId,
          paystackRequestCode: paymentRequest.requestCode,
          paystackOfflineReference: paymentRequest.offlineReference,
          paystackPaymentUrl: paymentRequest.paymentUrl,
          isTestMode: paymentRequest.isTestMode,
        });
      }

      const nextInvoiceNumber = await getNextInvoiceNumber(user.id);
      res.status(201).json({ invoice: savedInvoice, nextInvoiceNumber });
    } catch (error) {
      if (error instanceof PaystackConfigError) {
        return res.status(400).json({ error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Failed to create invoice.';
      console.error('Error in POST /api/invoices:', error);
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/invoices/:id/finalize', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const invoiceId = Number.parseInt(String(req.params.id), 10);
      if (!Number.isFinite(invoiceId)) {
        return res.status(400).json({ error: 'Invalid invoice ID.' });
      }
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || 'merchant@example.com',
      );
      const invoice = await getInvoiceByIdForUser(invoiceId, user.id);
      if (!invoice) {
        return res.status(404).json({ error: 'Invoice not found.' });
      }
      if (invoice.status === 'Paid') {
        return res.json({ invoice });
      }
      if (invoice.totalSubunit <= 0) {
        return res.status(400).json({ error: 'Invoice total must be greater than zero.' });
      }

      const customerResult = await findOrCreatePaystackCustomer({
        email: invoice.clientEmail,
        name: invoice.clientName,
        phone: invoice.clientPhone,
      });

      await updateClientPaystackCode(invoice.clientId, user.id, customerResult.customerCode);

      const paymentRequest = await createPaystackPaymentRequest({
        customerCode: customerResult.customerCode,
        currency: invoice.currency,
        dueDate: invoice.dueDate,
        invoiceNumber: invoice.invoiceNumber,
        publicId: invoice.publicId,
        description:
          invoice.notes || `Invoice ${invoice.invoiceNumber} from ${invoice.businessName}`,
        lineItems: invoice.lineItems.map((li) => ({
          name: li.name,
          quantity: li.quantity,
          lineTotalSubunit: li.lineTotalSubunit,
        })),
        taxSubunit: invoice.taxSubunit,
        discountSubunit: invoice.discountSubunit,
        totalSubunit: invoice.totalSubunit,
        appUrl: resolveAppUrl(req),
      });

      const updated = await attachPaystackMetadata({
        invoiceId: invoice.id,
        userId: user.id,
        paystackRequestId: paymentRequest.requestId,
        paystackRequestCode: paymentRequest.requestCode,
        paystackOfflineReference: paymentRequest.offlineReference,
        paystackPaymentUrl: paymentRequest.paymentUrl,
        isTestMode: paymentRequest.isTestMode,
      });

      res.json({ invoice: updated });
    } catch (error) {
      if (error instanceof PaystackConfigError) {
        return res.status(400).json({ error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Failed to finalize invoice.';
      console.error('Error in POST /api/invoices/:id/finalize:', error);
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/invoices/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const invoiceId = Number.parseInt(String(req.params.id), 10);
      if (!Number.isFinite(invoiceId)) {
        return res.status(400).json({ error: 'Invalid invoice ID.' });
      }
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || 'merchant@example.com',
      );
      const deleted = await deleteInvoiceById(invoiceId, user.id);
      if (!deleted) {
        return res.status(404).json({ error: 'Invoice not found.' });
      }
      const nextInvoiceNumber = await getNextInvoiceNumber(user.id);
      res.json({ deleted: true, nextInvoiceNumber });
    } catch (error) {
      console.error('Error in DELETE /api/invoices/:id:', error);
      res.status(500).json({ error: 'Failed to delete invoice.' });
    }
  });

  // Neon AI Conversational Invoice Generator (JSON + SSE Streaming)
  function parseNeonMessages(rawMessages: unknown): NeonTurnInputMessage[] | null {
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) return null;
    const messages: NeonTurnInputMessage[] = rawMessages
      .slice(-24)
      .filter(
        (m: unknown): m is { role: unknown; text: unknown } =>
          Boolean(m && typeof m === 'object'),
      )
      .map((m) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        text: typeof m.text === 'string' ? m.text.trim().slice(0, 4000) : '',
      }))
      .filter((m) => m.text.length > 0);
    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      return null;
    }
    return messages;
  }

  app.post('/api/ai/neon-invoice', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const messages = parseNeonMessages(req.body?.messages);
      if (!messages) {
        return res.status(400).json({ error: 'A valid user message is required.' });
      }

      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || 'merchant@example.com',
        (req.user!.name as string | undefined) ?? null,
      );

      const [profile, nextInvoiceNumber] = await Promise.all([
        getBusinessProfile(user.id),
        getNextInvoiceNumber(user.id),
      ]);

      const result = await generateNeonInvoiceTurn({
        messages,
        profile,
        fallbackUserEmail: user.email,
        nextInvoiceNumber,
      });

      res.json(result);
    } catch (error) {
      if (error instanceof NeonAiError) {
        return res.status(error.status).json({ error: error.message });
      }
      console.error('Error in POST /api/ai/neon-invoice:', error);
      res
        .status(500)
        .json({ error: 'Neon could not process your invoice right now. Please try again.' });
    }
  });

  app.post(
    '/api/ai/neon-invoice/stream',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const messages = parseNeonMessages(req.body?.messages);
      if (!messages) {
        return res.status(400).json({ error: 'A valid user message is required.' });
      }

      let closed = false;
      req.on('close', () => {
        closed = true;
      });

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const sendEvent = (payload: Record<string, unknown>) => {
        if (closed || res.writableEnded) return;
        try {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        } catch {
          closed = true;
        }
      };

      try {
        sendEvent({
          type: 'progress',
          percentComplete: 15,
          percentLeft: 85,
          label: 'Loading business profile...',
        });

        const user = await getOrCreateUser(
          req.user!.uid,
          req.user!.email || 'merchant@example.com',
          (req.user!.name as string | undefined) ?? null,
        );

        const [profile, nextInvoiceNumber] = await Promise.all([
          getBusinessProfile(user.id),
          getNextInvoiceNumber(user.id),
        ]);

        const result = await generateNeonInvoiceTurn({
          messages,
          profile,
          fallbackUserEmail: user.email,
          nextInvoiceNumber,
          onProgress: (progress) => {
            sendEvent({ type: 'progress', ...progress });
          },
        });

        sendEvent({
          type: 'done',
          percentComplete: 100,
          percentLeft: 0,
          result,
        });
        if (!res.writableEnded) res.end();
      } catch (error) {
        const msg =
          error instanceof NeonAiError
            ? error.message
            : 'Neon could not process your invoice right now. Please try again.';
        console.error('Error in POST /api/ai/neon-invoice/stream:', error);
        sendEvent({ type: 'error', error: msg });
        if (!res.writableEnded) res.end();
      }
    },
  );

  // Public Client Invoice Endpoints (No auth required for clients viewing/paying /invoice/:id)
  app.get('/api/public/invoices/:publicId', async (req: Request, res: Response) => {
    try {
      const publicId = String(req.params.publicId);
      const invoice = await getInvoiceByPublicId(publicId);
      if (!invoice) {
        return res.status(404).json({ error: 'Invoice not found.' });
      }
      res.json({
        invoice,
        paystackLiveConfigured: isPaystackLiveConfigured(),
      });
    } catch (error) {
      console.error('Error in GET /api/public/invoices/:publicId:', error);
      res.status(500).json({ error: 'Failed to load invoice.' });
    }
  });

  app.post('/api/public/invoices/:publicId/checkout', async (req: Request, res: Response) => {
    try {
      const publicId = String(req.params.publicId);
      const invoice = await getInvoiceByPublicId(publicId);
      if (!invoice) {
        return res.status(404).json({ error: 'Invoice not found.' });
      }
      if (invoice.status === 'Paid') {
        return res.status(400).json({ error: 'This invoice has already been paid.' });
      }
      if (invoice.status === 'Draft') {
        return res.status(400).json({ error: 'Draft invoices cannot be paid online yet.' });
      }

      if (
        !isPaystackLiveConfigured() ||
        invoice.isTestMode ||
        !invoice.paystackRequestCode
      ) {
        const testReference = `LP-TEST-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
        return res.json({
          mode: 'test',
          reference: testReference,
        });
      }

      const callbackUrl = `${resolveAppUrl(req)}/invoice/${invoice.publicId}`;
      const init = await initializePaystackTransaction({
        email: invoice.clientEmail,
        amountSubunit: invoice.totalSubunit,
        currency: invoice.currency,
        publicId: invoice.publicId,
        invoiceNumber: invoice.invoiceNumber,
        requestCode: invoice.paystackRequestCode,
        callbackUrl,
      });

      await saveCheckoutReference(invoice.publicId, init.reference);

      return res.json({
        mode: 'live',
        authorizationUrl: init.authorizationUrl,
        reference: init.reference,
      });
    } catch (error) {
      if (error instanceof PaystackConfigError) {
        return res.status(400).json({ error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Unable to start Paystack checkout.';
      console.error('Error in POST /api/public/invoices/:publicId/checkout:', error);
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/public/invoices/:publicId/verify', async (req: Request, res: Response) => {
    try {
      const publicId = String(req.params.publicId);
      const { reference } = req.body ?? {};
      if (!reference || typeof reference !== 'string') {
        return res.status(400).json({ error: 'Transaction reference is required.' });
      }

      const invoice = await getInvoiceByPublicId(publicId);
      if (!invoice) {
        return res.status(404).json({ error: 'Invoice not found.' });
      }
      if (invoice.status === 'Paid') {
        return res.json({ invoice });
      }
      if (!isPaystackLiveConfigured()) {
        return res.status(400).json({ error: 'Live Paystack verification is not configured.' });
      }

      const verification = await verifyPaystackTransaction(reference);
      if (
        !verification.paid ||
        verification.amountSubunit < invoice.totalSubunit ||
        verification.currency !== invoice.currency
      ) {
        return res.status(400).json({ error: 'Payment verification did not match invoice total.' });
      }

      const updated = await markInvoicePaidByReference({
        publicId: invoice.publicId,
        requestCode: invoice.paystackRequestCode,
        transactionRef: verification.reference,
        paidAt: verification.paidAt ? new Date(verification.paidAt) : new Date(),
      });

      res.json({ invoice: updated });
    } catch (error) {
      if (error instanceof PaystackConfigError) {
        return res.status(400).json({ error: error.message });
      }
      const msg = error instanceof Error ? error.message : 'Verification failed.';
      console.error('Error in POST /api/public/invoices/:publicId/verify:', error);
      res.status(500).json({ error: msg });
    }
  });

  // Built-in Test Mode Checkout Simulator -> executes the exact HMAC-SHA512 webhook verification path
  app.post('/api/public/invoices/:publicId/simulate-payment', async (req: Request, res: Response) => {
    try {
      const publicId = String(req.params.publicId);
      const invoice = await getInvoiceByPublicId(publicId);
      if (!invoice) {
        return res.status(404).json({ error: 'Invoice not found.' });
      }

      if (isPaystackLiveConfigured() && !invoice.isTestMode && invoice.paystackRequestCode) {
        return res.status(403).json({
          error: 'Simulated payment is disabled for live Paystack invoices.',
        });
      }
      if (invoice.status === 'Paid') {
        return res.json({ invoice });
      }
      if (invoice.status === 'Draft') {
        return res.status(400).json({ error: 'Finalize invoice before simulating payment.' });
      }

      const reference =
        typeof req.body?.reference === 'string' && req.body.reference.trim()
          ? req.body.reference.trim()
          : `T${Date.now()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const webhookEvent = {
        event: 'paymentrequest.success',
        data: {
          id: invoice.paystackRequestId,
          domain: 'test',
          amount: invoice.totalSubunit,
          currency: invoice.currency,
          request_code: invoice.paystackRequestCode,
          status: 'success',
          paid: true,
          paid_at: new Date().toISOString(),
          offline_reference: invoice.paystackOfflineReference,
          metadata: {
            public_id: invoice.publicId,
            invoice_number: invoice.invoiceNumber,
          },
          transaction: {
            reference,
            status: 'success',
            amount: invoice.totalSubunit,
          },
        },
      };

      const rawBuffer = Buffer.from(JSON.stringify(webhookEvent), 'utf8');
      const signature = signPaystackPayload(rawBuffer);
      const result = await processPaystackWebhookBuffer(rawBuffer, signature);

      if (result.status !== 200) {
        return res.status(result.status).json(result.body);
      }

      const updatedInvoice = await getInvoiceByPublicId(publicId);
      res.json({ invoice: updatedInvoice, reference });
    } catch (error) {
      console.error('Error in simulate-payment:', error);
      res.status(500).json({ error: 'Failed to simulate Paystack webhook.' });
    }
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(templatePath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LedgerPay server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
