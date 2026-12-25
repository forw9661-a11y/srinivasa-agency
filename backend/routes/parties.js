const router = require('express').Router();
const Party = require('../models/Party');
const Transaction = require('../models/Transaction');
const AuditLog = require('../models/AuditLog');
const { protect } = require('../middleware/auth');
router.use(protect);

router.get('/', async (req, res) => {
  const search = req.query.search ? { name: { $regex: req.query.search, $options: 'i' } } : {};
  const parties = await Party.find({ agencyId: req.user.agencyId, ...search }).sort({ name: 1 });
  res.json(parties);
});
router.post('/', async (req, res) => {
  if (!req.body.name?.trim()) return res.status(400).json({ message: 'Party name is required' });
  try {
    const party = await Party.create({ agencyId: req.user.agencyId, ...req.body });
    await AuditLog.create({ agencyId: req.user.agencyId, userId: req.user._id, action: 'CREATE', collectionName: 'parties', recordId: party._id, newData: party });
    res.status(201).json(party);
  } catch (error) {
    res.status(409).json({ message: 'A party with this name already exists' });
  }
});
router.put('/:id', async (req, res) => {
  const previous = await Party.findOne({ _id: req.params.id, agencyId: req.user.agencyId });
  if (!previous) return res.status(404).json({ message: 'Party not found' });
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : previous.name;
  if (!name) return res.status(400).json({ message: 'Party name is required' });
  if (name !== previous.name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await Party.findOne({
      agencyId: req.user.agencyId,
      name: { $regex: `^${escaped}$`, $options: 'i' },
      _id: { $ne: previous._id }
    });
    if (duplicate) return res.status(409).json({ message: 'A party with this name already exists' });
  }
  const previousData = previous.toObject();
  previous.name = name;
  if (typeof req.body.phone === 'string') previous.phone = req.body.phone.trim();
  if (typeof req.body.address === 'string') previous.address = req.body.address.trim();
  if (typeof req.body.notes === 'string') previous.notes = req.body.notes.trim();
  await previous.save();
  await AuditLog.create({ agencyId: req.user.agencyId, userId: req.user._id, action: 'UPDATE', collectionName: 'parties', recordId: previous._id, previousData, newData: req.body });
  res.json(previous);
});
router.delete('/:id', async (req, res) => {
  const count = await Transaction.countDocuments({ agencyId: req.user.agencyId, partyId: req.params.id });
  if (count) return res.status(409).json({ message: 'Party has transaction history and cannot be deleted. Edit its details instead.' });
  const party = await Party.findOneAndDelete({ _id: req.params.id, agencyId: req.user.agencyId });
  if (!party) return res.status(404).json({ message: 'Party not found' });
  res.json({ message: 'Party deleted' });
});
router.get('/:id/ledger', async (req, res) => {
  const party = await Party.findOne({ _id: req.params.id, agencyId: req.user.agencyId });
  if (!party) return res.status(404).json({ message: 'Party not found' });
  const rows = await Transaction.find({ agencyId: req.user.agencyId, partyId: party._id })
    .populate('cylinderId', 'cylinderNumber')
    .sort({ transactionDate: 1, createdAt: 1 });
  let balance = 0;
  const ledger = rows.map((row) => {
    const issued = row.transactionType === 'FULL' ? row.quantity : 0;
    const returned = row.transactionType === 'EMPTY' ? row.quantity : 0;
    balance += issued - returned;
    return { ...row.toObject(), issued, returned, balance };
  });
  const issueRows = await Transaction.find({
    agencyId: req.user.agencyId, partyId: party._id, transactionType: 'FULL'
  }).populate('cylinderId', 'cylinderNumber').sort({ issueDate: 1, createdAt: 1 });
  const now = new Date();
  const cylinderRecords = issueRows.map(row => {
    const issueDate = row.issueDate || row.transactionDate;
    const returned = row.status === 'RETURNED' || Boolean(row.returnDate);
    const endDate = returned ? row.returnDate : now;
    return {
      ...row.toObject(),
      cylinderNumber: row.cylinderId?.cylinderNumber,
      returned,
      waitingDays: Math.max(0, Math.floor((new Date(endDate) - new Date(issueDate)) / 86400000))
    };
  });
  res.json({
    party,
    ledger,
    cylinders: cylinderRecords,
    summary: {
      issued: ledger.reduce((n, r) => n + r.issued, 0),
      returned: ledger.reduce((n, r) => n + r.returned, 0),
      outstanding: cylinderRecords.filter(r => !r.returned).length
    }
  });
});
module.exports = router;
