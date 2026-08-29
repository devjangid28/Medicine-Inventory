import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Download, Boxes, CalendarClock, ShoppingBag, TrendingUp, Package, AlertTriangle, Timer } from 'lucide-react';
import api from '../api';

const REPORT_DEFS = [
  { id: 'stock', label: 'Current Stock', icon: Package },
  { id: 'batch', label: 'Batch-wise Stock', icon: Boxes },
  { id: 'expiry', label: 'Near-Expiry', icon: CalendarClock },
  { id: 'sales', label: 'Sales (period)', icon: ShoppingBag },
  { id: 'fast', label: 'Fast-Moving', icon: TrendingUp },
  { id: 'slow', label: 'Slow/Dead Stock', icon: Timer },
  { id: 'profit', label: 'Profit Margin', icon: TrendingUp },
  { id: 'supplier', label: 'Supplier Performance', icon: Package },
  { id: 'adjustments', label: 'Adjustments', icon: AlertTriangle },
];

const LABELS = {
  stock: ['Medicine Name', 'Generic', 'Category', 'SKU', 'Available', 'Reorder', 'Batches'],
  batch: ['Medicine', 'Batch', 'Mfg', 'Expiry', 'Days', 'Purchase', 'Sale', 'Available', 'Reserved', 'Supplier', 'Shelf', 'Status'],
  expiry: ['Medicine', 'Batch', 'Expiry', 'Days Left', 'Available'],
  sales: ['Period', 'Invoices', 'Revenue', 'GST'],
  fast: ['Medicine', 'Units Sold', 'Revenue'],
  slow: ['Medicine', 'Available', 'Category', 'Manufacturer'],
  profit: ['Medicine', 'Units', 'Revenue', 'Cost', 'Profit', 'Margin %'],
  supplier: ['Supplier', 'Batches', 'Units', 'Purchase Value'],
  adjustments: ['Date', 'Type', 'Medicine', 'Qty', 'Reason', 'User'],
};

export default function Reports() {
  const [report, setReport] = useState('stock');
  const [data, setData] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [days, setDays] = useState(180);
  const [period, setPeriod] = useState('daily');
  const [loading, setLoading] = useState(false);

  const def = REPORT_DEFS.find(r => r.id === report);

  const load = () => {
    setLoading(true);
    setData(null);
    const params = { from, to };
    let url = `/reports/${report}`;
    if (report === 'expiry') params.days = days;
    if (report === 'sales') params.period = period;
    api.get(url, { params }).then(r => setData(r.data)).catch(e => toast.error(e.response?.data?.error || 'Failed to load'));
    setLoading(false);
  };
  useEffect(load, [report, days, period]); // eslint-disable-line

  const reRun = () => { load(); };

  const exportXlsx = async () => {
    let url = `/reports/${report}?export=xlsx`;
    if (report === 'expiry') url += `&days=${days}`;
    if (from) url += `&from=${from}`; if (to) url += `&to=${to}`;
    const r = await api.get(url, { responseType: 'blob' });
    const blobUrl = URL.createObjectURL(r.data);
    const a = document.createElement('a'); a.href = blobUrl; a.download = `${report}_report.xlsx`; a.click(); URL.revokeObjectURL(blobUrl);
  };

  const rows = data?.data || [];
  const cols = LABELS[report] || [];

  return (
    <div>
      <div className="panel-header">
        <h2>Reports & Analytics</h2>
        <button className="btn" onClick={exportXlsx} disabled={!rows.length}><Download size={16} /> Export Excel</button>
      </div>

      <div className="flex" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {REPORT_DEFS.map(r => (
          <button key={r.id} className={`btn btn-sm ${report === r.id ? 'btn-primary' : ''}`} onClick={() => setReport(r.id)}><r.icon size={14} /> {r.label}</button>
        ))}
      </div>

      <div className="card card-pad">
        <div className="flex" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          {(report === 'sales' || report === 'stock') && <>
            <div className="form-group"><label>From</label><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></div>
            <div className="form-group"><label>To</label><input type="date" value={to} onChange={e => setTo(e.target.value)} /></div>
            {report === 'sales' && <div className="form-group"><label>Period</label>
              <select value={period} onChange={e => setPeriod(e.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select>
            </div>}
            <button className="btn" onClick={reRun}>Apply</button>
          </>}
          {report === 'expiry' && <div className="form-group"><label>Days</label>
            <select value={days} onChange={e => setDays(e.target.value)}><option value="30">30</option><option value="60">60</option><option value="90">90</option><option value="180">180</option></select>
          </div>}
          <div style={{ marginLeft: 'auto' }}>
            {report === 'sales' && data?.totals && <span className="pill pill-blue">{data.totals.sales} invoices • ₹{(data.totals.revenue || 0).toLocaleString()}</span>}
          </div>
        </div>

        {loading && !data ? <div className="empty">Loading…</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => <Row key={i} report={report} r={r} />)}
                {rows.length === 0 && <tr><td colSpan={cols.length}><div className="empty">No data for this report</div></td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ report, r }) {
  switch (report) {
    case 'stock': return <tr><td style={{ fontWeight: 600 }}>{r.medicine_name}</td><td>{r.generic_name || '—'}</td><td>{r.category || '—'}</td><td>{r.sku || '—'}</td><td><b>{r.total_available}</b></td><td>{r.reorder_level}</td><td>{r.total_batches}</td></tr>;
    case 'batch': return <tr><td style={{ fontWeight: 600 }}>{r.medicine_name}</td><td>{r.batch_number}</td><td>{r.manufacturing_date ? new Date(r.manufacturing_date).toLocaleDateString() : '—'}</td><td>{new Date(r.expiry_date).toLocaleDateString()}</td><td>{r.days_to_expiry}</td><td>₹{r.purchase_price}</td><td>₹{r.selling_price}</td><td><b>{r.quantity_available}</b></td><td>{r.quantity_reserved}</td><td>{r.supplier_name || '—'}</td><td>{r.shelf_location || '—'}</td><td><span className="pill pill-gray">{r.status}</span></td></tr>;
    case 'expiry': return <tr><td style={{ fontWeight: 600 }}>{r.medicine_name}</td><td>{r.batch_number}</td><td>{new Date(r.expiry_date).toLocaleDateString()}</td><td><span className={`pill ${r.days_to_expiry <= 30 ? 'pill-red' : r.days_to_expiry <= 90 ? 'pill-orange' : 'pill-blue'}`}>{r.days_to_expiry}d</span></td><td>{r.quantity_available}</td></tr>;
    case 'sales': return <tr><td style={{ fontWeight: 600 }}>{r.period}</td><td>{r.sales}</td><td><b>₹{Number(r.revenue || 0).toLocaleString()}</b></td><td>₹{Number(r.gst || 0).toLocaleString()}</td></tr>;
    case 'fast': return <tr><td style={{ fontWeight: 600 }}>{r.medicine_name}</td><td><b>{r.units}</b></td><td>₹{Number(r.revenue || 0).toLocaleString()}</td></tr>;
    case 'slow': return <tr><td style={{ fontWeight: 600 }}>{r.medicine_name}</td><td><b>{r.total_available}</b></td><td>{r.category || '—'}</td><td>{r.manufacturer || '—'}</td></tr>;
    case 'profit': return <tr><td style={{ fontWeight: 600 }}>{r.medicine_name}</td><td>{r.units}</td><td>₹{Number(r.revenue || 0).toLocaleString()}</td><td>₹{Number(r.cost || 0).toLocaleString()}</td><td><b>₹{Number(r.profit || 0).toLocaleString()}</b></td><td>{r.margin_pct}%</td></tr>;
    case 'supplier': return <tr><td style={{ fontWeight: 600 }}>{r.supplier_name}</td><td>{r.total_batches}</td><td>{r.total_units}</td><td>₹{Number(r.total_value || 0).toLocaleString()}</td></tr>;
    case 'adjustments': return <tr><td>{new Date(r.transaction_date).toLocaleString()}</td><td><span className="pill pill-orange">{r.transaction_type}</span></td><td style={{ fontWeight: 600 }}>{r.medicine_name}</td><td>{r.quantity_changed}</td><td>{r.reason}</td><td>{r.user_name}</td></tr>;
    default: return null;
  }
}
