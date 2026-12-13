export function calculateTotals(items, taxPercentage = 0, discount = 0) {
  const subtotal = items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitPrice), 0);
  const taxAmount = subtotal * Number(taxPercentage) / 100;
  const totalAmount = Math.max(0, subtotal + taxAmount - Number(discount));
  return {
    subtotal: round(subtotal),
    taxAmount: round(taxAmount),
    totalAmount: round(totalAmount)
  };
}

export function round(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function refreshInvoiceStatus(invoice) {
  if (invoice.status === 'Cancelled') return;
  const outstanding = invoice.totalAmount - invoice.amountPaid;
  if (outstanding <= 0) invoice.status = 'Paid';
  else if (invoice.amountPaid > 0) invoice.status = 'Partially Paid';
  else if (new Date(invoice.dueDate) < new Date()) invoice.status = 'Overdue';
  else if (invoice.status === 'Draft') invoice.status = 'Draft';
  else invoice.status = 'Sent';
}
