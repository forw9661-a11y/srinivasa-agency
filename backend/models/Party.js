const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  agencyId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, trim: true },
  address: { type: String, trim: true },
  notes: { type: String, trim: true }
}, { timestamps: true });
schema.index({ agencyId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('Party', schema);
