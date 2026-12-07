import type { CatalogItem, Quote, QuoteLine, QuoteTotals } from '../types';

export const lineTotal = (l: QuoteLine) => (l.quantity || 0) * (l.unitPrice || 0);

const sum = (lines: QuoteLine[]) => lines.reduce((acc, l) => acc + lineTotal(l), 0);

/** Precio de venta desde el costo: con margen 40 % → costo ÷ 0,6 (como lo calcula RT). */
export const priceFromCost = (cost: number, marginPct: number) =>
  marginPct >= 100 ? cost : Math.round(cost / (1 - marginPct / 100));

type TotalsInput = Pick<Quote, 'materials' | 'equipment' | 'labor' | 'travel' | 'discountPct' | 'taxMode' | 'adminPct' | 'contingencyPct' | 'profitPct' | 'ivaPct'>;

/**
 * Calcula los totales de la cotización. Siempre suma TODAS las líneas de cada sección: no hay rangos que se
 * queden cortos como en Excel.
 * - Modo IVA (formato de RT): equipos + materiales + mano de obra (+ utilidad opcional) − descuento = subtotal;
 *   IVA sobre el subtotal.
 * - Modo AIU: (costo directo − descuento) + Administración + Imprevistos + Utilidad; IVA solo sobre la utilidad.
 * En ambos, los gastos de viaje se suman al final, sin descuento ni IVA.
 */
export function computeTotals(q: TotalsInput): QuoteTotals {
  const materials = sum(q.materials);
  const equipment = sum(q.equipment);
  const labor = sum(q.labor);
  const travel = sum(q.travel ?? []);
  const direct = materials + equipment + labor;
  const discountRate = (q.discountPct ?? 0) / 100;

  if (q.taxMode === 'aiu') {
    const discount = direct * discountRate;
    const base = direct - discount;
    const admin = base * (q.adminPct / 100);
    const contingency = base * (q.contingencyPct / 100);
    const profit = base * (q.profitPct / 100);
    const subtotal = base + admin + contingency + profit;
    const iva = profit * (q.ivaPct / 100);
    return { materials, equipment, labor, travel, direct, discount, admin, contingency, profit, subtotal, iva, total: subtotal + iva + travel };
  }

  const profit = direct * (q.profitPct / 100);
  const discount = (direct + profit) * discountRate;
  const subtotal = direct + profit - discount;
  const iva = subtotal * (q.ivaPct / 100);
  return { materials, equipment, labor, travel, direct, discount, admin: 0, contingency: 0, profit, subtotal, iva, total: subtotal + iva + travel };
}

/** Ítems que se ofrecen en un proyecto: los de su marca más los genéricos (sin marca). Sin marca = todo. */
export function catalogForBrand(catalog: CatalogItem[], brand?: string) {
  return brand ? catalog.filter((c) => !c.brand || c.brand === brand) : catalog;
}
