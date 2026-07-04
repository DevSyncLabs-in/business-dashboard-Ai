const express = require('express');
const { sendInsightEmail } = require('../services/emailService');
const SalesData = require('../models/SalesData');
const router = express.Router();

// POST /api/email/share-insights - Share dashboard insights via email
router.post('/share-insights', async (req, res) => {
  try {
    const { to, subject, insights, kpis, recommendations } = req.body;

    if (!to || !to.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      return res.status(400).json({ error: 'Valid recipient email is required' });
    }

    const result = await sendInsightEmail(
      to,
      subject || 'Business Dashboard Insights Report',
      {
        insights: insights || '',
        kpis: kpis || [],
        recommendations: recommendations || [],
        generatedAt: new Date().toISOString(),
      }
    );

    res.json({ success: true, message: `Report sent to ${to}`, messageId: result.messageId });
  } catch (error) {
    if (error.message.includes('credentials not configured')) {
      return res.status(503).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to send email: ' + error.message });
  }
});

// POST /api/email/share-product-report - Share product report via email
router.post('/share-product-report', async (req, res) => {
  try {
    const { to, products } = req.body;

    if (!to || !to.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      return res.status(400).json({ error: 'Valid recipient email is required' });
    }

    const productSummary = products && products.length
      ? products.map(p => `${p.name} (${p.category}) - ₹${Number(p.basePrice).toLocaleString('en-IN')}`).join('; ')
      : 'No product data available';

    const result = await sendInsightEmail(
      to,
      'Product Catalog Report',
      {
        insights: `Product Portfolio Summary:\n${productSummary}`,
        kpis: [],
        recommendations: [],
        generatedAt: new Date().toISOString(),
      }
    );

    res.json({ success: true, message: `Product report sent to ${to}`, messageId: result.messageId });
  } catch (error) {
    if (error.message.includes('credentials not configured')) {
      return res.status(503).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to send email: ' + error.message });
  }
});

module.exports = router;
