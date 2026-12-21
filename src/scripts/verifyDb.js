import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import { Product } from '../models/Product.js';

async function verifyDatabase() {
  try {
    await connectDB();
    console.log('\n========================================');
    console.log('🔍 AURA ENGINE DATABASE VERIFICATION');
    console.log('========================================\n');

    // 1. Total Document Count
    const totalCount = await Product.countDocuments();
    console.log(`📦 Total Documents: ${totalCount.toLocaleString()} (Expected: 50,000)`);
    if (totalCount !== 50000) {
      console.warn(`⚠️ Warning: Document count is ${totalCount}, expected 50000.`);
    }

    // 2. Active Indexes
    const indexes = await Product.collection.indexes();
    console.log('\n📇 Active Indexes:');
    indexes.forEach((idx) => {
      console.log(`   - ${idx.name}:`, JSON.stringify(idx.key));
    });

    // 3. Data Integrity Sanity Checks
    console.log('\n🛡️ Data Integrity Sanity Checks:');
    const invalidPriceCost = await Product.countDocuments({ $expr: { $lt: ['$price', '$cost'] } });
    console.log(`   - price < cost count (Must be 0)     : ${invalidPriceCost}`);

    const negativeStock = await Product.countDocuments({ stockQuantity: { $lt: 0 } });
    console.log(`   - stockQuantity < 0 count (Must be 0): ${negativeStock}`);

    const outOfStockCount = await Product.countDocuments({ stockQuantity: 0 });
    console.log(`   - Out-of-stock products (stock == 0) : ${outOfStockCount}`);

    const lowStockCount = await Product.countDocuments({ stockQuantity: { $gt: 0, $lt: 20 } });
    console.log(`   - Low-stock products (1 - 19)        : ${lowStockCount}`);

    // Check duplicate SKUs by aggregating
    const duplicates = await Product.aggregate([
      { $group: { _id: '$sku', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: 'duplicateCount' },
    ]);
    const duplicateSKUs = duplicates.length > 0 ? duplicates[0].duplicateCount : 0;
    console.log(`   - Duplicate SKUs count (Must be 0)   : ${duplicateSKUs}`);

    // Sample match counts for keyword queries
    const laptopMatches = await Product.countDocuments({ productName: /laptop/i });
    const audioMatches = await Product.countDocuments({ productName: /audio/i });
    console.log(`   - Sample search '/laptop/i' matches  : ${laptopMatches}`);
    console.log(`   - Sample search '/audio/i' matches   : ${audioMatches}`);

    // 4. Query Execution Stats & Performance Explain
    console.log('\n🚀 Query Performance & Execution Stats (.explain("executionStats")):\n');

    // Query 1: Exact SKU lookup
    const q1 = await Product.findOne({ sku: 'AURA-025000' }).explain('executionStats');
    printExplainResult('1. Exact SKU Lookup ({ sku: "AURA-025000" })', q1);

    // Query 2: Category + sort by price descending
    const q2 = await Product.find({ category: 'Electronics' })
      .sort({ price: -1 })
      .limit(50)
      .explain('executionStats');
    printExplainResult('2. Category Filter + Sort ({ category: "Electronics" }, sort: { price: -1 })', q2);

    // Query 3: Low stock query (stock < 20 sorted by stock ascending, limit 10)
    const q3 = await Product.find({ stockQuantity: { $lt: 20 } })
      .sort({ stockQuantity: 1 })
      .limit(10)
      .explain('executionStats');
    printExplainResult('3. Low Stock Query ({ stockQuantity: { $lt: 20 } }, sort: { stockQuantity: 1 })', q3);

    // Query 4: Product name regex search query
    const q4 = await Product.find({ productName: /laptop/i })
      .limit(10)
      .explain('executionStats');
    printExplainResult('4. Product Name Regex Search ({ productName: /laptop/i })', q4);

    console.log('========================================');
    console.log('✅ Verification Completed Successfully');
    console.log('========================================\n');

  } catch (error) {
    console.error('❌ Verification failed:', error);
    process.exit(1);
  } finally {
    await disconnectDB();
  }
}

function printExplainResult(title, explainObj) {
  const stats = explainObj.executionStats || {};
  const queryPlanner = explainObj.queryPlanner || {};

  // Extract winning plan stage recursively or directly
  const winningPlan = queryPlanner.winningPlan || {};
  const stage = winningPlan.stage || winningPlan.inputStage?.stage || 'UNKNOWN';
  const totalDocsExamined = stats.totalDocsExamined ?? 'N/A';
  const nReturned = stats.nReturned ?? 'N/A';
  const executionTimeMillis = stats.executionTimeMillis ?? 'N/A';

  console.log(`   📌 ${title}`);
  console.log(`      - Winning Stage        : ${stage}`);
  console.log(`      - Documents Examined   : ${totalDocsExamined}`);
  console.log(`      - Documents Returned   : ${nReturned}`);
  console.log(`      - Execution Time (ms)  : ${executionTimeMillis}ms\n`);
}

verifyDatabase();
