import mongoose from 'mongoose';

const businessSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, trim: true, lowercase: true },
  phone: { type: String, trim: true },
  address: { type: String, trim: true },
  currency: { type: String, default: 'INR' }
}, { timestamps: true });

export default mongoose.model('Business', businessSchema);
