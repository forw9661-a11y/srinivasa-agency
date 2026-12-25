const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  agencyId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  agencyName: { type: String, default: 'SRINIVASA AGENCY' },
  subtitle: { type: String, default: 'CYLINDER & PARTY LEDGER PRO' }
  , overdueDays: { type: Number, default: 7, min: 1 }
}, { timestamps: true });
module.exports = mongoose.model('Setting', schema);
