const router = require('express').Router();
const Setting = require('../models/Setting');
const { protect, adminOnly } = require('../middleware/auth');
router.use(protect);
router.get('/', async (req, res) => {
  const setting = await Setting.findOne({ agencyId: req.user.agencyId });
  res.json(setting || { agencyName: 'SRINIVASA AGENCY', subtitle: 'CYLINDER & PARTY LEDGER PRO' });
});
router.put('/', adminOnly, async (req, res) => {
  const setting = await Setting.findOneAndUpdate(
    { agencyId: req.user.agencyId },
    { agencyName: req.body.agencyName, subtitle: req.body.subtitle, overdueDays: req.body.overdueDays || 7 },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.json(setting);
});
module.exports = router;
