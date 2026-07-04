const mongoose = require('mongoose');
const SalesData = require('./models/SalesData');
const { generateSalesData, generateKPIData, generateUsers } = require('./data/dummyData');
const User = require('./models/User');
const KPI = require('./models/KPI');

/**
 * Auto-seed database with dummy data if empty.
 * Called on server startup.
 */
async function autoSeed() {
  try {
    const count = await SalesData.countDocuments();
    if (count > 0) {
      console.log(`📊 Database already has ${count} records. Skipping auto-seed.`);
      return;
    }

    console.log('📊 Empty database detected. Auto-seeding dummy data...');

    // Create users
    const usersData = generateUsers();
    for (const userData of usersData) {
      const exists = await User.findOne({ email: userData.email });
      if (!exists) {
        await User.create(userData);
      }
    }
    console.log(`👥 Users ready.`);

    // Generate sales data
    const salesRecords = generateSalesData();
    const batchSize = 500;
    for (let i = 0; i < salesRecords.length; i += batchSize) {
      await SalesData.insertMany(salesRecords.slice(i, i + batchSize));
    }
    console.log(`✅ Auto-seeded ${salesRecords.length} sales records.`);

    // KPIs
    const kpisData = generateKPIData();
    await KPI.create(kpisData);
    console.log(`✅ Auto-seeded KPI data.`);

  } catch (error) {
    console.error('Auto-seed error:', error.message);
  }
}

module.exports = autoSeed;
