const router = require('express').Router();
const Cylinder = require('../models/Cylinder');
const Transaction = require('../models/Transaction');
const Setting = require('../models/Setting');
const AuditLog = require('../models/AuditLog');
const { protect } = require('../middleware/auth');
router.use(protect);

router.get('/', async (req, res) => {
  const filter = { agencyId: req.user.agencyId };
  if (req.query.search) filter.cylinderNumber = { $regex: req.query.search, $options: 'i' };
  if (req.query.status) filter.currentStatus = req.query.status;
  const cylinders = await Cylinder.find(filter).sort({ cylinderNumber: 1 });
  res.json(cylinders);
});
router.post('/', async (req, res) => {
  if (!req.body.cylinderNumber?.trim()) return res.status(400).json({ message: 'Cylinder number is required' });
  try {
    const cylinder = await Cylinder.create({ agencyId: req.user.agencyId, cylinderNumber: req.body.cylinderNumber.trim(), currentStatus: req.body.currentStatus || 'EMPTY' });
    res.status(201).json(cylinder);
  } catch (error) { res.status(409).json({ message: 'Cylinder number already exists' }); }
});
router.put('/:id', async (req, res) => {
  const cylinderNumber = String(req.body.cylinderNumber || '').trim();
  if (!cylinderNumber) return res.status(400).json({ message: 'Cylinder number is required' });
  const cylinder = await Cylinder.findOne({ _id: req.params.id, agencyId: req.user.agencyId });
  if (!cylinder) return res.status(404).json({ message: 'Cylinder not found' });
  if (cylinder.cylinderNumber !== cylinderNumber) {
    const escaped = cylinderNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await Cylinder.findOne({
      agencyId: req.user.agencyId,
      cylinderNumber: { $regex: `^${escaped}$`, $options: 'i' },
      _id: { $ne: cylinder._id }
    });
    if (duplicate) return res.status(409).json({ message: 'A cylinder with this number already exists' });
  }
  const previousData = cylinder.toObject();
  cylinder.cylinderNumber = cylinderNumber;
  await cylinder.save();
  await AuditLog.create({
    agencyId: req.user.agencyId,
    userId: req.user._id,
    action: 'RENAME',
    collectionName: 'cylinders',
    recordId: cylinder._id,
    previousData,
    newData: cylinder.toObject()
  });
  res.json(cylinder);
});
router.get('/tracking', async (req, res) => {
  const issueFilter = { agencyId: req.user.agencyId, transactionType: 'FULL' };
  if (req.query.partyId) issueFilter.partyId = req.query.partyId;
  if (req.query.status === 'WAITING_FOR_RETURN') issueFilter.status = 'WAITING_FOR_RETURN';
  if (req.query.status === 'RETURNED') issueFilter.status = 'RETURNED';
  if (req.query.cylinderNumber) {
    const matches = await Cylinder.find({ agencyId: req.user.agencyId, cylinderNumber: { $regex: req.query.cylinderNumber, $options: 'i' } }).select('_id');
    issueFilter.cylinderId = { $in: matches.map(c => c._id) };
  }
  if (req.query.startDate || req.query.endDate) {
    issueFilter.issueDate = {};
    if (req.query.startDate) issueFilter.issueDate.$gte = new Date(req.query.startDate);
    if (req.query.endDate) issueFilter.issueDate.$lte = new Date(`${req.query.endDate}T23:59:59.999Z`);
  }

  const issues = await Transaction.find(issueFilter)
    .populate('partyId', 'name phone')
    .populate('cylinderId', 'cylinderNumber currentStatus')
    .sort({ createdAt: -1 });
  const now = new Date();
  const setting = await Setting.findOne({ agencyId: req.user.agencyId });
  const overdueDays = Math.max(1, Number(req.query.overdueDays) || setting?.overdueDays || 7);
  const records = issues.map(issue => {
    const issueDate = issue.issueDate || issue.transactionDate;
    const endDate = issue.status === 'RETURNED' && issue.returnDate ? issue.returnDate : now;
    const elapsedDays = Math.max(0, Math.floor((endDate - new Date(issueDate)) / 86400000));
    return {
      ...issue.toObject(),
      cylinderNumber: issue.cylinderId?.cylinderNumber,
      partyName: issue.partyId?.name,
      issueDate,
      elapsedDays,
      overdue: issue.status !== 'RETURNED' && elapsedDays > overdueDays
    };
  });
  const groupedMap = new Map();
  records.forEach(record => {
    const number = record.cylinderNumber || 'Unknown';
    if (!groupedMap.has(number)) groupedMap.set(number, []);
    groupedMap.get(number).push(record);
  });
  const groups = [...groupedMap.entries()].map(([cylinderNumber, items]) => ({ cylinderNumber, count: items.length, items }));

  const allIssues = await Transaction.find({ agencyId: req.user.agencyId, transactionType: 'FULL' });
  const returned = allIssues.filter(r => r.status === 'RETURNED' || r.returnDate).length;
  const waiting = allIssues.filter(r => r.status !== 'RETURNED' && !r.returnDate).length;
  const overdue = allIssues.filter(r => {
    if (r.status === 'RETURNED' || r.returnDate) return false;
    const start = r.issueDate || r.transactionDate;
    return Math.max(0, Math.floor((now - new Date(start)) / 86400000)) > overdueDays;
  }).length;
  const durations = allIssues.filter(r => r.status !== 'RETURNED' && !r.returnDate).map(r => {
    const start = r.issueDate || r.transactionDate;
    return Math.max(0, Math.floor((now - new Date(start)) / 86400000));
  });
  res.json({
    groups,
    summary: {
      issued: allIssues.reduce((n, r) => n + (r.quantity || 1), 0),
      returned: returned,
      waiting,
      overdue,
      longestOutstanding: durations.length ? Math.max(...durations) : 0,
      overdueDays
    }
  });
});
router.get('/:id/history', async (req, res) => {
  const cylinder = await Cylinder.findOne({ _id: req.params.id, agencyId: req.user.agencyId });
  if (!cylinder) return res.status(404).json({ message: 'Cylinder not found' });
  const history = await Transaction.find({ agencyId: req.user.agencyId, cylinderId: cylinder._id })
    .populate('partyId', 'name').sort({ transactionDate: -1, createdAt: -1 });
  const issued = history.filter(t => t.transactionType === 'FULL').reduce((n, t) => n + t.quantity, 0);
  const returned = history.filter(t => t.transactionType === 'EMPTY').reduce((n, t) => n + t.quantity, 0);
  res.json({ cylinder, history, summary: { issued, returned } });
});
module.exports = router;
