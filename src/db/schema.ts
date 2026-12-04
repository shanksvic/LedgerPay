import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const businessProfiles = pgTable('business_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  businessName: text('business_name').notNull(),
  businessEmail: text('business_email').notNull(),
  businessAddress: text('business_address').notNull(),
  logoUrl: text('logo_url'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  paystackCustomerCode: text('paystack_customer_code'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  publicId: text('public_id').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id')
    .references(() => clients.id, { onDelete: 'restrict' })
    .notNull(),
  invoiceNumber: text('invoice_number').notNull(),
  status: text('status').notNull().default('Draft'), // Draft | Pending | Paid | Overdue
  currency: text('currency').notNull().default('NGN'),
  issueDate: text('issue_date').notNull(),
  dueDate: text('due_date').notNull(),
  taxRateBps: integer('tax_rate_bps').notNull().default(0), // e.g. 750 = 7.5%
  discountType: text('discount_type').notNull().default('percent'), // percent | fixed
  discountValue: bigint('discount_value', { mode: 'number' }).notNull().default(0),
  subtotalSubunit: bigint('subtotal_subunit', { mode: 'number' }).notNull().default(0),
  discountSubunit: bigint('discount_subunit', { mode: 'number' }).notNull().default(0),
  taxSubunit: bigint('tax_subunit', { mode: 'number' }).notNull().default(0),
  totalSubunit: bigint('total_subunit', { mode: 'number' }).notNull().default(0),
  notes: text('notes'),
  businessName: text('business_name').notNull(),
  businessEmail: text('business_email').notNull(),
  businessAddress: text('business_address').notNull(),
  businessLogoUrl: text('business_logo_url'),
  clientName: text('client_name').notNull(),
  clientEmail: text('client_email').notNull(),
  clientPhone: text('client_phone'),
  paystackRequestId: text('paystack_request_id'),
  paystackRequestCode: text('paystack_request_code'),
  paystackOfflineReference: text('paystack_offline_reference'),
  paystackPaymentUrl: text('paystack_payment_url'),
  paystackTransactionRef: text('paystack_transaction_ref'),
  isTestMode: boolean('is_test_mode').notNull().default(false),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const lineItems = pgTable('line_items', {
  id: serial('id').primaryKey(),
  invoiceId: integer('invoice_id')
    .references(() => invoices.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  quantity: integer('quantity').notNull(),
  unitPriceSubunit: bigint('unit_price_subunit', { mode: 'number' }).notNull(),
  lineTotalSubunit: bigint('line_total_subunit', { mode: 'number' }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  businessProfile: one(businessProfiles, {
    fields: [users.id],
    references: [businessProfiles.userId],
  }),
  clients: many(clients),
  invoices: many(invoices),
}));

export const businessProfilesRelations = relations(businessProfiles, ({ one }) => ({
  user: one(users, {
    fields: [businessProfiles.userId],
    references: [users.id],
  }),
}));

export const clientsRelations = relations(clients, ({ one, many }) => ({
  user: one(users, {
    fields: [clients.userId],
    references: [users.id],
  }),
  invoices: many(invoices),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  user: one(users, {
    fields: [invoices.userId],
    references: [users.id],
  }),
  client: one(clients, {
    fields: [invoices.clientId],
    references: [clients.id],
  }),
  lineItems: many(lineItems),
}));

export const lineItemsRelations = relations(lineItems, ({ one }) => ({
  invoice: one(invoices, {
    fields: [lineItems.invoiceId],
    references: [invoices.id],
  }),
}));
