import 'dotenv/config';
import http from 'http';
import mongoose from 'mongoose';
import createApp from './app.js';
import { connectDB, disconnectDB } from './config/db.js';

const PORT = process.env.PORT || 5000;

async function runTests() {
  console.log('\n========================================');
  console.log('🚀 PHASE 2 ENDPOINT VERIFICATION TESTS');
  console.log('========================================\n');

  await connectDB();

  const app = createApp();
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`   Server started on port ${PORT}\n`);

  const tests = [
    { name: 'GET /health', url: `http://localhost:${PORT}/health` },
    { name: 'GET /api/inventory?page=1&limit=50', url: `http://localhost:${PORT}/api/inventory?page=1&limit=50` },
    { name: 'GET /api/inventory?search=laptop&limit=5', url: `http://localhost:${PORT}/api/inventory?search=laptop&limit=5` },
    { name: 'GET /api/inventory?search=wireless&limit=5 (case-insensitive)', url: `http://localhost:${PORT}/api/inventory?search=wireless&limit=5` },
    { name: 'GET /api/inventory?page=1&limit=50&search=audio&category=audio%20%26%20accessories&sort=-price', url: `http://localhost:${PORT}/api/inventory?page=1&limit=50&search=audio&category=audio%20%26%20accessories&sort=-price` },
    { name: 'GET /api/inventory?search=laptop&category=computers%20%26%20laptops&sort=-price', url: `http://localhost:${PORT}/api/inventory?search=laptop&category=computers%20%26%20laptops&sort=-price` },
    { name: 'GET /api/inventory?search=zzznomatch999&limit=5 (zero-match)', url: `http://localhost:${PORT}/api/inventory?search=zzznomatch999&limit=5` },
    { name: 'GET /api/inventory?minPrice=100&maxPrice=500&limit=5', url: `http://localhost:${PORT}/api/inventory?minPrice=100&maxPrice=500&limit=5` },
    { name: 'GET /api/inventory?maxStock=19&sort=stockQuantity&limit=10 (low stock)', url: `http://localhost:${PORT}/api/inventory?maxStock=19&sort=stockQuantity&limit=10` },
  ];

  for (const test of tests) {
    const start = Date.now();
    const result = await new Promise((resolve) => {
      http.get(test.url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          resolve({ status: res.statusCode, data, elapsed: Date.now() - start });
        });
      }).on('error', (err) => {
        resolve({ status: 0, error: err.message, elapsed: Date.now() - start });
      });
    });

    if (result.status === 0) {
      console.log(`❌ ${test.name}`);
      console.log(`   Error: ${result.error}`);
      continue;
    }

    const body = JSON.parse(result.data);
    console.log(`✅ ${test.name}`);
    console.log(`   Status: ${result.status} | Time: ${result.elapsed}ms`);

    if (test.name.startsWith('GET /health')) {
      console.log(`   Response: ${JSON.stringify(body)}`);
    } else if (test.name.includes('zero-match')) {
      console.log(`   totalRecords: ${body.pagination?.totalRecords}, data length: ${body.data?.length}`);
    } else if (test.name.startsWith('GET /api/inventory')) {
      console.log(`   totalRecords: ${body.pagination?.totalRecords}, currentPage: ${body.pagination?.currentPage}`);
      console.log(`   hasNextPage: ${body.pagination?.hasNextPage}`);
      if (body.data?.length > 0) {
        console.log(`   Sample SKU: ${body.data[0].sku}, Product: ${body.data[0].productName}`);
      }
    }
    console.log();
  }

  // Graceful shutdown
  await new Promise((resolve) => {
    console.log('   📡 Shutting down test server...');
    server.close(() => resolve());
    disconnectDB();
  });

  console.log('========================================\n');
}

runTests().catch(async (err) => {
  console.error('❌ Test failed:', err);
  await disconnectDB();
  process.exit(1);
});