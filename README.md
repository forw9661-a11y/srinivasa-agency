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
