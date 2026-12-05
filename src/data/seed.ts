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
  // formato de RT: subtotal, descuento, IVA 19 % sobre el subtotal y total
  taxMode: 'iva',
  adminPct: 10,
  contingencyPct: 5,
  profitPct: 0,
  ivaPct: 19,
  discountPct: 0,
  marginPct: 40,
  validityDays: 30,
  minCrew: 2,
  aiWebhookUrl: '',
  aiWebhookToken: '',
  // notas que RT pone en sus cotizaciones
  defaultConditions: [
    'Vigencia de cotización 30 días.',
    'Garantía en instalación 90 días.',
    'Forma de pago: 60% como anticipo y 40% contra entrega.',
    'Tiempo de instalación: 2 días hábiles después de recibido el anticipo.',
    'Garantía de un (1) año por defectos de fabricación.',
  ].join('\n'),
  nextReportNumber: 1,
  nextQuoteNumber: 1,
};

const item = (kind: CatalogItem['kind'], code: string, name: string, unit: string, price: number, brand?: string): CatalogItem => ({
  id: `seed-${code}`,
  kind,
  code,
  name,
  unit,
  price,
  ...(brand ? { brand } : {}),
});

/** Marcas de seguridad electrónica que maneja RT. */
export const BRANDS = ['Dahua', 'Hikvision'];

/** Equipo de seguridad electrónica: el código es la referencia del fabricante y el nombre la incluye. */
const dev = (brand: string, ref: string, desc: string, price: number) =>
  item('equipo', ref, `${desc} · ${brand} ${ref}`, 'und', price, brand);

/** Precios de ejemplo: la oficina debe ajustarlos en el Catálogo. */
export const SEED_CATALOG: CatalogItem[] = [
  item('material', 'MAT-001', 'Cable THHN #12 AWG', 'm', 3200),
  item('material', 'MAT-002', 'Cable THHN #10 AWG', 'm', 4900),
  item('material', 'MAT-003', 'Tubo conduit EMT 3/4"', 'und', 18500),
  item('material', 'MAT-004', 'Breaker monopolar 20 A', 'und', 24000),
  item('material', 'MAT-005', 'Tomacorriente doble con polo a tierra', 'und', 12500),
  item('material', 'MAT-006', 'Caja de paso 4x4"', 'und', 6800),
  item('material', 'MAT-008', 'Cable UTP Cat 6', 'm', 2600),
  // Equipos que se suministran e instalan. Las referencias de marca son reales; los precios, de ejemplo
  item('equipo', 'EQ-101', 'Panel solar 550 W', 'und', 620000),
  item('equipo', 'EQ-102', 'Sirena estroboscópica de evacuación', 'und', 185000),
  item('equipo', 'EQ-103', 'Disco duro de videovigilancia 2 TB', 'und', 330000),
  dev('Hikvision', 'DS-2CD1143G0-I', 'Cámara IP domo 4 MP IR 30 m', 290000),
  dev('Hikvision', 'DS-2CD1043G0-I', 'Cámara IP bala 4 MP IR 30 m', 290000),
  dev('Hikvision', 'DS-2CE76D0T-ITPF', 'Cámara análoga domo 2 MP Turbo HD', 85000),
  dev('Hikvision', 'DS-7608NI-K2', 'NVR 8 canales IP 4K, 2 discos', 720000),
  dev('Hikvision', 'DS-7204HGHI-M1', 'DVR 4 canales Turbo HD', 230000),
  dev('Dahua', 'IPC-HDBW1431E', 'Cámara IP domo 4 MP IR 30 m', 300000),
  dev('Dahua', 'IPC-HFW1431S', 'Cámara IP bala 4 MP IR 30 m', 300000),
  dev('Dahua', 'HAC-T1A21', 'Cámara análoga domo 2 MP HDCVI', 80000),
  dev('Dahua', 'NVR2108HS-4KS2', 'NVR 8 canales IP 4K, 1 disco', 650000),
  dev('Dahua', 'XVR1B04-I', 'DVR 4 canales Penta-brid', 210000),
  dev('Dahua', 'PFS3008-8ET-96', 'Switch PoE 8 puertos 96 W', 360000),
  item('manoObra', 'MO-001', 'Ingeniero electricista', 'hora', 60000),
  item('manoObra', 'MO-002', 'Técnico electricista', 'hora', 28000),
  item('manoObra', 'MO-003', 'Ayudante', 'hora', 15000),
  item('manoObra', 'MO-004', 'Técnico en seguridad electrónica', 'hora', 30000),
  // Gastos de viaje (exentos de IVA)
  item('viaje', 'GV-001', 'Camioneta', 'día', 180000),
  item('viaje', 'GV-002', 'Peajes', 'und', 20000),
  item('viaje', 'GV-003', 'Alimentación por persona', 'día', 30000),
  item('viaje', 'GV-004', 'Alojamiento por persona', 'noche', 60000),
];
