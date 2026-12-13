import { useEffect, useState } from 'react';
import { Download, Edit3, Plus, Search, Share2, Trash2, Unlink, X } from 'lucide-react';
import api from '../services/api';

const money = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n||0);
const empty = { clientName:'',clientEmail:'',clientCompany:'',clientAddress:'',invoiceDate:new Date().toISOString().slice(0,10),dueDate:'',items:[{description:'',quantity:1,unitPrice:''}],taxPercentage:18,discount:0,status:'Draft',notes:'' };

export default function Invoices() {
  const [rows,setRows]=useState([]); const [clients,setClients]=useState([]); const [search,setSearch]=useState(''); const [status,setStatus]=useState('');
  const [open,setOpen]=useState(false); const [form,setForm]=useState(empty); const [editing,setEditing]=useState(null); const [error,setError]=useState('');
  async function load(){const [a,b]=await Promise.all([api.get('/invoices',{params:{search,status}}),api.get('/clients')]);setRows(a.data);setClients(b.data);}
  useEffect(()=>{load().catch(e=>setError(e.response?.data?.message||'Could not load invoices'));},[search,status]);
  function edit(i){setEditing(i._id);setForm({clientName:i.clientSnapshot.name,clientEmail:i.clientSnapshot.email,clientCompany:i.clientSnapshot.company||'',clientAddress:i.clientSnapshot.address||'',invoiceDate:i.invoiceDate.slice(0,10),dueDate:i.dueDate.slice(0,10),items:i.items,taxPercentage:i.taxPercentage,discount:i.discount,status:i.status,notes:i.notes||''});setOpen(true);}
  function reset(){setEditing(null);setForm(empty);setOpen(true);setError('');}
  function update(e){setForm({...form,[e.target.name]:e.target.value});}
  function itemChange(index,key,value){const items=[...form.items];items[index]={...items[index],[key]:value};setForm({...form,items});}
  async function submit(e){e.preventDefault();try{const payload={...form,taxPercentage:Number(form.taxPercentage),discount:Number(form.discount),items:form.items.map(i=>({...i,quantity:Number(i.quantity),unitPrice:Number(i.unitPrice)}))};if(editing)await api.put(`/invoices/${editing}`,payload);else await api.post('/invoices',payload);setOpen(false);setEditing(null);setForm(empty);await load();}catch(e){setError(e.response?.data?.message||'Could not save invoice');}}
  async function remove(i){if(!confirm(`Delete ${i.invoiceNumber}?`))return;await api.delete(`/invoices/${i._id}`);await load();}
  async function download(i){const r=await api.get(`/invoices/${i._id}/pdf`,{responseType:'blob'});const url=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=url;a.download=`${i.invoiceNumber}.pdf`;a.click();URL.revokeObjectURL(url);}
  async function share(i) {
    try {
      const { data } = await api.post(`/invoices/${i._id}/public-link`);
      const publicUrl = `${window.location.origin}${data.publicUrl}`;
      await navigator.clipboard?.writeText(publicUrl);
      window.prompt('Public invoice link (copies securely without displaying it in navigation):', publicUrl);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not create public invoice link');
    }
  }
  async function revokeShare(i) {
    if (!confirm(`Revoke public sharing for ${i.invoiceNumber}?`)) return;
    try {
      await api.delete(`/invoices/${i._id}/public-link`);
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || 'Could not revoke public invoice link');
    }
  }
  function selectClient(email){const c=clients.find(x=>x.email===email);if(c)setForm({...form,clientName:c.name,clientEmail:c.email,clientCompany:c.company||'',clientAddress:c.address||''});}
  return <div><div className="page-heading"><div><small>MANAGE</small><h1>Invoices</h1><p>Create and manage customer invoices.</p></div><button className="button primary" onClick={reset}><Plus size={18}/>New invoice</button></div>{error&&<div className="alert error">{error}</div>}
    <div className="toolbar"><div className="search-box"><Search size={18}/><input placeholder="Search invoices..." value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{['Draft','Sent','Partially Paid','Paid','Overdue','Cancelled'].map(s=><option key={s}>{s}</option>)}</select></div>
    <article className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>Invoice</th><th>Client</th><th>Due date</th><th>Total</th><th>Outstanding</th><th>Status</th><th></th></tr></thead><tbody>{rows.map(i=><tr key={i._id}><td><strong>{i.invoiceNumber}</strong></td><td><strong>{i.clientSnapshot.name}</strong><small>{i.clientSnapshot.company}</small></td><td>{new Date(i.dueDate).toLocaleDateString()}</td><td>{money(i.totalAmount)}</td><td>{money(Math.max(0,i.totalAmount-i.amountPaid))}</td><td><span className={`status ${i.status.toLowerCase().replaceAll(' ','-')}`}>{i.status}</span></td><td><div className="row-actions"><button title="Create or copy public link" onClick={()=>share(i)}><Share2 size={17}/></button><button title="Revoke public link" onClick={()=>revokeShare(i)}><Unlink size={17}/></button><button title="Download PDF" onClick={()=>download(i)}><Download size={17}/></button><button title="Edit" onClick={()=>edit(i)}><Edit3 size={17}/></button><button title="Delete" onClick={()=>remove(i)}><Trash2 size={17}/></button></div></td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No invoices match your filters.</div>}</div></article>
    {open && (
      <div className="modal-backdrop">
        <div className="modal">
          <div className="modal-head">
            <div>
              <small>INVOICE DETAILS</small>
              <h2>{editing ? 'Edit invoice' : 'Create invoice'}</h2>
            </div>
            <button onClick={() => setOpen(false)}><X /></button>
          </div>
          <form onSubmit={submit}>
            <div className="form-grid">
              {clients.length > 0 && (
                <label className="wide">
                  Existing client
                  <select onChange={e => selectClient(e.target.value)} defaultValue="">
                    <option value="">Choose a client</option>
                    {clients.map(client => <option value={client.email} key={client._id}>{client.name}</option>)}
                  </select>
                </label>
              )}
              <label>Client name<input name="clientName" value={form.clientName} onChange={update} required /></label>
              <label>Client email<input name="clientEmail" type="email" value={form.clientEmail} onChange={update} required /></label>
              <label>Company<input name="clientCompany" value={form.clientCompany} onChange={update} /></label>
              <label>Address<input name="clientAddress" value={form.clientAddress} onChange={update} /></label>
              <label>Invoice date<input name="invoiceDate" type="date" value={form.invoiceDate} onChange={update} required /></label>
              <label>Due date<input name="dueDate" type="date" value={form.dueDate} onChange={update} required /></label>
            </div>
            <div className="line-items">
              <div className="line-head"><span>Description</span><span>Quantity</span><span>Unit price</span><span></span></div>
              {form.items.map((item, index) => (
                <div className="line-row" key={index}>
                  <input value={item.description} onChange={e => itemChange(index, 'description', e.target.value)} required />
                  <input type="number" min=".01" step=".01" value={item.quantity} onChange={e => itemChange(index, 'quantity', e.target.value)} required />
                  <input type="number" min="0" step=".01" value={item.unitPrice} onChange={e => itemChange(index, 'unitPrice', e.target.value)} required />
                  <button type="button" onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== index) })} disabled={form.items.length === 1}>
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
              <button type="button" className="text-button" onClick={() => setForm({ ...form, items: [...form.items, { description: '', quantity: 1, unitPrice: '' }] })}>
                <Plus size={15} />Add line
              </button>
            </div>
            <div className="form-grid">
              <label>Tax %<input name="taxPercentage" type="number" min="0" max="100" value={form.taxPercentage} onChange={update} /></label>
              <label>Discount<input name="discount" type="number" min="0" value={form.discount} onChange={update} /></label>
              <label>
                Status
                <select name="status" value={form.status} onChange={update}>
                  {['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'].map(statusOption => (
                    <option key={statusOption}>{statusOption}</option>
                  ))}
                </select>
              </label>
              <label className="wide">Notes<textarea name="notes" value={form.notes} onChange={update} /></label>
            </div>
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={() => setOpen(false)}>Cancel</button>
              <button className="button primary">{editing ? 'Save changes' : 'Create invoice'}</button>
            </div>
          </form>
        </div>
      </div>
    )}
  </div>;
}
