import 'dotenv/config';
import { faker } from '@faker-js/faker';
import { connectDB, disconnectDB } from '../config/db.js';
import { Product } from '../models/Product.js';

const TOTAL_RECORDS = 50000;
const BATCH_SIZE = 2500;

const CATEGORIES = [
  'Electronics',
  'Audio & Accessories',
  'Computers & Laptops',
  'Apparel',
  'Home & Kitchen',
  'Office Supplies',
  'Industrial',
  'Health & Personal Care',
];

// Seed recognizable keywords for demo query guarantee
const KEYWORD_ITEMS = [
  { name: 'Ultra HD Laptop Pro 15', category: 'Computers & Laptops' },
  { name: 'Business Ultrabook 14', category: 'Computers & Laptops' },
  { name: 'Wireless Headphones ANC', category: 'Audio & Accessories' },
  { name: 'Bluetooth Earbuds Audio Elite', category: 'Audio & Accessories' },
  { name: '4K Ultra Monitor 27', category: 'Electronics' },
  { name: 'Mechanical Gaming Keyboard', category: 'Computers & Laptops' },
  { name: 'Gigabit Wi-Fi 6 Router', category: 'Electronics' },
  { name: 'Waterproof Winter Jacket', category: 'Apparel' },
  { name: 'Cordless Power Drill 20V', category: 'Industrial' },
];

function generateProductName(category, index) {
  // Inject guaranteed keywords for specific indices to ensure robust test queries
  if (index < KEYWORD_ITEMS.length) {
    return KEYWORD_ITEMS[index].name;
  }

  switch (category) {
    case 'Electronics':
      return `${faker.commerce.productAdjective()} ${faker.helpers.arrayElement(['Smart TV', 'Digital Camera', 'Power Bank', 'LED Projector', 'Smart Hub'])} ${faker.string.alphanumeric(4).toUpperCase()}`;
    case 'Audio & Accessories':
      return `${faker.commerce.productAdjective()} ${faker.helpers.arrayElement(['Soundbar', 'Wireless Speaker', 'Studio Microphone', 'Headset', 'Audio Receiver'])}`;
    case 'Computers & Laptops':
      return `${faker.commerce.productAdjective()} ${faker.helpers.arrayElement(['Gaming Laptop', 'Desktop Workstation', 'Docking Station', 'External SSD', 'Graphics Card'])}`;
    case 'Apparel':
      return `${faker.commerce.productAdjective()} ${faker.helpers.arrayElement(['Running Shoes', 'Cotton Hoodie', 'Denim Jeans', 'Performance Tee', 'Leather Belt'])}`;
    case 'Home & Kitchen':
      return `${faker.commerce.productAdjective()} ${faker.helpers.arrayElement(['Coffee Maker', 'Air Fryer', 'Blender', 'Toaster Oven', 'Electric Kettle'])}`;
    case 'Office Supplies':
      return `${faker.commerce.productAdjective()} ${faker.helpers.arrayElement(['Ergonomic Chair', 'Standing Desk', 'Paper Shredder', 'Desk Lamp', 'Whiteboard'])}`;
    case 'Industrial':
      return `${faker.commerce.productAdjective()} ${faker.helpers.arrayElement(['Safety Helmet', 'Heavy Duty Caster', 'Digital Multimeter', 'Hydraulic Jack', 'Tool Box'])}`;
    case 'Health & Personal Care':
      return `${faker.commerce.productAdjective()} ${faker.helpers.arrayElement(['Massage Gun', 'Electric Toothbrush', 'Digital Thermometer', 'Air Purifier', 'Humidifier'])}`;
    default:
      return `${faker.commerce.productName()} ${faker.string.alphanumeric(4).toUpperCase()}`;
  }
}

async function seedDatabase() {
  const startTime = Date.now();
  const resetFlag = process.argv.includes('--reset');

  try {
    await connectDB();

    // Check existing records
    const existingCount = await Product.countDocuments({ sku: /^AURA-/ });

    if (existingCount > 0) {
      if (!resetFlag) {
        console.log(`\n⚠️ Found ${existingCount} existing 'AURA-' products in the database.`);
        console.log(`ℹ️ Aborting to prevent duplicates. Run with '--reset' to clear and re-seed:`);
        console.log(`   npm run seed:reset\n`);
        process.exit(0);
      } else {
        console.log(`\n🗑️ '--reset' flag detected. Deleting existing 'AURA-' products...`);
        await Product.deleteMany({ sku: /^AURA-/ });
        console.log(`🧹 Existing records cleared.`);
      }
    }

    console.log(`\n🌱 Starting deterministic seeding of ${TOTAL_RECORDS.toLocaleString()} products (Batch size: ${BATCH_SIZE})...`);

    // Use deterministic Faker seed
    faker.seed(2026);

    let insertedTotal = 0;
    const categoryCounts = {};
    let outOfStockCount = 0;
    let lowStockCount = 0;

    for (let i = 0; i < TOTAL_RECORDS; i += BATCH_SIZE) {
      const batch = [];
      const currentBatchSize = Math.min(BATCH_SIZE, TOTAL_RECORDS - i);

      for (let j = 0; j < currentBatchSize; j++) {
        const globalIndex = i + j;
        const skuNum = globalIndex + 1;
        const sku = `AURA-${String(skuNum).padStart(6, '0')}`;

        // Category selection (match keyword items' category if applicable)
        let category;
        if (globalIndex < KEYWORD_ITEMS.length) {
          category = KEYWORD_ITEMS[globalIndex].category;
        } else {
          category = faker.helpers.arrayElement(CATEGORIES);
        }

        categoryCounts[category] = (categoryCounts[category] || 0) + 1;

        const productName = generateProductName(category, globalIndex);
        const cost = Number(faker.commerce.price({ min: 10, max: 800, dec: 2 }));
        const marginMultiplier = faker.number.float({ min: 1.15, max: 1.85, fractionDigits: 2 });
        const price = Number((cost * marginMultiplier).toFixed(2));

        // ~5% out of stock (0), ~10% low stock (1-19), ~85% normal stock (20-500)
        let stockQuantity;
        const stockRoll = faker.number.float({ min: 0, max: 100 });
        if (stockRoll < 5) {
          stockQuantity = 0;
          outOfStockCount++;
        } else if (stockRoll < 15) {
          stockQuantity = faker.number.int({ min: 1, max: 19 });
          lowStockCount++;
        } else {
          stockQuantity = faker.number.int({ min: 20, max: 500 });
        }

        const reorderLevel = faker.number.int({ min: 10, max: 50 });
        const daysAgo = faker.number.int({ min: 0, max: 90 });
        const lastUpdated = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);

        batch.push({
          sku,
          productName,
          category,
          price,
          cost,
          stockQuantity,
          reorderLevel,
          lastUpdated,
        });
      }

      // Insert batch without ordered:true for max performance
      await Product.insertMany(batch, { ordered: false });
      insertedTotal += batch.length;
      process.stdout.write(`⏳ Inserted ${insertedTotal.toLocaleString()} / ${TOTAL_RECORDS.toLocaleString()} products...\r`);
    }

    console.log(`\n✨ Successfully inserted ${insertedTotal.toLocaleString()} documents.`);

    // Build indexes cleanly after bulk insert for maximum speed
    console.log(`⚡ Synchronizing and building indexes via Product.syncIndexes()...`);
    await Product.syncIndexes();
    console.log(`✅ Indexes successfully synchronized.`);

    const elapsedSeconds = ((Date.now() - startTime) / 1000).toFixed(2);
    const finalCount = await Product.countDocuments();

    console.log('\n📊 SEED SUMMARY REPORT:');
    console.log(`----------------------------------------`);
    console.log(`⏱️ Total Elapsed Time : ${elapsedSeconds} seconds`);
    console.log(`📦 Final Document Count : ${finalCount.toLocaleString()}`);
    console.log(`🚫 Out-of-Stock Products: ${outOfStockCount.toLocaleString()} (~${((outOfStockCount / TOTAL_RECORDS) * 100).toFixed(1)}%)`);
    console.log(`⚠️ Low-Stock Products   : ${lowStockCount.toLocaleString()} (~${((lowStockCount / TOTAL_RECORDS) * 100).toFixed(1)}%)`);
    console.log(`\n📂 Category Distribution:`);
    for (const [cat, count] of Object.entries(categoryCounts)) {
      console.log(`   - ${cat.padEnd(28)}: ${count.toLocaleString()}`);
    }
    console.log(`----------------------------------------\n`);

  } catch (error) {
    console.error(`❌ Seeding failed:`, error);
    process.exit(1);
  } finally {
    await disconnectDB();
  }
}

seedDatabase();
