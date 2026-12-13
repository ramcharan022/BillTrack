import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema({
  description: { type: String, required: true },
  quantity: { type: Number, required: true, min: 0.01 },
  unitPrice: { type: Number, required: true, min: 0 }
}, { _id: false });

const invoiceSchema = new mongoose.Schema({
  business: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
  invoiceNumber: { type: String, required: true },
  clientSnapshot: {
    name: String, email: String, company: String, address: String
  },
  invoiceDate: { type: Date, required: true },
  dueDate: { type: Date, required: true },
  items: { type: [itemSchema], validate: v => v.length > 0, required: true },
  taxPercentage: { type: Number, default: 0, min: 0, max: 100 },
  discount: { type: Number, default: 0, min: 0 },
  subtotal: { type: Number, required: true, min: 0 },
  taxAmount: { type: Number, required: true, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  amountPaid: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'], default: 'Draft' },
  notes: { type: String, default: '' },
  publicShareTokenHash: { type: String, default: null, select: false, index: { sparse: true } },
  publicShareCreatedAt: { type: Date, default: null },
  publicShareRevokedAt: { type: Date, default: null }
}, { timestamps: true });

invoiceSchema.index({ business: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ business: 1, status: 1, dueDate: 1 });
export default mongoose.model('Invoice', invoiceSchema);
