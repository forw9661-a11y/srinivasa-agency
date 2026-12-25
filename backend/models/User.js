const mongoose = require('mongoose');
const userSchema = new mongoose.Schema({
  agencyId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'staff'], default: 'staff' },
  resetPasswordToken: String,
  resetPasswordExpires: Date
}, { timestamps: true });
userSchema.index({ agencyId: 1, email: 1 }, { unique: true });
module.exports = mongoose.model('User', userSchema);
