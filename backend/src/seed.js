const mongoose = require('mongoose');
const SalesData = require('./models/SalesData');
const User = require('./models/User');
const KPI = require('./models/KPI');
const Product = require('./models/Product');
const { generateSalesData, generateKPIData, generateUsers } = require('./data/dummyData');
const productCatalog = require('./data/productCatalog');
const redis = require('./config/redis');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://admin:securepass123@localhost:27017/business_analytics?authSource=admin';

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI, { maxPoolSize: 5 });
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║   Business Dashboard - Database Seeder       ║');
    console.log('╚══════════════════════════════════════════════╝');
    console.log('\n🔗 Connected to MongoDB');

    // Clear existing data
    await SalesData.deleteMany({});
    await User.deleteMany({});
    await KPI.deleteMany({});
    await Product.deleteMany({});
    console.log('🗑️  Cleared existing data.');

    // Create users
    const usersData = generateUsers();
    const users = [];
    for (const userData of usersData) {
      const user = await User.create(userData);
      users.push(user);
    }
    console.log(`👥 Created ${users.length} users.`);

    // Generate realistic sales data normalized to ₹50 lakh annual revenue.
    console.log('📊 Generating 1 year of sales data...');
    const salesRecords = generateSalesData();

    // Batch insert for performance
    const batchSize = 500;
    for (let i = 0; i < salesRecords.length; i += batchSize) {
      await SalesData.insertMany(salesRecords.slice(i, i + batchSize));
      process.stdout.write(`\r   Inserted ${Math.min(i + batchSize, salesRecords.length)}/${salesRecords.length} records`);
    }
    console.log(`\n✅ Inserted ${salesRecords.length} sales records.`);

    // Calculate summary stats
    const totalRevenue = salesRecords.reduce((sum, r) => sum + r.revenue, 0);
    const totalProfit = salesRecords.reduce((sum, r) => sum + r.profit, 0);
    const avgOrderValue = Math.round(totalRevenue / salesRecords.length);

    console.log(`\n📈 Data Summary:`);
    console.log(`   Total Revenue: ₹${(totalRevenue / 100000).toFixed(2)} Lakh`);
    console.log(`   Total Profit:  ₹${(totalProfit / 100000).toFixed(2)} Lakh`);
    console.log(`   Total Orders:  ${salesRecords.length}`);
    console.log(`   Avg Order:     ₹${avgOrderValue.toLocaleString()}`);
    console.log(`   Profit Margin: ${((totalProfit / totalRevenue) * 100).toFixed(1)}%`);

    // Create KPIs
    const kpisData = generateKPIData();
    const kpis = await KPI.create(kpisData);
    console.log(`\n📋 Created ${kpis.length} KPI records.`);

    const products = await Product.insertMany(productCatalog);
    console.log(`\n📦 Created ${products.length} product catalog records.`);

    await clearDashboardCache();

    console.log('\n══════════════════════════════════════════════');
    console.log('✅ DATABASE SEEDED SUCCESSFULLY!');
    console.log('══════════════════════════════════════════════');
    console.log('\n🔐 Login Credentials:');
    console.log('┌─────────────────────────────────────────────────────────┐');
    console.log('│ Role     │ Email                            │ Password   │');
    console.log('├─────────────────────────────────────────────────────────┤');
    console.log('│ Admin    │ admin@sawantinfotech.com         │ Admin@123456│');
    console.log('│ Analyst  │ priya.sharma@sawantinfotech.com  │ Analyst@123456│');
    console.log('│ Analyst  │ rahul.patil@sawantinfotech.com   │ Analyst@123456│');
    console.log('│ Viewer   │ sneha.k@sawantinfotech.com       │ Viewer@123456│');
    console.log('│ Demo     │ demo@sawantinfotech.com          │ Demo@123456│');
    console.log('└─────────────────────────────────────────────────────────┘');

    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding error:', error.message);
    process.exit(1);
  }
}

async function clearDashboardCache() {
  const cachePatterns = ['sales:*', 'kpis:*', 'products:*', 'insights:*', 'llm:*'];
  let deleted = 0;

  try {
    for (const pattern of cachePatterns) {
      const keys = await redis.keys(pattern);
      if (keys.length) {
        deleted += await redis.del(...keys);
      }
    }

    console.log(`\n🧹 Cleared ${deleted} cached dashboard entries.`);
  } catch (error) {
    console.warn(`\n⚠️  Cache clear skipped: ${error.message}`);
  } finally {
    redis.disconnect();
  }
}

seed();
