import { CATEGORY_NAMES } from '../data/categories';

function parseAfip(text) {
  try {
    const url = new URL(text);
    if (!/(^|\.)(afip|arca)\.gob\.ar$/.test(url.hostname) || !url.pathname.startsWith('/fe/qr')) return null;
    const p = url.searchParams.get('p').replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
    const d = JSON.parse(atob(p));
    const importe = Number(d.importe);
    if (!(importe > 0)) return null;
    const pesos = !d.moneda || d.moneda === 'PES';
    const notes = [
      'Factura AFIP',
      d.cuit && `CUIT ${d.cuit}`,
      d.nroCmp && `Comp. ${d.ptoVta}-${d.nroCmp}`,
      d.fecha && `Fecha ${d.fecha}`,
      !pesos && `Importe ${d.moneda} ${importe}`,
    ].filter(Boolean).join(' · ');
    return { status: 'partial', data: pesos ? { amount: importe, notes } : { notes } };
  } catch {
    return null;
  }
}

function parseOwn(text) {
  try {
    const d = JSON.parse(text);
    const amount = Number(d?.amount);
    if (typeof d?.title !== 'string' || !d.title.trim() || !(amount > 0)) return null;
    return {
      status: 'complete',
      data: {
        title: d.title.trim(),
        amount,
        category: CATEGORY_NAMES.includes(d.category) ? d.category : 'Otros',
        notes: String(d.notes ?? ''),
      },
    };
  } catch {
    return null;
  }
}

export function parseQr(raw) {
  const text = String(raw ?? '').trim();
  return { ...(parseOwn(text) || parseAfip(text) || { status: 'unsupported' }), raw: text };
}
