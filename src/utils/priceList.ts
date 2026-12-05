import type { CatalogItem, CatalogKind } from '../types';
import { uid } from './format';

/**
 * Lectura de listas de precios de distribuidores (Dahua, Hikvision…) guardadas desde Excel como CSV.
 * Excel en español separa con «;» y a veces guarda en Windows-1252; ambos casos se aceptan.
 */

export type Field = 'code' | 'name' | 'unit' | 'price' | 'brand';

export interface PriceTable {
  headers: string[];
  rows: string[][];
  /** columna sugerida para cada dato (-1 = no hay) */
  guess: Record<Field, number>;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Decodifica el archivo: UTF-8 si es válido, si no Windows-1252 (CSV clásico de Excel). */
export function decodeFile(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
}

/** CSV con comillas, separador autodetectado («;», «,» o tabulador). */
export function parseCsv(text: string): string[][] {
  const sample = text.split(/\r?\n/).slice(0, 20).join('\n');
  const count = (ch: string) => sample.split(ch).length;
  const sep = [';', '\t', ','].reduce((a, b) => (count(b) > count(a) ? b : a));
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) row.push(cell.trim()), (cell = '');
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) row.push(cell.trim()), rows.push(row);
  return rows.filter((r) => r.some((c) => c));
}

const KEYS: Record<Field, RegExp> = {
  code: /^(referencia|ref|modelo|model|codigo|cod|sku|part ?number|numero de parte|item)\b/,
  name: /^(descripcion|description|producto|nombre|detalle|articulo)\b/,
  unit: /^(unidad|und|um|u m|unit)\b/,
  price: /(precio|valor|price|costo|pvp|tarifa)/,
  brand: /^(marca|brand|fabricante)\b/,
};

/** Busca la fila de títulos (las listas suelen traer logos y textos arriba) y adivina las columnas. */
export function toTable(rows: string[][]): PriceTable {
  let best = 0;
  let bestScore = -1;
  rows.slice(0, 15).forEach((r, i) => {
    const score = (Object.keys(KEYS) as Field[]).filter((f) => r.some((c) => KEYS[f].test(norm(c)))).length;
    if (score > bestScore) (best = i), (bestScore = score);
  });
  const headers = rows[best] ?? [];
  const guess = {} as Record<Field, number>;
  (Object.keys(KEYS) as Field[]).forEach((f) => {
    const cols = headers.map((h, i) => (KEYS[f].test(norm(h)) ? i : -1)).filter((i) => i >= 0);
    // con varias columnas de precio se prefiere la que esté en pesos
    guess[f] = f === 'price' ? (cols.find((i) => /cop|pesos/.test(norm(headers[i]))) ?? cols[0] ?? -1) : (cols[0] ?? -1);
  });
  const width = Math.max(headers.length, ...rows.map((r) => r.length));
  return {
    headers: Array.from({ length: width }, (_, i) => headers[i] || `Columna ${i + 1}`),
    rows: rows.slice(best + 1),
    guess,
  };
}

const BRAND_PATTERNS: [string, RegExp][] = [
  ['Hikvision', /^(i?ds|ae|hik)-/i],
  ['Dahua', /^(dh|dhi|ipc|hac|hdbw|hfw|nvr\d|xvr|pfs|sd\d|vto|vth|asi|asr|dss)/i],
];

/** Deduce la marca por el formato de las referencias (la mayoría manda); '' si no es claro. */
export function guessBrand(table: PriceTable, codeCol: number): string {
  if (codeCol < 0) return '';
  const votes: Record<string, number> = {};
  let total = 0;
  for (const r of table.rows.slice(0, 200)) {
    const code = (r[codeCol] ?? '').trim();
    if (!code) continue;
    total++;
    const hit = BRAND_PATTERNS.find(([, re]) => re.test(code));
    if (hit) votes[hit[0]] = (votes[hit[0]] ?? 0) + 1;
  }
  const [best, n] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return n > total / 2 ? best : '';
}

/** «$ 1.234.567», «1,234,567.00», «USD 45,90» → número; NaN si no es un precio. */
export function parsePrice(raw: string): number {
  let s = raw.replace(/[^\d.,-]/g, '');
  if (!/\d/.test(s)) return NaN;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // el último separador es el decimal
    const dec = lastDot > lastComma ? '.' : ',';
    s = s.split(dec === '.' ? ',' : '.').join('').replace(dec, '.');
  } else {
    const sep = lastDot >= 0 ? '.' : lastComma >= 0 ? ',' : '';
    if (sep) {
      const parts = s.split(sep);
      // varias apariciones o grupos de 3 dígitos = miles; si no, decimal
      const thousands = parts.length > 2 || parts[parts.length - 1].length === 3;
      s = thousands ? parts.join('') : parts.join('.');
    }
  }
  return parseFloat(s);
}

export interface ImportOptions {
  kind: CatalogKind;
  cols: Record<Field, number>;
  /** marca para filas que no la traen */
  brand: string;
  /** multiplicador del precio (TRM si la lista está en dólares, o factor de descuento) */
  factor: number;
  defaultUnit: string;
}

export interface ImportPlan {
  items: CatalogItem[];
  created: number;
  updated: number;
  skipped: number;
}

const key = (code: string, brand?: string) => `${norm(brand ?? '')}|${norm(code)}`;

/**
 * Convierte las filas en ítems del catálogo. Si la referencia ya existe (misma marca y tipo), se actualiza
 * conservando su id, para que informes y cotizaciones sigan apuntando al mismo ítem.
 */
export function planImport(table: PriceTable, opt: ImportOptions, catalog: CatalogItem[]): ImportPlan {
  const at = (r: string[], f: Field) => (opt.cols[f] >= 0 ? (r[opt.cols[f]] ?? '').trim() : '');
  const existing = new Map(catalog.filter((c) => c.kind === opt.kind && c.code).map((c) => [key(c.code, c.brand), c]));
  const seen = new Set<string>();
  const items: CatalogItem[] = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const r of table.rows) {
    const code = at(r, 'code');
    const desc = at(r, 'name');
    const price = Math.round(parsePrice(at(r, 'price')) * opt.factor);
    const brand = at(r, 'brand') || opt.brand.trim();
    if ((!code && !desc) || !(price > 0)) {
      skipped++;
      continue;
    }
    const k = key(code, brand);
    if (code && seen.has(k)) {
      skipped++;
      continue;
    }
    seen.add(k);
    const name = code && brand && !norm(desc).includes(norm(code)) ? `${desc || code} · ${brand} ${code}` : desc || code;
    const prev = code ? existing.get(k) : undefined;
    items.push({
      id: prev?.id ?? uid(),
      kind: opt.kind,
      code,
      name,
      unit: at(r, 'unit') || prev?.unit || opt.defaultUnit,
      price,
      ...(brand ? { brand } : {}),
    });
    if (prev) updated++;
    else created++;
  }
  return { items, created, updated, skipped };
}
