// ---------- Catálogo de precios ----------
/**
 * Secciones de la cotización de RT:
 * equipo = equipos que se suministran e instalan (cámaras, grabadores, discos, barreras…),
 * material = materiales eléctricos, manoObra = mano de obra y servicios, viaje = gastos de viaje (exentos de IVA).
 */
export type CatalogKind = 'material' | 'equipo' | 'manoObra' | 'viaje';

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
  /** Costo de compra (uso interno, no sale en el PDF); con él se calcula el precio según el margen */
  cost?: number;
}

export type TaxMode = 'aiu' | 'iva';

export interface QuoteTotals {
  materials: number;
  equipment: number;
  labor: number;
  /** gastos de viaje: no llevan IVA ni descuento */
  travel: number;
  /** equipos + materiales + mano de obra */
  direct: number;
  discount: number;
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
  /** número del informe o de la orden de servicio de donde salió */
  reportNumber?: string;
  /** orden de servicio de donde salió */
  orderId?: string;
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
  /** gastos de viaje (exentos de IVA); las cotizaciones anteriores no lo tienen */
  travel?: QuoteLine[];
  /** descuento comercial sobre el subtotal, antes de IVA */
  discountPct?: number;
  /** margen para calcular el precio desde el costo: precio = costo ÷ (1 − margen) */
  marginPct?: number;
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
  /** descuento por defecto (normalmente 0) */
  discountPct: number;
  /** margen sobre el costo: 40 % equivale a costo ÷ 0,6 */
  marginPct: number;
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

// ---------- Tickets de servicio ----------
/** urgente = hoy mismo; pronto = en 1–2 días; programar = cuando haya agenda */
export type TicketUrgency = 'urgente' | 'pronto' | 'programar';

export type TicketStatus = 'nuevo' | 'asignado' | 'en_camino' | 'en_sitio' | 'terminado' | 'cancelado';

export interface TicketEvent {
  at: string;
  /** nombre de quien hizo el cambio */
  by: string;
  status: TicketStatus;
  note?: string;
}

export interface Ticket {
  id: string;
  /** TK-2026-0001; vacío hasta que la oficina lo numera */
  number: string;
  /** web = formulario público; oficina = lo registró la oficina (llamada, WhatsApp…) */
  source: 'web' | 'oficina';
  client: string;
  /** NIT de la empresa o cédula de la persona (pasa a la orden y a la cotización) */
  clientNit: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  serviceType: string;
  problem: string;
  urgency: TicketUrgency;
  status: TicketStatus;
  /** uid de las personas asignadas (técnicos o el gerente) */
  assignedTo: string[];
  assignedNames: string[];
  /** fecha de la visita (yyyy-mm-dd) y hora aproximada (hh:mm), vacías si no se ha programado */
  scheduledDate: string;
  scheduledTime: string;
  /** indicaciones de la oficina para el técnico */
  instructions: string;
  /** lo que hizo el técnico al terminar */
  closingNotes: string;
  /** orden de servicio con que se cerró la visita */
  orderId?: string;
  history: TicketEvent[];
  /** autorización de tratamiento de datos (Ley 1581) */
  consent: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Datos de contacto de la empresa que ve el cliente en el formulario público (public/main). */
export interface PublicInfo {
  companyName: string;
  phone: string;
  email: string;
  city: string;
}

// ---------- Orden de servicio (informe de servicio técnico) ----------
export type OrderResult = 'resuelto' | 'parcial' | 'pendiente' | 'no_resuelto';

export interface ServiceOrder {
  id: string;
  /** OS-2026-0001; vacío hasta que haya conexión para tomar el consecutivo */
  number: string;
  /** ticket que originó la visita (si lo hay) */
  ticketId?: string;
  ticketNumber?: string;
  date: string; // yyyy-mm-dd
  /** hora de cierre (hh:mm) */
  time: string;
  client: string;
  address: string;
  city: string;
  /** NIT o cédula del cliente (viene del ticket; pasa a la cotización) */
  clientNit: string;
  /** persona que atendió al técnico en el sitio */
  attendedBy: string;
  phone: string;
  /** correo del cliente para enviarle copia */
  email: string;
  /** Soporte técnico, Mantenimiento preventivo… */
  serviceType: string;
  /** sistema intervenido: Cámaras / CCTV, Alarma… */
  system: string;
  reason: string;
  diagnosis: string;
  work: string;
  /** equipos o materiales usados en la visita (texto libre) */
  materials: string;
  result: OrderResult;
  /** el cliente necesita una cotización (repuesto, ampliación…) */
  needsQuote: boolean;
  /** qué hay que cotizar */
  quoteNotes: string;
  /** nombres de los técnicos que fueron */
  technicians: string;
  /** 1 a 5 estrellas que elige el cliente; 0 = no calificó */
  rating: number;
  /** firma del cliente como imagen PNG (data URL) */
  signature: string;
  signerName: string;
  /** borrador = aún se edita; firmada = cerrada por el técnico */
  status: 'borrador' | 'firmada';
  /** cantidad de fotos guardadas en orders/{id}/photos */
  photoCount: number;
  /** cuándo se envió el PDF por correo (lo escribe el servidor) */
  mailedAt?: string;
  quoteId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderPhoto {
  id: string;
  /** JPEG reducido (data URL) */
  data: string;
  createdAt: string;
}
