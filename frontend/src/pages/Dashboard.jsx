import { useEffect, useState } from 'react';
import { ArrowUpRight, CircleDollarSign, FileText, Clock3, AlertTriangle } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, PieChart, Pie, Cell } from 'recharts';
import api from '../services/api';

const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);
export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/dashboard').then(r => setData(r.data)).catch(e => setError(e.response?.data?.message || 'Could not load dashboard')); }, []);
  if (error) return <div className="alert error">{error}</div>;
  if (!data) return <div className="skeleton">Loading dashboard...</div>;
  const s = data.stats;
  const cards = [
    ['Total revenue', s.totalRevenue, CircleDollarSign, 'revenue'],
    ['Total invoiced', s.totalInvoiced, ArrowUpRight, 'blue'],
    ['Paid invoices', s.paidInvoices, FileText, 'green'],
    ['Pending payments', s.pendingPayments, Clock3, 'amber'],
    ['Overdue invoices', s.overdueInvoices, AlertTriangle, 'red']
  ];
  const colors = ['#CBD5E1','#4F46E5','#10B981','#F59E0B','#EF4444','#94A3B8'];
  return <div><div className="page-heading"><div><small>OVERVIEW</small><h1>Good morning</h1><p>Here is what is happening with your business.</p></div></div>
    <div className="metric-grid">{cards.map(([label,value,Icon,tone]) => <article className="metric-card" key={label}><div><small>{label}</small><strong>{label.includes('invoices') ? value : money(value)}</strong></div><span className={`metric-icon ${tone}`}><Icon size={20}/></span></article>)}</div>
    <div className="chart-grid"><article className="panel"><div className="panel-heading"><div><small>PERFORMANCE</small><h2>Monthly revenue</h2></div></div><div className="chart-box"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.monthlyRevenue}><defs><linearGradient id="revenue" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#4F46E5" stopOpacity={0.25}/><stop offset="95%" stopColor="#4F46E5" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month"/><YAxis/><Tooltip formatter={v => money(v)}/><Area type="monotone" dataKey="revenue" stroke="#4F46E5" strokeWidth={3} fill="url(#revenue)"/></AreaChart></ResponsiveContainer></div></article>
    <article className="panel status-panel"><div className="panel-heading"><div><small>INVOICES</small><h2>Payment status</h2></div></div><div className="pie-wrap"><ResponsiveContainer width="100%" height={190}><PieChart><Pie data={data.statusDistribution} dataKey="count" nameKey="status" innerRadius={55} outerRadius={78}>{data.statusDistribution.map((_,i)=><Cell key={i} fill={colors[i]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div><div className="status-legend">{data.statusDistribution.filter(x=>x.count).map((x,i)=><span key={x.status}><i style={{background:colors[i]}}/> {x.status} <b>{x.count}</b></span>)}</div></article></div>
    <article className="panel recent-panel"><div className="panel-heading"><div><small>ACTIVITY</small><h2>Recent invoices</h2></div></div><div className="table-wrap"><table><thead><tr><th>Invoice</th><th>Client</th><th>Due date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{data.recentInvoices.map(i=><tr key={i._id}><td><strong>{i.invoiceNumber}</strong></td><td>{i.clientSnapshot.name}</td><td>{new Date(i.dueDate).toLocaleDateString()}</td><td>{money(i.totalAmount)}</td><td><span className={`status ${i.status.toLowerCase().replaceAll(' ','-')}`}>{i.status}</span></td></tr>)}</tbody></table>{!data.recentInvoices.length && <div className="empty">No invoices yet. Create your first invoice.</div>}</div></article>
  </div>;
}
