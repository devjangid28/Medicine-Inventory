import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Search, Phone, Mail, MapPin } from 'lucide-react';
import api from '../api';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { useAuth } from '../context/AuthContext';

const EMPTY = { supplier_name: '', contact_person: '', phone: '', email: '', address: '', gst_number: '', payment_terms: '', status: 'Active' };

export default function Suppliers() {
  const { hasRole } = useAuth();
  const canEdit = hasRole('Admin', 'Pharmacist');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const limit = 15;

  const load = () => api.get('/suppliers', { params: { page, limit, search } }).then(r => { setRows(r.data.data); setTotal(r.data.total); }).catch(() => {});
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, search]);

  const save = async () => {
    setSaving(true);
    try {
      if (editing) { await api.put(`/suppliers/${editing.id}`, form); toast.success('Supplier updated'); }
      else { await api.post('/suppliers', form); toast.success('Supplier added'); }
      setModal(false); load();
    } catch (e) { toast.error(e.response?.data?.error || 'Save failed'); }
    setSaving(false);
  };
  const set = k => e => setForm({ ...form, [k]: e.target.value });

  return (
    <div>
      <div className="panel-header">
        <h2>Suppliers</h2>
        {canEdit && <button className="btn btn-primary" onClick={() => { setEditing(null); setForm(EMPTY); setModal(true); }}><Plus size={16} /> Add Supplier</button>}
      </div>
      <div className="card card-pad">
        <div className="search-box" style={{ maxWidth: 320, marginBottom: 14 }}><Search size={16} /><input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search supplier / phone / GST" /></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Supplier</th><th>Contact Person</th><th>Phone</th><th>Email</th><th>GST No.</th><th>Payment Terms</th><th>Status</th>{canEdit && <th></th>}</tr></thead>
            <tbody>
              {rows.map(s => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>{s.supplier_name}</td>
                  <td>{s.contact_person || '—'}</td>
                  <td>{s.phone || '—'}</td>
                  <td>{s.email || '—'}</td>
                  <td>{s.gst_number || '—'}</td>
                  <td>{s.payment_terms || '—'}</td>
                  <td><span className={`pill ${s.status === 'Active' ? 'pill-green' : 'pill-gray'}`}>{s.status}</span></td>
                  {canEdit && <td><button className="icon-btn" onClick={() => { setEditing(s); setForm({ ...EMPTY, ...s }); setModal(true); }}><Pencil size={15} /></button></td>}
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8}><div className="empty">No suppliers</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination total={total} page={page} limit={limit} onChange={setPage} />
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Edit Supplier' : 'Add Supplier'} footer={<>
        <button className="btn" onClick={() => setModal(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
      </>}>
        <div className="form-grid">
          <div className="form-group"><label className="required">Supplier Name</label><input value={form.supplier_name} onChange={set('supplier_name')} /></div>
          <div className="form-group"><label>Contact Person</label><input value={form.contact_person} onChange={set('contact_person')} /></div>
          <div className="form-group"><label>Phone</label><div className="flex"><Phone size={14} /><input value={form.phone} onChange={set('phone')} /></div></div>
          <div className="form-group"><label>Email</label><div className="flex"><Mail size={14} /><input value={form.email} onChange={set('email')} /></div></div>
          <div className="form-group"><label>GST Number</label><input value={form.gst_number} onChange={set('gst_number')} /></div>
          <div className="form-group"><label>Payment Terms</label><input value={form.payment_terms} onChange={set('payment_terms')} /></div>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Address</label><div className="flex"><MapPin size={14} /><input value={form.address} onChange={set('address')} /></div></div>
          <div className="form-group"><label>Status</label><select value={form.status} onChange={set('status')}><option>Active</option><option>Inactive</option></select></div>
        </div>
      </Modal>
    </div>
  );
}
