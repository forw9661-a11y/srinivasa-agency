const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');
router.use(protect);

router.get('/', adminOnly, async (req, res) => {
  const users = await User.find({ agencyId: req.user.agencyId }).select('-passwordHash').sort({ createdAt: -1 });
  res.json(users);
});
router.post('/', adminOnly, [
  body('name').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('role').isIn(['admin', 'staff'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: errors.array()[0].msg });
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await User.create({
    agencyId: req.user.agencyId, name: req.body.name, email: req.body.email, passwordHash, role: req.body.role
  });
  res.status(201).json({ id: user._id, name: user.name, email: user.email, role: user.role });
});
router.delete('/:id', adminOnly, async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) return res.status(400).json({ message: 'Cannot delete your own account' });
  await User.findOneAndDelete({ _id: req.params.id, agencyId: req.user.agencyId });
  res.json({ message: 'User removed' });
});
module.exports = router;
