import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Pencil, Search, ChevronDown, ChevronUp, PackagePlus } from 'lucide-react';
import api from '../api';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { useAuth } from '../context/AuthContext';

const EMPTY = { medicine_name: '', generic_name: '', category: 'Tablet', dosage_form: '', manufacturer: '', hsn_code: '', gst_rate: 0, storage_requirements: 'Room Temp', barcode: '', sku: '', reorder_level: 0, status: 'Active' };
const EMPTY_BATCH = { batch_number: '', manufacturing_date: '', expiry_date: '', quantity: '', purchase_price: '', selling_price: '', supplier_name: '', purchase_invoice_no: '', shelf_location: '' };
const CATEGORIES = ['Tablet', 'Syrup', 'Injection', 'Cream', 'Ointment', 'Capsule', 'Drops', 'Inhaler', 'Powder', 'Other'];

export default function Medicines() {
  const { hasRole } = useAuth();
  const canEdit = hasRole('Admin', 'Pharmacist');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [batch, setBatch] = useState(EMPTY_BATCH);
  const [stockOpen, setStockOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const limit = 15;

  const load = () => {
    api.get('/medicines', { params: { page, limit, search, category, status } }).then(r => {
      setRows(r.data.data);
      setTotal(r.data.total);
    }).catch(() => {});
  };

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, search, category, status]);

  const openAdd = () => { setEditing(null); setForm(EMPTY); setBatch(EMPTY_BATCH); setStockOpen(true); setModal(true); };
  const openEdit = m => { setEditing(m); setForm({ ...EMPTY, ...m }); setModal(true); };

  const save = async () => {
    setSaving(true);
    try {
      if (editing) { await api.put(`/medicines/${editing.id}`, form); toast.success('Medicine updated'); }
      else {
        const payload = { ...form };
        if (stockOpen) payload.batch = { ...batch, quantity: String(batch.quantity || '').replace(/[^\d]/g, '') };
        await api.post('/medicines', payload);
        toast.success('Medicine added');
      }
      setModal(false); load();
    } catch (e) { toast.error(e.response?.data?.error || 'Save failed'); }
    setSaving(false);
  };

  const set = k => e => setForm({ ...form, [k]: e.target.value });
  const setB = k => e => setBatch({ ...batch, [k]: e.target.value });

  return (
    <div>
      <div className="panel-header">
        <h2>Medicines Master</h2>
        {canEdit && <button className="btn btn-primary" onClick={openAdd}><Plus size={16} /> Add Medicine</button>}
      </div>

      <div className="card card-pad">
        <div className="flex" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
          <div className="search-box" style={{ flex: '1 1 240px', maxWidth: 320 }}>
            <Search size={16} /><input placeholder="Search name / generic / SKU / barcode" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select value={category} onChange={e => { setCategory(e.target.value); setPage(1); }}><option value="">All Categories</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">All Status</option><option>Active</option><option>Discontinued</option></select>
        </div>

        <div className="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Medicine Name</th><th>Generic</th><th>Category</th><th>Dosage</th><th>Manufacturer</th><th>SKU</th><th>Stock</th><th>Batches</th><th>GST</th><th>Status</th>{canEdit && <th></th>}</tr></thead>
            <tbody>
              {rows.map(m => (
                <tr key={m.id}>
                  <td><Link to={`/medicines/${m.id}`} style={{ color: 'var(--primary)', fontWeight: 600 }}>#{m.id}</Link></td>
                  <td><Link to={`/medicines/${m.id}`} style={{ fontWeight: 600 }}>{m.medicine_name}</Link></td>
                  <td>{m.generic_name || '—'}</td>
                  <td><span className="pill pill-gray">{m.category || '—'}</span></td>
                  <td>{m.dosage_form || '—'}</td>
                  <td>{m.manufacturer || '—'}</td>
                  <td>{m.sku || '—'}</td>
                  <td><b>{m.total_available}</b></td>
                  <td>{m.total_batches}</td>
                  <td>{m.gst_rate}%</td>
                  <td><span className={`pill ${m.status === 'Active' ? 'pill-green' : 'pill-red'}`}>{m.status}</span></td>
                  {canEdit && <td><button className="icon-btn" onClick={() => openEdit(m)}><Pencil size={15} /></button></td>}
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={12}><div className="empty">No medicines found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination total={total} page={page} limit={limit} onChange={p => { setPage(p); window.scrollTo(0, 0); }} />
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? `Edit: ${editing.medicine_name}` : 'Add Medicine'} size="lg" footer={<>
        <button className="btn" onClick={() => setModal(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : editing ? 'Save' : 'Add Medicine'}</button>
      </>}>

        <div className="section-label">Medicine Details</div>
        <div className="form-grid">
          <div className="form-group"><label className="required">Medicine Name</label><input value={form.medicine_name} onChange={set('medicine_name')} autoFocus /></div>
          <div className="form-group"><label>Generic Name</label><input value={form.generic_name} onChange={set('generic_name')} /></div>
          <div className="form-group"><label>Category</label>
            <select value={form.category} onChange={set('category')}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
          </div>
          <div className="form-group"><label>Dosage Form</label><input placeholder="500mg, 10ml…" value={form.dosage_form} onChange={set('dosage_form')} /></div>
          <div className="form-group"><label>Manufacturer</label><input value={form.manufacturer} onChange={set('manufacturer')} /></div>
          <div className="form-group"><label>HSN Code</label><input value={form.hsn_code} onChange={set('hsn_code')} /></div>
          <div className="form-group"><label>GST Rate (%)</label><input type="number" min="0" value={form.gst_rate} onChange={set('gst_rate')} /></div>
          <div className="form-group"><label>Storage</label>
            <select value={form.storage_requirements} onChange={set('storage_requirements')}><option>Room Temp</option><option>Refrigerated</option><option>Frozen</option></select>
          </div>
          <div className="form-group"><label>SKU</label><input value={form.sku} onChange={set('sku')} /></div>
          <div className="form-group"><label>Barcode</label><input value={form.barcode} onChange={set('barcode')} /></div>
          <div className="form-group"><label>Reorder Level</label><input type="number" min="0" value={form.reorder_level} onChange={set('reorder_level')} /></div>
          <div className="form-group"><label>Status</label>
            <select value={form.status} onChange={set('status')}><option>Active</option><option>Discontinued</option></select>
          </div>
        </div>

        {!editing && (
          <>
            <button type="button" className="section-toggle mt" onClick={() => setStockOpen(o => !o)}>
              <span className="flex" style={{ gap: 8 }}><PackagePlus size={16} /> Opening stock (optional)</span>
              {stockOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            <p style={{ margin: '8px 2px 0', color: 'var(--text-muted)', fontSize: 12.5 }}>
              Fill these to add the first batch with stock in the same step.
            </p>
            {stockOpen && (
              <div className="form-grid mt">
                <div className="form-group" style={{ gridColumn: 'span 2' }}><label className="required">Batch Number</label><input placeholder="e.g. B-2026-001" value={batch.batch_number} onChange={setB('batch_number')} /></div>
                <div className="form-group"><label>Purchase Invoice</label><input value={batch.purchase_invoice_no} onChange={setB('purchase_invoice_no')} /></div>
                <div className="form-group"><label>Supplier</label><input value={batch.supplier_name} onChange={setB('supplier_name')} /></div>
                <div className="form-group"><label>Mfg Date</label><input type="date" value={batch.manufacturing_date} onChange={setB('manufacturing_date')} /></div>
                <div className="form-group"><label className="required">Expiry Date</label><input type="date" value={batch.expiry_date} onChange={setB('expiry_date')} /></div>
                <div className="form-group"><label className="required">Quantity</label><input type="number" min="1" placeholder="Pieces" value={batch.quantity} onChange={setB('quantity')} /></div>
                <div className="form-group"><label>Shelf Location</label><input value={batch.shelf_location} onChange={setB('shelf_location')} /></div>
                <div className="form-group"><label>Purchase Price (₹)</label><input type="number" min="0" step="0.01" value={batch.purchase_price} onChange={setB('purchase_price')} /></div>
                <div className="form-group"><label>MRP / Selling Price (₹)</label><input type="number" min="0" step="0.01" value={batch.selling_price} onChange={setB('selling_price')} /></div>
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
