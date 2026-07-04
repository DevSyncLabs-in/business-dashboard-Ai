const mongoose = require('mongoose');

const kpiSchema = new mongoose.Schema({
  name: { type: String, required: true },
  value: { type: Number, required: true },
  previousValue: { type: Number },
  unit: { type: String, default: '' },
  trend: { type: String, enum: ['up', 'down', 'stable'] },
  changePercent: { type: Number },
  category: { type: String },
  date: { type: Date, default: Date.now, index: true },
}, { timestamps: true });

module.exports = mongoose.model('KPI', kpiSchema);
