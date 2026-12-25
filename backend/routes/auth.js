const router = require('express').Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Setting = require('../models/Setting');
const { protect } = require('../middleware/auth');

const sign = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, agencyId: u.agencyId });
const validate = (req, res, next) => {
  const result = validationResult(req);
  if (!result.isEmpty()) return res.status(400).json({ message: result.array()[0].msg, errors: result.array() });
  next();
};

router.post('/register', [
  body('name').trim().isLength({ min: 2 }).withMessage('Name is required'),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
], validate, async (req, res) => {
  try {
    const existing = await User.findOne({ email: req.body.email });
    if (existing) return res.status(409).json({ message: 'An account already exists with this email' });
    const agencyId = new mongoose.Types.ObjectId();
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const user = await User.create({ agencyId, name: req.body.name, email: req.body.email, passwordHash, role: 'admin' });
    await Setting.create({ agencyId, agencyName: 'SRINIVASA AGENCY', subtitle: 'CYLINDER & PARTY LEDGER PRO' });
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (error) { res.status(400).json({ message: error.message }); }
});

router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty()
], validate, async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash)))
    return res.status(401).json({ message: 'Invalid email or password' });
  res.json({ token: sign(user), user: publicUser(user) });
});

router.get('/me', protect, (req, res) => res.json(publicUser(req.user)));

router.post('/forgot-password', body('email').isEmail(), async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    user.resetPasswordToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
  }
  res.json({ message: 'If the account exists, password reset instructions have been prepared.' });
});

router.post('/reset-password', [
  body('token').notEmpty(), body('password').isLength({ min: 8 })
], validate, async (req, res) => {
  const user = await User.findOne({ resetPasswordToken: req.body.token, resetPasswordExpires: { $gt: new Date() } });
  if (!user) return res.status(400).json({ message: 'Reset token is invalid or expired' });
  user.passwordHash = await bcrypt.hash(req.body.password, 12);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
  res.json({ message: 'Password reset successfully' });
});

router.put('/profile', protect, [
  body('name').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail()
], validate, async (req, res) => {
  req.user.name = req.body.name;
  req.user.email = req.body.email;
  await req.user.save();
  res.json(publicUser(req.user));
});

module.exports = router;
