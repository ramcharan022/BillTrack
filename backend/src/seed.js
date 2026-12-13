import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from './models/User.js';
import Business from './models/Business.js';
import Client from './models/Client.js';
import Invoice from './models/Invoice.js';
import Payment from './models/Payment.js';
import Activity from './models/Activity.js';
import { calculateTotals, refreshInvoiceStatus } from './utils/invoice.js';

await mongoose.connect(process.env.MONGODB_URI);
await Promise.all([Payment.deleteMany(), Invoice.deleteMany(), Client.deleteMany(), Activity.deleteMany(), Business.deleteMany(), User.deleteMany()]);

const demoPassword = process.env.DEMO_PASSWORD || 'Demo@123';
const user = await User.create({ name: 'Demo Admin', email: 'demo@billtrack.app', passwordHash: await bcrypt.hash(demoPassword, 12) });
const business = await Business.create({
  owner: user._id, name: 'BillTrack Demo Studio', email: 'demo@billtrack.app',
  phone: '+91 98765 43210', address: '12, Innovation Avenue, Bengaluru, India', currency: 'INR'
});
user.business = business._id;
await user.save();

const clientData = [
  ['ABC Technologies', 'accounts@abctech.com', 'ABC Technologies', 'Bengaluru'],
  ['Rahul Sharma', 'rahul@sharma.dev', 'Rahul Sharma Consulting', 'Mumbai'],
  ['Digital Solutions', 'billing@digitalsolutions.com', 'Digital Solutions Pvt Ltd', 'Pune'],
  ['BrightTech', 'accounts@brighttech.com', 'BrightTech Consulting', 'Hyderabad']
];
const clients = await Client.insertMany(clientData.map(([name, email, company, address]) => ({ business: business._id, name, email, company, address })));
const now = new Date();
const seedInvoices = [
  { client: clients[0], desc: 'Website development', qty: 1, price: 50000, tax: 18, discount: 0, status: 'Paid', dueOffset: 15, amountPaid: 59000 },
  { client: clients[1], desc: 'Brand identity consultation', qty: 12, price: 2500, tax: 18, discount: 500, status: 'Partially Paid', dueOffset: 30, amountPaid: 18000 },
  { client: clients[2], desc: 'Cloud migration services', qty: 20, price: 4000, tax: 18, discount: 2000, status: 'Overdue', dueOffset: -10, amountPaid: 0 },
  { client: clients[3], desc: 'Product strategy workshop', qty: 3, price: 12000, tax: 18, discount: 1000, status: 'Sent', dueOffset: 20, amountPaid: 0 }
];

for (let i = 0; i < seedInvoices.length; i++) {
  const s = seedInvoices[i];
  const invoiceDate = new Date(now);
  invoiceDate.setDate(invoiceDate.getDate() - 20 + i * 5);
  const dueDate = new Date(invoiceDate);
  dueDate.setDate(dueDate.getDate() + s.dueOffset);
  const items = [{ description: s.desc, quantity: s.qty, unitPrice: s.price }];
  const totals = calculateTotals(items, s.tax, s.discount);
  const invoice = await Invoice.create({
    business: business._id, client: s.client._id,
    invoiceNumber: `INV-${now.getFullYear()}-${String(i + 1).padStart(4, '0')}`,
    clientSnapshot: { name: s.client.name, email: s.client.email, company: s.client.company, address: s.client.address },
    invoiceDate, dueDate, items, taxPercentage: s.tax, discount: s.discount,
    ...totals, amountPaid: s.amountPaid, status: s.status
  });
  refreshInvoiceStatus(invoice);
  await invoice.save();
  if (s.amountPaid > 0) {
    await Payment.create({
      business: business._id, invoice: invoice._id, amount: s.amountPaid,
      paymentDate: new Date(), paymentMethod: 'Bank Transfer', transactionReference: `DEMO-${i + 1}`
    });
  }
}
await Activity.insertMany([
  { business: business._id, type: 'seed', title: 'Demo workspace initialized' },
  { business: business._id, type: 'invoice', title: 'Demo invoices created' }
]);

console.log(`Seed complete: demo@billtrack.app / ${demoPassword}`);
await mongoose.disconnect();
