import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Plus, Boxes, History } from 'lucide-react';
import api from '../api';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export default function MedicineDetail() {
  const { id } = useParams();
  const { hasRole } = useAuth();
  const canEdit = hasRole('Admin', 'Pharmacist');
  const [med, setMed] = useState(null);
  const [batchModal, setBatchModal] = useState(false);
  const [moveBatch, setMoveBatch] = useState(null);
  const [form, setForm] = useState({ batch_number: '', manufacturing_date: '', expiry_date: '', purchase_price: '', selling_price: '', quantity_received: 1, supplier_name: '', purchase_invoice_no: '', shelf_location: '' });
  const [saving, setSaving] = useState(false);

  const load = () => api.get(`/medicines/${id}`).then(r => setMed(r.data)).catch(() => {});
  useEffect(() => { load(); }, [id]);

  const addBatch = async () => {
    setSaving(true);
    try {
      await api.post('/batches', { ...form, medicine_id: parseInt(id, 10) });
      toast.success('Batch added & stock received');
      setBatchModal(false);
      setForm({ batch_number: '', manufacturing_date: '', expiry_date: '', purchase_price: '', selling_price: '', quantity_received: 1, supplier_name: '', purchase_invoice_no: '', shelf_location: '' });
      load();
    } catch (e) { toast.error(e.response?.data?.error || 'Failed'); }
    setSaving(false);
  };

  const set = k => e => setForm({ ...form, [k]: e.target.value });

  if (!med) return <div className="empty">Loading…</div>;

  return (
    <div>
      <Link className="btn btn-sm" to="/medicines"><ArrowLeft size={16} /> Back to medicines</Link>

      <div className="card card-pad mt">
        <div className="flex-between">
          <div>
            <h2 style={{ margin: 0 }}>{med.medicine_name} <small style={{ color: 'var(--text-muted)', fontSize: 14 }}>#{med.id}</small></h2>
            <small style={{ color: 'var(--text-muted)' }}>{med.generic_name} • {med.category} • {med.dosage_form} • {med.manufacturer}</small>
          </div>
          <div className="flex" style={{ gap: 8 }}>
            <span className={`pill ${med.status === 'Active' ? 'pill-green' : 'pill-red'}`}>{med.status}</span>
            <span className="pill pill-blue">GST {med.gst_rate}%</span>
            {canEdit && <button className="btn btn-primary" onClick={() => setBatchModal(true)}><Plus size={16} /> Add Batch</button>}
          </div>
        </div>
        <div className="flex" style={{ gap: 24, marginTop: 14, flexWrap: 'wrap' }}>
          <div><small style={{ color: 'var(--text-muted)' }}>SKU</small><div><b>{med.sku || '—'}</b></div></div>
          <div><small style={{ color: 'var(--text-muted)' }}>HSN</small><div><b>{med.hsn_code || '—'}</b></div></div>
          <div><small style={{ color: 'var(--text-muted)' }}>Storage</small><div><b>{med.storage_requirements}</b></div></div>
          <div><small style={{ color: 'var(--text-muted)' }}>Total batches</small><div><b>{med.batches.length}</b></div></div>
        </div>
      </div>

      <div className="card card-pad mt">
        <div className="card-title"><Boxes size={16} /> Batches (FEFO order)</div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Batch</th><th>Mfg</th><th>Expiry</th><th>Days Left</th><th>Available</th><th>Reserved</th><th>Purchase ₹</th><th>Sale ₹</th><th>Supplier</th><th>Invoice</th><th>Shelf</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {med.batches.map(b => (
                <tr key={b.id} style={{ opacity: b.status === 'Expired' ? 0.55 : 1 }}>
                  <td><b>{b.batch_number}</b></td>
                  <td>{b.manufacturing_date ? new Date(b.manufacturing_date).toLocaleDateString() : '—'}</td>
                  <td>{new Date(b.expiry_date).toLocaleDateString()}</td>
                  <td><span className={`pill ${b.days_to_expiry <= 30 ? 'pill-red' : b.days_to_expiry <= 90 ? 'pill-orange' : b.days_to_expiry <= 180 ? 'pill-blue' : 'pill-gray'}`}>{b.days_to_expiry >= 0 ? `${b.days_to_expiry}d` : 'EXPIRED'}</span></td>
                  <td><b>{b.quantity_available}</b></td>
                  <td>{b.quantity_reserved}</td>
                  <td>₹{b.purchase_price}</td>
                  <td>₹{b.selling_price}</td>
                  <td>{b.supplier_name || '—'}</td>
                  <td>{b.purchase_invoice_no || '—'}</td>
                  <td>{b.shelf_location || '—'}</td>
                  <td><span className={`pill ${b.status === 'Active' ? 'pill-green' : b.status === 'Expired' ? 'pill-red' : 'pill-gray'}`}>{b.status}</span></td>
                  <td><button className="icon-btn" onClick={() => { setMoveBatch(b); setBatchModal(false); window.location.href = `/batches`; }}><History size={15} /></button></td>
                </tr>
              ))}
              {med.batches.length === 0 && <tr><td colSpan={13}><div className="empty">No batches for this medicine yet</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={batchModal} onClose={() => setBatchModal(false)} title={`Add Batch to ${med.medicine_name}`} footer={<>
        <button className="btn" onClick={() => setBatchModal(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={addBatch} disabled={saving}>{saving ? 'Saving…' : 'Receive Stock'}</button>
      </>}>
        <div className="form-grid">
          <div className="form-group"><label className="required">Batch Number</label><input value={form.batch_number} onChange={set('batch_number')} /></div>
          <div className="form-group"><label>Mfg Date</label><input type="date" value={form.manufacturing_date} onChange={set('manufacturing_date')} /></div>
          <div className="form-group"><label className="required">Expiry Date</label><input type="date" value={form.expiry_date} onChange={set('expiry_date')} /></div>
          <div className="form-group"><label className="required">Quantity</label><input type="number" min="1" value={form.quantity_received} onChange={set('quantity_received')} /></div>
          <div className="form-group"><label>Purchase Price (₹)</label><input type="number" step="0.01" value={form.purchase_price} onChange={set('purchase_price')} /></div>
          <div className="form-group"><label>Selling Price (₹)</label><input type="number" step="0.01" value={form.selling_price} onChange={set('selling_price')} /></div>
          <div className="form-group"><label>Supplier</label><input value={form.supplier_name} onChange={set('supplier_name')} /></div>
          <div className="form-group"><label>Invoice No</label><input value={form.purchase_invoice_no} onChange={set('purchase_invoice_no')} /></div>
          <div className="form-group"><label>Shelf Location</label><input value={form.shelf_location} onChange={set('shelf_location')} /></div>
        </div>
      </Modal>
    </div>
  );
}
