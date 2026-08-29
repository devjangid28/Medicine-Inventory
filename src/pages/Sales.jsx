import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, Receipt } from 'lucide-react';
import api from '../api';
import { Pagination } from '../components/Pagination';

export default function Sales() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [mode, setMode] = useState('');
  const limit = 15;

  const load = () => {
    api.get('/sales', { params: { page, limit, from, to, payment_mode: mode } }).then(r => {
      setRows(r.data.data);
      setTotal(r.data.total);
    }).catch(() => {});
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, from, to, mode]);

  return (
    <div>
      <div className="panel-header">
        <h2>Sales & Invoices</h2>
        <Link className="btn btn-primary" to="/pos"><Receipt size={16} /> New Sale</Link>
      </div>
      <div className="card card-pad">
        <div className="flex" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
          <div className="form-group"><label>From</label><input type="date" value={from} onChange={e => { setFrom(e.target.value); setPage(1); }} /></div>
          <div className="form-group"><label>To</label><input type="date" value={to} onChange={e => { setTo(e.target.value); setPage(1); }} /></div>
          <div className="form-group"><label>Payment</label>
            <select value={mode} onChange={e => { setMode(e.target.value); setPage(1); }}><option value="">All</option><option>Cash</option><option>Card</option><option>UPI</option><option>Online</option><option>Insurance</option></select>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Invoice</th><th>Date</th><th>Patient</th><th>Total</th><th>GST</th><th>Discount</th><th>Net</th><th>Payment</th><th>Cashier</th></tr></thead>
            <tbody>
              {rows.map(s => (
                <tr key={s.id}>
                  <td><Link to={`/sales/${s.id}`} style={{ color: 'var(--primary)', fontWeight: 600 }}>{s.invoice_number}</Link></td>
                  <td>{new Date(s.invoice_date).toLocaleString()}</td>
                  <td>{s.patient_name || 'Walk-in'}</td>
                  <td>₹{s.total_amount}</td>
                  <td>₹{s.gst_amount}</td>
                  <td>₹{s.discount}</td>
                  <td><b>₹{s.net_amount}</b></td>
                  <td><span className="pill pill-blue">{s.payment_mode}</span></td>
                  <td>{s.user_id || '—'}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={9}><div className="empty">No sales yet</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination total={total} page={page} limit={limit} onChange={setPage} />
      </div>
    </div>
  );
}
