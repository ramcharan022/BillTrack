import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  business: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
  amount: { type: Number, required: true, min: 0.01 },
  paymentDate: { type: Date, required: true },
  paymentMethod: { type: String, required: true, trim: true },
  transactionReference: { type: String, trim: true }
}, { timestamps: true });

export default mongoose.model('Payment', paymentSchema);
