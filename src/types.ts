// ---------- Catálogo de precios ----------
export type CatalogKind = 'material' | 'equipo' | 'manoObra';

export interface CatalogItem {
  id: string;
  kind: CatalogKind;
  /** Código interno o referencia del fabricante (ej. DS-2CD1143G0-I) */
  code: string;
  name: string;
  /** Marca del producto (Dahua, Hikvision…); vacío para ítems genéricos */
  brand?: string;
  /** Unidad de medida: und, m, kg, día, hora, etc. */
  unit: string;
  /** Precio unitario (COP) sin IVA */
  price: number;
}

// ---------- Informe de trabajo en sitio ----------
export interface ReportLine {
  id: string;
  /** Referencia al catálogo si el técnico eligió un ítem existente */
  catalogId?: string;
  description: string;
  unit: string;
  quantity: number;
}

export interface LaborLine {
  id: string;
  catalogId?: string;
  role: string;
  /** Unidad de cobro: hora o día */
  unit: string;
  /** Número de personas con ese cargo */
  workers: number;
  /** Duración en la unidad indicada (horas o días) por persona */
  duration: number;
}

export type ReportStatus = 'borrador' | 'enviado' | 'cotizado';

export interface WorkReport {
  id: string;
  number: string;
  date: string; // ISO yyyy-mm-dd
  client: string;
  clientNit: string;
  contact: string;
  phone: string;
  address: string;
  city: string;
  technician: string;
  serviceType: string;
  /** Marca de equipos del proyecto (Dahua, Hikvision); vacío = todas */
  brand?: string;
  description: string;
  observations: string;
  materials: ReportLine[];
  equipment: ReportLine[];
  labor: LaborLine[];
  status: ReportStatus;
  createdAt: string;
  /** uid del usuario que creó el informe */
  createdBy?: string;
  /** cotización generada desde este informe */
  quoteId?: string;
}

// ---------- Cotización ----------
export interface QuoteLine {
  id: string;
  catalogId?: string;
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number;
}

export type TaxMode = 'aiu' | 'iva';

export interface QuoteTotals {
  materials: number;
  equipment: number;
  labor: number;
  direct: number;
  admin: number;
  contingency: number;
  profit: number;
  subtotal: number;
  iva: number;
  total: number;
}

export type QuoteStatus = 'borrador' | 'enviada' | 'aprobada' | 'rechazada';

export interface Quote {
  id: string;
  number: string;
  reportId?: string;
  reportNumber?: string;
  date: string;
  validityDays: number;
  client: string;
  clientNit: string;
  contact: string;
  phone: string;
  address: string;
  city: string;
  subject: string;
  /** Marca de equipos del proyecto; vacío = todas */
  brand?: string;
  scope: string;
  materials: QuoteLine[];
  equipment: QuoteLine[];
  labor: QuoteLine[];
  taxMode: TaxMode;
  adminPct: number;
  contingencyPct: number;
  profitPct: number;
  ivaPct: number;
  conditions: string;
  status: QuoteStatus;
  preparedBy: string;
  createdAt: string;
}

// ---------- Configuración ----------
export interface Settings {
  companyName: string;
  nit: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  website: string;
  taxMode: TaxMode;
  adminPct: number;
  contingencyPct: number;
  profitPct: number;
  ivaPct: number;
  validityDays: number;
  /** Personal mínimo que va a cada instalación (trabajo en alturas / eléctrico: nunca uno solo). */
  minCrew: number;
  /** Webhook de n8n que interpreta el texto libre del técnico (vacío = función desactivada). */
  aiWebhookUrl: string;
  /** Token compartido con n8n; viaja en la cabecera X-RT-Token. */
  aiWebhookToken: string;
  defaultConditions: string;
  nextReportNumber: number;
  nextQuoteNumber: number;
}

export type Role = 'tecnico' | 'oficina';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: Role;
  /** la oficina activa las cuentas nuevas */
  active: boolean;
  createdAt: string;
}
