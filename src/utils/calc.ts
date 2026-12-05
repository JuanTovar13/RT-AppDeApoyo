import type { CatalogItem, LaborLine, Quote, QuoteLine, QuoteTotals, Settings, WorkReport } from '../types';
import { uid } from './format';

export const lineTotal = (l: QuoteLine) => (l.quantity || 0) * (l.unitPrice || 0);

const sum = (lines: QuoteLine[]) => lines.reduce((acc, l) => acc + lineTotal(l), 0);

/**
 * Calcula los totales de la cotización.
 * - Modo AIU (habitual en obra en Colombia): costo directo + Administración + Imprevistos + Utilidad,
 *   y el IVA se aplica solo sobre la Utilidad.
 * - Modo IVA: costo directo + utilidad, e IVA sobre el subtotal completo.
 */
export function computeTotals(q: Pick<Quote, 'materials' | 'equipment' | 'labor' | 'taxMode' | 'adminPct' | 'contingencyPct' | 'profitPct' | 'ivaPct'>): QuoteTotals {
  const materials = sum(q.materials);
  const equipment = sum(q.equipment);
  const labor = sum(q.labor);
  const direct = materials + equipment + labor;

  if (q.taxMode === 'aiu') {
    const admin = direct * (q.adminPct / 100);
    const contingency = direct * (q.contingencyPct / 100);
    const profit = direct * (q.profitPct / 100);
    const subtotal = direct + admin + contingency + profit;
    const iva = profit * (q.ivaPct / 100);
    return { materials, equipment, labor, direct, admin, contingency, profit, subtotal, iva, total: subtotal + iva };
  }

  const profit = direct * (q.profitPct / 100);
  const subtotal = direct + profit;
  const iva = subtotal * (q.ivaPct / 100);
  return { materials, equipment, labor, direct, admin: 0, contingency: 0, profit, subtotal, iva, total: subtotal + iva };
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
