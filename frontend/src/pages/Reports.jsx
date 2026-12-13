import { useEffect, useState } from 'react';
import { BarChart3, CircleDollarSign, Clock3, AlertTriangle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell } from 'recharts';
import api from '../services/api';
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n||0);
export default function Reports(){
 const [data,setData]=useState(null);const [from,setFrom]=useState('');const [to,setTo]=useState('');
 useEffect(()=>{api.get('/reports',{params:{from,to}}).then(r=>setData(r.data));},[from,to]);
 if(!data)return <div className="skeleton">Loading reports...</div>;
 const cards=[[ 'Total invoiced',data.totalInvoiced,CircleDollarSign],[ 'Collected',data.collected,BarChart3],[ 'Outstanding',data.outstanding,Clock3],[ 'Overdue',data.overdue,AlertTriangle]];
 const colors=['#94A3B8','#4F46E5','#F59E0B','#10B981','#EF4444','#CBD5E1'];
 return <div><div className="page-heading"><div><small>ANALYTICS</small><h1>Reports</h1><p>Review financial performance and invoice distribution.</p></div></div><div className="toolbar"><label>Date from<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Date to<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div><div className="metric-grid">{cards.map(([label,value,Icon])=><article className="metric-card" key={label}><div><small>{label}</small><strong>{money(value)}</strong></div><span className="metric-icon blue"><Icon size={20}/></span></article>)}</div>
 <div className="chart-grid"><article className="panel"><div className="panel-heading"><h2>Monthly collected revenue</h2></div><div className="chart-box"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.monthlyRevenue}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month"/><YAxis/><Tooltip formatter={v=>money(v)}/><Bar dataKey="revenue" fill="#4F46E5" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer></div></article><article className="panel"><div className="panel-heading"><h2>Invoice status</h2></div><div className="pie-wrap"><ResponsiveContainer width="100%" height={220}><PieChart><Pie data={data.statusDistribution} dataKey="count" nameKey="status" innerRadius={55} outerRadius={82}>{data.statusDistribution.map((_,i)=><Cell key={i} fill={colors[i]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div></article></div>
 <article className="panel table-panel"><div className="panel-heading"><h2>Top clients</h2></div><div className="table-wrap"><table><thead><tr><th>Client</th><th>Total invoiced</th><th>Collected</th><th>Outstanding</th></tr></thead><tbody>{data.topClients.map(c=><tr key={c.name}><td><strong>{c.name}</strong></td><td>{money(c.invoiced)}</td><td>{money(c.paid)}</td><td>{money(c.invoiced-c.paid)}</td></tr>)}</tbody></table></div></article>
 </div>;
}
