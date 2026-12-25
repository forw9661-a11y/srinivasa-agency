const router = require('express').Router();
const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Cylinder = require('../models/Cylinder');
const Party = require('../models/Party');
const AuditLog = require('../models/AuditLog');
const { protect } = require('../middleware/auth');
router.use(protect);

async function createOne(req, item, session) {
  if (!item.partyId || !item.cylinderNumber || !item.transactionType)
    throw Object.assign(new Error('Party, cylinder number and status are required'), { status: 400 });
  const party = await Party.findOne({ _id: item.partyId, agencyId: req.user.agencyId }).session(session);
  if (!party) throw Object.assign(new Error('Party not found'), { status: 404 });
  let cylinder = await Cylinder.findOne({ agencyId: req.user.agencyId, cylinderNumber: String(item.cylinderNumber).trim() }).session(session);
  if (!cylinder) cylinder = await Cylinder.create([{ agencyId: req.user.agencyId, cylinderNumber: String(item.cylinderNumber).trim(), currentStatus: item.transactionType }], { session }).then(r => r[0]);
  else {
    cylinder.currentStatus = item.transactionType;
    await cylinder.save({ session });
  }
  const duplicate = await Transaction.findOne({
    agencyId: req.user.agencyId, partyId: party._id, cylinderId: cylinder._id,
    transactionType: item.transactionType, transactionDate: new Date(item.transactionDate || new Date()),
    status: item.transactionType === 'FULL' ? 'WAITING_FOR_RETURN' : { $exists: false }
  }).session(session);
  if (item.transactionType === 'FULL' && duplicate)
    throw Object.assign(new Error(`This cylinder is already issued to this party on this date`), { status: 409 });
  const eventDate = item.transactionDate || new Date();
  let issueDate = item.transactionType === 'FULL' ? eventDate : undefined;
  let status = item.transactionType === 'FULL' ? 'WAITING_FOR_RETURN' : undefined;
  let returnDate = item.transactionType === 'EMPTY' ? eventDate : null;
  const created = await Transaction.create([{
    agencyId: req.user.agencyId, partyId: party._id, cylinderId: cylinder._id,
    transactionDate: eventDate,
    transactionType: item.transactionType, quantity: item.quantity || 1, notes: item.notes || '',
    issueDate, returnDate, status,
    issueNotes: item.transactionType === 'FULL' ? (item.issueNotes || item.notes || '') : '',
    returnNotes: item.transactionType === 'EMPTY' ? (item.returnNotes || item.notes || '') : '',
    createdBy: req.user._id
  }], { session }).then(r => r[0]);
  if (item.transactionType === 'EMPTY') {
    const outstanding = await Transaction.findOne({
      agencyId: req.user.agencyId,
      partyId: party._id,
      cylinderId: cylinder._id,
      transactionType: 'FULL',
      status: 'WAITING_FOR_RETURN'
    }).sort({ issueDate: 1, createdAt: 1 }).session(session);
    if (outstanding) {
      outstanding.status = 'RETURNED';
      outstanding.returnDate = eventDate;
      outstanding.returnNotes = item.returnNotes || item.notes || '';
      outstanding.updatedBy = req.user._id;
      await outstanding.save({ session });
      await AuditLog.create([{ agencyId: req.user.agencyId, userId: req.user._id, action: 'RETURN', collectionName: 'transactions', recordId: outstanding._id, previousData: { status: 'WAITING_FOR_RETURN', returnDate: null }, newData: { status: 'RETURNED', returnDate: eventDate } }], { session });
    }
  }
  await AuditLog.create([{ agencyId: req.user.agencyId, userId: req.user._id, action: 'CREATE', collectionName: 'transactions', recordId: created._id, newData: created }], { session });
  return created;
}

router.get('/', async (req, res) => {
  const filter = { agencyId: req.user.agencyId };
  if (req.query.status) filter.transactionType = req.query.status;
  if (req.query.partyId) filter.partyId = req.query.partyId;
  if (req.query.startDate || req.query.endDate) {
    filter.transactionDate = {};
    if (req.query.startDate) filter.transactionDate.$gte = new Date(req.query.startDate);
    if (req.query.endDate) filter.transactionDate.$lte = new Date(`${req.query.endDate}T23:59:59.999Z`);
  }
  if (req.query.search) {
    const cylinders = await Cylinder.find({ agencyId: req.user.agencyId, cylinderNumber: { $regex: req.query.search, $options: 'i' } }).select('_id');
    filter.cylinderId = { $in: cylinders.map(c => c._id) };
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 25));
  const [rows, total] = await Promise.all([
    Transaction.find(filter).populate('partyId', 'name').populate('cylinderId', 'cylinderNumber').populate('createdBy', 'name')
      .sort({ transactionDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Transaction.countDocuments(filter)
  ]);
  res.json({ rows, total, page, pages: Math.ceil(total / limit) });
});

router.post('/bulk', async (req, res) => {
  if (!Array.isArray(req.body.entries) || !req.body.entries.length)
    return res.status(400).json({ message: 'At least one transaction entry is required' });
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      created = [];
      for (const item of req.body.entries) created.push(await createOne(req, item, session));
    });
    res.status(201).json({ message: `${created.length} transaction(s) saved`, rows: created });
  } catch (error) {
    res.status(error.status || 400).json({ message: error.message });
  } finally { await session.endSession(); }
});

router.post('/', async (req, res) => {
  req.body.entries = [req.body];
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => { created = [await createOne(req, req.body, session)]; });
    res.status(201).json(created[0]);
  } catch (error) { res.status(error.status || 400).json({ message: error.message }); }
  finally { await session.endSession(); }
});

router.put('/:id', async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let updated;
    await session.withTransaction(async () => {
      const previous = await Transaction.findOne({ _id: req.params.id, agencyId: req.user.agencyId }).session(session);
      if (!previous) throw Object.assign(new Error('Transaction not found'), { status: 404 });
      const previousData = previous.toObject();
      if (req.body.partyId) previous.partyId = req.body.partyId;
      if (req.body.transactionDate) previous.transactionDate = req.body.transactionDate;
      if (req.body.issueDate) previous.issueDate = req.body.issueDate;
      if (req.body.returnDate) previous.returnDate = req.body.returnDate;
      if (req.body.issueNotes !== undefined) previous.issueNotes = req.body.issueNotes;
      if (req.body.returnNotes !== undefined) previous.returnNotes = req.body.returnNotes;
      if (req.body.transactionType) previous.transactionType = req.body.transactionType;
      if (req.body.quantity) previous.quantity = req.body.quantity;
      if (req.body.notes !== undefined) previous.notes = req.body.notes;
      if (req.body.cylinderNumber) {
        let cylinder = await Cylinder.findOne({ agencyId: req.user.agencyId, cylinderNumber: req.body.cylinderNumber.trim() }).session(session);
        if (!cylinder) cylinder = await Cylinder.create([{ agencyId: req.user.agencyId, cylinderNumber: req.body.cylinderNumber.trim(), currentStatus: previous.transactionType }], { session }).then(r => r[0]);
        previous.cylinderId = cylinder._id;
        cylinder.currentStatus = previous.transactionType;
        await cylinder.save({ session });
      }
      previous.updatedBy = req.user._id;
      await previous.save({ session });
      await AuditLog.create([{ agencyId: req.user.agencyId, userId: req.user._id, action: 'UPDATE', collectionName: 'transactions', recordId: previous._id, previousData, newData: req.body }], { session });
      updated = previous;
    });
    res.json(await Transaction.findById(updated._id).populate('partyId', 'name').populate('cylinderId', 'cylinderNumber'));
  } catch (error) { res.status(error.status || 400).json({ message: error.message }); }
  finally { await session.endSession(); }
});

router.post('/:id/return', async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let returned;
    await session.withTransaction(async () => {
      const issue = await Transaction.findOne({
        _id: req.params.id, agencyId: req.user.agencyId, transactionType: 'FULL'
      }).populate('cylinderId partyId').session(session);
      if (!issue) throw Object.assign(new Error('Outstanding cylinder issue record not found'), { status: 404 });
      if (issue.status === 'RETURNED' || issue.returnDate)
        throw Object.assign(new Error('This cylinder issue has already been returned'), { status: 409 });
      const returnDate = req.body.returnDate ? new Date(req.body.returnDate) : new Date();
      if (Number.isNaN(returnDate.getTime()))
        throw Object.assign(new Error('A valid return date is required'), { status: 400 });
      issue.status = 'RETURNED';
      issue.returnDate = returnDate;
      issue.returnNotes = req.body.returnNotes || '';
      issue.updatedBy = req.user._id;
      await issue.save({ session });

      const returnTransaction = await Transaction.create([{
        agencyId: req.user.agencyId,
        partyId: issue.partyId._id,
        cylinderId: issue.cylinderId._id,
        transactionDate: returnDate,
        transactionType: 'EMPTY',
        quantity: 1,
        notes: req.body.returnNotes || '',
        returnDate,
        returnNotes: req.body.returnNotes || '',
        status: 'RETURNED',
        createdBy: req.user._id,
        updatedBy: req.user._id
      }], { session }).then(rows => rows[0]);

      issue.cylinderId.currentStatus = 'EMPTY';
      await issue.cylinderId.save({ session });
      await AuditLog.create([{ agencyId: req.user.agencyId, userId: req.user._id, action: 'RETURN', collectionName: 'transactions', recordId: issue._id, previousData: { status: 'WAITING_FOR_RETURN', returnDate: null }, newData: { status: 'RETURNED', returnDate } }], { session });
      returned = { issue, returnTransaction };
    });
    res.json({ message: 'Cylinder return recorded', ...returned });
  } catch (error) {
    res.status(error.status || 400).json({ message: error.message });
  } finally { await session.endSession(); }
});

router.delete('/:id', async (req, res) => {
  const previous = await Transaction.findOne({ _id: req.params.id, agencyId: req.user.agencyId });
  if (!previous) return res.status(404).json({ message: 'Transaction not found' });
  await AuditLog.create({ agencyId: req.user.agencyId, userId: req.user._id, action: 'DELETE', collectionName: 'transactions', recordId: previous._id, previousData: previous });
  await previous.deleteOne();
  const latest = await Transaction.findOne({ agencyId: req.user.agencyId, cylinderId: previous.cylinderId }).sort({ transactionDate: -1, createdAt: -1 });
  if (latest) {
    await Cylinder.updateOne({ _id: previous.cylinderId, agencyId: req.user.agencyId }, { currentStatus: latest.transactionType });
  } else {
    await Cylinder.updateOne({ _id: previous.cylinderId, agencyId: req.user.agencyId }, { currentStatus: 'EMPTY' });
  }
  res.json({ message: 'Transaction deleted' });
});
module.exports = router;
