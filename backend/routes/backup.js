const router = require('express').Router();
const Party = require('../models/Party');
const Cylinder = require('../models/Cylinder');
const Transaction = require('../models/Transaction');
const Setting = require('../models/Setting');
const { protect, adminOnly } = require('../middleware/auth');
router.use(protect, adminOnly);

router.get('/export', async (req, res) => {
  const agencyId = req.user.agencyId;
  const [parties, cylinders, transactions, settings] = await Promise.all([
    Party.find({ agencyId }), Cylinder.find({ agencyId }), Transaction.find({ agencyId }), Setting.find({ agencyId })
  ]);
  res.setHeader('Content-Disposition', 'attachment; filename="srinivasa-agency-backup.json"');
  res.json({ version: 1, exportedAt: new Date(), agency: settings[0] || null, parties, cylinders, transactions });
});

router.post('/validate', async (req, res) => {
  const data = req.body;
  const valid = data && data.version === 1 && Array.isArray(data.parties) && Array.isArray(data.cylinders) && Array.isArray(data.transactions);
  if (!valid) return res.status(400).json({ message: 'Invalid backup structure' });
  res.json({
    summary: { parties: data.parties.length, cylinders: data.cylinders.length, transactions: data.transactions.length },
    detectedDuplicates: {
      parties: data.parties.length - new Set(data.parties.map(p => p.name?.toLowerCase())).size,
      cylinders: data.cylinders.length - new Set(data.cylinders.map(c => c.cylinderNumber)).size
    }
  });
});

router.post('/import', async (req, res) => {
  const { data, strategy = 'merge' } = req.body;
  if (!data || data.version !== 1 || !Array.isArray(data.parties) || !Array.isArray(data.cylinders) || !Array.isArray(data.transactions))
    return res.status(400).json({ message: 'Invalid backup data' });
  const agencyId = req.user.agencyId;
  if (strategy === 'replace') {
    await Transaction.deleteMany({ agencyId });
    await Cylinder.deleteMany({ agencyId });
    await Party.deleteMany({ agencyId });
  }
  const partyMap = new Map();
  for (const partyData of data.parties) {
    if (!partyData.name) continue;
    let party = await Party.findOne({ agencyId, name: partyData.name });
    if (!party) party = await Party.create({ agencyId, name: partyData.name, phone: partyData.phone, address: partyData.address, notes: partyData.notes });
    partyMap.set(String(partyData._id), party._id);
  }
  const cylinderMap = new Map();
  for (const cylinderData of data.cylinders) {
    if (!cylinderData.cylinderNumber) continue;
    let cylinder = await Cylinder.findOne({ agencyId, cylinderNumber: cylinderData.cylinderNumber });
    if (!cylinder) cylinder = await Cylinder.create({ agencyId, cylinderNumber: cylinderData.cylinderNumber, currentStatus: cylinderData.currentStatus || 'EMPTY' });
    cylinderMap.set(String(cylinderData._id), cylinder._id);
  }
  let imported = 0;
  for (const transaction of data.transactions) {
    const partyId = partyMap.get(String(transaction.partyId));
    const cylinderId = cylinderMap.get(String(transaction.cylinderId));
    if (!partyId || !cylinderId) continue;
    const exists = await Transaction.findOne({ agencyId, partyId, cylinderId, transactionDate: new Date(transaction.transactionDate), transactionType: transaction.transactionType });
    if (!exists) {
      await Transaction.create({
        agencyId, partyId, cylinderId, transactionDate: transaction.transactionDate, transactionType: transaction.transactionType,
        quantity: transaction.quantity || 1, notes: transaction.notes || '', createdBy: req.user._id, updatedBy: req.user._id
      });
      imported++;
    }
  }
  if (data.agency?.agencyName) await Setting.findOneAndUpdate({ agencyId }, { agencyName: data.agency.agencyName, subtitle: data.agency.subtitle }, { upsert: true });
  res.json({ message: `Backup imported. ${imported} new transaction(s) added.`, imported });
});
module.exports = router;
