import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useParams } from 'react-router-dom';
import api from '../services/api';

const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

export default function PublicInvoice() {
  const { token } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/public/invoices/${encodeURIComponent(token)}`)
      .then(response => setInvoice(response.data))
      .catch(err => setError(err.response?.data?.message || 'Invoice could not be loaded'));
  }, [token]);

  async function downloadPdf() {
    const response = await api.get(`/public/invoices/${encodeURIComponent(token)}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${invoice.invoiceNumber}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (error) return <main className="public-page"><div className="public-card empty">{error}</div></main>;
  if (!invoice) return <main className="public-page"><div className="public-card empty">Loading invoice...</div></main>;
  return <main className="public-page">
    <article className="public-card">
      <header className="public-head">
        <div><div className="brand"><span className="brand-mark">B</span><span>BillTrack</span></div><small>{invoice.business?.name}</small></div>
        <div><span className={`status ${invoice.status.toLowerCase().replaceAll(' ', '-')}`}>{invoice.status}</span><button className="button secondary" onClick={downloadPdf}><Download size={17}/>Download PDF</button></div>
      </header>
      <div className="public-meta">
        <div><small>INVOICE</small><strong>{invoice.invoiceNumber}</strong></div>
        <div><small>ISSUE DATE</small><strong>{new Date(invoice.invoiceDate).toLocaleDateString()}</strong></div>
        <div><small>DUE DATE</small><strong>{new Date(invoice.dueDate).toLocaleDateString()}</strong></div>
      </div>
      <div className="public-addresses"><div><small>BILL FROM</small><strong>{invoice.business?.name}</strong><p>{invoice.business?.address}<br/>{invoice.business?.email}</p></div><div><small>BILL TO</small><strong>{invoice.client.name}</strong><p>{invoice.client.company}<br/>{invoice.client.address}</p></div></div>
      <div className="table-wrap public-table"><table><thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>{invoice.items.map((item, index) => <tr key={index}><td>{item.description}</td><td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td>{money(item.amount)}</td></tr>)}</tbody></table></div>
      <div className="public-totals"><div><span>Subtotal</span><strong>{money(invoice.subtotal)}</strong></div><div><span>Tax ({invoice.taxPercentage}%)</span><strong>{money(invoice.taxAmount)}</strong></div><div><span>Discount</span><strong>{money(invoice.discount)}</strong></div><div className="grand"><span>Total</span><strong>{money(invoice.totalAmount)}</strong></div><div><span>Amount paid</span><strong>{money(invoice.amountPaid)}</strong></div><div><span>Outstanding</span><strong>{money(invoice.outstanding)}</strong></div></div>
    </article>
  </main>;
}
