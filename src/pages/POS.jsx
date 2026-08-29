import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, Trash2, ScanLine, Plus, Minus, ShoppingCart, User } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

export default function POS() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [medicines, setMedicines] = useState([]);
  const [cart, setCart] = useState([]);
  const [query, setQuery] = useState('');
  const [patient, setPatient] = useState('');
  const [prescription, setPrescription] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [discount, setDiscount] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    api.get('/inventory/stock').then(r => {
      // only items with available stock
      setMedicines(r.data.data.filter(s => s.total_available > 0));
    }).catch(() => {});
  }, []);

  // barcode/keyboard quick entry
  useEffect(() => {
    let buf = '';
    const onKey = e => {
      if (e.key.length === 1) {
        buf += e.key;
        setTimeout(() => {
          const found = medicines.find(m => m.medicine.barcode && m.medicine.barcode === buf);
          if (found) { addItem(found); buf = ''; }
          else if (buf.length > 6 && !medicines.length) buf = '';
        }, 250);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [medicines]);

  const addItem = stockRow => {
    const med = stockRow.medicine;
    setCart(c => {
      const existing = c.find(i => i.medicine_id === med.id);
      if (existing) {
        if (existing.qty >= stockRow.total_available) { toast.error('No more stock for this medicine'); return c; }
        return c.map(i => i.medicine_id === med.id ? { ...i, qty: i.qty + 1 } : i);
      }
      if (stockRow.total_available < 1) { toast.error('No stock'); return c; }
      return [...c, { medicine_id: med.id, medicine_name: med.medicine_name, price: Number(med.selling_price || 0), gst_rate: Number(med.gst_rate || 0), qty: 1, available: stockRow.total_available }];
    });
    setQuery('');
    searchRef.current && searchRef.current.focus();
  };

  const changeQty = (id, delta) => {
    setCart(c => c.map(i => {
      if (i.medicine_id !== id) return i;
      const nq = i.qty + delta;
      if (nq < 1) return i;
      if (nq > i.available) { toast.error('Exceeds available stock'); return { ...i, qty: i.available }; }
      return { ...i, qty: nq };
    }));
  };
  const removeItem = id => setCart(c => c.filter(i => i.medicine_id !== id));

  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const gst = cart.reduce((s, i) => s + (i.price * i.qty * i.gst_rate) / 100, 0);
  const net = subtotal + gst - (Number(discount) || 0);

  const submit = async () => {
    if (!cart.length) return toast.error('Cart is empty');
    setSubmitting(true);
    try {
      const { data } = await api.post('/sales', {
        items: cart.map(i => ({ medicine_id: i.medicine_id, quantity: i.qty, price_per_unit: i.price, gst_rate: i.gst_rate })),
        patient_name: patient || null, prescription_id: prescription || null,
        payment_mode: paymentMode, discount: Number(discount) || 0,
      });
      toast.success(`Sale completed: ${data.invoice_number}`);
      setCart([]); setPatient(''); setPrescription(''); setDiscount(0);
    } catch (e) { toast.error(e.response?.data?.error || 'Sale failed'); }
    setSubmitting(false);
  };

  const filtered = query
    ? medicines.filter(m => (m.medicine.medicine_name + ' ' + (m.medicine.generic_name || '')).toLowerCase().includes(query.toLowerCase()))
    : medicines;

  return (
    <div>
      <div className="panel-header">
        <h2>Point of Sale <small style={{ color: 'var(--text-muted)', fontSize: 13 }}>— Dispensing ({user?.username})</small></h2>
        {!scanning && <button className="btn" onClick={() => setScanning(true)}><ScanLine size={16} /> Barcode Scanner</button>}
      </div>

      {scanning && <BarcodeScanner onDetect={code => { const found = medicines.find(m => m.medicine.barcode === code); if (found) { addItem(found); setScanning(false); } else toast.error('Barcode not found'); }} onClose={() => setScanning(false)} />}

      <div className="pos-grid">
        {/* Product list */}
        <div className="card card-pad">
          <div className="search-box" style={{ marginBottom: 14, maxWidth: '100%' }}>
            <Search size={16} /><input ref={searchRef} autoFocus placeholder="Search medicine to add to cart…" value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          <div style={{ maxHeight: 540, overflowY: 'auto' }}>
            {filtered.map(m => (
              <div key={m.medicine.id} onClick={() => addItem(m)} style={{ cursor: 'pointer', padding: '10px 12px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{m.medicine.medicine_name}</div>
                  <small style={{ color: 'var(--text-muted)' }}>{m.medicine.generic_name || m.medicine.category} • Available: {m.total_available}</small>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 700 }}>₹{m.medicine.selling_price}</div>
                  <small style={{ color: 'var(--text-muted)' }}>(+{m.medicine.gst_rate}% GST)</small>
                </div>
              </div>
            ))}
            {filtered.length === 0 && <div className="empty">No medicines in stock</div>}
          </div>
        </div>

        {/* Cart */}
        <div className="card card-pad">
          <div className="card-title"><ShoppingCart size={16} /> Current Bill ({cart.length} items)</div>
          <div style={{ minHeight: 200, maxHeight: 320, overflowY: 'auto' }}>
            {cart.map(i => (
              <div key={i.medicine_id} className="flex-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{i.medicine_name}</div>
                  <small style={{ color: 'var(--text-muted)' }}>₹{i.price} × {i.qty}</small>
                </div>
                <div className="flex" style={{ gap: 4 }}>
                  <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => changeQty(i.medicine_id, -1)}><Minus size={14} /></button>
                  <b>{i.qty}</b>
                  <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => changeQty(i.medicine_id, 1)}><Plus size={14} /></button>
                  <button className="icon-btn" style={{ width: 26, height: 26, color: 'var(--danger)' }} onClick={() => removeItem(i.medicine_id)}><Trash2 size={14} /></button>
                </div>
                <div style={{ width: 70, textAlign: 'right', fontWeight: 600 }}>₹{(i.price * i.qty).toFixed(2)}</div>
              </div>
            ))}
            {cart.length === 0 && <div className="empty">Add items from the left</div>}
          </div>

          <div className="form-grid mt" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="form-group"><label>Patient Name</label><div className="flex"><User size={14} /><input value={patient} onChange={e => setPatient(e.target.value)} /></div></div>
            <div className="form-group"><label>Prescription ID</label><input value={prescription} onChange={e => setPrescription(e.target.value)} /></div>
          </div>

          <div className="mt">
            <div className="flex-between" style={{ padding: '4px 0' }}><span>Subtotal</span><b>₹{subtotal.toFixed(2)}</b></div>
            <div className="flex-between" style={{ padding: '4px 0' }}><span>GST</span><b>₹{gst.toFixed(2)}</b></div>
            <div className="flex-between" style={{ padding: '4px 0' }}><span>Discount</span>
              <input type="number" style={{ width: 90, padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)' }} value={discount} onChange={e => setDiscount(e.target.value)} />
            </div>
            <div className="flex-between" style={{ padding: '8px 0', borderTop: '1px solid var(--border)', marginTop: 6 }}>
              <span style={{ fontWeight: 700, fontSize: 16 }}>Net Amount</span><b style={{ color: 'var(--primary)', fontSize: 20 }}>₹{net.toFixed(2)}</b>
            </div>
          </div>

          <div className="form-group mt"><label>Payment Mode</label>
            <select value={paymentMode} onChange={e => setPaymentMode(e.target.value)}>
              <option>Cash</option><option>Card</option><option>UPI</option><option>Online</option><option>Insurance</option>
            </select>
          </div>

          <button className="btn btn-success mt" style={{ width: '100%', justifyContent: 'center', padding: 12, fontSize: 15 }} onClick={submit} disabled={submitting || !cart.length}>
            {submitting ? 'Processing…' : `Complete Sale — ₹${net.toFixed(2)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function BarcodeScanner({ onDetect, onClose }) {
  const [err, setErr] = useState('');
  const { QrReader } = require('react-qr-barcode-scanner');
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className="card card-pad" style={{ marginBottom: 16 }}>
      <div className="card-title">Barcode Scanner
        <button className="btn btn-sm" onClick={onClose}>Close</button>
      </div>
      {!err ? (
        <QrReader
          onResult={(result, error) => {
            if (result?.text) onDetect(result.text);
            if (error) setErr(error.message);
          }}
          constraints={{ facingMode: 'environment' }}
          style={{ width: '100%', maxWidth: 500 }}
        />
      ) : <div className="empty">Camera access issue: {err}</div>}
      <small style={{ color: 'var(--text-muted)' }}>Point camera at medicine barcode, or type the code.</small>
    </div>
  );
}
