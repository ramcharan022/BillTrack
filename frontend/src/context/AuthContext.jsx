import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [business, setBusiness] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('billtrack_token');
    if (!token) { setLoading(false); return; }
    api.get('/me').then(({ data }) => {
      setUser(data.user); setBusiness(data.business);
    }).catch(() => localStorage.removeItem('billtrack_token'))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('billtrack_token', data.token);
    setUser(data.user); setBusiness(data.business);
  }
  async function register(payload) {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('billtrack_token', data.token);
    setUser(data.user); setBusiness(data.business);
  }
  function logout() {
    localStorage.removeItem('billtrack_token');
    setUser(null); setBusiness(null);
  }
  return <AuthContext.Provider value={{ user, business, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
