const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  agencyId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true },
  collectionName: { type: String, required: true },
  recordId: mongoose.Schema.Types.ObjectId,
  previousData: mongoose.Schema.Types.Mixed,
  newData: mongoose.Schema.Types.Mixed,
  timestamp: { type: Date, default: Date.now }
});
module.exports = mongoose.model('AuditLog', schema);
