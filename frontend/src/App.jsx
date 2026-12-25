import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import api from './services/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import {
  Search, Plus, PackageCheck, RotateCcw, WalletCards, Users, Eye, Edit3,
  Trash2, Download, Upload, FileText, CheckCircle2, XCircle
} from 'lucide-react';
import './App.css';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="page-loader">Loading...</div>;
  return user ? children : <Navigate to="/login" replace />;
}
function errorText(error) {
  if (error.isAxiosError && !error.response) return 'Network error: unable to reach the server';
  if (!error.response && error.message) return error.message;
  return error.response?.data?.message || 'The server could not complete the request';
}
function transactionLabel(type) {
  return type === 'FULL' ? 'FULL — Issued' : 'EMPTY — Returned';
}

function AuthPage({ mode }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';
  const update = e => setForm({ ...form, [e.target.name]: e.target.value });
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      if (mode === 'forgot') {
        await api.post('/auth/forgot-password', { email: form.email });
        setSuccess('If the account exists, reset instructions have been prepared.');
      } else if (isLogin) {
        await login({ email: form.email, password: form.password });
        navigate('/', { replace: true });
      } else {
        await register(form);
        navigate('/', { replace: true });
      }
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  };
  return (
    <div className="auth-page">
      <div className="auth-brand"><div className="brand-mark large">SA</div><h1>SRINIVASA AGENCY</h1><p>CYLINDER & PARTY LEDGER PRO</p></div>
      <form className="auth-card" onSubmit={submit}>
        <h2>{mode === 'forgot' ? 'Reset password' : isLogin ? 'Welcome back' : 'Create your account'}</h2>
        <p className="muted">{mode === 'forgot' ? 'Enter your registered email address.' : 'Sign in to manage your cylinder ledger.'}</p>
        {error && <div className="alert error">{error}</div>}
        {success && <div className="alert success">{success}</div>}
        {!isLogin && mode !== 'forgot' && <label>Full name<input name="name" value={form.name} onChange={update} required /></label>}
        <label>Email address<input type="email" name="email" value={form.email} onChange={update} required /></label>
        {mode !== 'forgot' && <label>Password<input type="password" name="password" value={form.password} onChange={update} required minLength={8} /></label>}
        <button className="button primary full" disabled={busy}>{busy ? 'Please wait...' : mode === 'forgot' ? 'Send reset request' : isLogin ? 'Sign in' : 'Create account'}</button>
        {isLogin && <a className="auth-link" href="/forgot-password">Forgot password?</a>}
        {!isLogin && mode !== 'forgot' && <a className="auth-link" href="/login">Already have an account? Sign in</a>}
        {isLogin && <a className="auth-link" href="/register">New here? Create account</a>}
        {mode === 'forgot' && <a className="auth-link" href="/login">Back to sign in</a>}
      </form>
    </div>
  );
}

function PageHeader({ title, subtitle, action }) {
  return <div className="page-header"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}</div>;
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (char === '"' && quoted && source[i + 1] === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(cell); cell = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some(value => value.trim())) rows.push(row);
      row = []; cell = '';
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}

function importDateValue(value) {
  const toIsoDate = (yearValue, monthValue, dayValue) => {
    const year = Number(yearValue);
    const month = Number(monthValue);
    const day = Number(dayValue);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(Math.round((value - 25569) * 86400000));
    return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
  }
  const text = String(value ?? '').trim();
  if (!text) return '';
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) return toIsoDate(match[1], match[2], match[3]);
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (match) return toIsoDate(match[3], match[2], match[1]);
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

function normalizePartyName(name) {
  return String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function hasControlCharacters(value) {
  return Array.from(value).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);
}

function useLoad(url, setter) {
  useEffect(() => { api.get(url).then(r => setter(r.data)).catch(console.error); }, [url, setter]);
}

function Dashboard() {
  const [data, setData] = useState(null);
  useLoad('/dashboard/summary', setData);
  if (!data) return <div className="page-loader">Loading dashboard...</div>;
  const cards = [
    ['Total Parties', data.cards.parties, Users, 'purple'],
    ['Cylinders Issued', data.cards.issued, PackageCheck, 'blue'],
    ['Cylinders Returned', data.cards.returned, RotateCcw, 'green'],
    ['Outstanding', data.cards.outstanding, WalletCards, 'red'],
    ['Waiting for Return', data.cards.waiting ?? 0, RotateCcw, 'red'],
    ['Longest Outstanding', `${data.cards.longestOutstanding ?? 0}d`, WalletCards, 'purple'],
  ];
  return (
    <>
      <PageHeader title="Business Dashboard" subtitle="Today's operational overview" />
      <div className="stat-grid">
        {cards.map(([label, value, Icon, color]) => <div className="stat-card" key={label}><div className={`stat-icon ${color}`}><Icon /></div><div><span>{label}</span><strong>{value}</strong></div></div>)}
        <div className="stat-card"><div className="stat-icon indigo"><PackageCheck /></div><div><span>Today's Transactions</span><strong>{data.cards.today}</strong></div></div>
        <div className="stat-card"><div className="stat-icon slate"><FileText /></div><div><span>Total Transactions</span><strong>{data.cards.total}</strong></div></div>
      </div>
      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <div className="panel-header"><div><h2>Issued vs Returned</h2><p>Last 14 days</p></div></div>
          <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.chart}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={v => v.slice(5)} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="FULL" fill="#4f46e5" radius={[4,4,0,0]} /><Bar dataKey="EMPTY" fill="#22a06b" radius={[4,4,0,0]} /></BarChart>
          </ResponsiveContainer></div>
        </section>
        <section className="panel"><div className="panel-header"><div><h2>Most Active Parties</h2><p>By cylinder volume</p></div></div>
          <div className="active-list">{data.mostActive.map((p,i) => <div key={p.name}><span className="rank">{i+1}</span><strong>{p.name}</strong><em>{p.count}</em></div>)}</div>
        </section>
      </div>
      <section className="panel"><div className="panel-header"><div><h2>Recent Transactions</h2><p>Latest cylinder movements</p></div></div><TransactionTable rows={data.recent} compact /></section>
    </>
  );
}

function TransactionTable({ rows = [], compact = false, onDelete }) {
  return (
    <div className="table-wrap"><table><thead><tr><th>Date</th><th>Party</th><th>Cylinder</th><th>Type</th>{!compact && <th>Remarks</th>}<th>Qty</th>{onDelete && <th>Actions</th>}</tr></thead>
      <tbody>{rows.map(r => <tr key={r._id}>
        <td>{new Date(r.transactionDate).toLocaleDateString()}</td><td>{r.partyId?.name || '-'}</td><td><strong>{r.cylinderId?.cylinderNumber || '-'}</strong></td>
        <td><span className={`badge ${r.transactionType === 'FULL' ? 'blue' : 'green'}`}>{transactionLabel(r.transactionType)}</span></td>
        {!compact && <td>{r.notes || '-'}</td>}<td>{r.quantity || 1}</td>
        {onDelete && <td><button className="icon-button danger" onClick={() => onDelete(r)}><Trash2 size={16}/></button></td>}
      </tr>)}</tbody></table>{rows.length === 0 && <div className="empty-state">No transactions found</div>}</div>
  );
}

function DataEntry() {
  const [parties, setParties] = useState([]);
  const [partyId, setPartyId] = useState('');
  const [partyModal, setPartyModal] = useState(false);
  const [partyForm, setPartyForm] = useState({ name: '', phone: '', address: '', notes: '' });
  const [date, setDate] = useState(new Date().toISOString().slice(0,10));
  const [type, setType] = useState('FULL');
  const [multiPartyEntry, setMultiPartyEntry] = useState(false);
  const [paste, setPaste] = useState('');
  const [rows, setRows] = useState([]);
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const loadParties = () => api.get('/parties').then(r => { setParties(r.data); return r.data; }).catch(err => {
    setError(errorText(err));
    throw err;
  });
  useEffect(() => { loadParties().catch(() => {}); }, []);
  const createParty = async () => {
    setError('');
    if (!partyForm.name.trim()) return setError('Party name is required');
    try {
      const { data } = await api.post('/parties', partyForm);
      await loadParties();
      setPartyId(data._id);
      setPartyModal(false);
      setPartyForm({ name: '', phone: '', address: '', notes: '' });
      setMessage(`Party "${data.name}" created and selected`);
    } catch (err) { setError(errorText(err)); }
  };
  const fillSlots = () => {
    const values = paste.split(/[\s,\n]+/).map(v => v.trim()).filter(Boolean);
    const unique = [...new Set(values)];
    setRows(unique.map(cylinderNumber => ({ cylinderNumber, quantity: 1, partyId: multiPartyEntry ? partyId : '', notes })));
  };
  const importFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    setImportBusy(true);
    setImportPreview(null);
    try {
      let sourceRows;
      if (file.name.toLowerCase().endsWith('.csv')) {
        sourceRows = parseCsvRows(await file.text());
      } else if (file.name.toLowerCase().endsWith('.xlsx')) {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(await file.arrayBuffer());
        const worksheet = workbook.worksheets[0];
        if (!worksheet) throw new Error('The workbook has no worksheets');
        sourceRows = [];
        worksheet.eachRow(row => {
          sourceRows.push(row.values.slice(1).map(cell => {
            if (cell == null) return '';
            if (cell instanceof Date) return cell;
            if (typeof cell === 'object') {
              if (cell.richText) return cell.richText.map(part => part.text).join('');
              return cell.text ?? cell.result ?? cell.value ?? '';
            }
            return cell;
          }));
        });
      } else {
        throw new Error('Choose a .csv or .xlsx file');
      }
      if (sourceRows.length > 5001) throw new Error('Import is limited to 5,000 data rows per file');

      const normalizeHeader = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const firstRow = sourceRows[0] || [];
      const headerKeys = firstRow.map(normalizeHeader);
      const aliases = {
        cylinder: ['cylindernumber', 'cylinderno', 'cylinder', 'cylinderid', 'identifier'],
        party: ['partyname', 'party', 'customername', 'customer'],
        date: ['filldate', 'date', 'issuedate', 'transactiondate'],
        status: ['statusconsent', 'status', 'transactiontype', 'type'],
        emptyDate: ['emptydate', 'returndate', 'return_date'],
        quantity: ['quantity', 'qty'],
        notes: ['notes', 'remarks', 'remark', 'notesremarks']
      };
      const headerRow = headerKeys.some(value => Object.values(aliases).some(names => names.includes(value)));
      const indexOf = name => headerRow ? headerKeys.findIndex(value => aliases[name].includes(value)) : -1;
      const cylinderIndex = headerRow ? indexOf('cylinder') : 0;
      const partyIndex = indexOf('party');
      const dateIndex = indexOf('date');
      const statusIndex = indexOf('status');
      const emptyDateIndex = indexOf('emptyDate');
      const quantityIndex = indexOf('quantity');
      const notesIndex = indexOf('notes');
      const dataRows = sourceRows.slice(headerRow ? 1 : 0);
      const currentParties = await loadParties();
      const partyByName = new Map();
      currentParties.forEach(party => {
        const key = normalizePartyName(party.name);
        if (!partyByName.has(key)) partyByName.set(key, party);
      });
      const fallbackParty = currentParties.find(party => party._id === partyId);
      const imported = [];
      const invalid = [];
      const previewRows = [];
      const seen = new Set();
      dataRows.forEach((sourceRow, index) => {
        const rowNumber = index + (headerRow ? 2 : 1);
        const cylinderNumber = String(sourceRow[cylinderIndex] ?? '').trim();
        if (!cylinderNumber && !sourceRow.some(value => String(value ?? '').trim())) return;
        const rowErrors = [];
        if (!cylinderNumber || cylinderNumber.length > 100 || hasControlCharacters(cylinderNumber))
          rowErrors.push(`Row ${rowNumber}: cylinder number is missing or invalid`);
        const rawPartyName = partyIndex >= 0 ? String(sourceRow[partyIndex] ?? '').trim().replace(/\s+/g, ' ') : fallbackParty?.name || '';
        if (!rawPartyName || rawPartyName.length > 120 || hasControlCharacters(rawPartyName))
          rowErrors.push(`Row ${rowNumber}: party name is missing or invalid${partyIndex < 0 && !rawPartyName ? ' and no party is selected in Transaction details' : ''}`);
        const party = partyByName.get(normalizePartyName(rawPartyName));
        const rawStatus = statusIndex >= 0 ? String(sourceRow[statusIndex] ?? '').trim() : type;
        let transactionType = '';
        const fullStatus = /^(full|issued|full\s*\(issued\))$/i.test(rawStatus) || /\bfull\b|\bissued\b/i.test(rawStatus);
        const emptyStatus = /^(empty|returned|empty\s*\(returned\))$/i.test(rawStatus) || /\bempty\b|\breturned\b/i.test(rawStatus);
        if (fullStatus !== emptyStatus) transactionType = fullStatus ? 'FULL' : 'EMPTY';
        if (!transactionType) rowErrors.push(`Row ${rowNumber}: status must identify FULL (Issued) or EMPTY (Returned)`);
        const rawQuantity = quantityIndex >= 0 ? sourceRow[quantityIndex] : 1;
        const quantity = rawQuantity === '' || rawQuantity == null ? 1 : Number(rawQuantity);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000000) rowErrors.push(`Row ${rowNumber}: quantity must be a positive whole number no greater than 1,000,000`);
        const fillDate = dateIndex >= 0 ? importDateValue(sourceRow[dateIndex]) : date;
        const emptyDate = emptyDateIndex >= 0 ? importDateValue(sourceRow[emptyDateIndex]) : '';
        const genericDateColumn = headerRow && dateIndex >= 0 && headerKeys[dateIndex] === 'date';
        const transactionDate = transactionType === 'EMPTY'
          ? emptyDate || (dateIndex < 0 || genericDateColumn ? fillDate : '')
          : fillDate;
        if (!transactionDate) rowErrors.push(`Row ${rowNumber}: a valid ${transactionType === 'EMPTY' ? 'empty/return or fill' : 'fill/issue'} date is required`);
        const notesValue = notesIndex >= 0 ? String(sourceRow[notesIndex] ?? '').trim() : notes;
        if (notesValue.length > 5000) rowErrors.push(`Row ${rowNumber}: notes exceed 5,000 characters`);
        const duplicateKey = `${normalizePartyName(rawPartyName)}|${cylinderNumber.toLowerCase()}|${transactionDate}|${transactionType}`;
        if (seen.has(duplicateKey)) rowErrors.push(`Row ${rowNumber}: duplicate ${transactionType} entry for cylinder ${cylinderNumber}`);
        seen.add(duplicateKey);
        const previewRow = {
          rowNumber,
          partyName: rawPartyName || `Missing party (row ${rowNumber})`,
          normalizedParty: normalizePartyName(rawPartyName),
          isNewParty: !!rawPartyName && !party,
          cylinderNumber,
          quantity,
          fillDate,
          emptyDate,
          transactionDate,
          transactionType,
          rawStatus,
          notes: notesValue,
          validationErrors: rowErrors
        };
        if (rowErrors.length) {
          invalid.push(...rowErrors);
          previewRows.push(previewRow);
          return;
        }
        imported.push(previewRow);
        previewRows.push(previewRow);
      });
      const grouped = new Map();
      previewRows.forEach(entry => {
        const key = entry.normalizedParty || `missing-row-${entry.rowNumber}`;
        const group = grouped.get(key) || { name: entry.partyName, quantity: 0, entries: [] };
        if (Number.isInteger(entry.quantity) && entry.quantity > 0) group.quantity += entry.quantity;
        group.entries.push(entry);
        grouped.set(key, group);
      });
      setImportPreview({
        entries: imported,
        errors: invalid,
        serverError: '',
        groups: [...grouped.values()],
        missingParties: [...new Map(previewRows.filter(entry => entry.isNewParty).map(entry => [entry.normalizedParty, entry.partyName])).values()],
        partyCount: new Set(previewRows.map(entry => entry.normalizedParty).filter(Boolean)).size,
        totalQuantity: previewRows.reduce((sum, entry) => sum + (Number.isInteger(entry.quantity) && entry.quantity > 0 ? entry.quantity : 0), 0),
        invalidRowCount: new Set(previewRows.filter(entry => entry.validationErrors.length).map(entry => entry.rowNumber)).size
      });
      if (!imported.length && !invalid.length) throw new Error('No cylinder rows were found in the selected file');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setImportBusy(false);
    }
  };
  const confirmImport = async () => {
    if (!importPreview || importPreview.errors.length || !importPreview.entries.length) return;
    const newPartyText = importPreview.missingParties.length
      ? ` This will create ${importPreview.missingParties.length} missing party record(s).`
      : '';
    if (!window.confirm(`Import ${importPreview.entries.length} transaction rows for ${importPreview.partyCount} parties?${newPartyText}`)) return;
    setImportBusy(true);
    setError('');
    try {
      const { data } = await api.post('/transactions/import', {
        entries: importPreview.entries.map(({ rowNumber, partyName, cylinderNumber, quantity, transactionDate, transactionType, notes: entryNotes }) => ({
          rowNumber, partyName, cylinderNumber, quantity, transactionDate, transactionType, notes: entryNotes
        })),
        createMissingParties: importPreview.missingParties.length > 0
      });
      const breakdown = (data.parties || []).map(party => `${party.name}: ${party.entries} entries`).join(' · ');
      setMessage(`${data.message}. ${breakdown}${breakdown ? ' · ' : ''}Waiting for return: ${data.summary.waiting} · Returned: ${data.summary.returned}`);
      setImportPreview(null);
      await loadParties();
    } catch (err) {
      const serverErrors = err.response?.data?.errors;
      if (serverErrors?.length) setImportPreview(current => ({ ...current, errors: serverErrors }));
      else setImportPreview(current => ({ ...current, serverError: errorText(err) }));
    } finally {
      setImportBusy(false);
    }
  };
  const downloadImportTemplate = () => {
    const blob = new Blob(['Cylinder Number,Fill Date,Party Name,Status / Consent,Empty Date,Quantity,Notes / Remarks\r\n'], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'cylinder-entry-template.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const save = async () => {
    setMessage(''); setError('');
    if (!rows.length) return setError('Add at least one cylinder');
    const invalidRows = rows.map((row, index) => ({
      row,
      index
    })).filter(({ row }) => !row.cylinderNumber.trim() || !Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 1);
    if (invalidRows.length)
      return setError(`Check cylinder number and quantity on row(s): ${invalidRows.map(({ index }) => index + 1).join(', ')}`);
    const missingPartyRows = multiPartyEntry ? rows.reduce((missing, row, index) => {
      if (!row.partyId) missing.push(index + 1);
      return missing;
    }, []) : [];
    if (missingPartyRows.length)
      return setError(`Select a party for row(s): ${missingPartyRows.join(', ')}`);
    if (!multiPartyEntry && !partyId) return setError('Select a party');
    const numbers = rows.map(row => row.cylinderNumber.trim().toLowerCase());
    if (new Set(numbers).size !== numbers.length)
      return setError('Duplicate cylinder numbers are present. Remove duplicates before saving.');
    try {
      await api.post('/transactions/bulk', { entries: rows.map(row => ({
        partyId: multiPartyEntry ? row.partyId : partyId,
        cylinderNumber: row.cylinderNumber.trim(),
        transactionDate: date,
        transactionType: type,
        quantity: Number(row.quantity),
        notes: row.notes
      })) });
      const partyCount = new Set(rows.map(row => multiPartyEntry ? row.partyId : partyId)).size;
      setMessage(multiPartyEntry
        ? `${rows.length} transaction(s) saved successfully for ${partyCount} parties`
        : `${rows.length} transaction(s) saved successfully`);
      setRows([]); setPaste('');
    } catch (err) { setError(errorText(err)); }
  };
  return (
    <>
      <PageHeader title="Data Entry" subtitle="Add single or bulk cylinder transactions" />
      {message && <div className="alert success"><CheckCircle2 size={18}/>{message}</div>}
      {error && <div className="alert error"><XCircle size={18}/>{error}</div>}
      {importPreview && <div className="modal-backdrop"><div className="modal import-review">
        <div className="modal-header"><div><h2>Review cylinder import</h2><p>Confirm the party and transaction details before saving.</p></div><button className="icon-button" onClick={() => setImportPreview(null)} disabled={importBusy}>×</button></div>
        <div className="import-summary-cards">
          <div><strong>{importPreview.totalQuantity}</strong><span>Total cylinders</span></div>
          <div><strong>{importPreview.partyCount}</strong><span>Distinct parties</span></div>
          <div><strong>{importPreview.entries.length}</strong><span>Importable rows</span></div>
          <div><strong>{importPreview.invalidRowCount}</strong><span>Rows with errors</span></div>
        </div>
        {!!importPreview.missingParties.length && <div className="alert warning"><strong>{importPreview.missingParties.length} missing party record(s) will be created after confirmation.</strong> Review the highlighted party groups below.</div>}
        {importPreview.serverError && <div className="alert error">{importPreview.serverError}</div>}
        {!!importPreview.errors.length && <div className="alert error import-errors"><strong>Fix these validation errors before importing:</strong><ul>{importPreview.errors.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul></div>}
        <div className="import-groups">
          {importPreview.groups.map(group => <section className="import-party-group" key={normalizePartyName(group.name)}>
            <div className="import-party-heading"><strong>{group.name}</strong>{importPreview.missingParties.some(name => normalizePartyName(name) === normalizePartyName(group.name)) && <span className="new-party-badge">New party</span>}<span>{group.quantity} cylinder(s) · {group.entries.length} row(s)</span></div>
            <div className="import-table-scroll"><table className="import-preview-table"><thead><tr><th>Cylinder</th><th>Quantity</th><th>Fill date</th><th>Empty date</th><th>Status</th><th>Notes</th><th>Validation</th></tr></thead><tbody>
              {group.entries.map(entry => <tr className={entry.validationErrors.length ? 'invalid-import-row' : ''} key={`${entry.rowNumber}-${entry.cylinderNumber}`}><td>{entry.cylinderNumber || '—'}</td><td>{entry.quantity || '—'}</td><td>{entry.fillDate || '—'}</td><td>{entry.emptyDate || '—'}</td><td><span className={`import-status ${entry.validationErrors.length ? 'invalid' : entry.transactionType === 'FULL' ? 'waiting' : 'returned'}`}>{entry.transactionType ? entry.transactionType === 'FULL' ? 'FULL — Issued' : 'EMPTY — Returned' : entry.rawStatus || 'Invalid status'}</span></td><td>{entry.notes || '—'}</td><td>{entry.validationErrors.join('; ') || '—'}</td></tr>)}
            </tbody></table></div>
          </section>)}
        </div>
        <div className="modal-actions"><button className="button secondary" onClick={() => setImportPreview(null)} disabled={importBusy}>Cancel</button><button className="button primary" onClick={confirmImport} disabled={importBusy || !!importPreview.errors.length || !importPreview.entries.length}>{importBusy ? 'Importing...' : `Confirm import ${importPreview.entries.length} row(s)`}</button></div>
      </div></div>}
      {partyModal && <div className="modal-backdrop"><div className="modal">
        <div className="modal-header"><h2>Add Party</h2><button className="icon-button" onClick={() => setPartyModal(false)}>×</button></div>
        <label>Party name<input value={partyForm.name} onChange={e => setPartyForm({...partyForm, name: e.target.value})} autoFocus /></label>
        <div className="form-grid">
          <label>Phone<input value={partyForm.phone} onChange={e => setPartyForm({...partyForm, phone: e.target.value})} /></label>
          <label>Address<input value={partyForm.address} onChange={e => setPartyForm({...partyForm, address: e.target.value})} /></label>
        </div>
        <label>Notes<textarea value={partyForm.notes} onChange={e => setPartyForm({...partyForm, notes: e.target.value})} /></label>
        <div className="modal-actions"><button className="button secondary" onClick={() => setPartyModal(false)}>Cancel</button><button className="button primary" onClick={createParty}>Create & Select Party</button></div>
      </div></div>}
      <div className="entry-layout">
        <section className="panel">
          <div className="panel-header"><h2>Transaction details</h2></div>
          <div className="form-grid">
            <label>Fill Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
            <label>
              <span className="field-label-row">{multiPartyEntry ? 'Default party' : 'Party'} <button type="button" className="text-button" onClick={() => setPartyModal(true)}>+ Add party</button></span>
              <select value={partyId} onChange={e => setPartyId(e.target.value)}><option value="">Select party</option>{parties.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
            </label>
          </div>
          <label className="multi-party-toggle">
            <input type="checkbox" checked={multiPartyEntry} onChange={event => {
              const enabled = event.target.checked;
              setMultiPartyEntry(enabled);
              if (enabled) setRows(current => current.map(row => ({ ...row, partyId: row.partyId || partyId })));
            }} />
            <div><span>Multi-Party Entry</span><small>Choose a party on each row. Quick Paste starts with the form party.</small></div>
          </label>
          <label>Status / Consent</label>
          <div className="status-toggle"><button type="button" className={type === 'FULL' ? 'active full' : ''} onClick={() => setType('FULL')}>FULL — Issued</button><button type="button" className={type === 'EMPTY' ? 'active empty' : ''} onClick={() => setType('EMPTY')}>EMPTY — Returned</button></div>
          <label>Notes / Remarks<textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional remarks" /></label>
        </section>
        <section className="panel">
          <div className="panel-header"><div><h2>Quick Paste</h2><p>Comma, space or new-line separated</p></div></div>
          <textarea className="paste-box" value={paste} onChange={e => setPaste(e.target.value)} placeholder="756, 785, 796&#10;801 805" />
          <button className="button primary full" onClick={fillSlots}><Plus size={17}/> Fill Slots</button>
          <div className="import-actions">
            <label className="button secondary import-file-button"><Upload size={16}/>{importBusy?'Importing...':'Import CSV / Excel'}<input type="file" accept=".csv,.xlsx" onChange={importFile} disabled={importBusy}/></label>
            <button type="button" className="text-button" onClick={downloadImportTemplate}>Download template</button>
          </div>
          <p className="import-help">Supports per-row Cylinder Number, Fill Date, Party Name, Status, Empty Date, Quantity and Notes. Selected party/date/status are used only when those columns are absent.</p>
        </section>
      </div>
      <section className="panel">
        <div className="panel-header"><div><h2>Cylinder entries</h2><p>{rows.length} slot(s) ready</p></div>{rows.length > 0 && <button className="button secondary" onClick={() => setRows([])}>Clear</button>}</div>
        <div className={`entry-rows-scroll${multiPartyEntry ? ' multi-party' : ''}`}>
          {multiPartyEntry && rows.length > 0 && <div className="entry-row-head multi-party"><span>#</span><span>Cylinder Number</span><span>Quantity</span><span>Party</span><span>Remarks</span><span></span></div>}
          {rows.map((r,i) => <div className={`entry-row${multiPartyEntry ? ' multi-party' : ''}`} key={i}>
            <span>{i+1}</span>
            <input value={r.cylinderNumber} onChange={e => setRows(current => current.map((x,j) => j === i ? {...x,cylinderNumber:e.target.value} : x))} aria-label="Cylinder number" />
            <input type="number" min="1" value={r.quantity} onChange={e => setRows(current => current.map((x,j) => j === i ? {...x,quantity:Number(e.target.value)} : x))} aria-label="Quantity" />
            {multiPartyEntry && <select value={r.partyId || ''} onChange={e => setRows(current => current.map((x,j) => j === i ? {...x,partyId:e.target.value} : x))} aria-label={`Party for cylinder ${r.cylinderNumber || i+1}`}><option value="">Select party</option>{parties.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}</select>}
            <input value={r.notes} onChange={e => setRows(current => current.map((x,j) => j === i ? {...x,notes:e.target.value} : x))} placeholder="Remarks" aria-label="Remarks" />
            <button className="icon-button danger" onClick={() => setRows(current => current.filter((_,j) => j !== i))} aria-label={`Remove cylinder row ${i+1}`}><Trash2 size={17}/></button>
          </div>)}
        </div>
        {rows.length === 0 && <div className="empty-state">Paste cylinder numbers or import a CSV / Excel file, then review the entries.</div>}
        {rows.length > 0 && <div className="save-bar"><button className="button primary" onClick={save}>Save {rows.length} Entry(ies)</button></div>}
      </section>
    </>
  );
}

function Parties() {
  const [rows,setRows]=useState([]); const [search,setSearch]=useState('');
  const [modal,setModal]=useState(false); const [form,setForm]=useState({name:'',phone:'',address:'',notes:''});
  const [editingParty,setEditingParty]=useState(null);
  const [ledger,setLedger]=useState(null); const [error,setError]=useState('');
  const load=()=>api.get('/parties',{params:{search}}).then(r=>setRows(r.data)).catch(console.error);
  useEffect(() => { load(); }, [search]);
  const save=async()=>{setError('');try{if(editingParty)await api.put(`/parties/${editingParty._id}`,form);else await api.post('/parties',form);setModal(false);setEditingParty(null);setForm({name:'',phone:'',address:'',notes:''});load();}catch(e){setError(errorText(e));}};
  const editParty=(party)=>{setEditingParty(party);setForm({name:party.name,phone:party.phone||'',address:party.address||'',notes:party.notes||''});setError('');setModal(true);};
  const openLedger=async(p)=>{const r=await api.get(`/parties/${p._id}/ledger`);setLedger(r.data);};
  const remove=async(p)=>{if(!window.confirm(`Delete ${p.name}? Historical parties cannot be deleted if they have transactions.`))return;try{await api.delete(`/parties/${p._id}`);load();}catch(e){alert(errorText(e));}};
  const exportLedger=()=>{if(!ledger)return;const doc=new jsPDF();doc.text('SRINIVASA AGENCY',14,14);doc.text('Party Ledger',14,22);doc.text(ledger.party.name,14,30);autoTable(doc,{startY:38,head:[['Date','Cylinder','Issued','Returned','Balance','Remarks']],body:ledger.ledger.map(r=>[new Date(r.transactionDate).toLocaleDateString(),r.cylinderId?.cylinderNumber||'-',r.issued,r.returned,r.balance,r.notes||''])});doc.save(`ledger-${ledger.party.name}.pdf`);};
  return <>
    <PageHeader title="Party-Wise Ledger" subtitle="Manage parties and individual balances" action={<button className="button primary" onClick={()=>setModal(true)}><Plus size={17}/> Add Party</button>} />
    {modal&&<div className="modal-backdrop"><div className="modal"><div className="modal-header"><h2>{editingParty?'Rename / Edit Party':'Add Party'}</h2><button className="icon-button" onClick={()=>{setModal(false);setEditingParty(null);}}>×</button></div>{error&&<div className="alert error">{error}</div>}<label>Party name<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><div className="form-grid"><label>Phone<input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label><label>Address<input value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></label></div><label>Notes<textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label><div className="modal-actions"><button className="button secondary" onClick={()=>{setModal(false);setEditingParty(null);}}>Cancel</button><button className="button primary" onClick={save}>{editingParty?'Save Changes':'Save Party'}</button></div></div></div>}
    {ledger&&<div className="modal-backdrop"><div className="modal wide"><div className="modal-header"><div><h2>{ledger.party.name}</h2><p>{ledger.party.phone||''}</p></div><button className="icon-button" onClick={()=>setLedger(null)}>×</button></div><div className="party-summary"><div><span>Issued</span><strong>{ledger.summary.issued}</strong></div><div><span>Returned</span><strong>{ledger.summary.returned}</strong></div><div><span>Outstanding</span><strong className={ledger.summary.outstanding<0?'negative':''}>{ledger.summary.outstanding}</strong></div></div><div className="table-wrap party-cylinder-table"><table><thead><tr><th>Cylinder</th><th>Issue Date</th><th>Return Date</th><th>Duration</th><th>Status</th></tr></thead><tbody>{(ledger.cylinders||[]).map(r=><tr key={r._id}><td><strong>{r.cylinderNumber||'-'}</strong></td><td>{r.issueDate?new Date(r.issueDate).toLocaleDateString():new Date(r.transactionDate).toLocaleDateString()}</td><td>{r.returnDate?new Date(r.returnDate).toLocaleDateString():<span className="dash">—</span>}</td><td>{r.waitingDays}d</td><td><span className={`badge ${r.returned?'green':'purple'}`}>{r.returned?'Returned':'Waiting for return'}</span></td></tr>)}</tbody></table></div><div className="table-wrap"><table><thead><tr><th>Date</th><th>Cylinder</th><th>Issued</th><th>Returned</th><th>Balance</th><th>Remarks</th></tr></thead><tbody>{ledger.ledger.map(r=><tr key={r._id}><td>{new Date(r.transactionDate).toLocaleDateString()}</td><td>{r.cylinderId?.cylinderNumber}</td><td>{r.issued}</td><td>{r.returned}</td><td><strong>{r.balance}</strong></td><td>{r.notes||'-'}</td></tr>)}</tbody></table></div><div className="modal-actions"><button className="button secondary" onClick={()=>setLedger(null)}>Close</button><button className="button primary" onClick={exportLedger}><Download size={16}/> Export PDF</button></div></div></div>}
    <section className="panel"><div className="toolbar"><div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search parties"/></div></div><div className="table-wrap"><table><thead><tr><th>Party Name</th><th>Phone</th><th>Address</th><th>Created</th><th>Actions</th></tr></thead><tbody>{rows.map(p=><tr key={p._id}><td><strong>{p.name}</strong></td><td>{p.phone||'-'}</td><td>{p.address||'-'}</td><td>{new Date(p.createdAt).toLocaleDateString()}</td><td><div className="row-actions"><button className="icon-button" onClick={()=>openLedger(p)} title="View ledger"><Eye size={16}/></button><button className="icon-button" onClick={()=>editParty(p)} title="Rename party"><Edit3 size={16}/></button><button className="icon-button danger" onClick={()=>remove(p)} title="Delete"><Trash2 size={16}/></button></div></td></tr>)}</tbody></table>{rows.length===0&&<div className="empty-state">No parties found</div>}</div></section>
  </>;
}

function Cylinders() {
  const [data,setData]=useState({groups:[],summary:{issued:0,returned:0,waiting:0,overdue:0,longestOutstanding:0,overdueDays:7}});
  const [partySearch,setPartySearch]=useState('');
  const [cylinderSearch,setCylinderSearch]=useState('');
  const [status,setStatus]=useState('');
  const [start,setStart]=useState('');
  const [end,setEnd]=useState('');
  const load=()=>api.get('/cylinders/tracking',{params:{partyId:'',cylinderNumber:cylinderSearch,status,startDate:start,endDate:end,overdueDays:data.summary.overdueDays}}).then(r=>setData(r.data)).catch(console.error);
  useEffect(() => { load(); }, [cylinderSearch,status,start,end]);
  const filtered=partySearch ? data.groups.map(g=>({...g,items:g.items.filter(r=>r.partyName?.toLowerCase().includes(partySearch.toLowerCase()))})).filter(g=>g.items.length) : data.groups;
  const exportGroup=(group)=>{
    const doc=new jsPDF();
    doc.text('SRINIVASA AGENCY',14,14); doc.text(`Cylinder ${group.cylinderNumber}`,14,22);
    autoTable(doc,{startY:30,head:[['Party','Full date','Notes','Empty date','Status']],body:group.items.map(r=>[r.partyName||'-',new Date(r.issueDate).toLocaleDateString(),r.issueNotes||r.notes||'-',r.returnDate?new Date(r.returnDate).toLocaleDateString():'-',r.status==='RETURNED'?'Returned':'Waiting for return'])});
    doc.save(`cylinder-${group.cylinderNumber}.pdf`);
  };
  const deleteRecord=async(record)=>{
    if(!window.confirm('Delete this cylinder issue history record?'))return;
    await api.delete(`/transactions/${record._id}`);
    load();
  };
  const renameCylinder=async(group)=>{
    const current=group.cylinderNumber;
    const cylinderId=group.items[0]?.cylinderId?._id;
    if(!cylinderId)return;
    const cylinderNumber=window.prompt('New cylinder number',current)?.trim();
    if(!cylinderNumber||cylinderNumber===current)return;
    try{
      await api.put(`/cylinders/${cylinderId}`,{cylinderNumber});
      load();
    }catch(error){window.alert(errorText(error));}
  };
  const editRecord=async(record)=>{
    const date=window.prompt('Full issue date (YYYY-MM-DD)',(record.issueDate||record.transactionDate||'').slice(0,10));
    if(!date)return;
    const notes=window.prompt('Issue notes',record.issueNotes||record.notes||'') ?? '';
    await api.put(`/transactions/${record._id}`,{issueDate:date,notes,issueNotes:notes,partyId:record.partyId?._id||record.partyId});
    load();
  };
  const returnRecord=async(record)=>{
    if(record.status==='RETURNED'||record.returnDate)return;
    const date=window.prompt('Return date (YYYY-MM-DD)',new Date().toISOString().slice(0,10));
    if(!date)return;
    const notes=window.prompt('Return notes','') ?? '';
    await api.post(`/transactions/${record._id}/return`,{returnDate:date,returnNotes:notes});
    load();
  };
  return <>
    <PageHeader title="Cylinder-Wise" subtitle="Issue and customer return tracking" />
    <div className="summary-strip cylinder-summary">
      <div><span>Total Issued</span><strong>{data.summary.issued}</strong></div>
      <div><span>Total Returned</span><strong>{data.summary.returned}</strong></div>
      <div><span>Waiting for Return</span><strong className="amber-text">{data.summary.waiting}</strong></div>
      <div><span>Overdue ({data.summary.overdueDays}d)</span><strong className="negative">{data.summary.overdue}</strong></div>
      <div><span>Longest Outstanding</span><strong>{data.summary.longestOutstanding}d</strong></div>
    </div>
    <section className="panel">
      <div className="toolbar cylinder-toolbar">
        <div className="search-box"><Search size={17}/><input value={partySearch} onChange={e=>setPartySearch(e.target.value)} placeholder="Party name"/></div>
        <div className="search-box"><Search size={17}/><input value={cylinderSearch} onChange={e=>setCylinderSearch(e.target.value)} placeholder="Cylinder number"/></div>
        <select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All records</option><option value="WAITING_FOR_RETURN">Outstanding only</option><option value="RETURNED">Returned only</option></select>
        <input type="date" value={start} onChange={e=>setStart(e.target.value)} aria-label="Issue start date"/>
        <input type="date" value={end} onChange={e=>setEnd(e.target.value)} aria-label="Issue end date"/>
      </div>
    </section>
    <div className="cylinder-groups">
      {filtered.map(group=><section className="cylinder-card" key={group.cylinderNumber}>
        <div className="cylinder-card-header">
          <div><h2>{group.cylinderNumber}</h2><span className="item-count">{group.items.length} record(s)</span></div>
          <div className="row-actions"><button className="pdf-button" onClick={()=>exportGroup(group)}><FileText size={15}/> PDF</button><button className="icon-button" onClick={()=>renameCylinder(group)} title="Rename cylinder"><Edit3 size={16}/></button><button className="icon-button danger" onClick={()=>{if(window.confirm(`Delete all issue records for cylinder ${group.cylinderNumber}?`)) group.items.forEach(deleteRecord)}}><Trash2 size={16}/></button></div>
        </div>
        <div className="table-wrap"><table className="tracking-table"><thead><tr><th>Party Name</th><th>Full Date / Notes</th><th>Empty Date</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {group.items.map(record=>{
            const returned=record.status==='RETURNED'||Boolean(record.returnDate);
            const elapsed=returned && record.returnDate ? Math.max(0,Math.floor((new Date(record.returnDate)-new Date(record.issueDate))/86400000)) : record.elapsedDays;
            return <tr key={record._id}>
              <td><strong>{record.partyName||'-'}</strong></td>
              <td><strong>{new Date(record.issueDate).toLocaleDateString()}</strong>{record.issueNotes||record.notes ? <span className="table-note">{record.issueNotes||record.notes}</span>:null}</td>
              <td>{record.returnDate?new Date(record.returnDate).toLocaleDateString():<span className="dash">—</span>}</td>
              <td>{returned?<div className="return-status returned"><span/>Returned <small>{elapsed}d taken</small></div>:<div className="return-status waiting"><span/>Waiting for return <small>{elapsed}d elapsed</small></div>}{!returned&&<button className="return-button" onClick={()=>returnRecord(record)}>Record Return</button>}</td>
              <td><div className="row-actions"><button className="icon-button" onClick={()=>editRecord(record)} title="Edit"><Edit3 size={15}/></button><button className="icon-button danger" onClick={()=>deleteRecord(record)} title="Delete"><Trash2 size={15}/></button></div></td>
            </tr>;
          })}
        </tbody></table></div>
      </section>)}
      {filtered.length===0&&<div className="panel empty-state">No cylinder issue records found</div>}
    </div>
  </>;
}

function DateWise() {
  const today=new Date(); const iso=d=>d.toISOString().slice(0,10);
  const [start,setStart]=useState(iso(today)); const [end,setEnd]=useState(iso(today)); const [rows,setRows]=useState([]);
  const load=()=>api.get('/transactions',{params:{startDate:start,endDate:end,limit:100}}).then(r=>setRows(r.data.rows)).catch(console.error);
  useEffect(() => { load(); }, [start,end]);
  const preset=(kind)=>{
    const s=new Date(), e=new Date();
    if(kind==='yesterday'){s.setDate(s.getDate()-1);e.setDate(e.getDate()-1)}
    if(kind==='week'){s.setDate(s.getDate()-((s.getDay()+6)%7))}
    if(kind==='month'){s.setDate(1)}
    setStart(iso(s));setEnd(iso(e));
  };
  const full=rows.filter(r=>r.transactionType==='FULL').reduce((n,r)=>n+(r.quantity||1),0);
  const empty=rows.filter(r=>r.transactionType==='EMPTY').reduce((n,r)=>n+(r.quantity||1),0);
  const exportPdf=()=>{const doc=new jsPDF();doc.text('Date-wise Transactions',14,14);doc.text(`${start} to ${end}`,14,22);autoTable(doc,{startY:30,head:[['Date','Party','Cylinder','Transaction (Issued / Returned)','Qty','Remarks']],body:rows.map(r=>[new Date(r.transactionDate).toLocaleDateString(),r.partyId?.name,r.cylinderId?.cylinderNumber,transactionLabel(r.transactionType),r.quantity||1,r.notes||''])});doc.save('date-report.pdf');};
  return <>
    <PageHeader title="Date-Wise Report" subtitle="Transaction totals for a selected period" action={<button className="button secondary" onClick={exportPdf}><Download size={16}/> Export PDF</button>} />
    <div className="filter-card"><div className="form-grid"><label>Start date<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>End date<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label></div><div className="preset-row"><button onClick={()=>preset('today')}>Today</button><button onClick={()=>preset('yesterday')}>Yesterday</button><button onClick={()=>preset('week')}>This week</button><button onClick={()=>preset('month')}>This month</button></div></div>
    <div className="summary-strip"><div><span>FULL Issued</span><strong>{full}</strong></div><div><span>EMPTY Returned</span><strong>{empty}</strong></div><div><span>Net Movement</span><strong>{full-empty}</strong></div></div>
    <section className="panel"><div className="panel-header"><h2>Transactions</h2></div><TransactionTable rows={rows}/></section>
  </>;
}

function Logs() {
  const [rows,setRows]=useState([]); const [search,setSearch]=useState(''); const [status,setStatus]=useState('');
  const [start,setStart]=useState(''); const [end,setEnd]=useState(''); const [page,setPage]=useState(1); const [pages,setPages]=useState(1);
  const load=()=>api.get('/transactions',{params:{search,status,startDate:start,endDate:end,page,limit:25}}).then(r=>{setRows(r.data.rows);setPages(r.data.pages)}).catch(console.error);
  useEffect(() => { load(); }, [search,status,start,end,page]);
  const remove=async(r)=>{if(!window.confirm('Delete this transaction? This action is recorded in the audit log.'))return;try{await api.delete(`/transactions/${r._id}`);load();}catch(e){alert(errorText(e));}};
  const exportExcel=async()=>{const wb=new ExcelJS.Workbook();const ws=wb.addWorksheet('Transactions');ws.columns=[{header:'Date',key:'date',width:14},{header:'Party',key:'party',width:24},{header:'Cylinder',key:'cylinder',width:16},{header:'Transaction (Issued / Returned)',key:'type',width:32},{header:'Quantity',key:'quantity',width:12},{header:'Remarks',key:'remarks',width:30}];rows.forEach(r=>ws.addRow({date:new Date(r.transactionDate).toLocaleDateString(),party:r.partyId?.name,cylinder:r.cylinderId?.cylinderNumber,type:transactionLabel(r.transactionType),quantity:r.quantity||1,remarks:r.notes||''}));const buffer=await wb.xlsx.writeBuffer();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([buffer]));a.download='transaction-report.xlsx';a.click();};
  return <>
    <PageHeader title="All Logs" subtitle="Complete transaction history" action={<button className="button secondary" onClick={exportExcel}><Download size={16}/> Export Excel</button>} />
    <section className="panel"><div className="toolbar"><div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search cylinder number"/></div><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All types</option><option value="FULL">FULL</option><option value="EMPTY">EMPTY</option></select><input type="date" value={start} onChange={e=>setStart(e.target.value)}/><input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></div><TransactionTable rows={rows} onDelete={remove}/><div className="pagination"><button disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {pages}</span><button disabled={page>=pages} onClick={()=>setPage(page+1)}>Next</button></div></section>
  </>;
}

function Backup() {
  const [fileData,setFileData]=useState(null); const [summary,setSummary]=useState(null); const [strategy,setStrategy]=useState('merge'); const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const download=async()=>{const r=await api.get('/backup/export',{responseType:'blob'});const a=document.createElement('a');a.href=URL.createObjectURL(r.data);a.download='srinivasa-agency-backup.json';a.click();setMessage('Backup downloaded successfully');};
  const readFile=async(e)=>{setMessage('');setError('');const file=e.target.files[0];if(!file)return;try{const text=await file.text();const data=JSON.parse(text);const r=await api.post('/backup/validate',data);setFileData(data);setSummary(r.data);}catch(err){setError(errorText(err));setFileData(null);}};
  const restore=async()=>{if(!fileData)return;setError('');if(!window.confirm(strategy==='replace'?'Replace existing business records with this backup?':'Merge this backup into existing records?'))return;try{const r=await api.post('/backup/import',{data:fileData,strategy});setMessage(r.data.message);}catch(err){setError(errorText(err));}};
  return <>
    <PageHeader title="Backup & Restore" subtitle="Protect and restore business records"/>
    {message&&<div className="alert success">{message}</div>}{error&&<div className="alert error">{error}</div>}
    <div className="backup-grid"><section className="panel"><div className="backup-icon"><Download/></div><h2>Save Backup</h2><p>Download parties, cylinders, transactions and settings as JSON.</p><button className="button primary" onClick={download}>Download JSON Backup</button></section>
    <section className="panel"><div className="backup-icon"><Upload/></div><h2>Load Backup</h2><p>Validate and import an existing backup file.</p><label className="file-picker"><input type="file" accept=".json,application/json" onChange={readFile}/><span>Choose backup file</span></label>
      {summary&&<div className="import-summary"><strong>Validation summary</strong><p>{summary.summary.parties} parties · {summary.summary.cylinders} cylinders · {summary.summary.transactions} transactions</p><label>Import strategy<select value={strategy} onChange={e=>setStrategy(e.target.value)}><option value="merge">Merge — keep existing records</option><option value="replace">Replace — erase and restore backup</option></select></label><button className="button primary" onClick={restore}>Confirm Import</button></div>}
    </section></div>
  </>;
}

function Profile() {
  const {user,setUser}=useAuth(); const [form,setForm]=useState({name:user?.name||'',email:user?.email||''}); const [message,setMessage]=useState('');
  const save=async()=>{try{const r=await api.put('/auth/profile',form);localStorage.setItem('ledger_user',JSON.stringify(r.data));setUser(r.data);setMessage('Profile updated successfully');}catch(e){alert(errorText(e));}};
  return <><PageHeader title="My Profile" subtitle="Account information"/><section className="panel profile-panel"><label>Name<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Email<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Role<input value={user?.role||''} disabled/></label>{message&&<div className="alert success">{message}</div>}<button className="button primary" onClick={save}>Save changes</button></section></>;
}

function UsersPage() {
  const [rows,setRows]=useState([]); const [modal,setModal]=useState(false); const [form,setForm]=useState({name:'',email:'',password:'',role:'staff'});
  const load=()=>api.get('/users').then(r=>setRows(r.data)).catch(console.error); useEffect(()=>{load();},[]);
  const save=async()=>{try{await api.post('/users',form);setModal(false);setForm({name:'',email:'',password:'',role:'staff'});load();}catch(e){alert(errorText(e));}};
  return <><PageHeader title="User Management" subtitle="Manage staff and administrators" action={<button className="button primary" onClick={()=>setModal(true)}><Plus size={16}/> Add User</button>}/>{modal&&<div className="modal-backdrop"><div className="modal"><div className="modal-header"><h2>Add User</h2><button className="icon-button" onClick={()=>setModal(false)}>×</button></div><label>Name<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Email<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Password<input type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label><label>Role<select value={form.role} onChange={e=>setForm({...form,role:e.target.value})}><option value="staff">Staff</option><option value="admin">Admin</option></select></label><div className="modal-actions"><button className="button secondary" onClick={()=>setModal(false)}>Cancel</button><button className="button primary" onClick={save}>Create User</button></div></div></div>}<section className="panel"><div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Created</th><th>Actions</th></tr></thead><tbody>{rows.map(u=><tr key={u._id}><td><strong>{u.name}</strong></td><td>{u.email}</td><td><span className="badge purple">{u.role}</span></td><td>{new Date(u.createdAt).toLocaleDateString()}</td><td><button className="icon-button danger" onClick={async()=>{if(window.confirm('Remove this user?')){await api.delete(`/users/${u._id}`);load();}}}><Trash2 size={16}/></button></td></tr>)}</tbody></table></div></section></>;
}

function SettingsPage() {
  const [form,setForm]=useState({agencyName:'',subtitle:'',overdueDays:7}); const [message,setMessage]=useState('');
  useEffect(()=>{api.get('/settings').then(r=>setForm({agencyName:r.data.agencyName||'',subtitle:r.data.subtitle||'',overdueDays:r.data.overdueDays||7}))},[]);
  const save=async()=>{await api.put('/settings',form);setMessage('Settings saved');};
  return <><PageHeader title="Business Settings" subtitle="Agency identity and return tracking"/><section className="panel profile-panel"><label>Agency name<input value={form.agencyName} onChange={e=>setForm({...form,agencyName:e.target.value})}/></label><label>Subtitle<input value={form.subtitle} onChange={e=>setForm({...form,subtitle:e.target.value})}/></label><label>Overdue threshold (days)<input type="number" min="1" value={form.overdueDays} onChange={e=>setForm({...form,overdueDays:Number(e.target.value)})}/></label>{message&&<div className="alert success">{message}</div>}<button className="button primary" onClick={save}>Save settings</button></section></>;
}

export default function App() {
  return <BrowserRouter><AuthProvider><Routes>
    <Route path="/login" element={<AuthPage mode="login"/>}/>
    <Route path="/register" element={<AuthPage mode="register"/>}/>
    <Route path="/forgot-password" element={<AuthPage mode="forgot"/>}/>
    <Route element={<Protected><Layout/></Protected>}>
      <Route path="/" element={<Dashboard/>}/>
      <Route path="/dashboard" element={<Dashboard/>}/>
      <Route path="/entry" element={<DataEntry/>}/>
      <Route path="/cylinders" element={<Cylinders/>}/>
      <Route path="/parties" element={<Parties/>}/>
      <Route path="/dates" element={<DateWise/>}/>
      <Route path="/date-wise" element={<DateWise/>}/>
      <Route path="/logs" element={<Logs/>}/>
      <Route path="/backup" element={<Backup/>}/>
      <Route path="/profile" element={<Profile/>}/>
      <Route path="/users" element={<UsersPage/>}/>
      <Route path="/settings" element={<SettingsPage/>}/>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></AuthProvider></BrowserRouter>;
}
