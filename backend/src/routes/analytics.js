const express = require('express');
const SalesData = require('../models/SalesData');
const KPI = require('../models/KPI');
const redis = require('../config/redis');
const router = express.Router();

// GET /api/analytics/sales - Sales analytics with filters
router.get('/sales', async (req, res) => {
  try {
    const { startDate, endDate, category, region, period = '30' } = req.query;

    const cacheKey = `sales:${startDate || period}:${endDate || 'now'}:${category || 'all'}:${region || 'all'}`;
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const filter = {};
    if (startDate && endDate) {
      filter.date = { $gte: new Date(startDate), $lte: new Date(endDate) };
    } else {
      filter.date = { $gte: new Date(Date.now() - parseInt(period) * 24 * 60 * 60 * 1000) };
    }
    if (category) filter.category = category;
    if (region) filter.region = region;

    const salesData = await SalesData.aggregate([
      { $match: filter },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
          totalRevenue: { $sum: '$revenue' },
          totalProfit: { $sum: '$profit' },
          totalQuantity: { $sum: '$quantity' },
          avgOrderValue: { $avg: '$revenue' },
          orderCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const result = {
      data: salesData,
      summary: {
        totalRevenue: salesData.reduce((sum, d) => sum + d.totalRevenue, 0),
        totalProfit: salesData.reduce((sum, d) => sum + d.totalProfit, 0),
        totalOrders: salesData.reduce((sum, d) => sum + d.orderCount, 0),
        avgDailyRevenue: salesData.length ? salesData.reduce((sum, d) => sum + d.totalRevenue, 0) / salesData.length : 0,
      },
    };

    await redis.setex(cacheKey, 300, JSON.stringify(result));
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/analytics/revenue - Revenue breakdown
router.get('/revenue', async (req, res) => {
  try {
    const { period = '30' } = req.query;
    const startDate = new Date(Date.now() - parseInt(period) * 24 * 60 * 60 * 1000);

    const [byCategory, byRegion, byChannel] = await Promise.all([
      SalesData.aggregate([
        { $match: { date: { $gte: startDate } } },
        { $group: { _id: '$category', revenue: { $sum: '$revenue' }, profit: { $sum: '$profit' } } },
        { $sort: { revenue: -1 } },
      ]),
      SalesData.aggregate([
        { $match: { date: { $gte: startDate } } },
        { $group: { _id: '$region', revenue: { $sum: '$revenue' }, profit: { $sum: '$profit' } } },
        { $sort: { revenue: -1 } },
      ]),
      SalesData.aggregate([
        { $match: { date: { $gte: startDate } } },
        { $group: { _id: '$channel', revenue: { $sum: '$revenue' }, count: { $sum: 1 } } },
        { $sort: { revenue: -1 } },
      ]),
    ]);

    res.json({ byCategory, byRegion, byChannel });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/analytics/kpis - Key Performance Indicators
router.get('/kpis', async (req, res) => {
  try {
    const cacheKey = 'kpis:latest';
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const now = new Date();
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
    const sixtyDaysAgo = new Date(now - 60 * 24 * 60 * 60 * 1000);

    const [currentPeriod, previousPeriod] = await Promise.all([
      SalesData.aggregate([
        { $match: { date: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$revenue' },
            totalProfit: { $sum: '$profit' },
            totalOrders: { $sum: 1 },
            avgOrderValue: { $avg: '$revenue' },
            totalCustomers: { $addToSet: '$customerSegment' },
          },
        },
      ]),
      SalesData.aggregate([
        { $match: { date: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo } } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$revenue' },
            totalProfit: { $sum: '$profit' },
            totalOrders: { $sum: 1 },
            avgOrderValue: { $avg: '$revenue' },
          },
        },
      ]),
    ]);

    const current = currentPeriod[0] || { totalRevenue: 0, totalProfit: 0, totalOrders: 0, avgOrderValue: 0 };
    const previous = previousPeriod[0] || { totalRevenue: 0, totalProfit: 0, totalOrders: 0, avgOrderValue: 0 };

    const calcChange = (curr, prev) => prev ? ((curr - prev) / prev * 100).toFixed(1) : 0;

    const kpis = [
      {
        name: 'Total Revenue',
        value: current.totalRevenue,
        change: calcChange(current.totalRevenue, previous.totalRevenue),
        trend: current.totalRevenue >= previous.totalRevenue ? 'up' : 'down',
        unit: '₹',
      },
      {
        name: 'Net Profit',
        value: current.totalProfit,
        change: calcChange(current.totalProfit, previous.totalProfit),
        trend: current.totalProfit >= previous.totalProfit ? 'up' : 'down',
        unit: '₹',
      },
      {
        name: 'Total Orders',
        value: current.totalOrders,
        change: calcChange(current.totalOrders, previous.totalOrders),
        trend: current.totalOrders >= previous.totalOrders ? 'up' : 'down',
        unit: '',
      },
      {
        name: 'Avg Order Value',
        value: Math.round(current.avgOrderValue),
        change: calcChange(current.avgOrderValue, previous.avgOrderValue),
        trend: current.avgOrderValue >= previous.avgOrderValue ? 'up' : 'down',
        unit: '₹',
      },
    ];

    await redis.setex(cacheKey, 60, JSON.stringify(kpis));
    res.json(kpis);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/analytics/categories - Category breakdown
router.get('/categories', async (req, res) => {
  try {
    const result = await SalesData.aggregate([
      {
        $group: {
          _id: '$category',
          totalRevenue: { $sum: '$revenue' },
          totalProfit: { $sum: '$profit' },
          totalQuantity: { $sum: '$quantity' },
          avgPrice: { $avg: { $divide: ['$revenue', '$quantity'] } },
        },
      },
      { $sort: { totalRevenue: -1 } },
    ]);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
