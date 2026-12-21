import 'dotenv/config';
import http from 'http';
import createApp from './app.js';
import { connectDB, disconnectDB } from './config/db.js';

const PORT = process.env.PORT || 5000;

// Connect to MongoDB
await connectDB();

const app = createApp();

// Create HTTP server
const server = http.createServer(app);

server.listen(PORT, () => {
  console.log(`🚀 Aura Engine API listening on port ${PORT}`);
  console.log(`   Health Check: http://localhost:${PORT}/health`);
  console.log(`   Inventory API: http://localhost:${PORT}/api/inventory`);
});

// Graceful shutdown: SIGINT (Ctrl+C) and SIGTERM (container stop)
const gracefulShutdown = () => {
  console.log('\n👋 Received shutdown signal, closing gracefully...');
  server.close(() => {
    console.log('   HTTP server closed.');
    disconnectDB()
      .then(() => {
        console.log('   MongoDB disconnected.');
        process.exit(0);
      })
      .catch(() => {
        console.error('   MongoDB disconnect error.');
        process.exit(1);
      });
  });
};

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);