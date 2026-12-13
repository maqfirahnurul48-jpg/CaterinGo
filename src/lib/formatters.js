export function rupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(amount) || 0));
}

export function parseRupiahInput(raw) {
  const digitsOnly = String(raw ?? '').replace(/\D+/g, '');
  if (!digitsOnly) return 0;
  return Math.round(Number(digitsOnly));
}

export function getSisaBayar(order) {
  const total = Math.round(Number(order?.totalAmount ?? order?.total_amount ?? 0) || 0);
  const paid = Math.round(Number(order?.paidAmount ?? order?.paid_amount ?? 0) || 0);
  return Math.max(0, total - paid);
}
