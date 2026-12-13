import mongoose from 'mongoose';
import app from './app.js';

const port = Number(process.env.PORT || 5000);
if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is required');
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is required');
  process.exit(1);
}
mongoose.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 10000
})
  .then(() => {
    app.listen(port, '0.0.0.0', () => console.log(`BillTrack API listening on port ${port}`));
  })
  .catch(error => {
    console.error('MongoDB connection failed:', error.name || 'DatabaseError');
    process.exit(1);
  });
