const router = require('express').Router();
const Party = require('../models/Party');
const Cylinder = require('../models/Cylinder');
const Transaction = require('../models/Transaction');
const Setting = require('../models/Setting');
const { protect } = require('../middleware/auth');
router.use(protect);

router.get('/summary', async (req, res) => {
  const agencyId = req.user.agencyId;
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const [parties, cylinders, issued, returned, today, total, recent, partyStats] = await Promise.all([
    Party.countDocuments({ agencyId }),
    Cylinder.countDocuments({ agencyId }),
    Transaction.aggregate([{ $match: { agencyId, transactionType: 'FULL' } }, { $group: { _id: null, value: { $sum: '$quantity' } } }]),
    Transaction.aggregate([{ $match: { agencyId, transactionType: 'EMPTY' } }, { $group: { _id: null, value: { $sum: '$quantity' } } }]),
    Transaction.countDocuments({ agencyId, transactionDate: { $gte: todayStart } }),
    Transaction.countDocuments({ agencyId }),
    Transaction.find({ agencyId }).populate('partyId', 'name').populate('cylinderId', 'cylinderNumber').sort({ transactionDate: -1, createdAt: -1 }).limit(8),
    Transaction.aggregate([
      { $match: { agencyId } },
      { $group: { _id: '$partyId', count: { $sum: '$quantity' } } },
      { $sort: { count: -1 } }, { $limit: 5 },
      { $lookup: { from: 'parties', localField: '_id', foreignField: '_id', as: 'party' } },
      { $unwind: '$party' }, { $project: { name: '$party.name', count: 1 } }
    ])
  ]);
  const last14 = await Transaction.aggregate([
    { $match: { agencyId, transactionDate: { $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } } },
    { $group: {
      _id: { date: { $dateToString: { format: '%Y-%m-%d', date: '$transactionDate' } }, type: '$transactionType' },
      quantity: { $sum: '$quantity' }
    } },
    { $sort: { '_id.date': 1 } }
  ]);
  const issueRecords = await Transaction.find({ agencyId, transactionType: 'FULL' }).select('issueDate transactionDate status returnDate quantity');
  const now = new Date();
  const setting = await Setting.findOne({ agencyId });
  const overdueDays = setting?.overdueDays || 7;
  const waitingRecords = issueRecords.filter(r => r.status !== 'RETURNED' && !r.returnDate);
  const waiting = waitingRecords.length;
  const overdue = waitingRecords.filter(r => {
    const start = r.issueDate || r.transactionDate;
    return Math.max(0, Math.floor((now - new Date(start)) / 86400000)) > overdueDays;
  }).length;
  const durations = waitingRecords.map(r => {
    const start = r.issueDate || r.transactionDate;
    return Math.max(0, Math.floor((now - new Date(start)) / 86400000));
  });
  const dailyMap = {};
  last14.forEach(r => { dailyMap[r._id.date] ||= { date: r._id.date, FULL: 0, EMPTY: 0 }; dailyMap[r._id.date][r._id.type] = r.quantity; });
  res.json({
    cards: {
      parties, cylinders, issued: issued[0]?.value || 0, returned: returned[0]?.value || 0,
      outstanding: (issued[0]?.value || 0) - (returned[0]?.value || 0), today, total
      , waiting, overdue, overdueDays, longestOutstanding: durations.length ? Math.max(...durations) : 0
    },
    chart: Object.values(dailyMap), recent, mostActive: partyStats
  });
});
module.exports = router;
