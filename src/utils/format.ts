const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

export const money = (v: number) => cop.format(Math.round(v || 0));

export const num = (v: number) =>
  new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(v || 0);

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export const today = () => new Date().toISOString().slice(0, 10);

export const fmtDate = (iso: string) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

export const addDays = (iso: string, days: number) => {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export const padNumber = (prefix: string, n: number) =>
  `${prefix}-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`;

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

/** Número de cotización con el formato que RT ya usa: 275-DIC-2026. */
export const quoteNumber = (n: number, iso = today()) => {
  const [y, m] = iso.split('-');
  return `${n}-${MONTHS[+m - 1]}-${y}`;
};
