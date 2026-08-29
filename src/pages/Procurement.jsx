import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Plus, Truck, Wand2, Package, History } from 'lucide-react';
import api from '../api';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export default function Procurement() {
  const { hasRole } = useAuth();
  const canEdit = hasRole('Admin', 'Pharmacist');
  const [tab, setTab] = useState('orders');
  const [pos, setPos] = useState([]);
  const [history, setHistory] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [poModal, setPoModal] = useState(false);
  const [grnModal, setGrnModal] = useState(false);
  const [grnRows, setGrnRows] = useState([{ medicine_id: '', batch_number: '', expiry: '', qty: 1, purchase_price: '', selling_price: '', supplier_name: '', invoice_no: '', shelf: '' }]);
  const [saving, setSaving] = useState(false);

  const load = () => {
    api.get('/procurement/purchase-orders').then(r => setPos(r.data.data)).catch(() => {});
    api.get('/procurement/history').then(r => setHistory(r.data.data)).catch(() => {});
    api.get('/medicines?limit=200').then(r => setMedicines(r.data.data)).catch(() => {});
    api.get('/suppliers?limit=200').then(r => setSuppliers(r.data.data)).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const autoGen = async () => {
    try {
      const r = await api.post('/procurement/purchase-orders/generate');
      toast.success(r.data.generated ? 'PO generated from reorder level' : r.data.message);
      load();
    } catch (e) { toast.error(e.response?.data?.error || 'Failed'); }
  };

  const openGRN = () => { setGrnRows([{ medicine_id: '', batch_number: '', expiry: '', qty: 1, purchase_price: '', selling_price: '', supplier_name: '', invoice_no: '', shelf: '' }]); setGrnModal(true); };
  const addGrnRow = () => setGrnRows(r => [...r, { medicine_id: '', batch_number: '', expiry: '', qty: 1, purchase_price: '', selling_price: '', supplier_name: '', invoice_no: '', shelf: '' }]);
  const setGrn = (i, k, v) => setGrnRows(rs => rs.map((r, idx) => idx === i ? { ...r, [k]: v } : r));

  const submitGRN = async () => {
    const valid = grnRows.filter(r => r.medicine_id && r.batch_number && r.expiry && r.qty);
    if (!valid.length) return toast.error('Fill at least one complete batch');
    setSaving(true);
    try {
      const { data } = await api.post('/procurement/grn', { batches: valid });
      toast.success(`Receipt recorded: ${data.received.length} batches`);
      setGrnModal(false); load();
    } catch (e) { toast.error(e.response?.data?.error || 'GRN failed'); }
    setSaving(false);
  };

  return (
    <div>
      <div className="panel-header">
        <h2>Procurement</h2>
        {canEdit && <div className="flex" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => setPoModal(true)}><Plus size={16} /> Create PO</button>
          <button className="btn" onClick={autoGen}><Wand2 size={16} /> Auto-Generate PO</button>
          <button className="btn" onClick={openGRN}><Package size={16} /> Goods Receipt (GRN)</button>
        </div>}
      </div>

      <div className="flex" style={{ marginBottom: 16 }}>
        <button className={`btn ${tab === 'orders' ? 'btn-primary' : ''}`} onClick={() => setTab('orders')}><Truck size={16} /> Purchase Orders</button>
        <button className={`btn ${tab === 'history' ? 'btn-primary' : ''}`} onClick={() => setTab('history')}><History size={16} /> Purchase History</button>
      </div>

      {tab === 'orders' && (
        <div className="card card-pad">
          <div className="table-wrap">
            <table>
              <thead><tr><th>PO Number</th><th>Date</th><th>Supplier</th><th>Status</th><th>Items</th><th>Total</th><th>Notes</th></tr></thead>
              <tbody>
                {pos.map(p => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}>{p.po_number}</td>
                    <td>{new Date(p.order_date).toLocaleDateString()}</td>
                    <td>{p.supplier_name || '—'}</td>
                    <td><span className={`pill ${p.status === 'Draft' ? 'pill-blue' : p.status === 'Received' ? 'pill-green' : p.status === 'Cancelled' ? 'pill-red' : 'pill-orange'}`}>{p.status}</span></td>
                    <td>{p.line_count}</td>
                    <td>₹{Number(p.total_amount || 0).toLocaleString()}</td>
                    <td>{p.notes}</td>
                  </tr>
                ))}
                {pos.length === 0 && <tr><td colSpan={7}><div className="empty">No purchase orders. Create one or auto-generate from reorder levels.</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="card card-pad">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Type</th><th>Medicine</th><th>Qty</th><th>Reference</th><th>User</th></tr></thead>
              <tbody>
                {history.map(h => (
                  <tr key={h.id}>
                    <td>{new Date(h.transaction_date).toLocaleString()}</td>
                    <td><span className="pill pill-green">{h.transaction_type}</span></td>
                    <td style={{ fontWeight: 600 }}>{h.medicine_name}</td>
                    <td>+{h.quantity_changed}</td>
                    <td>{h.reference_document || '—'}</td>
                    <td>{h.user_name}</td>
                  </tr>
                ))}
                {history.length === 0 && <tr><td colSpan={6}><div className="empty">No purchase history</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create PO */}
      <Modal open={poModal} onClose={() => setPoModal(false)} title="Create Purchase Order" size="lg">
        <CreatePOForm
          medicines={medicines} suppliers={suppliers}
          onDone={() => { setPoModal(false); load(); }}
        />
      </Modal>

      {/* GRN */}
      <Modal open={grnModal} onClose={() => setGrnModal(false)} title="Goods Receipt Note" size="lg" footer={<>
        <button className="btn" onClick={() => setGrnModal(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={submitGRN} disabled={saving}>{saving ? 'Saving…' : 'Record Receipt'}</button>
      </>}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Medicine</th><th>Batch No</th><th>Expiry</th><th>Qty</th><th>Cost ₹</th><th>MRP ₹</th><th>Supplier</th><th>Shelf</th></tr></thead>
            <tbody>
              {grnRows.map((r, i) => (
                <tr key={i}>
                  <td><select value={r.medicine_id} onChange={e => setGrn(i, 'medicine_id', e.target.value)}><option value="">Select…</option>{medicines.map(m => <option key={m.id} value={m.id}>{m.medicine_name}</option>)}</select></td>
                  <td><input style={{ width: 80 }} value={r.batch_number} onChange={e => setGrn(i, 'batch_number', e.target.value)} /></td>
                  <td><input type="date" value={r.expiry} onChange={e => setGrn(i, 'expiry', e.target.value)} /></td>
                  <td><input type="number" style={{ width: 60 }} value={r.qty} onChange={e => setGrn(i, 'qty', e.target.value)} /></td>
                  <td><input type="number" style={{ width: 70 }} value={r.purchase_price} onChange={e => setGrn(i, 'purchase_price', e.target.value)} /></td>
                  <td><input type="number" style={{ width: 70 }} value={r.selling_price} onChange={e => setGrn(i, 'selling_price', e.target.value)} /></td>
                  <td><input style={{ width: 90 }} value={r.supplier_name} onChange={e => setGrn(i, 'supplier_name', e.target.value)} /></td>
                  <td><input style={{ width: 60 }} value={r.shelf} onChange={e => setGrn(i, 'shelf', e.target.value)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="btn btn-sm mt" onClick={addGrnRow}><Plus size={14} /> Add Row</button>
      </Modal>
    </div>
  );
}

function CreatePOForm({ medicines, suppliers, onDone }) {
  const [supplier, setSupplier] = useState('');
  const [expected, setExpected] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState([{ medicine_id: '', quantity: 1, unit_price: 0 }]);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const items = rows.filter(r => r.medicine_id && r.quantity);
    const sup = suppliers.find(s => s.id === Number(supplier));
    setSaving(true);
    try {
      await api.post('/procurement/purchase-orders', {
        supplier_id: supplier ? Number(supplier) : null, supplier_name: sup ? sup.supplier_name : '',
        expected_date: expected || null, notes, items: items.map(i => ({ medicine_id: Number(i.medicine_id), medicine_name: medicines.find(m => m.id === Number(i.medicine_id))?.medicine_name, quantity: Number(i.quantity), unit_price: Number(i.unit_price) })),
      });
      toast.success('Purchase order created');
      onDone();
    } catch (e) { toast.error(e.response?.data?.error || 'Failed'); }
    setSaving(false);
  };
  const set = (i, k, v) => setRows(rs => rs.map((r, idx) => idx === i ? { ...r, [k]: v } : r));

  return (
    <>
      <div className="form-grid">
        <div className="form-group"><label>Supplier</label>
          <select value={supplier} onChange={e => setSupplier(e.target.value)}><option value="">Select supplier…</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.supplier_name}</option>)}</select>
        </div>
        <div className="form-group"><label>Expected Delivery</label><input type="date" value={expected} onChange={e => setExpected(e.target.value)} /></div>
        <div className="form-group"><label>Notes</label><input value={notes} onChange={e => setNotes(e.target.value)} /></div>
      </div>
      <div className="table-wrap mt">
        <table>
          <thead><tr><th>Medicine</th><th>Qty</th><th>Unit Cost</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td><select value={r.medicine_id} onChange={e => set(i, 'medicine_id', e.target.value)}><option value="">Select…</option>{medicines.map(m => <option key={m.id} value={m.id}>{m.medicine_name}</option>)}</select></td>
                <td><input type="number" style={{ width: 80 }} value={r.quantity} onChange={e => set(i, 'quantity', e.target.value)} /></td>
                <td><input type="number" style={{ width: 100 }} value={r.unit_price} onChange={e => set(i, 'unit_price', e.target.value)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn btn-sm mt" onClick={() => setRows(r => [...r, { medicine_id: '', quantity: 1, unit_price: 0 }])}><Plus size={14} /> Add Line</button>
      <div className="modal-footer" style={{ borderTop: '1px solid var(--border)', marginTop: 16, padding: '14px 0 0' }}>
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Create PO'}</button>
      </div>
    </>
  );
}
