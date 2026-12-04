import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  businessProfiles,
  clients,
  invoices,
  lineItems,
  users,
} from './schema.ts';
import {
  calculateInvoiceTotals,
  type BusinessProfileDTO,
  type ClientDTO,
  type CurrencyCode,
  type DiscountType,
  type InvoiceDraftInput,
  type InvoiceDTO,
  type InvoiceStatus,
} from '../types/invoice.ts';

function computeEffectiveStatus(status: string, dueDate: string): InvoiceStatus {
  if (status === 'Paid') return 'Paid';
  if (status === 'Draft') return 'Draft';
  const today = new Date().toISOString().slice(0, 10);
  if (status === 'Pending' && dueDate && dueDate < today) {
    return 'Overdue';
  }
  return (status as InvoiceStatus) || 'Pending';
}

function mapInvoiceRecord(
  inv: typeof invoices.$inferSelect,
  items: Array<typeof lineItems.$inferSelect>,
): InvoiceDTO {
  const sortedItems = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    id: inv.id,
    publicId: inv.publicId,
    invoiceNumber: inv.invoiceNumber,
    status: computeEffectiveStatus(inv.status, inv.dueDate),
    currency: (inv.currency as CurrencyCode) || 'NGN',
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    taxRatePercent: inv.taxRateBps / 100,
    discountType: (inv.discountType as DiscountType) || 'percent',
    discountValue:
      inv.discountType === 'fixed' ? inv.discountValue / 100 : inv.discountValue / 100,
    subtotalSubunit: inv.subtotalSubunit,
    discountSubunit: inv.discountSubunit,
    taxSubunit: inv.taxSubunit,
    totalSubunit: inv.totalSubunit,
    notes: inv.notes ?? '',
    businessName: inv.businessName,
    businessEmail: inv.businessEmail,
    businessAddress: inv.businessAddress,
    businessLogoUrl: inv.businessLogoUrl ?? '',
    clientId: inv.clientId,
    clientName: inv.clientName,
    clientEmail: inv.clientEmail,
    clientPhone: inv.clientPhone ?? '',
    paystackRequestId: inv.paystackRequestId ?? null,
    paystackRequestCode: inv.paystackRequestCode ?? null,
    paystackOfflineReference: inv.paystackOfflineReference ?? null,
    paystackPaymentUrl: inv.paystackPaymentUrl ?? null,
    paystackTransactionRef: inv.paystackTransactionRef ?? null,
    isTestMode: inv.isTestMode,
    paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
    createdAt: inv.createdAt.toISOString(),
    updatedAt: inv.updatedAt.toISOString(),
    lineItems: sortedItems.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPriceSubunit / 100,
      unitPriceSubunit: item.unitPriceSubunit,
      lineTotalSubunit: item.lineTotalSubunit,
    })),
  };
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to load user account.', { cause: error });
  }
}

export async function getBusinessProfile(userId: number): Promise<BusinessProfileDTO | null> {
  try {
    const rows = await db
      .select()
      .from(businessProfiles)
      .where(eq(businessProfiles.userId, userId));

    if (!rows.length) return null;
    const p = rows[0];
    return {
      businessName: p.businessName,
      businessEmail: p.businessEmail,
      businessAddress: p.businessAddress,
      logoUrl: p.logoUrl ?? '',
    };
  } catch (error) {
    console.error('Database query failed in getBusinessProfile:', error);
    throw new Error('Failed to load business profile.', { cause: error });
  }
}

export async function upsertBusinessProfile(
  userId: number,
  profile: BusinessProfileDTO,
): Promise<BusinessProfileDTO> {
  try {
    const result = await db
      .insert(businessProfiles)
      .values({
        userId,
        businessName: profile.businessName,
        businessEmail: profile.businessEmail,
        businessAddress: profile.businessAddress,
        logoUrl: profile.logoUrl || null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: businessProfiles.userId,
        set: {
          businessName: profile.businessName,
          businessEmail: profile.businessEmail,
          businessAddress: profile.businessAddress,
          logoUrl: profile.logoUrl || null,
          updatedAt: new Date(),
        },
      })
      .returning();

    const p = result[0];
    return {
      businessName: p.businessName,
      businessEmail: p.businessEmail,
      businessAddress: p.businessAddress,
      logoUrl: p.logoUrl ?? '',
    };
  } catch (error) {
    console.error('Database query failed in upsertBusinessProfile:', error);
    throw new Error('Failed to save business profile.', { cause: error });
  }
}

export async function getNextInvoiceNumber(userId: number): Promise<string> {
  try {
    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;
    const userInvoices = await db
      .select({ invoiceNumber: invoices.invoiceNumber })
      .from(invoices)
      .where(eq(invoices.userId, userId));

    let maxSeq = 0;
    for (const row of userInvoices) {
      if (row.invoiceNumber.startsWith(prefix)) {
        const suffix = Number.parseInt(row.invoiceNumber.slice(prefix.length), 10);
        if (Number.isFinite(suffix) && suffix > maxSeq) {
          maxSeq = suffix;
        }
      }
    }
    const nextSeq = String(maxSeq + 1).padStart(3, '0');
    return `${prefix}${nextSeq}`;
  } catch (error) {
    console.error('Database query failed in getNextInvoiceNumber:', error);
    throw new Error('Failed to generate next invoice number.', { cause: error });
  }
}

export async function listClients(userId: number): Promise<ClientDTO[]> {
  try {
    const rows = await db
      .select()
      .from(clients)
      .where(eq(clients.userId, userId))
      .orderBy(desc(clients.createdAt));

    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      phone: c.phone ?? '',
      paystackCustomerCode: c.paystackCustomerCode ?? null,
      createdAt: c.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database query failed in listClients:', error);
    throw new Error('Failed to load clients.', { cause: error });
  }
}

export async function findOrCreateLocalClient(
  userId: number,
  input: { name: string; email: string; phone?: string },
) {
  try {
    const existing = await db
      .select()
      .from(clients)
      .where(and(eq(clients.userId, userId), eq(clients.email, input.email)));

    if (existing.length > 0) {
      const updated = await db
        .update(clients)
        .set({
          name: input.name,
          phone: input.phone || existing[0].phone,
        })
        .where(and(eq(clients.id, existing[0].id), eq(clients.userId, userId)))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(clients)
      .values({
        userId,
        name: input.name,
        email: input.email,
        phone: input.phone || null,
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database query failed in findOrCreateLocalClient:', error);
    throw new Error('Failed to save client record.', { cause: error });
  }
}

export async function updateClientPaystackCode(
  clientId: number,
  userId: number,
  customerCode: string,
) {
  try {
    await db
      .update(clients)
      .set({ paystackCustomerCode: customerCode })
      .where(and(eq(clients.id, clientId), eq(clients.userId, userId)));
  } catch (error) {
    console.error('Database query failed in updateClientPaystackCode:', error);
    throw new Error('Failed to update Paystack customer reference.', { cause: error });
  }
}

export async function deleteClientById(clientId: number, userId: number): Promise<boolean> {
  try {
    const linked = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(and(eq(invoices.clientId, clientId), eq(invoices.userId, userId)));

    if (linked.length > 0) {
      return false;
    }

    await db
      .delete(clients)
      .where(and(eq(clients.id, clientId), eq(clients.userId, userId)));
    return true;
  } catch (error) {
    console.error('Database query failed in deleteClientById:', error);
    throw new Error('Failed to delete client.', { cause: error });
  }
}

export async function listInvoicesForUser(userId: number): Promise<InvoiceDTO[]> {
  try {
    const rows = await db.query.invoices.findMany({
      where: eq(invoices.userId, userId),
      orderBy: [desc(invoices.createdAt)],
      with: {
        lineItems: true,
      },
    });

    return rows.map((row) => mapInvoiceRecord(row, row.lineItems));
  } catch (error) {
    console.error('Database query failed in listInvoicesForUser:', error);
    throw new Error('Failed to load invoices.', { cause: error });
  }
}

export async function getInvoiceByIdForUser(
  invoiceId: number,
  userId: number,
): Promise<InvoiceDTO | null> {
  try {
    const row = await db.query.invoices.findFirst({
      where: and(eq(invoices.id, invoiceId), eq(invoices.userId, userId)),
      with: { lineItems: true },
    });

    if (!row) return null;
    return mapInvoiceRecord(row, row.lineItems);
  } catch (error) {
    console.error('Database query failed in getInvoiceByIdForUser:', error);
    throw new Error('Failed to load invoice.', { cause: error });
  }
}

export async function getInvoiceByPublicId(publicId: string): Promise<InvoiceDTO | null> {
  try {
    const row = await db.query.invoices.findFirst({
      where: eq(invoices.publicId, publicId),
      with: { lineItems: true },
    });

    if (!row) return null;
    return mapInvoiceRecord(row, row.lineItems);
  } catch (error) {
    console.error('Database query failed in getInvoiceByPublicId:', error);
    throw new Error('Failed to load public invoice.', { cause: error });
  }
}

export async function saveInvoiceWithItems(params: {
  userId: number;
  clientId: number;
  input: InvoiceDraftInput;
}): Promise<InvoiceDTO> {
  const { userId, clientId, input } = params;
  const totals = calculateInvoiceTotals({
    lineItems: input.lineItems,
    taxRatePercent: input.taxRatePercent,
    discountType: input.discountType,
    discountValue: input.discountValue,
  });

  const taxRateBps = Math.round(Math.max(0, input.taxRatePercent) * 100);
  const discountValueStored = Math.round(Math.max(0, input.discountValue) * 100);

  try {
    // Also persist business profile automatically when creating an invoice
    await upsertBusinessProfile(userId, {
      businessName: input.businessName,
      businessEmail: input.businessEmail,
      businessAddress: input.businessAddress,
      logoUrl: input.businessLogoUrl,
    });

    const savedId = await db.transaction(async (tx) => {
      if (input.id) {
        const existing = await tx
          .select()
          .from(invoices)
          .where(and(eq(invoices.id, input.id), eq(invoices.userId, userId)));

        if (existing.length > 0 && existing[0].status !== 'Paid') {
          await tx
            .update(invoices)
            .set({
              clientId,
              invoiceNumber: input.invoiceNumber,
              status: input.status,
              currency: input.currency,
              issueDate: input.issueDate,
              dueDate: input.dueDate,
              taxRateBps,
              discountType: input.discountType,
              discountValue: discountValueStored,
              subtotalSubunit: totals.subtotalSubunit,
              discountSubunit: totals.discountSubunit,
              taxSubunit: totals.taxSubunit,
              totalSubunit: totals.totalSubunit,
              notes: input.notes || null,
              businessName: input.businessName,
              businessEmail: input.businessEmail,
              businessAddress: input.businessAddress,
              businessLogoUrl: input.businessLogoUrl || null,
              clientName: input.clientName,
              clientEmail: input.clientEmail,
              clientPhone: input.clientPhone || null,
              updatedAt: new Date(),
            })
            .where(and(eq(invoices.id, input.id), eq(invoices.userId, userId)));

          await tx.delete(lineItems).where(eq(lineItems.invoiceId, input.id));
          if (input.lineItems.length > 0) {
            await tx.insert(lineItems).values(
              input.lineItems.map((item, idx) => ({
                invoiceId: input.id!,
                name: item.name,
                quantity: totals.computedItems[idx].quantity,
                unitPriceSubunit: totals.computedItems[idx].unitPriceSubunit,
                lineTotalSubunit: totals.computedItems[idx].lineTotalSubunit,
                sortOrder: idx,
              })),
            );
          }
          return input.id;
        }
      }

      const publicId = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      const inserted = await tx
        .insert(invoices)
        .values({
          publicId,
          userId,
          clientId,
          invoiceNumber: input.invoiceNumber,
          status: input.status,
          currency: input.currency,
          issueDate: input.issueDate,
          dueDate: input.dueDate,
          taxRateBps,
          discountType: input.discountType,
          discountValue: discountValueStored,
          subtotalSubunit: totals.subtotalSubunit,
          discountSubunit: totals.discountSubunit,
          taxSubunit: totals.taxSubunit,
          totalSubunit: totals.totalSubunit,
          notes: input.notes || null,
          businessName: input.businessName,
          businessEmail: input.businessEmail,
          businessAddress: input.businessAddress,
          businessLogoUrl: input.businessLogoUrl || null,
          clientName: input.clientName,
          clientEmail: input.clientEmail,
          clientPhone: input.clientPhone || null,
        })
        .returning();

      const newInvoiceId = inserted[0].id;
      if (input.lineItems.length > 0) {
        await tx.insert(lineItems).values(
          input.lineItems.map((item, idx) => ({
            invoiceId: newInvoiceId,
            name: item.name,
            quantity: totals.computedItems[idx].quantity,
            unitPriceSubunit: totals.computedItems[idx].unitPriceSubunit,
            lineTotalSubunit: totals.computedItems[idx].lineTotalSubunit,
            sortOrder: idx,
          })),
        );
      }
      return newInvoiceId;
    });

    const full = await getInvoiceByIdForUser(savedId, userId);
    if (!full) {
      throw new Error('Invoice could not be retrieved after saving.');
    }
    return full;
  } catch (error) {
    console.error('Database query failed in saveInvoiceWithItems:', error);
    throw new Error('Failed to save invoice.', { cause: error });
  }
}

export async function attachPaystackMetadata(params: {
  invoiceId: number;
  userId: number;
  paystackRequestId: string;
  paystackRequestCode: string;
  paystackOfflineReference: string;
  paystackPaymentUrl: string;
  isTestMode: boolean;
}): Promise<InvoiceDTO> {
  try {
    await db
      .update(invoices)
      .set({
        status: 'Pending',
        paystackRequestId: params.paystackRequestId,
        paystackRequestCode: params.paystackRequestCode,
        paystackOfflineReference: params.paystackOfflineReference,
        paystackPaymentUrl: params.paystackPaymentUrl,
        isTestMode: params.isTestMode,
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, params.invoiceId), eq(invoices.userId, params.userId)));

    const updated = await getInvoiceByIdForUser(params.invoiceId, params.userId);
    if (!updated) throw new Error('Invoice not found.');
    return updated;
  } catch (error) {
    console.error('Database query failed in attachPaystackMetadata:', error);
    throw new Error('Failed to attach Paystack payment request to invoice.', { cause: error });
  }
}

export async function markInvoicePaidByReference(params: {
  requestCode?: string | null;
  publicId?: string | null;
  transactionRef?: string | null;
  paidAt?: Date;
}): Promise<InvoiceDTO | null> {
  try {
    let target: typeof invoices.$inferSelect | undefined;

    if (params.requestCode) {
      const byReq = await db
        .select()
        .from(invoices)
        .where(eq(invoices.paystackRequestCode, params.requestCode));
      target = byReq[0];
    }

    if (!target && params.publicId) {
      const byPub = await db
        .select()
        .from(invoices)
        .where(eq(invoices.publicId, params.publicId));
      target = byPub[0];
    }

    if (!target && params.transactionRef) {
      const byRef = await db
        .select()
        .from(invoices)
        .where(eq(invoices.paystackTransactionRef, params.transactionRef));
      target = byRef[0];
    }

    if (!target) return null;

    // Idempotent: if already Paid with matching reference, return without overwriting paidAt
    if (target.status === 'Paid') {
      return await getInvoiceByPublicId(target.publicId);
    }

    await db
      .update(invoices)
      .set({
        status: 'Paid',
        paystackTransactionRef: params.transactionRef || target.paystackTransactionRef || null,
        paidAt: params.paidAt ?? new Date(),
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, target.id));

    return await getInvoiceByPublicId(target.publicId);
  } catch (error) {
    console.error('Database query failed in markInvoicePaidByReference:', error);
    throw new Error('Failed to mark invoice as paid.', { cause: error });
  }
}

export async function saveCheckoutReference(publicId: string, reference: string) {
  try {
    await db
      .update(invoices)
      .set({
        paystackTransactionRef: reference,
        updatedAt: new Date(),
      })
      .where(eq(invoices.publicId, publicId));
  } catch (error) {
    console.error('Database query failed in saveCheckoutReference:', error);
    throw new Error('Failed to save checkout reference.', { cause: error });
  }
}

export async function deleteInvoiceById(invoiceId: number, userId: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.userId, userId)))
      .returning({ id: invoices.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed in deleteInvoiceById:', error);
    throw new Error('Failed to delete invoice.', { cause: error });
  }
}
