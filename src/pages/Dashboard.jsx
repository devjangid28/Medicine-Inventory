import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Pill, Boxes, AlertTriangle, CalendarClock, DollarSign,
  Package, Truck, Bell, ShoppingCart, Upload,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from 'recharts';
import api from '../api';
import { StatCard } from '../components/StatCard';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [val, setVal] = useState(null);
  const [salesData, setSalesData] = useState(null);

  useEffect(() => {
    api.get('/alerts/dashboard').then(r => setData(r.data)).catch(() => {});
    api.get('/inventory/valuation').then(r => setVal(r.data)).catch(() => {});
    api.get('/reports/sales?period=daily').then(r => setSalesData(r.data)).catch(() => {});
  }, []);

  if (!data) return <div className="empty">Loading dashboard…</div>;

  const s = data.stats;
  const chartData = (salesData?.data || []).slice(-14).map(d => ({ name: d.period.slice(5), revenue: d.revenue }));

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0 }}>Welcome back, {user?.username} 👋</h2>
          <small style={{ color: 'var(--text-muted)' }}>Here's your pharmacy overview for today.</small>
        </div>
        <Link className="btn btn-primary" to="/pos">+ New Sale (F1)</Link>
      </div>

      <div className="stats-grid">
        <StatCard icon={<Pill size={20} />} label="Total Medicines" value={s.total_medicines} tone="blue" />
        <StatCard icon={<Boxes size={20} />} label="Total Batches" value={s.total_batches} tone="gray" />
        <StatCard icon={<AlertTriangle size={20} />} label="Low Stock Items" value={s.low_stock_count} tone="orange" />
        <StatCard icon={<CalendarClock size={20} />} label="Expiring ≤ 60 days" value={s.near_expiry_60} tone="red" />
        <StatCard icon={<Package size={20} />} label="Expired (blocked)" value={s.expired_count} tone="red" />
        <StatCard icon={<DollarSign size={20} />} label="Stock Value (MRP)" value={val ? Math.round(val.mrp_value).toLocaleString() : '—'} tone="green" suffix="₹" />
      </div>

      <div className="grid-2">
        <div className="card card-pad">
          <div className="card-title">Daily Sales Revenue <Truck size={16} /></div>
          {chartData.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={11} />
                <YAxis stroke="var(--text-muted)" fontSize={11} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)' }} />
                <Bar dataKey="revenue" fill="var(--primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <div className="empty">No sales yet</div>}
        </div>

        <div className="card card-pad">
          <div className="card-title">Live Alerts <Bell size={16} /></div>
          <div className="flex-between" style={{ padding: '8px 0' }}>
            <span>Low stock items</span><span className="pill pill-orange">{s.low_stock_count}</span>
          </div>
          <div className="flex-between" style={{ padding: '8px 0' }}>
            <span>Near expiry (180d)</span><span className="pill pill-orange">{s.near_expiry_180}</span>
          </div>
          <div className="flex-between" style={{ padding: '8px 0' }}>
            <span>Expiring ≤ 30 days</span><span className="pill pill-red">{s.near_expiry_30}</span>
          </div>
          <div className="flex-between" style={{ padding: '8px 0' }}>
            <span>Expired batches</span><span className="pill pill-red">{s.expired_count}</span>
          </div>
          <div className="flex-between" style={{ padding: '8px 0' }}>
            <span>Pending purchase orders</span><span className="pill pill-blue">{data.pending_purchase_orders}</span>
          </div>
          <div className="flex-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
            <span>Pending returns</span><span className="pill pill-blue">{data.pending_returns}</span>
          </div>
          <div className="mt"><Link className="btn btn-sm" to="/alerts">View all alerts →</Link></div>
        </div>
      </div>

      {data.lowStock.length > 0 && (
        <div className="card card-pad mt">
          <div className="card-title">Low Stock Alerts <AlertTriangle size={16} /></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Available</th><th>Reorder Level</th><th></th></tr></thead>
              <tbody>
                {data.lowStock.slice(0, 8).map((l, i) => (
                  <tr key={i}>
                    <td>{l.medicine_name}</td>
                    <td><span className="pill pill-red">{l.available}</span></td>
                    <td>{l.reorder_level}</td>
                    <td><Link className="btn btn-sm" to="/procurement">Reorder</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data.nearExpiry.length > 0 && (
        <div className="card card-pad mt">
          <div className="card-title">Near-Expiry Batches <CalendarClock size={16} /></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Batch</th><th>Expiry</th><th>Days Left</th></tr></thead>
              <tbody>
                {data.nearExpiry.slice(0, 8).map((b, i) => (
                  <tr key={i}>
                    <td>{b.medicine_name}</td>
                    <td>{b.batch_number}</td>
                    <td>{new Date(b.expiry_date).toLocaleDateString()}</td>
                    <td><span className={`pill ${b.days_to_expiry <= 30 ? 'pill-red' : b.days_to_expiry <= 60 ? 'pill-orange' : 'pill-blue'}`}>{b.days_to_expiry} days</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid-2 mt">
        <div className="card card-pad">
          <div className="card-title">Stock Valuation</div>
          <div className="flex-between" style={{ padding: '6px 0' }}><span>At Cost</span><strong style={{ fontSize: 18 }}>₹{val ? Math.round(val.cost_value).toLocaleString() : '—'}</strong></div>
          <div className="flex-between" style={{ padding: '6px 0' }}><span>At MRP</span><strong style={{ fontSize: 18 }}>₹{val ? Math.round(val.mrp_value).toLocaleString() : '—'}</strong></div>
          <div className="flex-between" style={{ padding: '6px 0' }}><span>Batch count</span><strong>{val?.batchCount || '—'}</strong></div>
        </div>
        <div className="card card-pad">
          <div className="card-title">Quick Actions</div>
          <div className="flex" style={{ flexWrap: 'wrap', gap: 10 }}>
            <Link className="btn" to="/pos"><ShoppingCart size={16} /> New Sale</Link>
            <Link className="btn" to="/import"><Upload size={16} /> Excel Import</Link>
            <Link className="btn" to="/procurement"><Truck size={16} /> Purchase Orders</Link>
            <Link className="btn" to="/inventory"><Package size={16} /> Inventory</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
