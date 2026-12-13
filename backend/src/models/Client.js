import mongoose from 'mongoose';

const clientSchema = new mongoose.Schema({
  business: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  company: { type: String, trim: true },
  address: { type: String, trim: true },
  phone: { type: String, trim: true }
}, { timestamps: true });

clientSchema.index({ business: 1, email: 1 });
export default mongoose.model('Client', clientSchema);
