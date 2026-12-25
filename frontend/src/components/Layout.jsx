import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardPlus, Cylinder, Users, CalendarDays, ScrollText,
  DatabaseBackup, Settings, UserCog, LogOut, Menu, X, Bell
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const links = [
  ['Dashboard', '/', LayoutDashboard],
  ['Data Entry', '/entry', ClipboardPlus],
  ['Cylinder-Wise', '/cylinders', Cylinder],
  ['Party-Wise', '/parties', Users],
  ['Date-Wise', '/dates', CalendarDays],
  ['All Logs', '/logs', ScrollText],
  ['Backup / Restore', '/backup', DatabaseBackup],
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const doLogout = () => { logout(); navigate('/login'); };
  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">SA</div>
          <div><strong>SRINIVASA</strong><span>AGENCY</span></div>
          <button className="icon-button sidebar-close" onClick={() => setOpen(false)}><X /></button>
        </div>
        <nav>
          {links.map(([label, to, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}>
              <Icon size={18} /><span>{label}</span>
            </NavLink>
          ))}
          {user?.role === 'admin' && (
            <>
              <div className="nav-label">Administration</div>
              <NavLink to="/users" onClick={() => setOpen(false)}><UserCog size={18} /><span>Users</span></NavLink>
              <NavLink to="/settings" onClick={() => setOpen(false)}><Settings size={18} /><span>Settings</span></NavLink>
            </>
          )}
        </nav>
        <button className="logout" onClick={doLogout}><LogOut size={18} /> Logout</button>
      </aside>
      {open && <button className="sidebar-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <main className="main-area">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setOpen(true)}><Menu /></button>
          <div className="topbar-status"><span className="status-dot" /> MongoDB Connected</div>
          <div className="topbar-actions">
            <button className="icon-button"><Bell size={19} /></button>
            <button className="profile-button" onClick={() => navigate('/profile')}>
              <div className="avatar">{user?.name?.charAt(0)?.toUpperCase()}</div>
              <div><strong>{user?.name}</strong><span>{user?.role}</span></div>
            </button>
          </div>
        </header>
        <div className="content"><Outlet /></div>
      </main>
    </div>
  );
}
