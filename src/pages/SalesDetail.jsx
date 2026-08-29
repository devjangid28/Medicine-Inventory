import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Printer, Undo2 } from 'lucide-react';
import api from '../api';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export default function SalesDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const canReturn = hasRole('Admin', 'Pharmacist');
  const [sale, setSale] = useState(null);
  const [settings, setSettings] = useState(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnQty, setReturnQty] = useState({});
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    api.get(`/sales/${id}`).then(r => setSale(r.data)).catch(() => {});
    const saved = api.get('/settings').then(r => setSettings(r.data)).catch(() => {});
  };
  useEffect(() => { load(); }, [id]);

  const doReturn = async () => {
    setSaving(true);
    const items = sale.items.filter(i => (returnQty[i.id] || 0) > 0).map(i => ({ sale_item_id: i.id, quantity: returnQty[i.id] }));
    if (!items.length) { toast.error('Select quantities to return'); setSaving(false); return; }
    try {
      await api.post('/sales/return', { sale_id: sale.id, items, reason });
      toast.success('Return processed, stock restored');
      setReturnOpen(false); load();
    } catch (e) { toast.error(e.response?.data?.error || 'Return failed'); }
    setSaving(false);
  };

  const print = () => window.print();
  if (!sale) return <div className="empty">Loading…</div>;

  return (
    <div>
      <div className="panel-header">
        <div className="flex">
          <button className="btn btn-sm" onClick={() => navigate('/sales')}><ArrowLeft size={16} /> Back</button>
          <h2 style={{ margin: 0 }}>Invoice {sale.invoice_number}</h2>
        </div>
        <div className="flex">
          <button className="btn" onClick={print}><Printer size={16} /> Print</button>
          {canReturn && <button className="btn" onClick={() => setReturnOpen(true)}><Undo2 size={16} /> Process Return</button>}
        </div>
      </div>

      <div className="card card-pad" id="invoice-print">
        <div className="flex-between" style={{ borderBottom: '2px solid var(--text)', paddingBottom: 16 }}>
          <div>
            <h2 style={{ margin: 0 }}>{settings?.clinic?.name || 'Pharmacy'}</h2>
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{settings?.clinic?.address}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{settings?.clinic?.phone} • {settings?.clinic?.email}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h3 style={{ margin: 0, color: 'var(--primary)' }}>INVOICE</h3>
            <div>No: {sale.invoice_number}</div>
            <div>Date: {new Date(sale.invoice_date).toLocaleString()}</div>
          </div>
        </div>
        <div className="flex-between mt" style={{ paddingBottom: 12 }}>
          <div><b>Patient:</b> {sale.patient_name || 'Walk-in'}</div>
          <div><b>Prescription:</b> {sale.prescription_id || '—'}</div>
        </div>

        <table>
          <thead>
            <tr><th>#</th><th>Medicine</th><th>Batch</th><th>Qty</th><th>Rate</th><th>GST</th><th>Amount</th></tr>
          </thead>
          <tbody>
            {sale.items.map((it, i) => (
              <tr key={it.id}>
                <td>{i + 1}</td>
                <td style={{ fontWeight: 600 }}>{it.medicine_name}</td>
                <td>{it.batch_number}</td>
                <td>{it.quantity}</td>
                <td>₹{it.price_per_unit}</td>
                <td>{it.gst_rate}%</td>
                <td>₹{it.total_amount}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ marginLeft: 'auto', width: 280, marginTop: 16 }}>
          <div className="flex-between" style={{ padding: '4px 0' }}><span>Total</span><b>₹{sale.total_amount}</b></div>
          <div className="flex-between" style={{ padding: '4px 0' }}><span>GST</span><b>₹{sale.gst_amount}</b></div>
          <div className="flex-between" style={{ padding: '4px 0' }}><span>Discount</span><b>-₹{sale.discount}</b></div>
          <div className="flex-between" style={{ padding: '8px 0', borderTop: '1px solid var(--text)' }}><span style={{ fontWeight: 700 }}>Net Amount</span><b style={{ color: 'var(--primary)', fontSize: 18 }}>₹{sale.net_amount}</b></div>
          <div className="flex-between" style={{ padding: '4px 0' }}><span>Payment</span><span className="pill pill-blue">{sale.payment_mode}</span></div>
        </div>
        <div style={{ marginTop: 24, textAlign: 'center', color: 'var(--text-muted)' }}>{settings?.invoice_footer || ''}</div>
      </div>

      <Modal open={returnOpen} onClose={() => setReturnOpen(false)} title="Process Return" footer={<>
        <button className="btn" onClick={() => setReturnOpen(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={doReturn} disabled={saving}>{saving ? 'Processing…' : 'Return'}</button>
      </>}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Medicine</th><th>Batch</th><th>Qty</th><th>Return</th></tr></thead>
            <tbody>
              {sale.items.map(it => (
                <tr key={it.id}>
                  <td>{it.medicine_name}</td>
                  <td>{it.batch_number}</td>
                  <td>{it.quantity}</td>
                  <td><input type="number" min="0" max={it.quantity} value={returnQty[it.id] || 0} onChange={e => setReturnQty({ ...returnQty, [it.id]: Math.min(e.target.value, it.quantity) })} style={{ width: 70, padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)' }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="form-group mt"><label className="required">Reason</label><input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Customer changed mind / damaged / wrong item" /></div>
      </Modal>

      <style>{`@media print { .sidebar, .topbar, .panel-header, .modal, .layout > .main > .main-content > *:not(#invoice-print) { display:none } .main { margin:0 } #invoice-print { border:none; box-shadow:none } }`}</style>
    </div>
  );
}
