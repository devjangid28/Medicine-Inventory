import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Save, UserPlus, Download, Database, Pencil, Trash2 } from 'lucide-react';
import api from '../api';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export default function Settings() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const [tab, setTab] = useState('clinic');
  const [clinic, setClinic] = useState({ name: '', address: '', phone: '', email: '', gstin: '', logo: '' });
  const [invoice, setInvoice] = useState({ invoice_header: '', invoice_footer: '', gst_enabled: 'true' });
  const [users, setUsers] = useState([]);
  const [userModal, setUserModal] = useState(false);
  const [userForm, setUserForm] = useState({ username: '', password: '', email: '', role: 'Staff' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/settings').then(r => {
      if (r.data.clinic) setClinic(r.data.clinic);
      setInvoice({ invoice_header: r.data.invoice_header || '', invoice_footer: r.data.invoice_footer || '', gst_enabled: r.data.gst_enabled || 'true' });
    }).catch(() => {});
    if (isAdmin) loadUsers();
  }, [isAdmin]);

  const loadUsers = () => api.get('/settings/users').then(r => setUsers(r.data.data)).catch(() => {});

  const setC = k => e => setClinic({ ...clinic, [k]: e.target.value });
  const setI = k => e => setInvoice({ ...invoice, [k]: e.target.value });

  const saveClinic = async () => { try { await api.put('/settings/clinic', clinic); toast.success('Clinic info saved'); } catch (e) { toast.error('Save failed'); } };
  const saveInvoice = async () => { try { await api.put('/settings/invoice', invoice); toast.success('Invoice settings saved'); } catch (e) { toast.error('Save failed'); } };

  const addUser = async () => {
    setSaving(true);
    try { await api.post('/settings/users', userForm); toast.success('User created'); setUserModal(false); loadUsers(); }
    catch (e) { toast.error(e.response?.data?.error || 'Failed'); } setSaving(false);
  };

  const backup = async () => {
    const r = await api.post('/settings/backup', {}, { responseType: 'blob' });
    const blobUrl = URL.createObjectURL(r.data);
    const a = document.createElement('a'); a.href = blobUrl; a.download = `pharmacy_backup_${new Date().toISOString().slice(0, 10)}.xlsx`; a.click(); URL.revokeObjectURL(blobUrl);
    toast.success('Backup downloaded');
  };

  return (
    <div>
      <div className="panel-header"><h2>Settings</h2></div>
      <div className="flex" style={{ marginBottom: 16 }}>
        <button className={`btn ${tab === 'clinic' ? 'btn-primary' : ''}`} onClick={() => setTab('clinic')}>Clinic Info</button>
        <button className={`btn ${tab === 'invoice' ? 'btn-primary' : ''}`} onClick={() => setTab('invoice')}>Invoice / GST</button>
        {isAdmin && <button className={`btn ${tab === 'users' ? 'btn-primary' : ''}`} onClick={() => setTab('users')}>Users</button>}
        {isAdmin && <button className={`btn ${tab === 'backup' ? 'btn-primary' : ''}`} onClick={() => setTab('backup')}>Backup</button>}
      </div>

      {tab === 'clinic' && (
        <div className="card card-pad">
          <div className="card-title">Clinic / Pharmacy Information</div>
          <div className="form-grid">
            <div className="form-group"><label>Pharmacy Name</label><input value={clinic.name} onChange={setC('name')} /></div>
            <div className="form-group"><label>GSTIN</label><input value={clinic.gstin} onChange={setC('gstin')} /></div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Address</label><input value={clinic.address} onChange={setC('address')} /></div>
            <div className="form-group"><label>Phone</label><input value={clinic.phone} onChange={setC('phone')} /></div>
            <div className="form-group"><label>Email</label><input value={clinic.email} onChange={setC('email')} /></div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Logo URL</label><input value={clinic.logo} onChange={setC('logo')} /></div>
          </div>
          <button className="btn btn-primary mt" onClick={saveClinic}><Save size={16} /> Save</button>
        </div>
      )}

      {tab === 'invoice' && (
        <div className="card card-pad">
          <div className="card-title">Invoice Customization & Tax</div>
          <div className="form-grid">
            <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Invoice Header Text</label><input value={invoice.invoice_header} onChange={setI('invoice_header')} /></div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Invoice Footer Text</label><input value={invoice.invoice_footer} onChange={setI('invoice_footer')} /></div>
            <div className="form-group"><label>GST Enabled</label>
              <select value={invoice.gst_enabled} onChange={setI('gst_enabled')}><option value="true">Yes</option><option value="false">No</option></select>
            </div>
          </div>
          <button className="btn btn-primary mt" onClick={saveInvoice}><Save size={16} /> Save</button>
        </div>
      )}

      {tab === 'users' && isAdmin && (
        <div className="card card-pad">
          <div className="card-title">User Management
            <button className="btn btn-primary btn-sm" onClick={() => { setUserForm({ username: '', password: '', email: '', role: 'Staff' }); setUserModal(true); }}><UserPlus size={14} /> Add User</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Username</th><th>Email</th><th>Role</th><th>Status</th><th>Last Login</th></tr></thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{u.username}</td>
                    <td>{u.email || '—'}</td>
                    <td><span className={`pill ${u.role === 'Admin' ? 'pill-red' : u.role === 'Pharmacist' ? 'pill-blue' : 'pill-gray'}`}>{u.role}</span></td>
                    <td><span className={`pill ${u.status === 'Active' ? 'pill-green' : 'pill-gray'}`}>{u.status}</span></td>
                    <td>{u.last_login ? new Date(u.last_login).toLocaleString() : 'Never'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'backup' && isAdmin && (
        <div className="card card-pad">
          <div className="card-title">Backup & Data Export</div>
          <p style={{ color: 'var(--text-muted)' }}>Export the entire database (all tables) to a multi-sheet Excel file for safekeeping.</p>
          <button className="btn btn-primary" onClick={backup}><Database size={16} /> Download Full Backup (Excel)</button>
          <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '20px 0' }} />
          <p style={{ color: 'var(--text-muted)' }}><Download size={14} /> For PostgreSQL, use <code>npm run db:init</code> on the server to restore the schema.</p>
        </div>
      )}

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Add User" footer={<>
        <button className="btn" onClick={() => setUserModal(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={addUser} disabled={saving}>{saving ? 'Saving…' : 'Create'}</button>
      </>}>
        <div className="form-grid">
          <div className="form-group"><label className="required">Username</label><input value={userForm.username} onChange={e => setUserForm({ ...userForm, username: e.target.value })} /></div>
          <div className="form-group"><label className="required">Password</label><input type="password" value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} /></div>
          <div className="form-group"><label>Email</label><input value={userForm.email} onChange={e => setUserForm({ ...userForm, email: e.target.value })} /></div>
          <div className="form-group"><label>Role</label>
            <select value={userForm.role} onChange={e => setUserForm({ ...userForm, role: e.target.value })}><option>Admin</option><option>Pharmacist</option><option>Staff</option></select>
          </div>
        </div>
      </Modal>
    </div>
  );
}
