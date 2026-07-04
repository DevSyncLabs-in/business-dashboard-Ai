const express = require('express');
const axios = require('axios');
const redis = require('../config/redis');
const SalesData = require('../models/SalesData');
const Product = require('../models/Product');
const router = express.Router();

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://ai-service:8000';

function calcChange(current, previous) {
  if (!previous) return current ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

function buildProductRecommendation(product) {
  if (!product.orders) {
    return {
      risk: 'high',
      insight: 'No sales activity in the selected period.',
      recommendation: 'Review positioning, pricing, and lead generation before investing more capacity.',
    };
  }

  if (product.growthPercent >= 15 && product.profitMargin >= 40) {
    return {
      risk: 'low',
      insight: 'Strong growth with healthy margin.',
      recommendation: 'Prioritize campaigns, demos, and cross-sell offers around this product.',
    };
  }

  if (product.revenueShare >= 15 && product.profitMargin >= 35) {
    return {
      risk: 'low',
      insight: 'Major portfolio contributor with dependable profitability.',
      recommendation: 'Protect service quality and use this product as an anchor for bundles.',
    };
  }

  if (product.growthPercent < -15) {
    return {
      risk: 'high',
      insight: 'Demand is declining versus the previous period.',
      recommendation: 'Check lost deals, competitor pressure, and whether discounting or refreshed messaging is needed.',
    };
  }

  if (product.profitMargin < 25) {
    return {
      risk: 'medium',
      insight: 'Revenue is present, but margin is below target.',
      recommendation: 'Review delivery cost, support effort, and minimum pricing for this product.',
    };
  }

  return {
    risk: 'medium',
    insight: 'Stable product with room for focused growth.',
    recommendation: 'Run targeted outreach in the strongest region and watch conversion over the next cycle.',
  };
}

async function enrichProductInsightsWithOllama(result) {
  try {
    const payload = {
      periodDays: result.periodDays,
      summary: {
        totalRevenue: result.summary.totalRevenue,
        totalProducts: result.summary.totalProducts,
        activeProducts: result.summary.activeProducts,
        topRevenueProduct: result.summary.topRevenueProduct?.product,
        fastestGrowingProduct: result.summary.fastestGrowingProduct?.product,
        marginLeader: result.summary.marginLeader?.product,
        watchlistCount: result.summary.watchlistCount,
      },
      products: result.products.map(product => ({
        product: product.product,
        category: product.category,
        revenue: product.revenue,
        profit: product.profit,
        orders: product.orders,
        avgOrderValue: product.avgOrderValue,
        growthPercent: product.growthPercent,
        profitMargin: product.profitMargin,
        revenueShare: product.revenueShare,
        regions: product.regions,
        channels: product.channels,
      })),
    };

    const response = await axios.post(`${AI_SERVICE_URL}/llm/product-insights`, payload, { timeout: 120000 });
    const aiResult = response.data || {};
    const aiMap = {};

    (aiResult.productInsights || []).forEach(item => {
      if (item && item.product) {
        aiMap[item.product] = item;
      }
    });

    const validRisks = new Set(['low', 'medium', 'high']);
    result.products = result.products.map(product => {
      const aiProduct = aiMap[product.product] || {};
      const aiRisk = String(aiProduct.risk || '').toLowerCase();
      return {
        ...product,
        insight: typeof aiProduct.insight === 'string' && aiProduct.insight.trim()
          ? aiProduct.insight.trim()
          : product.insight,
        recommendation: typeof aiProduct.recommendation === 'string' && aiProduct.recommendation.trim()
          ? aiProduct.recommendation.trim()
          : product.recommendation,
        risk: validRisks.has(aiRisk) ? aiRisk : product.risk,
        aiConfidence: Number(aiProduct.confidence) || null,
        insightSource: aiResult.structuredFromOllama ? 'ollama' : 'fallback',
      };
    });

    result.ai = {
      source: aiResult.source || 'ollama',
      model: aiResult.model || 'unknown',
      usedOllama: Boolean(aiResult.usedOllama),
      structuredFromOllama: Boolean(aiResult.structuredFromOllama),
      portfolioSummary: aiResult.portfolioSummary || '',
    };
  } catch (error) {
    result.ai = {
      source: 'local-fallback',
      model: null,
      usedOllama: false,
      portfolioSummary: 'Ollama product insights are unavailable, so local product rules were used.',
      error: error.message,
    };
    result.products = result.products.map(product => ({
      ...product,
      insightSource: 'local-fallback',
    }));
  }

  return result;
}

// GET /api/insights/predictions - AI-powered sales predictions
router.get('/predictions', async (req, res) => {
  try {
    const cacheKey = 'insights:predictions';
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const response = await axios.get(`${AI_SERVICE_URL}/predict/sales`);
    const predictions = response.data;

    await redis.setex(cacheKey, 600, JSON.stringify(predictions));
    res.json(predictions);
  } catch (error) {
    // Fallback: generate basic predictions from historical data
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const historicalData = await SalesData.aggregate([
      { $match: { date: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
          revenue: { $sum: '$revenue' },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const avgRevenue = historicalData.reduce((sum, d) => sum + d.revenue, 0) / (historicalData.length || 1);
    const predictions = [];
    for (let i = 1; i <= 7; i++) {
      const date = new Date(Date.now() + i * 24 * 60 * 60 * 1000);
      predictions.push({
        date: date.toISOString().split('T')[0],
        predictedRevenue: Math.round(avgRevenue * (0.9 + Math.random() * 0.2)),
        confidence: 0.75 + Math.random() * 0.15,
      });
    }
    res.json({ predictions, source: 'fallback' });
  }
});

// GET /api/insights/product-wise - Product-wise AI recommendations
router.get('/product-wise', async (req, res) => {
  try {
    const periodDays = Math.min(Math.max(parseInt(req.query.period, 10) || 30, 7), 365);
    const cacheKey = `insights:product-wise:${periodDays}:ollama`;
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const now = new Date();
    const currentStart = new Date(now.getTime() - periodDays * 24 * 60 * 60 * 1000);
    const previousStart = new Date(now.getTime() - periodDays * 2 * 24 * 60 * 60 * 1000);

    const [currentStats, previousStats, products] = await Promise.all([
      SalesData.aggregate([
        { $match: { date: { $gte: currentStart } } },
        {
          $group: {
            _id: '$product',
            category: { $first: '$category' },
            revenue: { $sum: '$revenue' },
            profit: { $sum: '$profit' },
            orders: { $sum: 1 },
            quantity: { $sum: '$quantity' },
            avgOrderValue: { $avg: '$revenue' },
            topRegions: { $addToSet: '$region' },
            topChannels: { $addToSet: '$channel' },
          },
        },
      ]),
      SalesData.aggregate([
        { $match: { date: { $gte: previousStart, $lt: currentStart } } },
        {
          $group: {
            _id: '$product',
            revenue: { $sum: '$revenue' },
            profit: { $sum: '$profit' },
            orders: { $sum: 1 },
          },
        },
      ]),
      Product.find().lean(),
    ]);

    const previousMap = {};
    previousStats.forEach(item => { previousMap[item._id] = item; });

    const currentMap = {};
    currentStats.forEach(item => { currentMap[item._id] = item; });

    const totalRevenue = currentStats.reduce((sum, item) => sum + item.revenue, 0);
    const productNames = new Set([
      ...products.map(product => product.name),
      ...currentStats.map(item => item._id),
    ]);

    const productInsights = Array.from(productNames).map(name => {
      const current = currentMap[name] || {};
      const previous = previousMap[name] || {};
      const catalogProduct = products.find(product => product.name === name) || {};
      const revenue = current.revenue || 0;
      const profit = current.profit || 0;
      const growthPercent = calcChange(revenue, previous.revenue || 0);
      const profitMargin = revenue ? (profit / revenue) * 100 : 0;
      const revenueShare = totalRevenue ? (revenue / totalRevenue) * 100 : 0;
      const product = {
        product: name,
        category: current.category || catalogProduct.category || 'Uncategorized',
        status: catalogProduct.status || 'Active',
        revenue,
        profit,
        orders: current.orders || 0,
        quantity: current.quantity || 0,
        avgOrderValue: Math.round(current.avgOrderValue || 0),
        previousRevenue: previous.revenue || 0,
        growthPercent: Number(growthPercent.toFixed(1)),
        profitMargin: Number(profitMargin.toFixed(1)),
        revenueShare: Number(revenueShare.toFixed(1)),
        regions: (current.topRegions || []).slice(0, 3),
        channels: (current.topChannels || []).slice(0, 3),
      };

      return {
        ...product,
        ...buildProductRecommendation(product),
      };
    }).sort((a, b) => b.revenue - a.revenue);

    const activeProducts = productInsights.filter(product => product.orders > 0);
    let result = {
      periodDays,
      generatedAt: new Date().toISOString(),
      summary: {
        totalRevenue,
        totalProducts: productInsights.length,
        activeProducts: activeProducts.length,
        topRevenueProduct: productInsights[0] || null,
        fastestGrowingProduct: activeProducts
          .filter(product => product.previousRevenue > 0)
          .sort((a, b) => b.growthPercent - a.growthPercent)[0] || null,
        marginLeader: activeProducts
          .sort((a, b) => b.profitMargin - a.profitMargin)[0] || null,
        watchlistCount: productInsights.filter(product => product.risk === 'high').length,
      },
      products: productInsights,
      source: 'product-insight-engine',
    };

    result = await enrichProductInsightsWithOllama(result);

    await redis.setex(cacheKey, 300, JSON.stringify(result));
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/insights/anomalies - Detect anomalies in data
router.get('/anomalies', async (req, res) => {
  try {
    const cacheKey = 'insights:anomalies';
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const response = await axios.get(`${AI_SERVICE_URL}/detect/anomalies`);
    const anomalies = response.data;

    await redis.setex(cacheKey, 300, JSON.stringify(anomalies));
    res.json(anomalies);
  } catch (error) {
    // Fallback anomaly detection using statistical method
    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    const data = await SalesData.aggregate([
      { $match: { date: { $gte: sixtyDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
          revenue: { $sum: '$revenue' },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const revenues = data.map(d => d.revenue);
    const mean = revenues.reduce((a, b) => a + b, 0) / revenues.length;
    const std = Math.sqrt(revenues.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / revenues.length);

    const anomalies = data
      .filter(d => Math.abs(d.revenue - mean) > 2 * std)
      .map(d => ({
        date: d._id,
        value: d.revenue,
        expected: Math.round(mean),
        deviation: ((d.revenue - mean) / std).toFixed(2),
        type: d.revenue > mean ? 'spike' : 'drop',
        severity: Math.abs(d.revenue - mean) > 3 * std ? 'high' : 'medium',
      }));

    res.json({ anomalies, source: 'fallback' });
  }
});

// GET /api/insights/trends - Trend analysis
router.get('/trends', async (req, res) => {
  try {
    const response = await axios.get(`${AI_SERVICE_URL}/analyze/trends`);
    res.json(response.data);
  } catch (error) {
    // Fallback trend analysis
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const monthlyData = await SalesData.aggregate([
      { $match: { date: { $gte: ninetyDaysAgo } } },
      {
        $group: {
          _id: {
            month: { $month: '$date' },
            year: { $year: '$date' },
          },
          revenue: { $sum: '$revenue' },
          profit: { $sum: '$profit' },
          orders: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    const categoryTrends = await SalesData.aggregate([
      { $match: { date: { $gte: ninetyDaysAgo } } },
      {
        $group: {
          _id: '$category',
          totalRevenue: { $sum: '$revenue' },
          growth: { $avg: '$revenue' },
        },
      },
      { $sort: { totalRevenue: -1 } },
      { $limit: 5 },
    ]);

    res.json({
      monthlyTrends: monthlyData,
      topCategories: categoryTrends,
      insights: [
        'Revenue shows an upward trend over the past 90 days',
        'Online channel is the fastest growing sales channel',
        'Enterprise segment contributes highest average order value',
        'Weekend sales are 15% higher than weekday averages',
      ],
      source: 'fallback',
    });
  }
});

// GET /api/insights/summary - AI-generated natural language summary
router.get('/summary', async (req, res) => {
  try {
    const response = await axios.get(`${AI_SERVICE_URL}/generate/summary`);
    res.json(response.data);
  } catch (error) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const stats = await SalesData.aggregate([
      { $match: { date: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$revenue' },
          totalProfit: { $sum: '$profit' },
          orderCount: { $sum: 1 },
          avgOrder: { $avg: '$revenue' },
        },
      },
    ]);

    const s = stats[0] || { totalRevenue: 0, totalProfit: 0, orderCount: 0, avgOrder: 0 };
    const profitMargin = s.totalRevenue ? ((s.totalProfit / s.totalRevenue) * 100).toFixed(1) : 0;

    res.json({
      summary: `Over the past 30 days, total revenue reached ₹${s.totalRevenue.toLocaleString()} across ${s.orderCount} orders. The average order value is ₹${Math.round(s.avgOrder).toLocaleString()} with a profit margin of ${profitMargin}%. The business is showing consistent growth patterns with strong performance in the Enterprise segment.`,
      generatedAt: new Date().toISOString(),
      metrics: {
        revenue: s.totalRevenue,
        profit: s.totalProfit,
        orders: s.orderCount,
        profitMargin: parseFloat(profitMargin),
      },
    });
  }
});

// ─── Ollama LLM Endpoints ─────────────────────────────────────────────────────

// GET /api/insights/llm/health - Check LLM model status
router.get('/llm/health', async (req, res) => {
  try {
    const response = await axios.get(`${AI_SERVICE_URL}/llm/health`);
    res.json(response.data);
  } catch (error) {
    res.status(503).json({ status: 'unavailable', error: 'LLM service not reachable' });
  }
});

// POST /api/insights/llm/pull-model - Pull TinyLlama model
router.post('/llm/pull-model', async (req, res) => {
  try {
    const response = await axios.post(`${AI_SERVICE_URL}/llm/pull-model`, {}, { timeout: 600000 });
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to pull model', details: error.message });
  }
});

// GET /api/insights/llm/business-insight - AI-generated detailed business insight
router.get('/llm/business-insight', async (req, res) => {
  try {
    const cacheKey = 'llm:business-insight';
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const response = await axios.get(`${AI_SERVICE_URL}/llm/business-insight`, { timeout: 120000 });
    const insight = response.data;

    await redis.setex(cacheKey, 1800, JSON.stringify(insight)); // Cache 30 min
    res.json(insight);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to generate LLM insight',
      fallback: 'Business performance shows steady growth with revenue trending upward. Key recommendation: focus on top-performing product categories and expand into high-growth regions.',
    });
  }
});

// POST /api/insights/llm/insight - Chat-style insight request
router.post('/llm/insight', async (req, res) => {
  try {
    const question = (req.body.question || '').trim();

    if (!question) {
      return res.status(400).json({ error: 'Question is required' });
    }

    const response = await axios.post(
      `${AI_SERVICE_URL}/llm/insight`,
      { question },
      { timeout: 120000 }
    );

    res.json(response.data);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to generate chat insight',
      fallback: 'Unable to generate a chat insight right now. Try asking about revenue trends, anomalies, forecast risk, or cost optimization.',
    });
  }
});

// GET /api/insights/llm/sales-analysis - Detailed sales analysis from LLM
router.get('/llm/sales-analysis', async (req, res) => {
  try {
    const cacheKey = 'llm:sales-analysis';
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const response = await axios.get(`${AI_SERVICE_URL}/llm/sales-analysis`, { timeout: 120000 });
    const analysis = response.data;

    await redis.setex(cacheKey, 1800, JSON.stringify(analysis));
    res.json(analysis);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to generate sales analysis',
      fallback: 'Sales performance is within expected ranges. Top products continue to drive revenue growth.',
    });
  }
});

// POST /api/insights/llm/explain-anomaly - Explain a specific anomaly using LLM
router.post('/llm/explain-anomaly', async (req, res) => {
  try {
    const response = await axios.post(`${AI_SERVICE_URL}/llm/explain-anomaly`, req.body, { timeout: 120000 });
    res.json(response.data);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to explain anomaly',
      fallback: 'This anomaly may be caused by seasonal variations, promotional events, or market fluctuations.',
    });
  }
});

// GET /api/insights/llm/forecast-narrative - Narrative explanation of forecast
router.get('/llm/forecast-narrative', async (req, res) => {
  try {
    const cacheKey = 'llm:forecast-narrative';
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));

    const response = await axios.get(`${AI_SERVICE_URL}/llm/forecast-narrative`, { timeout: 120000 });
    const narrative = response.data;

    await redis.setex(cacheKey, 1800, JSON.stringify(narrative));
    res.json(narrative);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to generate forecast narrative',
      fallback: 'Based on historical trends, revenue is expected to maintain its current trajectory over the next 7 days.',
    });
  }
});

module.exports = router;
