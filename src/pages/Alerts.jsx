import React, { useState, useEffect } from 'react';
import { Bell, CalendarClock, AlertTriangle, Package } from 'lucide-react';
import api from '../api';

export default function Alerts() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('expiry');

  useEffect(() => {
    api.get('/alerts/dashboard').then(r => setData(r.data)).catch(() => {});
  }, []);

  if (!data) return <div className="empty">Loading…</div>;

  return (
    <div>
      <div className="panel-header"><h2>Alerts & Notifications</h2></div>

      <div className="stats-grid">
        <div className="stat-card"><div><div className="stat-value" style={{ color: 'var(--warning)' }}>{data.stats.low_stock_count}</div><div className="stat-label">Low Stock</div></div></div>
        <div className="stat-card"><div><div className="stat-value" style={{ color: 'var(--primary)' }}>{data.stats.near_expiry_180}</div><div className="stat-label">Expiring ≤ 180d</div></div></div>
        <div className="stat-card"><div><div className="stat-value" style={{ color: 'var(--warning)' }}>{data.stats.near_expiry_90}</div><div className="stat-label">Expiring ≤ 90d</div></div></div>
        <div className="stat-card"><div><div className="stat-value" style={{ color: 'var(--danger)' }}>{data.stats.near_expiry_30}</div><div className="stat-label">Critical ≤ 30d</div></div></div>
        <div className="stat-card"><div><div className="stat-value" style={{ color: 'var(--danger)' }}>{data.stats.expired_count}</div><div className="stat-label">Expired & Blocked</div></div></div>
      </div>

      <div className="flex" style={{ marginBottom: 16 }}>
        <button className={`btn ${tab === 'expiry' ? 'btn-primary' : ''}`} onClick={() => setTab('expiry')}><CalendarClock size={16} /> Near Expiry</button>
        <button className={`btn ${tab === 'low' ? 'btn-primary' : ''}`} onClick={() => setTab('low')}><AlertTriangle size={16} /> Low Stock</button>
        <button className={`btn ${tab === 'expired' ? 'btn-primary' : ''}`} onClick={() => setTab('expired')}><Package size={16} /> Expired</button>
      </div>

      <div className="card card-pad">
        {tab === 'expiry' && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Batch</th><th>Expiry Date</th><th>Days Left</th><th>Quantity</th></tr></thead>
              <tbody>
                {data.nearExpiry.map((b, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>{b.medicine_name}</td>
                    <td>{b.batch_number}</td>
                    <td>{new Date(b.expiry_date).toLocaleDateString()}</td>
                    <td><span className={`pill ${b.days_to_expiry <= 30 ? 'pill-red' : b.days_to_expiry <= 60 ? 'pill-orange' : 'pill-blue'}`}>{b.days_to_expiry}d</span></td>
                    <td>{b.quantity_available}</td>
                  </tr>
                ))}
                {data.nearExpiry.length === 0 && <tr><td colSpan={5}><div className="empty">No near-expiry batches</div></td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {tab === 'low' && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Available</th><th>Reorder Level</th><th>Short By</th></tr></thead>
              <tbody>
                {data.lowStock.map((l, i) => (
                  <tr key={i}><td style={{ fontWeight: 600 }}>{l.medicine_name}</td><td>{l.available}</td><td>{l.reorder_level}</td><td><span className="pill pill-red">{l.short_by}</span></td></tr>
                ))}
                {data.lowStock.length === 0 && <tr><td colSpan={4}><div className="empty">No low-stock items</div></td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {tab === 'expired' && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Batch</th><th>Expiry Date</th></tr></thead>
              <tbody>
                {data.expired.map((b, i) => (
                  <tr key={i}><td style={{ fontWeight: 600 }}>{b.medicine_name}</td><td>{b.batch_number}</td><td>{new Date(b.expiry_date).toLocaleDateString()}</td></tr>
                ))}
                {data.expired.length === 0 && <tr><td colSpan={3}><div className="empty">No expired batches</div></td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
