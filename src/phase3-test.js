import 'dotenv/config';
import http from 'http';
import mongoose from 'mongoose';
import createApp from './app.js';
import { connectDB, disconnectDB } from './config/db.js';

const PORT = process.env.PORT || 5000;

async function runTests() {
  console.log('\n========================================');
  console.log('🚀 PHASE 3 ENDPOINT VERIFICATION TESTS');
  console.log('========================================\n');

  await connectDB();

  const app = createApp();
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`   Server started on port ${PORT}\n`);

  const tests = [
    { name: 'GET /health', url: `http://localhost:${PORT}/health` },
    { name: 'GET /api/analytics (no filter)', url: `http://localhost:${PORT}/api/analytics` },
    { name: 'GET /api/analytics?category=electronics', url: `http://localhost:${PORT}/api/analytics?category=electronics` },
    { name: 'GET /api/analytics?category=audio%20%26%20accessories', url: `http://localhost:${PORT}/api/analytics?category=audio%20%26%20accessories` },
    { name: 'GET /api/analytics?category=zzznomatch999 (zero-match)', url: `http://localhost:${PORT}/api/analytics?category=zzznomatch999` },
    { name: 'GET /api/inventory?page=1&limit=50', url: `http://localhost:${PORT}/api/inventory?page=1&limit=50` },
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
    } else if (test.name.startsWith('GET /api/analytics')) {
      if (test.name.includes('zero-match')) {
        console.log(`   summary: ${JSON.stringify(body.summary)}`);
        console.log(`   restockPriority length: ${body.restockPriority?.length}`);
        console.log(`   categoryValuation: ${JSON.stringify(body.categoryValuation)}`);
      } else {
        console.log(`   summary:`);
        console.log(`     - totalSkus: ${body.summary?.totalSkus}`);
        console.log(`     - totalInventoryValue: ${body.summary?.totalInventoryValue}`);
        console.log(`     - totalInventoryCost: ${body.summary?.totalInventoryCost}`);
        console.log(`     - outOfStockItems: ${body.summary?.outOfStockItems}`);
        console.log(`     - lowStockItems: ${body.summary?.lowStockItems}`);
        console.log(`   restockPriority items: ${body.restockPriority?.length}`);
        if (body.restockPriority?.length > 0) {
          console.log(`   Low stock sample: ${body.restockPriority[0]?.sku} (${body.restockPriority[0]?.stockQuantity} units)`);
        }
        console.log(`   categoryValuation categories: ${body.categoryValuation?.map(c => c.category).join(', ')}`);
        if (body.categoryValuation?.[0]) {
          console.log(`   Top category value: ${body.categoryValuation[0].category} (${body.categoryValuation[0].totalValue})`);
          console.log(`   Top category %: ${(body.categoryValuation[0].percentageShare * 100).toFixed(2)}%`);
        }
        console.log(`   meta.categoryFilter: ${body.meta?.categoryFilter}`);
      }
    } else if (test.name.startsWith('GET /api/inventory')) {
      console.log(`   totalRecords: ${body.pagination?.totalRecords}, currentPage: ${body.pagination?.currentPage}`);
      console.log(`   Sample SKU: ${body.data?.[0]?.sku || 'N/A'}`);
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