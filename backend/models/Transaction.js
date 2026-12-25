const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  agencyId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true, index: true },
  cylinderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cylinder', required: true, index: true },
  transactionDate: { type: Date, required: true, index: true },
  transactionType: { type: String, enum: ['FULL', 'EMPTY'], required: true, index: true },
  issueDate: { type: Date, index: true },
  returnDate: { type: Date, default: null, index: true },
  status: { type: String, enum: ['WAITING_FOR_RETURN', 'RETURNED'], default: null, index: true },
  issueNotes: { type: String, trim: true, default: '' },
  returnNotes: { type: String, trim: true, default: '' },
  quantity: { type: Number, min: 1, default: 1 },
  notes: { type: String, trim: true, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
schema.index({ agencyId: 1, transactionDate: -1 });
module.exports = mongoose.model('Transaction', schema);
