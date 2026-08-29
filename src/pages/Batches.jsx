import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Search, History } from 'lucide-react';
import api from '../api';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';

export default function Batches() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const limit = 20;

  const load = () => {
    api.get('/batches', { params: { page, limit, batch_number: search, status } }).then(r => {
      setRows(r.data.data);
      setTotal(r.data.total);
    }).catch(() => {});
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, search, status]);

  const openDetail = async b => {
    const r = await api.get(`/batches/${b.id}`);
    setDetail(r.data);
    setDetailOpen(true);
  };

  const fmt = d => d ? new Date(d).toLocaleDateString() : '—';

  return (
    <div>
      <div className="panel-header">
        <h2>Batches</h2>
      </div>
      <div className="card card-pad">
        <div className="flex" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
          <div className="search-box" style={{ flex: '1 1 240px', maxWidth: 320 }}>
            <Search size={16} /><input placeholder="Search batch number" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All Status</option><option>Active</option><option>Expired</option><option>Depleted</option><option>Recalled</option>
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Medicine</th><th>Batch</th><th>Mfg</th><th>Expiry</th><th>Days</th><th>Available</th><th>Purchase ₹</th><th>Sale ₹</th><th>Supplier</th><th>Shelf</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map(b => (
                <tr key={b.id} style={{ opacity: b.status === 'Expired' ? 0.55 : 1 }}>
                  <td style={{ fontWeight: 600 }}>{b.medicine_name}</td>
                  <td>{b.batch_number}</td>
                  <td>{fmt(b.manufacturing_date)}</td>
                  <td>{fmt(b.expiry_date)}</td>
                  <td><span className={`pill ${b.expired ? 'pill-red' : b.days_to_expiry <= 60 ? 'pill-orange' : b.days_to_expiry <= 180 ? 'pill-blue' : 'pill-gray'}`}>{b.expired ? 'EXPIRED' : `${b.days_to_expiry}d`}</span></td>
                  <td><b>{b.quantity_available}</b> / {b.quantity_received}</td>
                  <td>₹{b.purchase_price}</td>
                  <td>₹{b.selling_price}</td>
                  <td>{b.supplier_name || '—'}</td>
                  <td>{b.shelf_location || '—'}</td>
                  <td><span className={`pill ${b.status === 'Active' ? 'pill-green' : b.status === 'Expired' ? 'pill-red' : b.status === 'Depleted' ? 'pill-gray' : 'pill-orange'}`}>{b.status}</span></td>
                  <td><button className="icon-btn" onClick={() => openDetail(b)}><History size={15} /></button></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={12}><div className="empty">No batches found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination total={total} page={page} limit={limit} onChange={p => { setPage(p); }} />
      </div>

      <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title={`Batch: ${detail?.batch_number}`} size="lg">
        {detail && (
          <>
            <div className="grid-2">
              <div className="card" style={{ padding: 14 }}>
                <div className="card-title" style={{ marginBottom: 8 }}>Details</div>
                <div>Medicine: <b>{detail.medicine_name}</b></div>
                <div>Mfg: {fmt(detail.manufacturing_date)} • Expiry: {fmt(detail.expiry_date)}</div>
                <div>Available: <b>{detail.quantity_available}</b> • Received: {detail.quantity_received}</div>
                <div>Purchase ₹{detail.purchase_price} • Sale ₹{detail.selling_price}</div>
                <div>Supplier: {detail.supplier_name || '—'} • Shelf: {detail.shelf_location || '—'}</div>
              </div>
              <div className="card" style={{ padding: 14 }}>
                <div className="card-title" style={{ marginBottom: 8 }}>Health</div>
                <div>Status: <span className={`pill ${detail.status === 'Active' ? 'pill-green' : 'pill-red'}`}>{detail.status}</span></div>
                {detail.days_to_expiry !== null && <div>Days to expiry: <b>{detail.days_to_expiry}</b></div>}
              </div>
            </div>
            <div className="card-title mt">Movement History (Audit Trail)</div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Time</th><th>Type</th><th>Qty</th><th>Prev → New</th><th>User</th><th>Reason</th><th>Reference</th><th>IP</th></tr></thead>
                <tbody>
                  {detail.movement.map(t => (
                    <tr key={t.id}>
                      <td>{new Date(t.transaction_date).toLocaleString()}</td>
                      <td><span className={`pill ${t.transaction_type === 'Sale' ? 'pill-red' : t.transaction_type === 'Purchase' ? 'pill-green' : t.transaction_type === 'Return' ? 'pill-blue' : 'pill-orange'}`}>{t.transaction_type}</span></td>
                      <td style={{ color: t.quantity_changed < 0 ? 'var(--danger)' : 'var(--success)', fontWeight: 600 }}>{t.quantity_changed > 0 ? '+' : ''}{t.quantity_changed}</td>
                      <td>{t.previous_quantity ?? '—'} → {t.new_quantity ?? '—'}</td>
                      <td>{t.user_name}</td>
                      <td>{t.reason}</td>
                      <td>{t.reference_document}</td>
                      <td>{t.ip_address}</td>
                    </tr>
                  ))}
                  {detail.movement.length === 0 && <tr><td colSpan={8}><div className="empty">No movements</div></td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
