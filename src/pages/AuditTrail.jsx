import React, { useState, useEffect } from 'react';
import { Download, Search } from 'lucide-react';
import api from '../api';
import { Pagination } from '../components/Pagination';

const TYPES = ['Purchase', 'Sale', 'Return', 'Adjustment', 'Transfer', 'Expiry', 'Import', 'PO'];

export default function AuditTrail() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const limit = 25;

  const load = () => {
    api.get('/reports/audit-trail', { params: { page, limit, type, from, to, medicine: search || undefined } }).then(r => {
      setRows(r.data.data);
      setTotal(r.data.data.length);
    }).catch(() => {});
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, type, search, from, to]);

  const exportXlsx = async () => {
    let url = `/reports/audit-trail?export=xlsx`;
    if (type) url += `&type=${type}`; if (from) url += `&from=${from}`; if (to) url += `&to=${to}`; if (search) url += `&medicine=${search}`;
    const r = await api.get(url, { responseType: 'blob' });
    const blobUrl = URL.createObjectURL(r.data);
    const a = document.createElement('a'); a.href = blobUrl; a.download = 'audit_trail.xlsx'; a.click(); URL.revokeObjectURL(blobUrl);
  };

  return (
    <div>
      <div className="panel-header">
        <h2>Audit Trail <small style={{ color: 'var(--text-muted)', fontSize: 13 }}>— 100% traceability</small></h2>
        <button className="btn" onClick={exportXlsx}><Download size={16} /> Export</button>
      </div>

      <div className="card card-pad">
        <div className="flex" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
          <div className="search-box" style={{ flex: '1 1 200px', maxWidth: 280 }}><Search size={16} /><input placeholder="Medicine / batch" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
          <select value={type} onChange={e => { setType(e.target.value); setPage(1); }}><option value="">All Types</option>{TYPES.map(t => <option key={t}>{t}</option>)}</select>
          <div className="flex"><label style={{ fontSize: 12, color: 'var(--text-muted)' }}>From</label><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></div>
          <div className="flex"><label style={{ fontSize: 12, color: 'var(--text-muted)' }}>To</label><input type="date" value={to} onChange={e => setTo(e.target.value)} /></div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Time</th><th>Type</th><th>Medicine</th><th>Batch</th><th>Qty</th><th>Prev → New</th><th>User</th><th>Reason</th><th>Reference</th><th>IP</th></tr></thead>
            <tbody>
              {rows.map(t => (
                <tr key={t.id}>
                  <td>#{t.id}</td>
                  <td>{new Date(t.transaction_date).toLocaleString()}</td>
                  <td><span className={`pill ${t.transaction_type === 'Sale' ? 'pill-red' : t.transaction_type === 'Purchase' || t.transaction_type === 'Import' ? 'pill-green' : t.transaction_type === 'Return' ? 'pill-blue' : t.transaction_type === 'Expiry' ? 'pill-orange' : 'pill-gray'}`}>{t.transaction_type}</span></td>
                  <td style={{ fontWeight: 600 }}>{t.medicine_name}</td>
                  <td>{t.batch_number || '—'}</td>
                  <td style={{ color: t.quantity_changed < 0 ? 'var(--danger)' : t.quantity_changed > 0 ? 'var(--success)' : undefined, fontWeight: 600 }}>{t.quantity_changed > 0 ? '+' : ''}{t.quantity_changed}</td>
                  <td>{t.previous_quantity ?? '—'} → {t.new_quantity ?? '—'}</td>
                  <td>{t.user_name}</td>
                  <td>{t.reason || '—'}</td>
                  <td>{t.reference_document || '—'}</td>
                  <td style={{ fontSize: 12 }}>{t.ip_address || '—'}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={11}><div className="empty">No transactions found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <div style={{ height: 1 }} />
      </div>
    </div>
  );
}
