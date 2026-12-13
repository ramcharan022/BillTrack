import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import User from './models/User.js';
import Business from './models/Business.js';
import Client from './models/Client.js';
import Invoice from './models/Invoice.js';
import Payment from './models/Payment.js';
import Activity from './models/Activity.js';
import { auth } from './middleware/auth.js';
import { calculateTotals, refreshInvoiceStatus } from './utils/invoice.js';

const app = express();
app.set('trust proxy', 1);
const origins = [
  ...(process.env.CORS_ORIGINS || '').split(','),
  process.env.FRONTEND_URL || 'http://localhost:5173'
].map(value => value.trim()).filter(Boolean);
const allowAnyOrigin = process.env.NODE_ENV !== 'production' && origins.includes('*');
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowAnyOrigin || origins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed by CORS'));
  }
}));
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' }
}));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'billtrack-api' }));

function signToken(user) {
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

async function businessFor(user) {
  if (!user.business) throw Object.assign(new Error('Business not configured'), { status: 400 });
  return Business.findOne({ _id: user.business, owner: user._id });
}

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const data = z.object({
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(8),
      businessName: z.string().min(2)
    }).parse(req.body);
    if (await User.findOne({ email: data.email.toLowerCase() })) {
      return res.status(409).json({ message: 'Email already registered' });
    }
    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash: await bcrypt.hash(data.password, 12)
    });
    const business = await Business.create({
      owner: user._id,
      name: data.businessName,
      email: data.email
    });
    user.business = business._id;
    await user.save();
    res.status(201).json({ token: signToken(user), user: { id: user._id, name: user.name, email: user.email }, business });
  } catch (error) { next(error); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const data = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() });
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    const business = await Business.findOne({ _id: user.business, owner: user._id });
    res.json({ token: signToken(user), user: { id: user._id, name: user.name, email: user.email }, business });
  } catch (error) { next(error); }
});

app.get('/api/me', auth, async (req, res) => {
  const business = await Business.findOne({ _id: req.user.business, owner: req.user._id });
  res.json({ user: req.user, business });
});

app.get('/api/dashboard', auth, async (req, res, next) => {
  try {
    const business = await businessFor(req.user);
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const invoices = await Invoice.find({ business: business._id }).sort({ createdAt: -1 });
    const totalInvoiced = invoices.reduce((sum, i) => sum + i.totalAmount, 0);
    const totalCollected = invoices.reduce((sum, i) => sum + i.amountPaid, 0);
    const now = new Date();
    const overdue = invoices.filter(i => i.status !== 'Paid' && i.status !== 'Cancelled' && i.dueDate < now);
    const monthly = {};
    for (const invoice of invoices) {
      const key = `${invoice.invoiceDate.getFullYear()}-${String(invoice.invoiceDate.getMonth() + 1).padStart(2, '0')}`;
      monthly[key] = (monthly[key] || 0) + invoice.amountPaid;
    }
    const statusCounts = ['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'].map(status => ({
      status, count: invoices.filter(i => i.status === status).length
    }));
    const activities = await Activity.find({ business: business._id }).sort({ createdAt: -1 }).limit(8);
    res.json({
      stats: {
        totalRevenue: totalCollected,
        totalInvoiced,
        totalInvoices: invoices.length,
        paidInvoices: invoices.filter(i => i.status === 'Paid').length,
        pendingPayments: totalInvoiced - totalCollected,
        overdueInvoices: overdue.length
      },
      recentInvoices: invoices.slice(0, 6),
      monthlyRevenue: Object.entries(monthly).sort(([a], [b]) => a.localeCompare(b)).map(([month, revenue]) => ({ month, revenue })),
      statusDistribution: statusCounts,
      activities
    });
  } catch (error) { next(error); }
});

app.route('/api/clients')
  .get(auth, async (req, res, next) => {
    try {
      const business = await businessFor(req.user);
      const search = req.query.search ? { name: new RegExp(req.query.search, 'i') } : {};
      const clients = await Client.find({ business: business._id, ...search }).sort({ name: 1 });
      res.json(clients);
    } catch (error) { next(error); }
  })
  .post(auth, async (req, res, next) => {
    try {
      const data = z.object({
        name: z.string().min(1),
        email: z.string().email(),
        company: z.string().optional(),
        address: z.string().optional(),
        phone: z.string().optional()
      }).parse(req.body);
      const business = await businessFor(req.user);
      const client = await Client.create({ ...data, business: business._id });
      await Activity.create({ business: business._id, type: 'client', title: `Client ${client.name} added`, metadata: { clientId: client._id } });
      res.status(201).json(client);
    } catch (error) { next(error); }
  });

app.route('/api/clients/:id')
  .put(auth, async (req, res, next) => {
    try {
      const business = await businessFor(req.user);
      const data = z.object({
        name: z.string().min(1).optional(),
        email: z.string().email().optional(),
        company: z.string().optional(),
        address: z.string().optional(),
        phone: z.string().optional()
      }).parse(req.body);
      const client = await Client.findOneAndUpdate({ _id: req.params.id, business: business._id }, data, { new: true, runValidators: true });
      if (!client) return res.status(404).json({ message: 'Client not found' });
      res.json(client);
    } catch (error) { next(error); }
  })
  .delete(auth, async (req, res, next) => {
    try {
      const business = await businessFor(req.user);
      if (await Invoice.exists({ client: req.params.id, business: business._id })) {
        return res.status(409).json({ message: 'Client has invoices and cannot be deleted' });
      }
      const client = await Client.findOneAndDelete({ _id: req.params.id, business: business._id });
      if (!client) return res.status(404).json({ message: 'Client not found' });
      res.json({ message: 'Client deleted' });
    } catch (error) { next(error); }
  });

async function nextInvoiceNumber(businessId) {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const latest = await Invoice.findOne({ business: businessId, invoiceNumber: new RegExp(`^${prefix}`) })
    .sort({ invoiceNumber: -1 }).select('invoiceNumber');
  let sequence = 1;
  if (latest) sequence = Number(latest.invoiceNumber.slice(-4)) + 1;
  return `${prefix}${String(sequence).padStart(4, '0')}`;
}

app.route('/api/invoices')
  .get(auth, async (req, res, next) => {
    try {
      const business = await businessFor(req.user);
      const filter = { business: business._id };
      if (req.query.status) filter.status = req.query.status;
      if (req.query.search) filter.$or = [
        { invoiceNumber: new RegExp(req.query.search, 'i') },
        { 'clientSnapshot.name': new RegExp(req.query.search, 'i') },
        { 'clientSnapshot.company': new RegExp(req.query.search, 'i') }
      ];
      const invoices = await Invoice.find(filter).sort({ invoiceDate: -1, createdAt: -1 });
      res.json(invoices);
    } catch (error) { next(error); }
  })
  .post(auth, async (req, res, next) => {
    try {
      const data = z.object({
        clientId: z.string().optional(),
        clientName: z.string().min(1),
        clientEmail: z.string().email(),
        clientCompany: z.string().optional(),
        clientAddress: z.string().optional(),
        invoiceDate: z.coerce.date(),
        dueDate: z.coerce.date(),
        items: z.array(z.object({ description: z.string().min(1), quantity: z.number().positive(), unitPrice: z.number().nonnegative() })).min(1),
        taxPercentage: z.number().min(0).max(100).default(0),
        discount: z.number().min(0).default(0),
        status: z.enum(['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled']).default('Draft'),
        notes: z.string().optional()
      }).parse(req.body);
      if (data.dueDate < data.invoiceDate) return res.status(400).json({ message: 'Due date cannot be before invoice date' });
      const business = await businessFor(req.user);
      let client = data.clientId ? await Client.findOne({ _id: data.clientId, business: business._id }) : null;
      if (!client) client = await Client.findOne({ business: business._id, email: data.clientEmail.toLowerCase() });
      if (!client) client = await Client.create({ business: business._id, name: data.clientName, email: data.clientEmail, company: data.clientCompany, address: data.clientAddress });
      const totals = calculateTotals(data.items, data.taxPercentage, data.discount);
      const invoice = await Invoice.create({
        business: business._id, client: client._id,
        invoiceNumber: await nextInvoiceNumber(business._id),
        clientSnapshot: { name: data.clientName, email: data.clientEmail, company: data.clientCompany, address: data.clientAddress },
        invoiceDate: data.invoiceDate, dueDate: data.dueDate, items: data.items,
        taxPercentage: data.taxPercentage, discount: data.discount, ...totals,
        status: data.status, notes: data.notes || ''
      });
      refreshInvoiceStatus(invoice);
      await invoice.save();
      await Activity.create({ business: business._id, type: 'invoice', title: `Invoice ${invoice.invoiceNumber} created`, metadata: { invoiceId: invoice._id } });
      res.status(201).json(invoice);
    } catch (error) { next(error); }
  });

app.route('/api/invoices/:id')
  .get(auth, async (req, res, next) => {
    try {
      const business = await businessFor(req.user);
      const invoice = await Invoice.findOne({ _id: req.params.id, business: business._id });
      if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
      res.json(invoice);
    } catch (error) { next(error); }
  })
  .put(auth, async (req, res, next) => {
    try {
      const business = await businessFor(req.user);
      const invoice = await Invoice.findOne({ _id: req.params.id, business: business._id });
      if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
      const data = z.object({
        clientName: z.string().min(1).optional(),
        clientEmail: z.string().email().optional(),
        clientCompany: z.string().optional(),
        clientAddress: z.string().optional(),
        invoiceDate: z.coerce.date().optional(),
        dueDate: z.coerce.date().optional(),
        items: z.array(z.object({ description: z.string().min(1), quantity: z.number().positive(), unitPrice: z.number().nonnegative() })).min(1).optional(),
        taxPercentage: z.number().min(0).max(100).optional(),
        discount: z.number().min(0).optional(),
        status: z.enum(['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled']).optional(),
        notes: z.string().optional()
      }).parse(req.body);
      if (data.invoiceDate) invoice.invoiceDate = data.invoiceDate;
      if (data.dueDate) invoice.dueDate = data.dueDate;
      if (invoice.dueDate < invoice.invoiceDate) return res.status(400).json({ message: 'Due date cannot be before invoice date' });
      if (data.items) invoice.items = data.items;
      if (data.taxPercentage !== undefined) invoice.taxPercentage = data.taxPercentage;
      if (data.discount !== undefined) invoice.discount = data.discount;
      if (data.status) invoice.status = data.status;
      if (data.notes !== undefined) invoice.notes = data.notes;
      if (data.clientName || data.clientEmail || data.clientCompany || data.clientAddress) {
        invoice.clientSnapshot = {
          ...invoice.clientSnapshot,
          name: data.clientName || invoice.clientSnapshot.name,
          email: data.clientEmail || invoice.clientSnapshot.email,
          company: data.clientCompany ?? invoice.clientSnapshot.company,
          address: data.clientAddress ?? invoice.clientSnapshot.address
        };
      }
      Object.assign(invoice, calculateTotals(invoice.items, invoice.taxPercentage, invoice.discount));
      if (data.status !== 'Cancelled') refreshInvoiceStatus(invoice);
      await invoice.save();
      res.json(invoice);
    } catch (error) { next(error); }
  })
  .delete(auth, async (req, res, next) => {
    try {
      const business = await businessFor(req.user);
      const invoice = await Invoice.findOneAndDelete({ _id: req.params.id, business: business._id });
      if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
      await Payment.deleteMany({ invoice: invoice._id, business: business._id });
      await Activity.create({ business: business._id, type: 'invoice', title: `Invoice ${invoice.invoiceNumber} deleted` });
      res.json({ message: 'Invoice deleted' });
    } catch (error) { next(error); }
  });

app.get('/api/invoices/:id/pdf', auth, async (req, res, next) => {
  try {
    const business = await businessFor(req.user);
    const invoice = await Invoice.findOne({ _id: req.params.id, business: business._id });
    if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoiceNumber}.pdf"`);
    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);
    doc.fontSize(24).fillColor('#111827').text('BillTrack', 50, 50);
    doc.fontSize(11).fillColor('#4F46E5').text('INVOICE', 50, 82);
    doc.fontSize(10).fillColor('#374151').text(`Invoice: ${invoice.invoiceNumber}`, 400, 50);
    doc.text(`Date: ${invoice.invoiceDate.toLocaleDateString()}`, 400, 65);
    doc.text(`Due: ${invoice.dueDate.toLocaleDateString()}`, 400, 80);
    doc.text(`Status: ${invoice.status}`, 400, 95);
    doc.moveTo(50, 120).lineTo(545, 120).strokeColor('#E5E7EB').stroke();
    doc.fontSize(12).fillColor('#111827').text('Bill From', 50, 140);
    doc.fontSize(10).fillColor('#374151').text(business.name, 50, 158).text(business.address || '', 50, 173).text(business.email || '', 50, 188);
    doc.fontSize(12).fillColor('#111827').text('Bill To', 320, 140);
    doc.fontSize(10).fillColor('#374151').text(invoice.clientSnapshot.name, 320, 158).text(invoice.clientSnapshot.company || '', 320, 173).text(invoice.clientSnapshot.address || '', 320, 188).text(invoice.clientSnapshot.email || '', 320, 203);
    let y = 250;
    doc.fontSize(10).fillColor('#111827').text('Description', 50, y).text('Qty', 320, y).text('Unit Price', 385, y).text('Amount', 485, y);
    y += 20;
    for (const item of invoice.items) {
      doc.fillColor('#374151').text(item.description, 50, y, { width: 260 }).text(String(item.quantity), 320, y).text(item.unitPrice.toFixed(2), 385, y).text((item.quantity * item.unitPrice).toFixed(2), 485, y);
      y += 28;
    }
    y += 10;
    doc.moveTo(50, y).lineTo(545, y).strokeColor('#E5E7EB').stroke();
    y += 20;
    doc.fillColor('#374151').text('Subtotal', 385, y).text(invoice.subtotal.toFixed(2), 485, y);
    y += 18; doc.text(`Tax (${invoice.taxPercentage}%)`, 385, y).text(invoice.taxAmount.toFixed(2), 485, y);
    y += 18; doc.text('Discount', 385, y).text(invoice.discount.toFixed(2), 485, y);
    y += 22; doc.fontSize(12).fillColor('#111827').text('Total', 385, y).text(invoice.totalAmount.toFixed(2), 485, y);
    y += 30; doc.fontSize(10).fillColor('#374151').text(`Amount Paid: ${invoice.amountPaid.toFixed(2)}`, 385, y);
    y += 18; doc.text(`Outstanding: ${Math.max(0, invoice.totalAmount - invoice.amountPaid).toFixed(2)}`, 385, y);
    if (invoice.notes) { doc.fontSize(10).fillColor('#374151').text(`Notes: ${invoice.notes}`, 50, 650, { width: 495 }); }
    doc.end();
  } catch (error) { next(error); }
});

function hashPublicToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

app.post('/api/invoices/:id/public-link', auth, async (req, res, next) => {
  try {
    const business = await businessFor(req.user);
    const invoice = await Invoice.findOne({ _id: req.params.id, business: business._id }).select('+publicShareTokenHash');
    if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
    const token = crypto.randomBytes(32).toString('base64url');
    invoice.publicShareTokenHash = hashPublicToken(token);
    invoice.publicShareCreatedAt = new Date();
    invoice.publicShareRevokedAt = null;
    await invoice.save();
    res.json({
      token,
      publicUrl: `/public/invoice/${token}`,
      createdAt: invoice.publicShareCreatedAt
    });
  } catch (error) { next(error); }
});

app.delete('/api/invoices/:id/public-link', auth, async (req, res, next) => {
  try {
    const business = await businessFor(req.user);
    const invoice = await Invoice.findOne({ _id: req.params.id, business: business._id }).select('+publicShareTokenHash');
    if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
    invoice.publicShareTokenHash = null;
    invoice.publicShareRevokedAt = new Date();
    await invoice.save();
    res.json({ message: 'Public invoice link revoked' });
  } catch (error) { next(error); }
});

async function publicInvoiceFromToken(token) {
  if (!token || token.length > 128) return null;
  const hash = hashPublicToken(token);
  const invoice = await Invoice.findOne({
    publicShareTokenHash: hash,
    publicShareRevokedAt: null
  }).select('+publicShareTokenHash');
  if (!invoice) return null;
  return invoice;
}

app.get('/api/public/invoices/:token', async (req, res) => {
  const invoice = await publicInvoiceFromToken(req.params.token);
  if (!invoice) return res.status(404).json({ message: 'Public invoice link is invalid or revoked' });
  const business = await Business.findById(invoice.business).select('name email phone address currency');
  res.json({
    invoiceNumber: invoice.invoiceNumber,
    business: business ? {
      name: business.name,
      email: business.email,
      phone: business.phone,
      address: business.address
    } : null,
    client: {
      name: invoice.clientSnapshot.name,
      company: invoice.clientSnapshot.company,
      address: invoice.clientSnapshot.address
    },
    invoiceDate: invoice.invoiceDate,
    dueDate: invoice.dueDate,
    items: invoice.items.map(item => ({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      amount: Math.round(item.quantity * item.unitPrice * 100) / 100
    })),
    subtotal: invoice.subtotal,
    taxPercentage: invoice.taxPercentage,
    taxAmount: invoice.taxAmount,
    discount: invoice.discount,
    totalAmount: invoice.totalAmount,
    amountPaid: invoice.amountPaid,
    outstanding: Math.max(0, invoice.totalAmount - invoice.amountPaid),
    status: invoice.status,
    notes: invoice.notes
  });
});

app.get('/api/public/invoices/:token/pdf', async (req, res, next) => {
  try {
    const invoice = await publicInvoiceFromToken(req.params.token);
    if (!invoice) return res.status(404).json({ message: 'Public invoice link is invalid or revoked' });
    const business = await Business.findById(invoice.business);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${invoice.invoiceNumber}.pdf"`);
    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);
    doc.fontSize(24).fillColor('#111827').text('BillTrack', 50, 50);
    doc.fontSize(11).fillColor('#4F46E5').text('INVOICE', 50, 82);
    doc.fontSize(10).fillColor('#374151').text(`Invoice: ${invoice.invoiceNumber}`, 400, 50);
    doc.text(`Due: ${invoice.dueDate.toLocaleDateString()}`, 400, 65);
    doc.text(`Status: ${invoice.status}`, 400, 80);
    doc.moveTo(50, 110).lineTo(545, 110).strokeColor('#E5E7EB').stroke();
    doc.fontSize(12).fillColor('#111827').text('Bill From', 50, 130);
    doc.fontSize(10).fillColor('#374151').text(business.name, 50, 148).text(business.address || '', 50, 163).text(business.email || '', 50, 178);
    doc.fontSize(12).fillColor('#111827').text('Bill To', 320, 130);
    doc.fontSize(10).fillColor('#374151').text(invoice.clientSnapshot.name, 320, 148).text(invoice.clientSnapshot.company || '', 320, 163).text(invoice.clientSnapshot.address || '', 320, 178);
    let y = 220;
    doc.text('Description', 50, y).text('Qty', 320, y).text('Unit Price', 385, y).text('Amount', 485, y);
    y += 20;
    for (const item of invoice.items) {
      doc.text(item.description, 50, y, { width: 260 }).text(String(item.quantity), 320, y).text(item.unitPrice.toFixed(2), 385, y).text((item.quantity * item.unitPrice).toFixed(2), 485, y);
      y += 28;
    }
    y += 10; doc.moveTo(50, y).lineTo(545, y).stroke();
    y += 20;
    doc.text('Subtotal', 385, y).text(invoice.subtotal.toFixed(2), 485, y);
    y += 18; doc.text(`Tax (${invoice.taxPercentage}%)`, 385, y).text(invoice.taxAmount.toFixed(2), 485, y);
    y += 18; doc.text('Discount', 385, y).text(invoice.discount.toFixed(2), 485, y);
    y += 22; doc.fontSize(12).fillColor('#111827').text('Total', 385, y).text(invoice.totalAmount.toFixed(2), 485, y);
    y += 30; doc.fontSize(10).fillColor('#374151').text(`Amount Paid: ${invoice.amountPaid.toFixed(2)}`, 385, y);
    y += 18; doc.text(`Outstanding: ${Math.max(0, invoice.totalAmount - invoice.amountPaid).toFixed(2)}`, 385, y);
    doc.end();
  } catch (error) { next(error); }
});

app.route('/api/invoices/:id/payments')
  .get(auth, async (req, res, next) => {
    try {
      const business = await businessFor(req.user);
      const invoice = await Invoice.findOne({ _id: req.params.id, business: business._id });
      if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
      const payments = await Payment.find({ invoice: invoice._id, business: business._id }).sort({ paymentDate: -1 });
      res.json({
        payments,
        totalPaid: invoice.amountPaid,
        outstanding: Math.max(0, invoice.totalAmount - invoice.amountPaid)
      });
    } catch (error) { next(error); }
  })
  .post(auth, async (req, res, next) => {
    try {
      const data = z.object({
        amount: z.number().positive(),
        paymentDate: z.coerce.date(),
        paymentMethod: z.string().min(1),
        transactionReference: z.string().optional()
      }).parse(req.body);
      const business = await businessFor(req.user);
      const invoice = await Invoice.findOne({ _id: req.params.id, business: business._id });
      if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
      if (invoice.status === 'Cancelled') return res.status(400).json({ message: 'Cannot record payment against a cancelled invoice' });
      const outstanding = invoice.totalAmount - invoice.amountPaid;
      if (data.amount > outstanding + 0.001) return res.status(400).json({ message: 'Payment amount exceeds outstanding balance' });
      const payment = await Payment.create({
        business: business._id, invoice: invoice._id, ...data
      });
      invoice.amountPaid = Math.round((invoice.amountPaid + data.amount) * 100) / 100;
      refreshInvoiceStatus(invoice);
      await invoice.save();
      await Activity.create({ business: business._id, type: 'payment', title: `Payment of ${data.amount} recorded`, metadata: { invoiceId: invoice._id, paymentId: payment._id } });
      res.status(201).json({ payment, invoice });
    } catch (error) { next(error); }
  });

app.get('/api/reports', auth, async (req, res, next) => {
  try {
    const business = await businessFor(req.user);
    const filter = { business: business._id };
    if (req.query.from || req.query.to) {
      filter.invoiceDate = {};
      if (req.query.from) filter.invoiceDate.$gte = new Date(req.query.from);
      if (req.query.to) filter.invoiceDate.$lte = new Date(req.query.to);
    }
    const invoices = await Invoice.find(filter);
    const now = new Date();
    const totalInvoiced = invoices.reduce((sum, i) => sum + i.totalAmount, 0);
    const collected = invoices.reduce((sum, i) => sum + i.amountPaid, 0);
    const outstanding = totalInvoiced - collected;
    const overdue = invoices
      .filter(i => i.status !== 'Paid' && i.status !== 'Cancelled' && i.dueDate < now)
      .reduce((sum, i) => sum + i.totalAmount - i.amountPaid, 0);
    const monthly = {};
    for (const invoice of invoices) {
      const month = invoice.invoiceDate.toLocaleString('en-US', { month: 'short', year: 'numeric' });
      monthly[month] = (monthly[month] || 0) + invoice.amountPaid;
    }
    const clientTotals = {};
    for (const invoice of invoices) {
      const name = invoice.clientSnapshot.name || 'Unknown';
      clientTotals[name] ||= { invoiced: 0, paid: 0 };
      clientTotals[name].invoiced += invoice.totalAmount;
      clientTotals[name].paid += invoice.amountPaid;
    }
    res.json({
      totalInvoiced,
      collected,
      outstanding,
      overdue,
      monthlyRevenue: Object.entries(monthly).map(([month, revenue]) => ({ month, revenue })),
      statusDistribution: ['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'].map(status => ({
        status, count: invoices.filter(i => i.status === status).length
      })),
      topClients: Object.entries(clientTotals)
        .map(([name, totals]) => ({ name, ...totals }))
        .sort((a, b) => b.invoiced - a.invoiced).slice(0, 5)
    });
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  if (error?.name === 'ZodError') {
    return res.status(400).json({ message: 'Validation failed', errors: error.errors });
  }
  if (error?.name === 'ValidationError') {
    return res.status(400).json({ message: error.message });
  }
  if (error?.code === 11000) {
    return res.status(409).json({ message: 'Duplicate record' });
  }
  console.error(error);
  res.status(error.status || 500).json({ message: error.message || 'Internal server error' });
});

export default app;
