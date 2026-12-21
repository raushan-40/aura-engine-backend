import mongoose from 'mongoose';

/**
 * Connect to MongoDB database using Mongoose.
 * Fail fast if MONGODB_URI is missing.
 * Masks credentials when logging connection host/name.
 */
export async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) {
    console.error('❌ MONGODB_URI is missing in environment variables.');
    process.exit(1);
  }

  // Set modern Mongoose options
  mongoose.set('strictQuery', true);

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });

    // Mask credentials in connection string for safe logging
    const maskedUri = conn.connection.host
      ? `${conn.connection.host}:${conn.connection.port}/${conn.connection.name}`
      : uri.replace(/\/\/[^:]+:[^@]+@/, '//***:***@');

    console.log(`✅ MongoDB Connected: ${maskedUri}`);
    return conn;
  } catch (error) {
    console.error(`❌ MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
}

/**
 * Disconnect from MongoDB database.
 */
export async function disconnectDB() {
  await mongoose.disconnect();
  console.log('🔌 MongoDB Disconnected.');
}
