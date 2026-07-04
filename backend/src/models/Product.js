const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { type: String, required: true },
  category: { type: String, required: true },
  description: { type: String, required: true },
  basePrice: { type: Number, required: true },
  features: [{ type: String }],
  techStack: [{ type: String }],
  deploymentType: { type: String, enum: ['Cloud', 'On-Premise', 'Hybrid', 'SaaS'] },
  licenseType: { type: String, enum: ['Annual', 'Monthly', 'One-Time', 'Per-User'] },
  status: { type: String, enum: ['Active', 'Beta', 'Discontinued', 'Coming Soon'], default: 'Active' },
  clientCount: { type: Number, default: 0 },
  rating: { type: Number, min: 1, max: 5, default: 4.0 },
  launchDate: { type: Date },
  lastUpdated: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('Product', productSchema);
