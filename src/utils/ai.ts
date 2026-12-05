import type { CatalogItem, LaborLine, ReportLine, Settings, WorkReport } from '../types';
import { SERVICE_TYPES } from '../data/seed';
import { enforceMinCrew, findCatalogItem } from './calc';
import { uid } from './format';

/**
 * Contrato con el flujo de n8n (n8n/rt-interpretar-informe.json).
 * La IA solo identifica ítems y cantidades: los precios siempre salen del catálogo.
 */
export interface AiLine {
  descripcion: string;
  unidad: string;
  cantidad: number;
}
export interface AiLabor {
  cargo: string;
  personas: number;
  duracion: number;
  unidad: 'hora' | 'día';
}
export interface AiResult {
  cliente: string;
  nit: string;
  contacto: string;
  telefono: string;
  direccion: string;
  ciudad: string;
  tipoServicio: string;
  descripcion: string;
  observaciones: string;
  materiales: AiLine[];
  equipos: AiLine[];
  manoObra: AiLabor[];
  dudas: string[];
}

const HOURS_PER_DAY = 8;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const pos = (v: unknown, fallback = 0) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/** Normaliza la respuesta: el modelo puede omitir campos o devolver tipos inesperados. */
export function normalizeAiResult(raw: unknown): AiResult {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const line = (l: Record<string, unknown>): AiLine => ({ descripcion: str(l.descripcion), unidad: str(l.unidad) || 'und', cantidad: pos(l.cantidad, 1) });
  return {
    cliente: str(o.cliente),
    nit: str(o.nit),
    contacto: str(o.contacto),
    telefono: str(o.telefono),
    direccion: str(o.direccion),
    ciudad: str(o.ciudad),
    tipoServicio: str(o.tipoServicio),
    descripcion: str(o.descripcion),
    observaciones: str(o.observaciones),
    materiales: arr(o.materiales).map(line).filter((l) => l.descripcion),
    equipos: arr(o.equipos).map(line).filter((l) => l.descripcion),
    manoObra: arr(o.manoObra)
      .map((l) => ({
        cargo: str(l.cargo),
        personas: Math.round(pos(l.personas, 1)),
        duracion: pos(l.duracion, 1),
        unidad: (str(l.unidad).toLowerCase().startsWith('d') ? 'día' : 'hora') as AiLabor['unidad'],
      }))
      .filter((l) => l.cargo),
    dudas: (Array.isArray(o.dudas) ? o.dudas : []).map(str).filter(Boolean),
  };
}

/** Envía el texto al webhook de n8n junto con los nombres del catálogo (sin precios). */
export async function interpretText(text: string, settings: Settings, catalog: CatalogItem[]): Promise<AiResult> {
  if (!settings.aiWebhookUrl) throw new Error('Configure la URL del webhook en Configuración.');
  const names = (kind: CatalogItem['kind']) => catalog.filter((c) => c.kind === kind).map((c) => ({ nombre: c.name, unidad: c.unit }));

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90_000);
  let res: Response;
  try {
    res = await fetch(settings.aiWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-RT-Token': settings.aiWebhookToken },
      body: JSON.stringify({
        texto: text,
        minimoTrabajadores: settings.minCrew,
        tiposServicio: SERVICE_TYPES,
        catalogo: { materiales: names('material'), equipos: names('equipo'), manoObra: names('manoObra') },
      }),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new Error(
      (e as Error).name === 'AbortError'
        ? 'El asistente tardó demasiado en responder. Intente de nuevo.'
        : 'No se pudo conectar con el asistente. Revise la conexión a internet y la URL del webhook.',
    );
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) throw new Error('El asistente rechazó el token de acceso. Revíselo en Configuración.');
  if (!res.ok) throw new Error(`El asistente respondió con un error (${res.status}). Intente de nuevo en un momento.`);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new Error('La respuesta del asistente no es válida.');
  }
  return normalizeAiResult(Array.isArray(body) ? body[0] : body);
}

const isBlank = (l: ReportLine) => !l.description.trim() && !l.catalogId;

/**
 * Agrega al informe lo que entendió la IA. No sobrescribe datos generales que el técnico ya escribió;
 * las líneas se suman a las existentes (las vacías se descartan). Devuelve también los avisos para revisar.
 */
export function applyAiResult(r: WorkReport, ai: AiResult, catalog: CatalogItem[], minCrew: number) {
  const notes = [...ai.dudas];

  const toLines = (kind: 'material' | 'equipo', lines: AiLine[]): ReportLine[] =>
    lines.map((l) => {
      const c = findCatalogItem(catalog, kind, undefined, l.descripcion);
      if (!c) notes.push(`«${l.descripcion}» no está en el catálogo: quedará sin precio en la cotización.`);
      else if (c.unit.toLowerCase() !== l.unidad.toLowerCase())
        notes.push(`Revise la cantidad de «${c.name}»: se dijo en «${l.unidad}» y el catálogo cobra por «${c.unit}».`);
      return { id: uid(), catalogId: c?.id, description: c?.name ?? l.descripcion, unit: c?.unit ?? l.unidad, quantity: l.cantidad };
    });

  const toLabor = (l: AiLabor): LaborLine => {
    const c = findCatalogItem(catalog, 'manoObra', undefined, l.cargo);
    let { unidad: unit, duracion: duration } = l;
    // el catálogo cobra por hora o por día: se convierte con jornada de 8 h
    if (c && (c.unit === 'hora' || c.unit === 'día') && c.unit !== unit) {
      duration = unit === 'día' ? duration * HOURS_PER_DAY : duration / HOURS_PER_DAY;
      unit = c.unit;
    }
    if (!c) notes.push(`El cargo «${l.cargo}» no está en el catálogo: quedará sin precio en la cotización.`);
    return { id: uid(), catalogId: c?.id, role: c?.name ?? l.cargo, unit, workers: l.personas, duration };
  };

  const materials = [...r.materials.filter((l) => !isBlank(l)), ...toLines('material', ai.materiales)];
  const equipment = [...r.equipment.filter((l) => !isBlank(l)), ...toLines('equipo', ai.equipos)];
  let labor = [...r.labor.filter((l) => l.role.trim() || l.catalogId), ...ai.manoObra.map(toLabor)];
  const fixed = enforceMinCrew(labor, minCrew);
  if (fixed !== labor) notes.push(`Se ajustó la mano de obra al mínimo de ${minCrew} trabajadores por instalación.`);
  labor = fixed;

  const keep = (current: string, next: string) => current.trim() || next;
  const next: WorkReport = {
    ...r,
    client: keep(r.client, ai.cliente),
    clientNit: keep(r.clientNit, ai.nit),
    contact: keep(r.contact, ai.contacto),
    phone: keep(r.phone, ai.telefono),
    address: keep(r.address, ai.direccion),
    city: keep(r.city, ai.ciudad),
    serviceType: SERVICE_TYPES.includes(ai.tipoServicio) && !r.description.trim() ? ai.tipoServicio : r.serviceType,
    description: keep(r.description, ai.descripcion),
    observations: [r.observations.trim(), ai.observaciones].filter(Boolean).join('\n'),
    materials: materials.length ? materials : r.materials,
    equipment: equipment.length ? equipment : r.equipment,
    labor: labor.length ? labor : r.labor,
  };

  const added = { materiales: ai.materiales.length, equipos: ai.equipos.length, manoObra: ai.manoObra.length };
  return { report: next, notes, added };
}
