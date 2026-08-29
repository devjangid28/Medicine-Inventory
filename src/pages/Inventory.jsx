import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Package, AlertTriangle, CalendarClock, SlidersHorizontal, ArrowLeftRight, ClipboardCheck } from 'lucide-react';
import api from '../api';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export default function Inventory() {
  const { hasRole } = useAuth();
  const canEdit = hasRole('Admin', 'Pharmacist');
  const [tab, setTab] = useState('stock');
  const [stock, setStock] = useState([]);
  const [expiring, setExpiring] = useState([]);
  const [lowstock, setLowstock] = useState([]);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [form, setForm] = useState({ batch_id: '', quantity: 1, direction: 'subtract', reason: '' });
  const [batches, setBatches] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = () => {
    api.get('/inventory/stock').then(r => setStock(r.data.data)).catch(() => {});
    api.get('/inventory/expiring?days=180').then(r => setExpiring(r.data.data)).catch(() => {});
    api.get('/inventory/low-stock').then(r => setLowstock(r.data.data)).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const openAdjust = async () => {
    const r = await api.get('/batches?limit=200');
    setBatches(r.data.data); setAdjustOpen(true);
  };
  const openTransfer = async () => {
    const r = await api.get('/batches?limit=200');
    setBatches(r.data.data.filter(b => b.status !== 'Expired' && b.quantity_available > 0));
    setForm({ batch_id: '', quantity: 1, to_location: '', from_location: '', reason: '' });
    setTransferOpen(true);
  };

  const doAdjust = async () => {
    setSaving(true);
    try {
      await api.post('/inventory/adjust', form);
      toast.success('Stock adjusted (audited)');
      setAdjustOpen(false); load();
    } catch (e) { toast.error(e.response?.data?.error || 'Failed'); }
    setSaving(false);
  };
  const doTransfer = async () => {
    setSaving(true);
    try {
      await api.post('/inventory/transfer', form);
      toast.success('Stock transferred');
      setTransferOpen(false); load();
    } catch (e) { toast.error(e.response?.data?.error || 'Failed'); }
    setSaving(false);
  };

  const setF = k => e => setForm({ ...form, [k]: e.target.value });

  const tabs = [
    { id: 'stock', label: 'Stock', icon: Package },
    { id: 'expiring', label: 'Near Expiry', icon: CalendarClock },
    { id: 'low', label: 'Low Stock', icon: AlertTriangle },
  ];

  return (
    <div>
      <div className="panel-header">
        <h2>Inventory Management</h2>
        <div className="flex" style={{ flexWrap: 'wrap' }}>
          {canEdit && <>
            <button className="btn" onClick={openAdjust}><SlidersHorizontal size={16} /> Adjust Stock</button>
            <button className="btn" onClick={openTransfer}><ArrowLeftRight size={16} /> Transfer</button>
          </>}
        </div>
      </div>

      <div className="flex" style={{ marginBottom: 16 }}>
        {tabs.map(t => (
          <button key={t.id} className={`btn ${tab === t.id ? 'btn-primary' : ''}`} onClick={() => setTab(t.id)}><t.icon size={16} /> {t.label}</button>
        ))}
      </div>

      {tab === 'stock' && (
        <div className="card card-pad">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Category</th><th>Available</th><th>Reserved</th><th>Batches</th><th>Reorder</th></tr></thead>
              <tbody>
                {stock.map(s => (
                  <tr key={s.medicine.id}>
                    <td style={{ fontWeight: 600 }}>{s.medicine.medicine_name}</td>
                    <td>{s.medicine.category}</td>
                    <td><b>{s.total_available}</b></td>
                    <td>{s.total_reserved}</td>
                    <td>{s.batches}</td>
                    <td>{s.medicine.reorder_level}</td>
                  </tr>
                ))}
                {stock.length === 0 && <tr><td colSpan={6}><div className="empty">No medicines in stock</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'expiring' && (
        <div className="card card-pad">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Batch</th><th>Expiry</th><th>Days Left</th><th>Available</th></tr></thead>
              <tbody>
                {expiring.map(e => (
                  <tr key={e.id}>
                    <td style={{ fontWeight: 600 }}>{e.medicine_name}</td>
                    <td>{e.batch_number}</td>
                    <td>{new Date(e.expiry_date).toLocaleDateString()}</td>
                    <td><span className={`pill ${e.alert_level === 'critical' ? 'pill-red' : e.alert_level === 'red' ? 'pill-orange' : e.alert_level === 'orange' ? 'pill-blue' : 'pill-gray'}`}>{e.days_to_expiry}d</span></td>
                    <td>{e.quantity_available}</td>
                  </tr>
                ))}
                {expiring.length === 0 && <tr><td colSpan={5}><div className="empty">No near-expiry batches</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'low' && (
        <div className="card card-pad">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Available</th><th>Reorder Level</th><th>Short By</th></tr></thead>
              <tbody>
                {lowstock.map(l => (
                  <tr key={l.id}>
                    <td style={{ fontWeight: 600 }}>{l.medicine_name}</td>
                    <td><b>{l.total_available}</b></td>
                    <td>{l.reorder_level}</td>
                    <td><span className="pill pill-red">{l.short_by}</span></td>
                  </tr>
                ))}
                {lowstock.length === 0 && <tr><td colSpan={4}><div className="empty">No low stock items</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={adjustOpen} onClose={() => setAdjustOpen(false)} title="Stock Adjustment" footer={<>
        <button className="btn" onClick={() => setAdjustOpen(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={doAdjust} disabled={saving}>{saving ? 'Saving…' : 'Apply Adjustment'}</button>
      </>}>
        <div className="form-grid">
          <div className="form-group"><label className="required">Batch</label>
            <select value={form.batch_id} onChange={setF('batch_id')}><option value="">Select batch…</option>{batches.map(b => <option key={b.id} value={b.id}>{b.medicine_name} — {b.batch_number} ({b.quantity_available})</option>)}</select>
          </div>
          <div className="form-group"><label>Quantity</label><input type="number" min="1" value={form.quantity} onChange={setF('quantity')} /></div>
          <div className="form-group"><label>Direction</label>
            <select value={form.direction} onChange={setF('direction')}><option value="subtract">Subtract (damage/loss/theft)</option><option value="add">Add (found/surplus)</option></select>
          </div>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}><label className="required">Reason (mandatory)</label><input placeholder="e.g. Damaged in storage" value={form.reason} onChange={setF('reason')} /></div>
        </div>
      </Modal>

      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title="Transfer Stock" footer={<>
        <button className="btn" onClick={() => setTransferOpen(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={doTransfer} disabled={saving}>{saving ? 'Saving…' : 'Transfer'}</button>
      </>}>
        <div className="form-grid">
          <div className="form-group" style={{ gridColumn: '1 / -1' }}><label className="required">Batch</label>
            <select value={form.batch_id} onChange={setF('batch_id')}><option value="">Select batch…</option>{batches.map(b => <option key={b.id} value={b.id}>{b.medicine_name} — {b.batch_number} (qty {b.quantity_available})</option>)}</select>
          </div>
          <div className="form-group"><label>Quantity</label><input type="number" min="1" value={form.quantity} onChange={setF('quantity')} /></div>
          <div className="form-group"><label>From Shelf</label><input value={form.from_location} onChange={setF('from_location')} /></div>
          <div className="form-group"><label className="required">To Shelf</label><input value={form.to_location} onChange={setF('to_location')} /></div>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Reason</label><input value={form.reason} onChange={setF('reason')} /></div>
        </div>
      </Modal>
    </div>
  );
}
