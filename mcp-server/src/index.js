import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use('/mcp', rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false
}));
app.use((req, res, next) => {
  const allowedOrigins = [
    ...(process.env.CORS_ORIGINS || '').split(','),
    process.env.FRONTEND_URL || ''
  ].map(value => value.trim()).filter(Boolean);
  const requestOrigin = req.get('origin');
  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    if (requestOrigin && !allowedOrigins.includes(requestOrigin)) return res.sendStatus(403);
    return res.sendStatus(204);
  }
  next();
});

const userSchema = new mongoose.Schema({
  name: String, email: String, passwordHash: String, business: mongoose.Schema.Types.ObjectId
});
const businessSchema = new mongoose.Schema({
  owner: mongoose.Schema.Types.ObjectId, name: String, email: String, address: String, currency: String
});
const clientSchema = new mongoose.Schema({
  business: mongoose.Schema.Types.ObjectId, name: String, email: String, company: String, address: String
});
const itemSchema = new mongoose.Schema({ description: String, quantity: Number, unitPrice: Number }, { _id: false });
const invoiceSchema = new mongoose.Schema({
  business: mongoose.Schema.Types.ObjectId, client: mongoose.Schema.Types.ObjectId, invoiceNumber: String,
  clientSnapshot: mongoose.Schema.Types.Mixed, invoiceDate: Date, dueDate: Date, items: [itemSchema],
  taxPercentage: Number, discount: Number, subtotal: Number, taxAmount: Number, totalAmount: Number,
  amountPaid: Number, status: String, notes: String
}, { timestamps: true });
const paymentSchema = new mongoose.Schema({
  business: mongoose.Schema.Types.ObjectId, invoice: mongoose.Schema.Types.ObjectId, amount: Number,
  paymentDate: Date, paymentMethod: String, transactionReference: String
}, { timestamps: true });
const activitySchema = new mongoose.Schema({
  business: mongoose.Schema.Types.ObjectId, type: String, title: String, metadata: mongoose.Schema.Types.Mixed
}, { timestamps: true });

const User = mongoose.models.User || mongoose.model('User', userSchema);
const Business = mongoose.models.Business || mongoose.model('Business', businessSchema);
const Client = mongoose.models.Client || mongoose.model('Client', clientSchema);
const Invoice = mongoose.models.Invoice || mongoose.model('Invoice', invoiceSchema);
const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
const Activity = mongoose.models.Activity || mongoose.model('Activity', activitySchema);

function calculateTotals(items, taxPercentage = 0, discount = 0) {
  const subtotal = items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitPrice), 0);
  const taxAmount = subtotal * Number(taxPercentage) / 100;
  return { subtotal: round(subtotal), taxAmount: round(taxAmount), totalAmount: round(Math.max(0, subtotal + taxAmount - Number(discount))) };
}
const round = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

function refreshStatus(invoice) {
  if (invoice.status === 'Cancelled') return;
  const outstanding = invoice.totalAmount - invoice.amountPaid;
  if (outstanding <= 0) invoice.status = 'Paid';
  else if (invoice.amountPaid > 0) invoice.status = 'Partially Paid';
  else if (new Date(invoice.dueDate) < new Date()) invoice.status = 'Overdue';
  else if (invoice.status === 'Draft') return;
  else invoice.status = 'Sent';
}

async function authenticatedContext(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new Error('Authentication required: provide a Bearer JWT');
  const payload = jwt.verify(token, process.env.JWT_SECRET || process.env.MCP_JWT_SECRET);
  const user = await User.findById(payload.sub);
  if (!user) throw new Error('Invalid user');
  const business = await Business.findOne({ _id: user.business, owner: user._id });
  if (!business) throw new Error('Business not found');
  return { user, business };
}

async function nextInvoiceNumber(businessId) {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const latest = await Invoice.findOne({ business: businessId, invoiceNumber: new RegExp(`^${prefix}`) }).sort({ invoiceNumber: -1 }).select('invoiceNumber');
  const sequence = latest ? Number(latest.invoiceNumber.slice(-4)) + 1 : 1;
  return `${prefix}${String(sequence).padStart(4, '0')}`;
}

function toolResult(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }], structuredContent: value };
}
function toolError(error) {
  return { isError: true, content: [{ type: 'text', text: error.message || 'Operation failed' }] };
}

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'billtrack-mcp' }));

app.all('/mcp', async (req, res) => {
  let context;
  try { context = await authenticatedContext(req); }
  catch (error) { return res.status(401).json({ message: error.message }); }

  const server = new McpServer({ name: 'billtrack', version: '1.0.0' });

  server.registerTool('create_invoice', {
    description: 'Create an invoice in the authenticated BillTrack business',
    inputSchema: {
      clientName: z.string().min(1),
      clientEmail: z.string().email(),
      clientCompany: z.string().optional(),
      description: z.string().min(1),
      quantity: z.number().positive(),
      unitPrice: z.number().nonnegative(),
      invoiceDate: z.string(),
      dueDate: z.string(),
      taxPercentage: z.number().min(0).max(100).optional(),
      discount: z.number().min(0).optional()
    }
  }, async args => {
    try {
      const invoiceDate = new Date(args.invoiceDate);
      const dueDate = new Date(args.dueDate);
      if (Number.isNaN(invoiceDate.getTime()) || Number.isNaN(dueDate.getTime()) || dueDate < invoiceDate) throw new Error('Invalid invoice or due date');
      const items = [{ description: args.description, quantity: args.quantity, unitPrice: args.unitPrice }];
      const taxPercentage = args.taxPercentage || 0;
      const discount = args.discount || 0;
      const totals = calculateTotals(items, taxPercentage, discount);
      let client = await Client.findOne({ business: context.business._id, email: args.clientEmail.toLowerCase() });
      if (!client) client = await Client.create({ business: context.business._id, name: args.clientName, email: args.clientEmail, company: args.clientCompany });
      const invoice = await Invoice.create({
        business: context.business._id, client: client._id,
        invoiceNumber: await nextInvoiceNumber(context.business._id),
        clientSnapshot: { name: args.clientName, email: args.clientEmail, company: args.clientCompany },
        invoiceDate, dueDate, items, taxPercentage, discount, ...totals,
        amountPaid: 0, status: 'Draft', notes: ''
      });
      refreshStatus(invoice); await invoice.save();
      await Activity.create({ business: context.business._id, type: 'invoice', title: `Invoice ${invoice.invoiceNumber} created by Claude` });
      return toolResult({ success: true, invoice });
    } catch (error) { return toolError(error); }
  });

  server.registerTool('list_invoices', {
    description: 'List invoices for the authenticated business',
    inputSchema: { status: z.string().optional(), clientName: z.string().optional() }
  }, async args => {
    try {
      const filter = { business: context.business._id };
      if (args.status) filter.status = args.status;
      if (args.clientName) filter['clientSnapshot.name'] = new RegExp(args.clientName, 'i');
      const invoices = await Invoice.find(filter).sort({ createdAt: -1 });
      return toolResult({ count: invoices.length, invoices });
    } catch (error) { return toolError(error); }
  });

  server.registerTool('get_invoice', {
    description: 'Get complete invoice details by invoice number',
    inputSchema: { invoiceNumber: z.string().min(1) }
  }, async args => {
    try {
      const invoice = await Invoice.findOne({ business: context.business._id, invoiceNumber: args.invoiceNumber });
      if (!invoice) throw new Error('Invoice not found');
      return toolResult(invoice);
    } catch (error) { return toolError(error); }
  });

  server.registerTool('update_invoice', {
    description: 'Update an existing invoice',
    inputSchema: {
      invoiceNumber: z.string().min(1),
      clientName: z.string().optional(), clientEmail: z.string().email().optional(),
      description: z.string().min(1).optional(), quantity: z.number().positive().optional(),
      unitPrice: z.number().nonnegative().optional(), amount: z.number().positive().optional(),
      dueDate: z.string().optional(), taxPercentage: z.number().min(0).max(100).optional(),
      discount: z.number().min(0).optional(),
      status: z.enum(['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled']).optional(),
      notes: z.string().optional()
    }
  }, async args => {
    try {
      const invoice = await Invoice.findOne({ business: context.business._id, invoiceNumber: args.invoiceNumber });
      if (!invoice) throw new Error('Invoice not found');
      if (args.dueDate) { invoice.dueDate = new Date(args.dueDate); if (invoice.dueDate < invoice.invoiceDate) throw new Error('Due date cannot be before invoice date'); }
      if (args.taxPercentage !== undefined) invoice.taxPercentage = args.taxPercentage;
      if (args.discount !== undefined) invoice.discount = args.discount;
      if (args.status) invoice.status = args.status;
      if (args.notes !== undefined) invoice.notes = args.notes;
      if (args.clientName) invoice.clientSnapshot.name = args.clientName;
      if (args.clientEmail) invoice.clientSnapshot.email = args.clientEmail;
      if (invoice.items?.length) {
        if (args.description) invoice.items[0].description = args.description;
        if (args.quantity !== undefined) invoice.items[0].quantity = args.quantity;
        if (args.unitPrice !== undefined) invoice.items[0].unitPrice = args.unitPrice;
        else if (args.amount !== undefined) {
          const quantity = args.quantity ?? invoice.items[0].quantity ?? 1;
          invoice.items[0].quantity = quantity;
          invoice.items[0].unitPrice = args.amount / quantity;
        }
      }
      Object.assign(invoice, calculateTotals(invoice.items, invoice.taxPercentage, invoice.discount));
      refreshStatus(invoice); await invoice.save();
      return toolResult({ success: true, invoice });
    } catch (error) { return toolError(error); }
  });

  server.registerTool('delete_invoice', {
    description: 'Delete an invoice and its payments',
    inputSchema: { invoiceNumber: z.string().min(1) }
  }, async args => {
    try {
      const invoice = await Invoice.findOneAndDelete({ business: context.business._id, invoiceNumber: args.invoiceNumber });
      if (!invoice) throw new Error('Invoice not found');
      await Payment.deleteMany({ business: context.business._id, invoice: invoice._id });
      return toolResult({ success: true, deletedInvoiceNumber: args.invoiceNumber });
    } catch (error) { return toolError(error); }
  });

  server.registerTool('record_payment', {
    description: 'Record a payment against an invoice',
    inputSchema: {
      invoiceNumber: z.string().min(1), amount: z.number().positive(), paymentDate: z.string(),
      paymentMethod: z.string().min(1), transactionReference: z.string().optional()
    }
  }, async args => {
    try {
      const invoice = await Invoice.findOne({ business: context.business._id, invoiceNumber: args.invoiceNumber });
      if (!invoice) throw new Error('Invoice not found');
      const outstanding = invoice.totalAmount - invoice.amountPaid;
      if (args.amount > outstanding + 0.001) throw new Error('Payment amount exceeds outstanding balance');
      await Payment.create({ business: context.business._id, invoice: invoice._id, amount: args.amount, paymentDate: new Date(args.paymentDate), paymentMethod: args.paymentMethod, transactionReference: args.transactionReference });
      invoice.amountPaid = round(invoice.amountPaid + args.amount);
      refreshStatus(invoice); await invoice.save();
      return toolResult({ success: true, invoiceNumber: args.invoiceNumber, amountPaid: invoice.amountPaid, outstanding: round(invoice.totalAmount - invoice.amountPaid), status: invoice.status });
    } catch (error) { return toolError(error); }
  });

  server.registerTool('get_payment_summary', {
    description: 'Get payment history and outstanding balance',
    inputSchema: { invoiceNumber: z.string().min(1) }
  }, async args => {
    try {
      const invoice = await Invoice.findOne({ business: context.business._id, invoiceNumber: args.invoiceNumber });
      if (!invoice) throw new Error('Invoice not found');
      const payments = await Payment.find({ business: context.business._id, invoice: invoice._id }).sort({ paymentDate: -1 });
      return toolResult({ invoiceNumber: invoice.invoiceNumber, totalPaid: invoice.amountPaid, outstanding: round(invoice.totalAmount - invoice.amountPaid), payments });
    } catch (error) { return toolError(error); }
  });

  server.registerTool('get_business_summary', {
    description: 'Get business financial summary',
    inputSchema: {}
  }, async () => {
    try {
      const invoices = await Invoice.find({ business: context.business._id });
      const now = new Date();
      const result = {
        totalInvoiced: round(invoices.reduce((s, i) => s + i.totalAmount, 0)),
        totalCollected: round(invoices.reduce((s, i) => s + i.amountPaid, 0)),
        outstandingAmount: round(invoices.reduce((s, i) => s + Math.max(0, i.totalAmount - i.amountPaid), 0)),
        overdueAmount: round(invoices.filter(i => i.status !== 'Paid' && i.status !== 'Cancelled' && i.dueDate < now).reduce((s, i) => s + Math.max(0, i.totalAmount - i.amountPaid), 0)),
        numberOfInvoices: invoices.length,
        numberOfPaidInvoices: invoices.filter(i => i.status === 'Paid').length,
        numberOfPendingInvoices: invoices.filter(i => i.status !== 'Paid' && i.status !== 'Cancelled').length
      };
      return toolResult(result);
    } catch (error) { return toolError(error); }
  });

  server.registerTool('list_overdue_invoices', {
    description: 'List overdue invoices with outstanding balances',
    inputSchema: {}
  }, async () => {
    try {
      const invoices = await Invoice.find({ business: context.business._id, status: { $ne: 'Paid' }, dueDate: { $lt: new Date() } });
      const overdue = invoices.filter(i => i.status !== 'Cancelled' && i.totalAmount > i.amountPaid);
      return toolResult({ count: overdue.length, invoices: overdue });
    } catch (error) { return toolError(error); }
  });

  server.registerTool('list_clients', {
    description: 'List clients and invoice summaries',
    inputSchema: {}
  }, async () => {
    try {
      const clients = await Client.find({ business: context.business._id }).sort({ name: 1 });
      const summaries = [];
      for (const client of clients) {
        const invoices = await Invoice.find({ business: context.business._id, client: client._id });
        summaries.push({ client, totalInvoiced: round(invoices.reduce((s, i) => s + i.totalAmount, 0)), totalPaid: round(invoices.reduce((s, i) => s + i.amountPaid, 0)), outstanding: round(invoices.reduce((s, i) => s + Math.max(0, i.totalAmount - i.amountPaid), 0)) });
      }
      return toolResult({ count: summaries.length, clients: summaries });
    } catch (error) { return toolError(error); }
  });

  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP request failed:', error.name || 'MCPError');
    if (!res.headersSent) res.status(500).json({ message: 'MCP request could not be completed' });
    else res.destroy();
  }
});

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is required');
  process.exit(1);
}
if (!process.env.JWT_SECRET && !process.env.MCP_JWT_SECRET) {
  console.error('JWT_SECRET or MCP_JWT_SECRET is required');
  process.exit(1);
}
mongoose.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 10000
})
  .then(() => {
    const port = Number(process.env.MCP_PORT || process.env.PORT || 5001);
    app.listen(port, '0.0.0.0', () => console.log(`BillTrack MCP server listening on port ${port}`));
  })
  .catch(error => { console.error('MongoDB connection failed:', error.name || 'DatabaseError'); process.exit(1); });
