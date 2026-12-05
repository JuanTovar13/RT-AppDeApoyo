import type { CatalogItem, LaborLine, Quote, QuoteLine, QuoteTotals, Settings, WorkReport } from '../types';
import { uid } from './format';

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

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/** Ítems que se ofrecen en un proyecto: los de su marca más los genéricos (sin marca). Sin marca = todo. */
export function catalogForBrand(catalog: CatalogItem[], brand?: string) {
  return brand ? catalog.filter((c) => !c.brand || c.brand === brand) : catalog;
}

/** Busca el precio en el catálogo: primero por id, luego por nombre/código. */
export function findCatalogItem(catalog: CatalogItem[], kind: CatalogItem['kind'], catalogId: string | undefined, text: string) {
  if (catalogId) {
    const byId = catalog.find((c) => c.id === catalogId);
    if (byId) return byId;
  }
  const t = normalize(text);
  if (!t) return undefined;
  return catalog.find((c) => c.kind === kind && (normalize(c.name) === t || normalize(c.code) === t));
}

const isCounted = (l: LaborLine) => !!(l.role || l.catalogId) && l.workers > 0;

/** Total de personas en las líneas de mano de obra diligenciadas. */
export const crewSize = (labor: LaborLine[]) => labor.filter(isCounted).reduce((acc, l) => acc + l.workers, 0);

/**
 * Por seguridad (alturas / riesgo eléctrico) RT nunca envía a una sola persona: si la mano de obra suma menos
 * que el mínimo, se completa la diferencia en la primera línea. Si no hay mano de obra (solo suministro), no cambia nada.
 */
export function enforceMinCrew(labor: LaborLine[], min: number): LaborLine[] {
  const crew = crewSize(labor);
  if (crew === 0 || crew >= min) return labor;
  const first = labor.findIndex(isCounted);
  return labor.map((l, i) => (i === first ? { ...l, workers: l.workers + (min - crew) } : l));
}

/** Convierte un informe de campo en una cotización con precios del catálogo. */
export function quoteFromReport(report: WorkReport, catalog: CatalogItem[], settings: Settings, number: string): Quote {
  const toLine = (kind: CatalogItem['kind']) => (l: { catalogId?: string; description: string; unit: string; quantity: number }): QuoteLine => {
    // un ítem ya elegido se respeta; el texto libre solo se busca dentro de la marca del proyecto
    const c =
      (l.catalogId ? catalog.find((x) => x.id === l.catalogId) : undefined) ??
      findCatalogItem(catalogForBrand(catalog, report.brand), kind, undefined, l.description);
    return {
      id: uid(),
      catalogId: c?.id,
      description: l.description || c?.name || '',
      unit: l.unit || c?.unit || 'und',
      quantity: l.quantity,
      unitPrice: c?.price ?? 0,
    };
  };

  return {
    id: uid(),
    number,
    reportId: report.id,
    reportNumber: report.number,
    date: new Date().toISOString().slice(0, 10),
    validityDays: settings.validityDays,
    client: report.client,
    clientNit: report.clientNit,
    contact: report.contact,
    phone: report.phone,
    address: report.address,
    city: report.city,
    subject: report.serviceType,
    ...(report.brand ? { brand: report.brand } : {}),
    scope: report.description,
    materials: report.materials.filter((l) => l.description || l.catalogId).map(toLine('material')),
    equipment: report.equipment.filter((l) => l.description || l.catalogId).map(toLine('equipo')),
    labor: enforceMinCrew(report.labor, settings.minCrew ?? 2)
      .filter((l) => l.role || l.catalogId)
      .map((l) => {
        const line = toLine('manoObra')({ catalogId: l.catalogId, description: l.role, unit: l.unit, quantity: l.workers * l.duration });
        line.description = `${l.role} (${l.workers} pers. × ${l.duration} ${l.unit}${l.duration === 1 ? '' : 's'})`;
        return line;
      }),
    travel: [],
    discountPct: settings.discountPct ?? 0,
    marginPct: settings.marginPct ?? 40,
    taxMode: settings.taxMode,
    adminPct: settings.adminPct,
    contingencyPct: settings.contingencyPct,
    profitPct: settings.profitPct,
    ivaPct: settings.ivaPct,
    conditions: settings.defaultConditions,
    status: 'borrador',
    preparedBy: '',
    createdAt: new Date().toISOString(),
  };
}
