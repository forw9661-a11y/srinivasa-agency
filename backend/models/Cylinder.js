const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  agencyId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  cylinderNumber: { type: String, required: true, trim: true },
  currentStatus: { type: String, enum: ['FULL', 'EMPTY'], default: 'EMPTY' }
}, { timestamps: true });
schema.index({ agencyId: 1, cylinderNumber: 1 }, { unique: true });
module.exports = mongoose.model('Cylinder', schema);
