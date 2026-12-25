require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
app.use(helmet());
const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://srinivasa-agency.vercel.app',
  'https://srinivasa-agency-m6167jpo6-forw9661-6968.vercel.app',
  ...(process.env.CLIENT_URL || '').split(',').map(origin => origin.trim()).filter(Boolean)
]);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(Object.assign(new Error('Origin is not allowed by CORS'), { status: 403, expose: true }));
  },
  credentials: false,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '10mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/parties', require('./routes/parties'));
app.use('/api/cylinders', require('./routes/cylinders'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/audit', require('./routes/audit'));
app.use('/api/users', require('./routes/users'));
app.use('/api/backup', require('./routes/backup'));
app.use('/api/settings', require('./routes/settings'));

function databaseStatus() {
  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}

app.get('/', (req, res) => {
  res.json({
    application: 'SRINIVASA AGENCY - CYLINDER & PARTY LEDGER PRO',
    status: 'running',
    database: databaseStatus(),
    timestamp: new Date().toISOString()
  });
});

app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    application: 'SRINIVASA AGENCY - CYLINDER & PARTY LEDGER PRO',
    status: connected ? 'ok' : 'unavailable',
    database: connected ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.expose ? err.message : 'An unexpected server error occurred'
  });
});

app.use((req, res) => {
  res.status(404).json({ message: 'API route not found' });
});

async function start() {
  const port = process.env.PORT || 5000;
  app.listen(port, () =>
    console.log(`Backend listening on port ${port}`)
  );

  try {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not configured');
    mongoose.connection.on('disconnected', () => console.error('MongoDB disconnected'));
    mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));
    await mongoose.connect(process.env.MONGODB_URI);
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error.message);
  }
}
start();
