const express = require('express');
const SalesData = require('../models/SalesData');
const { dummyProducts } = require('../data/dummyData');

const router = express.Router();

const productDetails = {
  'ERP Suite Pro': {
    description: 'Enterprise resource planning suite for finance, inventory, operations, and reporting workflows.',
    features: ['Finance automation', 'Inventory tracking', 'Role-based workflows', 'Executive reports'],
    techStack: ['Node.js', 'MongoDB', 'React', 'REST APIs'],
    deploymentType: 'Cloud',
    licenseType: 'Enterprise',
  },
  'Analytics Dashboard Enterprise': {
    description: 'Interactive BI dashboards for revenue, customer, regional, and operational performance tracking.',
    features: ['KPI dashboards', 'Drill-down charts', 'Scheduled reports', 'Data exports'],
    techStack: ['Chart.js', 'Express', 'MongoDB', 'Redis'],
    deploymentType: 'Cloud',
    licenseType: 'Annual',
  },
  'AI Insights Engine': {
    description: 'AI-powered business insight engine for trend summaries, recommendations, and decision support.',
    features: ['Trend analysis', 'Recommendation engine', 'Natural language summaries', 'Alerts'],
    techStack: ['Python', 'FastAPI', 'Scikit-learn', 'Ollama'],
    deploymentType: 'Hybrid',
    licenseType: 'Enterprise',
  },
  'Cloud Migration Toolkit': {
    description: 'Planning and execution toolkit for moving applications and data from on-premise systems to cloud.',
    features: ['Migration assessment', 'Workload mapping', 'Risk reports', 'Cutover planning'],
    techStack: ['Docker', 'Nginx', 'AWS', 'Azure'],
    deploymentType: 'Cloud',
    licenseType: 'Project',
  },
  'Mobile App Builder Pro': {
    description: 'Reusable mobile application framework for internal tools, customer apps, and field operations.',
    features: ['Reusable screens', 'Offline sync', 'Push notifications', 'Secure login'],
    techStack: ['Flutter', 'Firebase', 'REST APIs', 'SQLite'],
    deploymentType: 'Mobile',
    licenseType: 'Annual',
  },
};

const categories = {
  'Software Licenses': {
    features: ['User management', 'Workflow automation', 'Secure access', 'Reporting'],
    techStack: ['Node.js', 'MongoDB', 'Nginx'],
    deploymentType: 'Cloud',
    licenseType: 'Subscription',
  },
  'Data Analytics': {
    features: ['Dashboards', 'Forecasts', 'Data connectors', 'Exportable reports'],
    techStack: ['Chart.js', 'Python', 'MongoDB'],
    deploymentType: 'Cloud',
    licenseType: 'Annual',
  },
  'AI Solutions': {
    features: ['Predictive models', 'Anomaly detection', 'AI narratives', 'Model monitoring'],
    techStack: ['FastAPI', 'Scikit-learn', 'Ollama'],
    deploymentType: 'Hybrid',
    licenseType: 'Enterprise',
  },
  'Cloud Services': {
    features: ['Cloud hosting', 'Monitoring', 'Backup plans', 'DevOps automation'],
    techStack: ['Docker', 'Nginx', 'Redis'],
    deploymentType: 'Cloud',
    licenseType: 'Annual',
  },
  Consulting: {
    features: ['Assessment', 'Implementation plan', 'Security review', 'Training'],
    techStack: ['Audit tools', 'Documentation', 'Workshops'],
    deploymentType: 'Onsite',
    licenseType: 'Project',
  },
  'Mobile Apps': {
    features: ['Mobile UI kit', 'API integration', 'Offline support', 'App analytics'],
    techStack: ['Flutter', 'Firebase', 'REST APIs'],
    deploymentType: 'Mobile',
    licenseType: 'Annual',
  },
};

function productId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function enrichProduct(product, index, stats = {}) {
  const detail = productDetails[product.name] || {};
  const categoryDefaults = categories[product.category] || categories['Software Licenses'];
  const launchDate = new Date(2021 + (index % 4), index % 12, 1);

  return {
    _id: productId(product.name),
    name: product.name,
    category: product.category,
    basePrice: product.basePrice,
    description: detail.description || `${product.name} helps teams manage ${product.category.toLowerCase()} workflows with reliable reporting and support.`,
    status: index % 9 === 0 ? 'Beta' : 'Active',
    rating: Number((4.1 + ((index % 7) * 0.1)).toFixed(1)),
    clientCount: stats.clientCount || 8 + (index * 3) % 45,
    licenseType: detail.licenseType || categoryDefaults.licenseType,
    deploymentType: detail.deploymentType || categoryDefaults.deploymentType,
    features: detail.features || categoryDefaults.features,
    techStack: detail.techStack || categoryDefaults.techStack,
    launchDate,
    salesStats: {
      totalRevenue: stats.totalRevenue || 0,
      totalOrders: stats.totalOrders || 0,
      totalProfit: stats.totalProfit || 0,
    },
  };
}

// GET /api/products - Product catalog with recent sales performance
router.get('/', async (req, res) => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const productStats = await SalesData.aggregate([
      { $match: { date: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: '$product',
          totalRevenue: { $sum: '$revenue' },
          totalProfit: { $sum: '$profit' },
          totalOrders: { $sum: 1 },
          clients: { $addToSet: '$client' },
        },
      },
    ]);

    const statsByProduct = productStats.reduce((acc, stat) => {
      acc[stat._id] = {
        totalRevenue: stat.totalRevenue,
        totalProfit: stat.totalProfit,
        totalOrders: stat.totalOrders,
        clientCount: stat.clients.length,
      };
      return acc;
    }, {});

    const products = dummyProducts.map((product, index) =>
      enrichProduct(product, index, statsByProduct[product.name])
    );

    res.json(products);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
