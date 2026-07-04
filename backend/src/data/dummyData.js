// Realistic dummy data for Business Analytics Dashboard
// This data simulates Sawant Infotech's business operations

const dummyProducts = [
  { name: 'ERP Suite Pro', category: 'Software Licenses', basePrice: 250000 },
  { name: 'Analytics Dashboard Enterprise', category: 'Data Analytics', basePrice: 180000 },
  { name: 'AI Insights Engine', category: 'AI Solutions', basePrice: 350000 },
  { name: 'Cloud Migration Toolkit', category: 'Cloud Services', basePrice: 120000 },
  { name: 'Mobile App Builder Pro', category: 'Mobile Apps', basePrice: 95000 },
  { name: 'Data Pipeline Manager', category: 'Data Analytics', basePrice: 145000 },
  { name: 'CRM Platform Standard', category: 'Software Licenses', basePrice: 85000 },
  { name: 'CRM Platform Enterprise', category: 'Software Licenses', basePrice: 220000 },
  { name: 'AI Chatbot Service', category: 'AI Solutions', basePrice: 75000 },
  { name: 'Security Audit Suite', category: 'Consulting', basePrice: 195000 },
  { name: 'DevOps Automation Pack', category: 'Cloud Services', basePrice: 160000 },
  { name: 'BI Reporting Tool', category: 'Data Analytics', basePrice: 110000 },
  { name: 'API Gateway Pro', category: 'Cloud Services', basePrice: 65000 },
  { name: 'Custom Web Portal', category: 'Software Licenses', basePrice: 300000 },
  { name: 'ML Model Training Service', category: 'AI Solutions', basePrice: 280000 },
  { name: 'E-Commerce Platform', category: 'Software Licenses', basePrice: 175000 },
  { name: 'HR Management System', category: 'Software Licenses', basePrice: 130000 },
  { name: 'Supply Chain Analytics', category: 'Data Analytics', basePrice: 210000 },
  { name: 'Predictive Maintenance AI', category: 'AI Solutions', basePrice: 320000 },
  { name: 'Cloud Hosting Annual', category: 'Cloud Services', basePrice: 48000 },
];

const dummyClients = [
  { name: 'Tata Consultancy', segment: 'Enterprise', region: 'Maharashtra' },
  { name: 'Infosys BPO', segment: 'Enterprise', region: 'Karnataka' },
  { name: 'Wipro Digital', segment: 'Enterprise', region: 'Tamil Nadu' },
  { name: 'Bajaj Finserv', segment: 'Enterprise', region: 'Maharashtra' },
  { name: 'MahaGenco Power', segment: 'Enterprise', region: 'Maharashtra' },
  { name: 'Kolhapur Steel Works', segment: 'SMB', region: 'Maharashtra' },
  { name: 'Sangli Sugar Corp', segment: 'SMB', region: 'Maharashtra' },
  { name: 'Pune Digital Agency', segment: 'SMB', region: 'Maharashtra' },
  { name: 'Bangalore FinTech', segment: 'Startup', region: 'Karnataka' },
  { name: 'Chennai Logistics', segment: 'SMB', region: 'Tamil Nadu' },
  { name: 'Delhi Healthcare Plus', segment: 'SMB', region: 'Delhi NCR' },
  { name: 'Gujarat Textiles', segment: 'SMB', region: 'Gujarat' },
  { name: 'Rajasthan Tourism Board', segment: 'Enterprise', region: 'Rajasthan' },
  { name: 'NovaTech Startup', segment: 'Startup', region: 'Karnataka' },
  { name: 'GreenLeaf Organics', segment: 'Startup', region: 'Maharashtra' },
  { name: 'QuickCart E-Commerce', segment: 'Startup', region: 'Delhi NCR' },
  { name: 'SmartFarm AgriTech', segment: 'Startup', region: 'Gujarat' },
  { name: 'MediCare Hospitals', segment: 'Enterprise', region: 'Tamil Nadu' },
  { name: 'EduVerse Academy', segment: 'SMB', region: 'Maharashtra' },
  { name: 'AutoDrive Motors', segment: 'Enterprise', region: 'Maharashtra' },
];

const regions = ['Maharashtra', 'Karnataka', 'Tamil Nadu', 'Delhi NCR', 'Gujarat', 'Rajasthan'];
const channels = ['Online', 'Direct', 'Partner', 'Retail'];
const segments = ['Enterprise', 'SMB', 'Startup', 'Individual'];
const TARGET_ANNUAL_REVENUE = 5000000; // ₹50 lakh

// Seasonal multipliers (simulate real business patterns)
const monthlyMultipliers = {
  0: 0.85,  // Jan - post new year slowdown
  1: 0.90,  // Feb
  2: 1.15,  // Mar - financial year end rush
  3: 0.95,  // Apr - new year start
  4: 1.00,  // May
  5: 1.05,  // Jun
  6: 0.90,  // Jul - monsoon slowdown
  7: 0.88,  // Aug
  8: 1.10,  // Sep - festive season begins
  9: 1.25,  // Oct - Diwali rush
  10: 1.20, // Nov - continued festive
  11: 1.15, // Dec - year end projects
};

// Day of week multipliers
const dayMultipliers = {
  0: 0.3,  // Sunday
  1: 1.1,  // Monday
  2: 1.15, // Tuesday
  3: 1.2,  // Wednesday
  4: 1.1,  // Thursday
  5: 0.95, // Friday
  6: 0.4,  // Saturday
};

function generateSalesData() {
  const records = [];
  const now = new Date();

  for (let dayOffset = 364; dayOffset >= 0; dayOffset--) {
    const date = new Date(now);
    date.setDate(date.getDate() - dayOffset);
    date.setHours(0, 0, 0, 0);

    const month = date.getMonth();
    const dayOfWeek = date.getDay();
    const monthMult = monthlyMultipliers[month];
    const dayMult = dayMultipliers[dayOfWeek];

    // Base orders per day: 5-15, modified by multipliers
    const baseOrders = Math.floor(8 * monthMult * dayMult);
    const dailyOrders = Math.max(1, baseOrders + Math.floor(Math.random() * 5) - 2);

    for (let i = 0; i < dailyOrders; i++) {
      const product = dummyProducts[Math.floor(Math.random() * dummyProducts.length)];
      const client = dummyClients[Math.floor(Math.random() * dummyClients.length)];

      // Price variation: ±30% from base
      const priceVariation = 0.7 + Math.random() * 0.6;
      const quantity = Math.floor(Math.random() * 5) + 1;
      const unitPrice = Math.round(product.basePrice * priceVariation);
      const revenue = unitPrice * quantity;

      // Cost varies: 35-65% of revenue depending on product type
      const costRatio = product.category === 'Cloud Services' ? 0.35 + Math.random() * 0.15
        : product.category === 'AI Solutions' ? 0.40 + Math.random() * 0.15
        : product.category === 'Consulting' ? 0.45 + Math.random() * 0.2
        : 0.40 + Math.random() * 0.2;

      const cost = Math.round(revenue * costRatio);

      records.push({
        date,
        product: product.name,
        category: product.category,
        region: client.region,
        quantity,
        revenue,
        cost,
        profit: revenue - cost,
        customerSegment: client.segment,
        channel: channels[Math.floor(Math.random() * channels.length)],
        client: client.name,
      });
    }
  }

  return normalizeAnnualRevenue(records, TARGET_ANNUAL_REVENUE);
}

function normalizeAnnualRevenue(records, targetRevenue) {
  const currentRevenue = records.reduce((sum, record) => sum + record.revenue, 0);
  if (!records.length || !currentRevenue) return records;

  const scale = targetRevenue / currentRevenue;
  let normalizedRevenue = 0;

  records.forEach(record => {
    record.revenue = Math.max(1, Math.round(record.revenue * scale));
    record.cost = Math.max(0, Math.min(record.revenue - 1, Math.round(record.cost * scale)));
    record.profit = record.revenue - record.cost;
    normalizedRevenue += record.revenue;
  });

  let remainingAdjustment = targetRevenue - normalizedRevenue;
  for (let i = records.length - 1; i >= 0 && remainingAdjustment !== 0; i--) {
    const record = records[i];
    const adjustment = remainingAdjustment > 0
      ? remainingAdjustment
      : -Math.min(Math.abs(remainingAdjustment), record.revenue - 1);

    if (!adjustment) continue;

    record.revenue += adjustment;
    if (record.cost >= record.revenue) {
      record.cost = Math.max(0, record.revenue - 1);
    }
    record.profit = record.revenue - record.cost;
    remainingAdjustment -= adjustment;
  }

  return records;
}

function generateKPIData() {
  return [
    {
      name: 'Monthly Revenue',
      value: 425000,
      previousValue: 390000,
      unit: '₹',
      trend: 'up',
      changePercent: 9.0,
      category: 'Financial',
      date: new Date(),
    },
    {
      name: 'Net Profit',
      value: 195000,
      previousValue: 174000,
      unit: '₹',
      trend: 'up',
      changePercent: 12.1,
      category: 'Financial',
      date: new Date(),
    },
    {
      name: 'Active Clients',
      value: 32,
      previousValue: 29,
      unit: '',
      trend: 'up',
      changePercent: 10.3,
      category: 'Business',
      date: new Date(),
    },
    {
      name: 'Projects Delivered',
      value: 14,
      previousValue: 12,
      unit: '',
      trend: 'up',
      changePercent: 16.7,
      category: 'Operations',
      date: new Date(),
    },
    {
      name: 'Customer Satisfaction',
      value: 4.7,
      previousValue: 4.4,
      unit: '/5',
      trend: 'up',
      changePercent: 6.8,
      category: 'Quality',
      date: new Date(),
    },
    {
      name: 'AI Model Accuracy',
      value: 92.5,
      previousValue: 88.3,
      unit: '%',
      trend: 'up',
      changePercent: 4.8,
      category: 'Technical',
      date: new Date(),
    },
    {
      name: 'Avg Response Time',
      value: 245,
      previousValue: 380,
      unit: 'ms',
      trend: 'up',
      changePercent: -35.5,
      category: 'Technical',
      date: new Date(),
    },
    {
      name: 'Data Processing Rate',
      value: 15000,
      previousValue: 11200,
      unit: 'rec/s',
      trend: 'up',
      changePercent: 33.9,
      category: 'Technical',
      date: new Date(),
    },
  ];
}

function generateUsers() {
  return [
    {
      name: 'Shubham Sawant',
      email: 'admin@sawantinfotech.com',
      password: 'Admin@123456',
      role: 'admin',
      department: 'Management',
    },
    {
      name: 'Priya Sharma',
      email: 'priya.sharma@sawantinfotech.com',
      password: 'Analyst@123456',
      role: 'analyst',
      department: 'Data Analytics & AI',
    },
    {
      name: 'Rahul Patil',
      email: 'rahul.patil@sawantinfotech.com',
      password: 'Analyst@123456',
      role: 'analyst',
      department: 'Software Development',
    },
    {
      name: 'Sneha Kulkarni',
      email: 'sneha.k@sawantinfotech.com',
      password: 'Viewer@123456',
      role: 'viewer',
      department: 'Marketing & Sales',
    },
    {
      name: 'Amit Deshmukh',
      email: 'amit.d@sawantinfotech.com',
      password: 'Viewer@123456',
      role: 'viewer',
      department: 'Quality Assurance',
    },
    {
      name: 'Demo User',
      email: 'demo@sawantinfotech.com',
      password: 'Demo@123456',
      role: 'viewer',
      department: 'Guest',
    },
  ];
}

module.exports = { generateSalesData, generateKPIData, generateUsers, dummyProducts, dummyClients };
