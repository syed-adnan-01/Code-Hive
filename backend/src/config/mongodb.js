import mongoose from 'mongoose';

let isMongoConnected = false;

export const connectMongoDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log('ℹ️ MONGODB_URI not set. Running in memory-only mode.');
    return;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    isMongoConnected = true;
    console.log('✅ MongoDB connected successfully');
  } catch (err) {
    isMongoConnected = false;
    console.warn('⚠️ MongoDB connection failed:', err.message);
  }
};

export const getIsMongoConnected = () => isMongoConnected && mongoose.connection.readyState === 1;

export default mongoose;
