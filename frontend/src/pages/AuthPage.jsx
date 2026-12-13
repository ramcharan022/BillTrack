import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function AuthPage({ mode }) {
  const registerMode = mode === 'register';
  const [form, setForm] = useState({ name:'', businessName:'', email:'', password:'' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const update = e => setForm({ ...form, [e.target.name]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      if (registerMode) await register(form); else await login(form.email, form.password);
      navigate('/app');
    } catch (err) { setError(err.response?.data?.message || 'Unable to continue'); }
    finally { setBusy(false); }
  }
  return <div className="auth-page"><div className="auth-aside"><Link className="brand light" to="/"><span className="brand-mark">B</span><span>BillTrack</span></Link><blockquote>“Clear finances give teams the confidence to grow.”<cite>BillTrack</cite></blockquote></div><main className="auth-main"><div className="auth-card"><h1>{registerMode ? 'Create your workspace' : 'Welcome back'}</h1><p>{registerMode ? 'Start managing invoices and payments.' : 'Sign in to your BillTrack account.'}</p>{error && <div className="alert error">{error}</div>}<form onSubmit={submit}>
    {registerMode && <><label>Full name<input name="name" value={form.name} onChange={update} required /></label><label>Business name<input name="businessName" value={form.businessName} onChange={update} required /></label></>}
    <label>Email address<input name="email" type="email" value={form.email} onChange={update} required /></label><label>Password<input name="password" type="password" value={form.password} onChange={update} required minLength={8} /></label>
    <button className="button primary auth-submit" disabled={busy}>{busy ? 'Please wait...' : registerMode ? 'Create account' : 'Sign in'}</button>
  </form><div className="auth-switch">{registerMode ? 'Already have an account?' : 'New to BillTrack?'} <Link to={registerMode ? '/login' : '/register'}>{registerMode ? 'Sign in' : 'Create account'}</Link></div></div></main></div>;
}
