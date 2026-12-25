const router = require('express').Router();
const AuditLog = require('../models/AuditLog');
const { protect } = require('../middleware/auth');
router.use(protect);
router.get('/', async (req, res) => {
  const rows = await AuditLog.find({ agencyId: req.user.agencyId }).populate('userId', 'name email').sort({ timestamp: -1 }).limit(100);
  res.json(rows);
});
module.exports = router;
