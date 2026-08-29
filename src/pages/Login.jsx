import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Pill, LogIn, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');

  const submit = async e => {
    e.preventDefault();
    setErr('');
    const res = await login(username, password);
    if (res.ok) {
      toast.success('Welcome back!');
      navigate('/');
    } else {
      setErr(res.error);
    }
  };

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="brand">
          <div className="logo"><Pill size={24} /></div>
          <div><h1>Pharmacy Manager</h1></div>
        </div>
        <div className="login-title">Clinic Pharmacy Stock Management</div>
        {err && <div className="result-banner result-error">{err}</div>}
        <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
          <div className="form-group">
            <label>Username</label>
            <input value={username} onChange={e => setUsername(e.target.value)} autoFocus required />
          </div>
          <div className="form-group">
            <label>Password</label>
            <div className="flex" style={{ position: 'relative' }}>
              <input type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required style={{ flex: 1 }} />
              <button type="button" className="icon-btn" onClick={() => setShow(s => !s)} style={{ position: 'absolute', right: 6, top: 6 }}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </div>
        </div>
        <button type="submit" className="btn btn-primary mt" style={{ width: '100%', justifyContent: 'center' }}>
          <LogIn size={16} /> Sign In
        </button>
        <p style={{ textAlign: 'center', marginTop: 20, color: 'var(--text-muted)', fontSize: 12 }}>
          Default: admin / Admin@123
        </p>
      </form>
    </div>
  );
}
