const mongoose = require('mongoose');

const salesDataSchema = new mongoose.Schema({
  date: { type: Date, required: true, index: true },
  product: { type: String, required: true },
  category: { type: String, required: true },
  region: { type: String, required: true },
  quantity: { type: Number, required: true },
  revenue: { type: Number, required: true },
  cost: { type: Number, required: true },
  profit: { type: Number, required: true },
  customerSegment: { type: String, enum: ['Enterprise', 'SMB', 'Startup', 'Individual'] },
  channel: { type: String, enum: ['Online', 'Direct', 'Partner', 'Retail'] },
}, { timestamps: true });

salesDataSchema.index({ date: -1, category: 1 });
salesDataSchema.index({ region: 1, date: -1 });

module.exports = mongoose.model('SalesData', salesDataSchema);
