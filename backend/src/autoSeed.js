const SalesData = require('./models/SalesData');
const Product = require('./models/Product');
const { generateSalesData, generateKPIData, generateUsers } = require('./data/dummyData');
const productCatalog = require('./data/productCatalog');
const redis = require('./config/redis');
const User = require('./models/User');
const KPI = require('./models/KPI');

/**
 * Auto-seed database with dummy data if empty.
 * Called on server startup.
 */
async function autoSeed() {
  try {
    const salesCount = await SalesData.countDocuments();
    const kpiCount = await KPI.countDocuments();

    await seedUsers();

    if (salesCount === 0) {
      console.log('📊 Empty sales collection detected. Auto-seeding dummy data...');
      await seedSalesData();
    } else {
      console.log(`📊 Database already has ${salesCount} sales records. Skipping sales auto-seed.`);
    }

    if (kpiCount === 0) {
      await seedKPIs();
    }

    await seedProducts();
    await redis.del('products:all');
  } catch (error) {
    console.error('Auto-seed error:', error.message);
  }
}

async function seedUsers() {
  const usersData = generateUsers();
  let created = 0;

  for (const userData of usersData) {
    const exists = await User.findOne({ email: userData.email });
    if (!exists) {
      await User.create(userData);
      created += 1;
    }
  }

  console.log(created > 0 ? `👥 Created ${created} users.` : '👥 Users already seeded.');
}

async function seedSalesData() {
  const salesRecords = generateSalesData();
  const batchSize = 500;

  for (let i = 0; i < salesRecords.length; i += batchSize) {
    await SalesData.insertMany(salesRecords.slice(i, i + batchSize));
  }

  console.log(`✅ Auto-seeded ${salesRecords.length} sales records.`);
}

async function seedKPIs() {
  const kpisData = generateKPIData();
  await KPI.create(kpisData);
  console.log(`✅ Auto-seeded KPI data.`);
}

async function seedProducts() {
  const result = await Product.bulkWrite(productCatalog.map(product => ({
    updateOne: {
      filter: { name: product.name },
      update: { $setOnInsert: product },
      upsert: true,
    },
  })));

  const insertedCount = result.upsertedCount || 0;
  console.log(insertedCount > 0
    ? `✅ Auto-seeded ${insertedCount} products.`
    : '📦 Product catalog already seeded.');
}

module.exports = autoSeed;
