/**
 * Phase 4 Verification Test Script for Aura Engine
 * Tests validation middleware, CRUD endpoints, and error handling
 */
import 'dotenv/config';
import http from 'http';
import mongoose from 'mongoose';
import createApp from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { Product } from './models/Product.js';

const PORT = process.env.PORT || 5001;

// Test helper for making HTTP requests
function httpRequest(method, url, body = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };

    const req = http.request(url, options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => { responseData += chunk; });
      res.on('end', () => {
        try {
          const jsonData = JSON.parse(responseData);
          resolve({ status: res.statusCode, data: jsonData });
        } catch (e) {
          resolve({ status: res.statusCode, data: responseData });
        }
      });
    });

    req.on('error', (err) => reject(err));
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('\n========================================');
  console.log('PHASE 4 VERIFICATION TESTS');
  console.log('========================================\n');

  await connectDB();

  const app = createApp();
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`   Server started on port ${PORT}\n`);

  const baseUrl = `http://localhost:${PORT}`;
  const TEST_SKU = 'AURATEST-999999';
  let testProductId = null;
  let passCount = 0;
  let failCount = 0;

  function test(name, fn) {
    return fn().then(() => {
      console.log(`✅ ${name}`);
      passCount++;
      return true;
    }).catch((err) => {
      console.log(`❌ ${name}`);
      console.log(`   Error: ${err.message || err}`);
      failCount++;
      return false;
    });
  }

  // Run tests sequentially to avoid race conditions
  // Test 1: POST with price < cost → expect 400
  await test('POST /api/inventory with price < cost → 400', async () => {
    const res = await httpRequest('POST', `${baseUrl}/api/inventory`, {
      sku: 'TEST-001',
      productName: 'Test Product 1',
      category: 'Electronics',
      price: 10,
      cost: 20,
      stockQuantity: 5,
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    if (!res.data.error?.details?.some(d => d.field === 'price')) {
      throw new Error('Missing price field in error details');
    }
  });

  // Test 2: POST with negative stockQuantity → expect 400
  await test('POST /api/inventory with negative stockQuantity → 400', async () => {
    const res = await httpRequest('POST', `${baseUrl}/api/inventory`, {
      sku: 'TEST-002',
      productName: 'Test Product 2',
      category: 'Electronics',
      price: 100,
      cost: 50,
      stockQuantity: -5,
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
  });

  // Test 3: POST with invalid category → expect 400
  await test('POST /api/inventory with invalid category → 400', async () => {
    const res = await httpRequest('POST', `${baseUrl}/api/inventory`, {
      sku: 'TEST-003',
      productName: 'Test Product 3',
      category: 'InvalidCategory',
      price: 100,
      cost: 50,
      stockQuantity: 5,
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    if (!res.data.error?.details?.some(d => d.field === 'category')) {
      throw new Error('Missing category field in error details');
    }
  });

  // Test 4: POST with valid unique SKU → expect 201
  await test('POST /api/inventory with valid unique SKU → 201', async () => {
    const res = await httpRequest('POST', `${baseUrl}/api/inventory`, {
      sku: TEST_SKU,
      productName: 'Test Product 999999',
      category: 'Electronics',
      price: 299.99,
      cost: 149.99,
      stockQuantity: 10,
      reorderLevel: 5,
    });
    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
    if (res.data.data?.sku !== TEST_SKU) throw new Error('SKU mismatch in response');
    testProductId = res.data.data._id;
    console.log(`   Created product ID: ${testProductId}`);
  });

  // Test 5: POST duplicate SKU → expect 409
  await test('POST duplicate SKU → 409 Conflict', async () => {
    const res = await httpRequest('POST', `${baseUrl}/api/inventory`, {
      sku: TEST_SKU,
      productName: 'Duplicate Product',
      category: 'Electronics',
      price: 99.99,
      cost: 49.99,
      stockQuantity: 5,
    });
    if (res.status !== 409) throw new Error(`Expected 409, got ${res.status}`);
  });

  // Test 6: PUT with invalid ObjectId → expect 400
  await test('PUT /api/inventory:not-a-valid-id → 400', async () => {
    const res = await httpRequest('PUT', `${baseUrl}/api/inventory/not-a-valid-id`, {
      stockQuantity: 50,
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    if (!res.data.error?.message?.includes('Invalid')) {
      throw new Error('Missing "Invalid" in error message');
    }
  });

  // Test 7: GET valid product → 200
  await test('GET /api/inventory/:id → 200', async () => {
    if (!testProductId) throw new Error('testProductId is undefined');
    const res = await httpRequest('GET', `${baseUrl}/api/inventory/${testProductId}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.data.data?.sku !== TEST_SKU) throw new Error('SKU mismatch in product');
  });

  // Test 8: PUT partial update with price < cost → expect 400
  await test('PUT partial update with price < existing cost → 400', async () => {
    const res = await httpRequest('PUT', `${baseUrl}/api/inventory/${testProductId}`, {
      price: 50, // cost is 149.99, price becomes 50 < cost
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
  });

  // Test 9: PUT partial update with negative stockQuantity → expect 400
  await test('PUT partial update with negative stockQuantity → 400', async () => {
    const res = await httpRequest('PUT', `${baseUrl}/api/inventory/${testProductId}`, {
      stockQuantity: -1,
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
  });

  // Test 10: PUT valid update → 200
  await test('PUT valid update → 200', async () => {
    const res = await httpRequest('PUT', `${baseUrl}/api/inventory/${testProductId}`, {
      price: 399.99,
      stockQuantity: 25,
    });
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
    if (!res.data.data?.lastUpdated) throw new Error('Missing lastUpdated in response');
  });

  // Test 11: GET non-existent product → 404
  const fakeId = new mongoose.Types.ObjectId().toString();
  await test('GET /api/inventory:nonexistent → 404', async () => {
    const res = await httpRequest('GET', `${baseUrl}/api/inventory/${fakeId}`);
    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  // Test 12: DELETE valid product → 200
  await test('DELETE /api/inventory/:id → 200', async () => {
    if (!testProductId) throw new Error('testProductId is undefined');
    const res = await httpRequest('DELETE', `${baseUrl}/api/inventory/${testProductId}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    testProductId = null;
  });

  // Verify 50,000 products still exist
  console.log('\nVerifying product count...');
  const count = await Product.countDocuments();
  const countTest = () => {
    if (count === 50000) {
      console.log(`✅ Product count = 50,000`);
      passCount++;
      return true;
    } else {
      console.log(`❌ Product count = ${count} (expected 50,000)`);
      failCount++;
      return false;
    }
  };
  await countTest();

  // Performance test: GET /api/inventory?search=laptop&limit=5
  console.log('\nPerformance tests...');
  const startPerf = Date.now();
  const perfRes = await httpRequest('GET', `${baseUrl}/api/inventory?search=laptop&limit=5`);
  const perfTime = Date.now() - startPerf;
  if (perfRes.status === 200 && perfTime < 500) {
    console.log(`✅ GET /api/inventory?search=laptop&limit=5 latency < 500ms (${perfTime}ms)`);
    passCount++;
  } else {
    console.log(`❌ GET /api/inventory latency check failed (${perfTime}ms)`);
    failCount++;
  }

  // Performance test: GET /api/analytics
  const startAnalytics = Date.now();
  const analyticsRes = await httpRequest('GET', `${baseUrl}/api/analytics`);
  const analyticsTime = Date.now() - startAnalytics;
  if (analyticsRes.status === 200 && analyticsTime < 500) {
    console.log(`✅ GET /api/analytics latency < 500ms (${analyticsTime}ms)`);
    passCount++;
  } else {
    console.log(`❌ GET /api/analytics latency check failed (${analyticsTime}ms)`);
    failCount++;
  }

  // Test GET /
  const rootRes = await httpRequest('GET', `${baseUrl}/`);
  if (rootRes.status === 200 && rootRes.data.service === 'Aura Engine API' && rootRes.data.endpoints) {
    console.log(`✅ GET / API info endpoint → 200`);
    passCount++;
  } else {
    console.log(`❌ GET / API info endpoint failed`);
    failCount++;
  }

  // Graceful shutdown
  await new Promise((resolve) => {
    console.log('\n   Shutting down test server...');
    server.close(() => resolve());
    disconnectDB();
  });

  // Summary
  console.log('\n========================================');
  console.log('📊 TEST SUMMARY');
  console.log('========================================');
  console.log(`   Total:  ${passCount + failCount}`);
  console.log(`   ✅ Pass: ${passCount}`);
  console.log(`   ❌ Fail: ${failCount}`);
  console.log('\n');

  if (failCount === 0) {
    console.log('🎉 All Phase 4 tests passed!');
    process.exit(0);
  } else {
    console.log('⚠️ Some tests failed. Check results above.');
    process.exit(1);
  }
}

runTests().catch(async (err) => {
  console.error('❌ Test failed:', err);
  await disconnectDB();
  process.exit(1);
});