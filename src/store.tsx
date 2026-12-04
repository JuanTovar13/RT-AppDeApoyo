import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CatalogItem, Quote, Settings, WorkReport } from './types';
import { DEFAULT_SETTINGS, SEED_CATALOG } from './data/seed';
import { padNumber } from './utils/format';
import { quoteFromReport } from './utils/calc';

/**
 * Almacenamiento local (localStorage). Está aislado en este archivo para poder
 * reemplazarlo luego por un backend (API / base de datos compartida) sin tocar las pantallas.
 */
const KEY = 'rt-app-de-apoyo:v1';

interface Data {
  settings: Settings;
  catalog: CatalogItem[];
  reports: WorkReport[];
  quotes: Quote[];
}

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<Data>;
      return {
        settings: { ...DEFAULT_SETTINGS, ...d.settings },
        catalog: d.catalog ?? SEED_CATALOG,
        reports: d.reports ?? [],
        quotes: d.quotes ?? [],
      };
    }
  } catch {
    /* datos corruptos: se reinicia */
  }
  return { settings: DEFAULT_SETTINGS, catalog: SEED_CATALOG, reports: [], quotes: [] };
}

interface Store extends Data {
  saveSettings: (s: Settings) => void;
  upsertCatalogItem: (c: CatalogItem) => void;
  deleteCatalogItem: (id: string) => void;
  nextReportNumber: () => string;
  upsertReport: (r: WorkReport) => void;
  deleteReport: (id: string) => void;
  /** Crea la cotización desde un informe y devuelve su id */
  createQuoteFromReport: (reportId: string) => string;
  upsertQuote: (q: Quote) => void;
  deleteQuote: (id: string) => void;
  exportData: () => string;
  importData: (json: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(load);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(data));
  }, [data]);

  const upsert = <T extends { id: string }>(list: T[], item: T) =>
    list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];

  const store: Store = {
    ...data,
    saveSettings: (settings) => setData((d) => ({ ...d, settings })),
    upsertCatalogItem: (c) => setData((d) => ({ ...d, catalog: upsert(d.catalog, c) })),
    deleteCatalogItem: (id) => setData((d) => ({ ...d, catalog: d.catalog.filter((c) => c.id !== id) })),
    nextReportNumber: () => padNumber('INF', data.settings.nextReportNumber),
    upsertReport: (r) =>
      setData((d) => {
        const isNew = !d.reports.some((x) => x.id === r.id);
        return {
          ...d,
          reports: upsert(d.reports, r),
          settings: isNew ? { ...d.settings, nextReportNumber: d.settings.nextReportNumber + 1 } : d.settings,
        };
      }),
    deleteReport: (id) => setData((d) => ({ ...d, reports: d.reports.filter((r) => r.id !== id) })),
    createQuoteFromReport: (reportId) => {
      const report = data.reports.find((r) => r.id === reportId);
      if (!report) throw new Error('Informe no encontrado');
      const q = quoteFromReport(report, data.catalog, data.settings, padNumber('COT', data.settings.nextQuoteNumber));
      setData((d) => ({
        ...d,
        quotes: [q, ...d.quotes],
        reports: d.reports.map((r) => (r.id === reportId ? { ...r, status: 'cotizado' } : r)),
        settings: { ...d.settings, nextQuoteNumber: d.settings.nextQuoteNumber + 1 },
      }));
      return q.id;
    },
    upsertQuote: (q) => setData((d) => ({ ...d, quotes: upsert(d.quotes, q) })),
    deleteQuote: (id) => setData((d) => ({ ...d, quotes: d.quotes.filter((q) => q.id !== id) })),
    exportData: () => JSON.stringify(data, null, 2),
    importData: (json) => {
      const d = JSON.parse(json) as Data;
      if (!d.settings || !Array.isArray(d.catalog)) throw new Error('Archivo inválido');
      const next = { settings: { ...DEFAULT_SETTINGS, ...d.settings }, catalog: d.catalog, reports: d.reports ?? [], quotes: d.quotes ?? [] };
      localStorage.setItem(KEY, JSON.stringify(next));
      setData(next);
    },
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore debe usarse dentro de StoreProvider');
  return s;
}
