const express = require('express');
const Product = require('../models/Product');
const SalesData = require('../models/SalesData');
const redis = require('../config/redis');
const router = express.Router();

// GET /api/products - All products with sales stats
router.get('/', async (req, res) => {
  try {
    const cacheKey = 'products:all';
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const products = await Product.find().sort({ category: 1, name: 1 });

    // Get sales performance per product (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const salesStats = await SalesData.aggregate([
      { $match: { date: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: '$product',
          totalRevenue: { $sum: '$revenue' },
          totalOrders: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
          avgOrderValue: { $avg: '$revenue' },
        },
      },
    ]);

    const statsMap = {};
    salesStats.forEach(s => { statsMap[s._id] = s; });

    const result = products.map(p => ({
      ...p.toObject(),
      salesStats: statsMap[p.name] || { totalRevenue: 0, totalOrders: 0, totalQuantity: 0, avgOrderValue: 0 },
    }));

    await redis.setex(cacheKey, 300, JSON.stringify(result));
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/products/:id - Single product with detailed stats
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    // Monthly revenue trend for this product
    const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
    const monthlyTrend = await SalesData.aggregate([
      { $match: { product: product.name, date: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
          revenue: { $sum: '$revenue' },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    // Top regions for this product
    const topRegions = await SalesData.aggregate([
      { $match: { product: product.name, date: { $gte: sixMonthsAgo } } },
      { $group: { _id: '$region', revenue: { $sum: '$revenue' }, orders: { $sum: 1 } } },
      { $sort: { revenue: -1 } },
      { $limit: 5 },
    ]);

    res.json({ product, monthlyTrend, topRegions });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
