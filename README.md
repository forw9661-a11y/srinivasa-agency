# SRINIVASA AGENCY - Cylinder & Party Ledger Pro

## Prerequisites
- Node.js 20+
- MongoDB Atlas or a MongoDB replica-set database

## Backend setup
```powershell
cd backend
Copy-Item .env.example .env
npm install
npm start
```

Set `MONGODB_URI`, `JWT_SECRET`, `PORT`, `NODE_ENV`, and `CLIENT_URL` in `backend/.env`.

## Frontend setup
```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Set `VITE_API_URL` in `frontend/.env` to `http://localhost:5000/api` locally or to the deployed backend URL.

## Production
- Frontend: deploy `frontend` to Vercel or Netlify.
- Backend: deploy `backend` to Render or another Node.js host.
- Database: allow the backend host in MongoDB Atlas Network Access.
- The frontend build is created with `npm run build`.

## Multi-party entry and import
From **Data Entry**, keep **Multi-Party Entry** off to use the existing single-party workflow, or turn it on to choose a party independently for each manual cylinder row. Quick Paste continues to create rows in either mode.

Import a CSV or XLSX file with columns such as `Cylinder Number`, `Fill Date`, `Party Name`, `Status / Consent`, `Empty Date`, `Quantity`, and `Notes / Remarks`. Header aliases such as `Cylinder No`, `Customer Name`, `Date`, `Status`, and `Remarks` are also accepted. Party, date, and status can fall back to the transaction form only when their corresponding spreadsheet column is absent.

The preview groups rows by normalized party name, flags invalid rows, and identifies parties not yet in the agency. Missing parties are created only after confirmation. The authenticated import API validates the whole batch and saves party creation, transactions, cylinder updates, and audit records in one MongoDB transaction; imports are limited to 5,000 rows per request. EMPTY rows require an outstanding FULL issue for the same party and cylinder.
