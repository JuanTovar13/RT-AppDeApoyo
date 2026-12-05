import type { CatalogItem, Settings } from '../types';

export const SERVICE_TYPES = [
  'Montajes eléctricos y mantenimiento',
  'Montajes especializados (equipos y maquinaria industrial)',
  'Certificaciones RETIE',
  'Seguridad electrónica (CCTV, control de acceso, automatización)',
  'Alarmas de evacuación',
  'Sistemas solares fotovoltaicos',
  'Otro',
];

export const DEFAULT_SETTINGS: Settings = {
  companyName: 'RT Soluciones de Ingeniería',
  nit: '',
  address: '',
  city: '',
  phone: '',
  email: 'gerencia@rtsoldeing.com',
  website: 'www.rtsoldeing.com',
  taxMode: 'aiu',
  adminPct: 10,
  contingencyPct: 5,
  profitPct: 10,
  ivaPct: 19,
  validityDays: 30,
  minCrew: 2,
  aiWebhookUrl: '',
  aiWebhookToken: '',
  defaultConditions: [
    'Forma de pago: 50% de anticipo y 50% contra entrega.',
    'Los precios están expresados en pesos colombianos (COP).',
    'Cualquier trabajo adicional no contemplado en esta oferta será cotizado por separado.',
    'Los trabajos se ejecutan conforme al Reglamento Técnico de Instalaciones Eléctricas (RETIE).',
  ].join('\n'),
  nextReportNumber: 1,
  nextQuoteNumber: 1,
};

let n = 0;
const item = (kind: CatalogItem['kind'], code: string, name: string, unit: string, price: number): CatalogItem => ({
  id: `seed-${++n}`,
  kind,
  code,
  name,
  unit,
  price,
});

/** Precios de ejemplo: la oficina debe ajustarlos en el Catálogo. */
export const SEED_CATALOG: CatalogItem[] = [
  item('material', 'MAT-001', 'Cable THHN #12 AWG', 'm', 3200),
  item('material', 'MAT-002', 'Cable THHN #10 AWG', 'm', 4900),
  item('material', 'MAT-003', 'Tubo conduit EMT 3/4"', 'und', 18500),
  item('material', 'MAT-004', 'Breaker monopolar 20 A', 'und', 24000),
  item('material', 'MAT-005', 'Tomacorriente doble con polo a tierra', 'und', 12500),
  item('material', 'MAT-006', 'Caja de paso 4x4"', 'und', 6800),
  item('material', 'MAT-007', 'Cámara IP domo 4 MP', 'und', 320000),
  item('material', 'MAT-008', 'Cable UTP Cat 6', 'm', 2600),
  item('material', 'MAT-009', 'Panel solar 550 W', 'und', 620000),
  item('material', 'MAT-010', 'Sirena estroboscópica de evacuación', 'und', 185000),
  item('equipo', 'EQ-001', 'Andamio certificado (cuerpo)', 'día', 25000),
  item('equipo', 'EQ-002', 'Escalera dieléctrica 24 pasos', 'día', 20000),
  item('equipo', 'EQ-003', 'Taladro percutor', 'día', 18000),
  item('equipo', 'EQ-004', 'Pinza amperimétrica / analizador de redes', 'día', 45000),
  item('equipo', 'EQ-005', 'Medidor de puesta a tierra (telurómetro)', 'día', 80000),
  item('equipo', 'EQ-006', 'Camioneta de transporte', 'día', 180000),
  item('manoObra', 'MO-001', 'Ingeniero electricista', 'hora', 60000),
  item('manoObra', 'MO-002', 'Técnico electricista', 'hora', 28000),
  item('manoObra', 'MO-003', 'Ayudante', 'hora', 15000),
  item('manoObra', 'MO-004', 'Técnico en seguridad electrónica', 'hora', 30000),
];
