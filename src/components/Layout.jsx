import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Pill, Package, Boxes, ShoppingCart, Receipt,
  Truck, Upload, BarChart3, History, Bell, Settings as SettingsIcon,
  Sun, Moon, Search, Menu, Pill as Logo, MapPin,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import api from '../api';

const NAV = [
  { section: 'Overview', items: [ { to: '/', label: 'Dashboard', icon: LayoutDashboard } ] },
  { section: 'Catalogue', items: [
    { to: '/medicines', label: 'Medicines', icon: Pill },
    { to: '/batches', label: 'Batches', icon: Boxes },
  ]},
  { section: 'Operations', items: [
    { to: '/inventory', label: 'Inventory', icon: Package },
    { to: '/pos', label: 'Point of Sale', icon: ShoppingCart },
    { to: '/sales', label: 'Sales', icon: Receipt },
    { to: '/suppliers', label: 'Suppliers', icon: Truck },
    { to: '/procurement', label: 'Procurement', icon: MapPin },
    { to: '/import', label: 'Excel Import', icon: Upload },
  ]},
  { section: 'Insights', items: [
    { to: '/reports', label: 'Reports', icon: BarChart3 },
    { to: '/audit', label: 'Audit Trail', icon: History },
    { to: '/alerts', label: 'Alerts', icon: Bell },
  ]},
  { section: 'System', items: [ { to: '/settings', label: 'Settings', icon: SettingsIcon } ] },
];

export default function Layout() {
  const { user } = useAuth();
  const { dark, toggle } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    api.get('/alerts').then(r => setNotifs(r.data.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (search.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => {
      api.get(`/search?q=${encodeURIComponent(search)}`).then(r => setResults(r.data)).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const unread = notifs.filter(n => !n.is_read).length;
  const markRead = () => {
    api.post('/alerts/read').then(() => setNotifs(ns => ns.map(n => ({ ...n, is_read: true }))));
    setShowNotifs(false);
  };

  useEffect(() => {
    const handler = e => {
      if (e.key === 'F1') { e.preventDefault(); navigate('/pos'); }
      if (e.key === 'F2') { e.preventDefault(); searchRef.current && searchRef.current.focus(); }
      if (e.key === 'F5' && !e.ctrlKey) { e.preventDefault(); navigate('/'); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate]);

  const roleLabel = { Admin: 'Admin', Pharmacist: 'Pharmacist', Staff: 'Staff' }[user?.role] || user?.role;

  return (
    <div className="layout">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="logo"><Logo size={22} /></div>
          <div><h1>Pharmacy Manager</h1><small>Clinic Stock Mgmt</small></div>
        </div>
        <nav className="nav">
          {NAV.map(group => (
            <React.Fragment key={group.section}>
              <div className="nav-section">{group.section}</div>
              {group.items.map(item => (
                <NavLink key={item.to} to={item.to} onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                  <item.icon size={18} /> {item.label}
                </NavLink>
              ))}
            </React.Fragment>
          ))}
        </nav>
      </aside>

      <div className="main">
        <div className="topbar">
          <button className="menu-btn" onClick={() => setSidebarOpen(o => !o)}><Menu size={22} /></button>
          <div className="search-box" ref={searchRef}>
            <Search size={16} />
            <input placeholder="Search medicines, batches, invoices… (F2)" value={search}
              onChange={e => { setSearch(e.target.value); setShowResults(true); }}
              onFocus={() => setShowResults(true)}
              onBlur={() => setTimeout(() => setShowResults(false), 200)} />
            {showResults && search.trim().length >= 2 && (
              <div className="notif-pop" style={{ right: 'auto', left: 0, top: 46, width: 420 }}>
                <div className="card-title" style={{ padding: '8px 14px', margin: 0 }}>Global Search</div>
                {results.medicines?.length > 0 && <>
                  <div className="nav-section" style={{ margin: '4px 14px' }}>Medicines</div>
                  {results.medicines.slice(0, 5).map(m => (
                    <div key={m.id} className="notif-item" style={{ cursor: 'pointer' }} onMouseDown={() => navigate(`/medicines/${m.id}`)}>{m.medicine_name} <small>({m.generic_name})</small></div>
                  ))}
                </>}
                {results.batches?.length > 0 && <>
                  <div className="nav-section" style={{ margin: '4px 14px' }}>Batches</div>
                  {results.batches.slice(0, 5).map(b => (
                    <div key={b.id} className="notif-item" style={{ cursor: 'pointer' }} onMouseDown={() => navigate(`/batches`)}>Batch {b.batch_number}</div>
                  ))}
                </>}
                {results.sales?.length > 0 && <>
                  <div className="nav-section" style={{ margin: '4px 14px' }}>Invoices</div>
                  {results.sales.slice(0, 5).map(s => (
                    <div key={s.id} className="notif-item" style={{ cursor: 'pointer' }} onMouseDown={() => navigate(`/sales/${s.id}`)}>{s.invoice_number} <small>{s.patient_name}</small></div>
                  ))}
                </>}
                {results.medicines?.length + results.batches?.length + results.sales?.length === 0 && <div className="empty" style={{ padding: 20 }}>No results</div>}
              </div>
            )}
          </div>
          <div className="topbar-actions">
            <button className="icon-btn" onClick={toggle} title="Toggle theme">{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <div style={{ position: 'relative' }}>
              <button className="icon-btn" onClick={() => setShowNotifs(o => { if (o) markRead(); return !o; })}>
                <Bell size={18} /> {unread > 0 && <span className="badge">{unread}</span>}
              </button>
              {showNotifs && (
                <div className="notif-pop">
                  <div className="card-title" style={{ padding: '8px 14px', margin: 0 }}>Notifications</div>
                  {notifs.length === 0 && <div className="empty" style={{ padding: 20 }}>No notifications</div>}
                  {notifs.map(n => (
                    <div key={n.id} className={`notif-item ${n.is_read ? '' : 'unread'}`}>
                      <strong>{n.message}</strong>
                      <div><small style={{ color: 'var(--text-muted)' }}>{new Date(n.created_at).toLocaleString()}</small></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex" style={{ gap: 8, marginLeft: 4 }}>
              <div className="logo" style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                {user?.username?.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.1 }}>{user?.username}</div>
                <small style={{ color: 'var(--text-muted)' }}>{roleLabel}</small>
              </div>
            </div>
          </div>
          </div>
        <div className="main-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
