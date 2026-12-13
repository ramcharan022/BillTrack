import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, ReceiptText, CreditCard, BarChart3, LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

const nav = [
  ['/app', LayoutDashboard, 'Dashboard'],
  ['/app/invoices', ReceiptText, 'Invoices'],
  ['/app/clients', Users, 'Clients'],
  ['/app/payments', CreditCard, 'Payments'],
  ['/app/reports', BarChart3, 'Reports']
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { user, business, logout } = useAuth();
  const navigate = useNavigate();
  function signOut() { logout(); navigate('/login'); }
  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand"><span className="brand-mark">B</span><span>BillTrack</span><button className="close-mobile" onClick={() => setOpen(false)}><X /></button></div>
        <nav>{nav.map(([to, Icon, label]) => <NavLink key={to} to={to} end={to === '/app'} onClick={() => setOpen(false)}><Icon size={19} /><span>{label}</span></NavLink>)}</nav>
        <div className="sidebar-user"><div className="avatar">{user?.name?.[0]?.toUpper || 'U'}</div><div><strong>{user?.name}</strong><small>{business?.name}</small></div><button aria-label="Logout" onClick={signOut}><LogOut size={18} /></button></div>
      </aside>
      {open && <div className="mobile-overlay" onClick={() => setOpen(false)} />}
      <main><header className="topbar"><button className="menu-button" onClick={() => setOpen(true)}><Menu /></button><div className="topbar-title">BillTrack Workspace</div></header><div className="page-content"><Outlet /></div></main>
    </div>
  );
}
