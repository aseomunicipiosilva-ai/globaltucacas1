import type { SupabaseClient } from '@supabase/supabase-js';

export const CUTOVER_ENERO_2027_UTC_MS = Date.parse('2027-01-01T04:00:00Z'); // 12:00:00 AM VET (01/01/2027)

export interface ActividadComercial {
  label: string;
  factores: [number, number, number, number];
}

export const ACTIVIDADES_COMERCIALES_2026: ActividadComercial[] = [
  { label: 'VENTAS AMBULANTES', factores: [0, 0, 0, 0] },
  { label: 'BUHONEROS Y / ARTESANOS', factores: [0, 0, 0, 0] },
  { label: 'MERCADOS A CIELO ABIERTO', factores: [0, 0, 0, 0] },
  { label: 'COMERCIO ITINERANTE (PLAYAS)', factores: [0, 0, 0, 0] },
  { label: 'MINIPUESTOS DE COMIDA O BEBIDA', factores: [0, 0, 0, 0] },
  { label: 'SERVICIOS NÁUTICOS Y RECREATIVOS', factores: [0, 0, 0, 0] },
  { label: 'Academias varias Privadas', factores: [10, 15, 20, 50] },
  { label: 'Colegios Privados', factores: [20, 30, 40, 150] },
  { label: 'Prescolar, Guarderías infantiles Privadas', factores: [10, 15, 20, 50] },
  { label: 'Parques temáticos', factores: [50, 100, 150, 350] },
  { label: 'Agencia bancaria', factores: [30, 55, 60, 90] },
  { label: 'Casa de cambio', factores: [30, 55, 60, 90] },
  { label: 'Seguros', factores: [30, 55, 60, 90] },
  { label: 'Inversora', factores: [30, 55, 60, 90] },
  { label: 'Centro comercial', factores: [228, 400, 500, 800] },
  { label: 'Clínica', factores: [50, 60, 100, 150] },
  { label: 'Consultorio veterinario', factores: [15, 15, 20, 40] },
  { label: 'Consultorios', factores: [15, 20, 25, 50] },
  { label: 'Consultorio dental', factores: [20, 20, 25, 40] },
  { label: 'Laboratorio clínico', factores: [35, 45, 50, 60] },
  { label: 'Lavado de moto', factores: [10, 15, 20, 25] },
  { label: 'Autolavado', factores: [15, 26, 29, 50] },
  { label: 'Tapicería', factores: [20, 25, 30, 40] },
  { label: 'Electroauto', factores: [10, 15, 20, 25] },
  { label: 'Estación de servicio', factores: [20, 25, 30, 45] },
  { label: 'Reencauchadora', factores: [10, 15, 20, 45] },
  { label: 'Taller de latonería y pintura', factores: [15, 20, 25, 30] },
  { label: 'Taller de toldos', factores: [10, 15, 20, 30] },
  { label: 'Taller mecánico', factores: [20, 25, 30, 50] },
  { label: 'Arepera', factores: [20, 30, 50, 80] },
  { label: 'Bar-restaurant', factores: [30, 50, 80, 150] },
  { label: 'Bar', factores: [20, 40, 60, 80] },
  { label: 'Discoteca o Sala de fiesta', factores: [20, 40, 50, 60] },
  { label: 'Cafetería', factores: [10, 15, 25, 30] },
  { label: 'Fuente de soda, luncheria, pizzería, venta comida rápida', factores: [15, 30, 40, 60] },
  { label: 'Heladería', factores: [10, 15, 25, 30] },
  { label: 'Panadería', factores: [20, 30, 50, 100] },
  { label: 'Pastelería', factores: [20, 25, 30, 40] },
  { label: 'Pollera', factores: [30, 40, 80, 120] },
  { label: 'Restaurant', factores: [30, 50, 80, 120] },
  { label: 'Discoteca', factores: [20, 40, 60, 90] },
  { label: 'Abastos', factores: [20, 30, 40, 60] },
  { label: 'Automercado (Hipermercado)', factores: [50, 150, 300, 700] },
  { label: 'Bodegas', factores: [10, 15, 25, 30] },
  { label: 'Charcutería', factores: [20, 30, 40, 60] },
  { label: 'Carnicería', factores: [25, 35, 50, 70] },
  { label: 'Frigorífico', factores: [20, 30, 50, 60] },
  { label: 'Frutería', factores: [15, 25, 40, 60] },
  { label: 'Pescadería', factores: [20, 30, 40, 60] },
  { label: 'Puesto de mercado, Venta ambulante', factores: [10, 15, 20, 25] },
  { label: 'Supermercados y Bodegones', factores: [30, 70, 120, 180] },
  { label: 'Gimnasio', factores: [5, 10, 15, 20] },
  { label: 'Embarcadero y marina', factores: [30, 70, 140, 200] },
  { label: 'Posadas', factores: [20, 40, 80, 110] },
  { label: 'Club nocturno', factores: [30, 40, 80, 100] },
  { label: 'Club Deportivo', factores: [20, 40, 50, 60] },
  { label: 'Club Social', factores: [20, 40, 50, 60] },
  { label: 'Hotel 1 estrella', factores: [20, 40, 70, 100] },
  { label: 'Hotel 2 estrellas', factores: [30, 60, 80, 120] },
  { label: 'Hotel 3 estrellas', factores: [40, 80, 120, 160] },
  { label: 'Hotel 4 estrellas', factores: [60, 100, 140, 180] },
  { label: 'Hotel 5 estrellas', factores: [80, 120, 160, 220] },
  { label: 'Aserradero', factores: [20, 35, 40, 50] },
  { label: 'Carpintería', factores: [10, 15, 20, 25] },
  { label: 'Concretera', factores: [25, 35, 45, 55] },
  { label: 'Cría de animales', factores: [10, 20, 25, 35] },
  { label: 'Droguería', factores: [40, 80, 120, 260] },
  { label: 'Embotelladora', factores: [10, 15, 20, 25] },
  { label: 'Granja', factores: [20, 30, 40, 50] },
  { label: 'Mantenimiento y/o aire acondicionado', factores: [10, 15, 20, 25] },
  { label: 'Marquetería', factores: [10, 15, 20, 25] },
  { label: 'Mueblería', factores: [20, 30, 40, 60] },
  { label: 'Rectificadora de gas', factores: [10, 15, 20, 25] },
  { label: 'Taller de confección', factores: [10, 15, 20, 25] },
  { label: 'Taller de grabado', factores: [10, 15, 20, 25] },
  { label: 'Taller de herrería', factores: [10, 15, 20, 25] },
  { label: 'Taller de lancha', factores: [10, 30, 50, 70] },
  { label: 'Tapicería', factores: [10, 15, 20, 25] },
  { label: 'Tornería', factores: [10, 15, 20, 25] },
  { label: 'Almacén', factores: [10, 15, 20, 30] },
  { label: 'Boutique', factores: [10, 15, 20, 30] },
  { label: 'Chivera', factores: [10, 15, 20, 30] },
  { label: 'Cerrajería', factores: [10, 10, 15, 20] },
  { label: 'Comercio de mercancía seca', factores: [10, 15, 25, 35] },
  { label: 'Confitería', factores: [10, 15, 25, 35] },
  { label: 'Cristalería', factores: [10, 15, 25, 35] },
  { label: 'Deposito', factores: [10, 15, 20, 25] },
  { label: 'Distribuidoras', factores: [20, 40, 70, 100] },
  { label: 'Distribuidora de pintura', factores: [20, 30, 60, 80] },
  { label: 'Distribuidora de gas', factores: [10, 20, 40, 60] },
  { label: 'Farmacia', factores: [20, 40, 70, 100] },
  { label: 'Ferretería', factores: [20, 25, 30, 50] },
  { label: 'Floristería', factores: [10, 15, 20, 25] },
  { label: 'Instrumentos de precisión', factores: [10, 15, 20, 25] },
  { label: 'Joyería', factores: [10, 15, 20, 25] },
  { label: 'Juguetería', factores: [10, 15, 20, 25] },
  { label: 'Kiosco', factores: [10, 15, 20, 25] },
  { label: 'Librería', factores: [15, 20, 25, 30] },
  { label: 'Licorería', factores: [20, 25, 35, 40] },
  { label: 'Óptica', factores: [10, 15, 20, 25] },
  { label: 'Perfumería', factores: [10, 15, 20, 25] },
  { label: 'Quincalla', factores: [10, 15, 20, 25] },
  { label: 'Receptoría de ropa', factores: [10, 15, 20, 25] },
  { label: 'Venta de alimentos dietéticos', factores: [10, 15, 20, 25] },
  { label: 'Venta de artefactos ortopédicos', factores: [10, 15, 20, 25] },
  { label: 'Venta de equipos de computación', factores: [10, 15, 20, 25] },
  { label: 'Venta equipos médicos', factores: [10, 15, 20, 25] },
  { label: 'Venta equipos oficina', factores: [10, 15, 20, 25] },
  { label: 'Venta de espejos', factores: [10, 15, 20, 25] },
  { label: 'Venta de maquinarias', factores: [10, 15, 20, 25] },
  { label: 'Venta de materiales eléctricos', factores: [10, 15, 20, 25] },
  { label: 'Venta de repuestos', factores: [20, 15, 20, 25] },
  { label: 'Venta de ropa', factores: [10, 15, 20, 25] },
  { label: 'Venta de vehículos', factores: [10, 15, 20, 25] },
  { label: 'Vivero', factores: [10, 15, 20, 25] },
  { label: 'Zapatería', factores: [10, 15, 20, 25] },
  { label: 'Salón de video', factores: [10, 15, 20, 25] },
  { label: 'Venta alimentos animales', factores: [10, 15, 20, 25] },
  { label: 'Venta bicicletas', factores: [10, 15, 20, 25] },
  { label: 'Venta de materiales construcción', factores: [10, 15, 20, 25] },
  { label: 'Administradoras', factores: [10, 15, 20, 25] },
  { label: 'Oficinas', factores: [10, 15, 20, 25] },
  { label: 'Agencia festejos', factores: [10, 15, 20, 25] },
  { label: 'Agencia lotería', factores: [10, 15, 20, 25] },
  { label: 'Agencia de viajes', factores: [10, 15, 20, 25] },
  { label: 'Agencia publicitaria', factores: [10, 15, 20, 25] },
  { label: 'Alquiler de vehículo', factores: [10, 15, 20, 25] },
  { label: 'Artes graficas', factores: [10, 15, 20, 25] },
  { label: 'Aviso/valla', factores: [10, 15, 20, 25] },
  { label: 'Barberia', factores: [10, 15, 20, 25] },
  { label: 'Editorial', factores: [10, 15, 20, 25] },
  { label: 'Emisora de radio', factores: [10, 15, 20, 25] },
  { label: 'Emisora de televisión', factores: [10, 15, 20, 25] },
  { label: 'Ensayos musicales', factores: [10, 15, 20, 25] },
  { label: 'Estacionamiento', factores: [10, 15, 20, 25] },
  { label: 'Estudio de grabación', factores: [10, 15, 20, 25] },
  { label: 'Estudio fotográfico', factores: [10, 15, 20, 25] },
  { label: 'Fotocopiadoras', factores: [10, 15, 20, 25] },
  { label: 'Funeraria', factores: [10, 15, 20, 25] },
  { label: 'Gestoría', factores: [10, 15, 20, 25] },
  { label: 'Hilo musical', factores: [10, 15, 20, 25] },
  { label: 'Imprenta', factores: [10, 15, 20, 25] },
  { label: 'Lavado de alfombras', factores: [10, 15, 20, 25] },
  { label: 'Lavandería', factores: [10, 15, 20, 25] },
  { label: 'Tintorería', factores: [10, 15, 20, 25] },
  { label: 'Litografía', factores: [10, 15, 20, 25] },
  { label: 'Peluquería', factores: [10, 15, 20, 25] },
  { label: 'Sastrería', factores: [10, 15, 20, 25] },
  { label: 'Servicio de transporte', factores: [10, 15, 20, 25] },
  { label: 'Servicios técnicos', factores: [10, 15, 20, 25] },
  { label: 'Taller de electrónicos', factores: [10, 15, 20, 25] },
  { label: 'Taller de plomería', factores: [10, 15, 20, 25] },
  { label: 'Taller de refrigeración', factores: [10, 15, 20, 25] },
  { label: 'Taller de televisión', factores: [10, 15, 20, 25] },
  { label: 'Tarjetería', factores: [10, 15, 20, 25] },
  { label: 'Cine, Sala de espectáculos, de exposición, de reuniones', factores: [10, 15, 20, 25] },
  { label: 'Salón de billar', factores: [10, 15, 20, 25] },
  { label: 'Construcciones', factores: [10, 15, 20, 25] },
  { label: 'Inmueble desocupado (vacío)', factores: [10, 15, 20, 25] },
  { label: 'Remodelaciones', factores: [10, 15, 20, 25] },
  { label: 'Terreno sin uso', factores: [10, 15, 20, 25] },
  { label: 'Empresas de servicio publico', factores: [10, 15, 20, 25] },
  { label: 'Servicio de electricidad', factores: [10, 15, 20, 25] },
  { label: 'Otras actividades económicas', factores: [15, 30, 60, 80] },
];

const OVERRIDES_2027: Record<string, [number, number, number, number]> = {
  'Restaurant': [32.5, 52.5, 90, 180],
  'Bar-restaurant': [32.5, 52.5, 90, 180],
  'Bar': [32.5, 52.5, 90, 180],
  'Pollera': [32.5, 50.5, 90, 180],
  'Panadería': [22.5, 45, 75, 150],
  'Pastelería': [22.5, 45, 75, 150],
  'Fuente de soda, luncheria, pizzería, venta comida rápida': [18, 37.5, 67.5, 135],
  'Arepera': [25, 45, 100, 100],
  'Licorería': [22.5, 35, 43.75, 60],
  'Discoteca': [26.25, 52.5, 87.5, 120],
  'Cafetería': [12, 18, 30, 45],
  'Heladería': [12, 18, 30, 45],
  'Automercado (Hipermercado)': [50, 300, 600, 1050],
  'Supermercados y Bodegones': [35, 70, 120, 220],
  'Distribuidoras': [27, 54, 87.75, 150],
  'Distribuidora de pintura': [22.25, 40.5, 67.5, 108],
  'Abastos': [25, 30, 52.5, 90],
  'Bodegas': [25, 30, 52.5, 90],
  'Carnicería': [25, 35, 52.5, 90],
  'Pescadería': [25, 35, 52.5, 90],
  'Charcutería': [25, 35, 52.5, 90],
  'Hotel 5 estrellas': [80, 120, 160, 352],
  'Hotel 4 estrellas': [60, 100, 192, 288],
  'Hotel 3 estrellas': [40, 80, 160, 256],
  'Hotel 2 estrellas': [30, 96, 144, 192],
  'Hotel 1 estrella': [37.5, 67.5, 105, 150],
  'Posadas': [22.5, 45, 80, 110],
  'Clínica': [50, 75, 135, 225],
  'Farmacia': [30, 60, 105, 150],
  'Droguería': [75, 150, 260, 500],
  'Agencia bancaria': [35, 70, 113.75, 157.5],
  'Colegios Privados': [22, 35, 55, 165],
  'Ferretería': [20, 36, 50, 80],
  'Venta de materiales construcción': [20, 36, 50, 80],
  'Autolavado': [15, 26, 34, 60],
  'Taller mecánico': [15, 26, 34, 60],
  'Taller de latonería y pintura': [15, 26, 34, 60],
  'Embarcadero y marina': [57.5, 103.5, 161, 230],
};

export const ACTIVIDADES_COMERCIALES_2027: ActividadComercial[] = [
  ...ACTIVIDADES_COMERCIALES_2026.map((act) => ({
    label: act.label,
    factores: OVERRIDES_2027[act.label] || act.factores,
  })),
  { label: 'Marinas Privadas', factores: [98.75, 177.5, 250, 300] },
  { label: 'Telecomunicaciones / Encomiendas', factores: [8.75, 17.5, 26.25, 43.75] },
];

interface Rule2027 {
  match: (actLower: string, contrib?: string) => boolean;
  actual: [number, number, number, number];
  prop: [number, number, number, number];
  newLabel?: string;
}

const RULES_2027: Rule2027[] = [
  { match: (a) => a === 'restaurant' || a === 'bar-restaurant' || a === 'bar', actual: [30, 50, 80, 120], prop: [32.5, 52.5, 90, 180] },
  { match: (a) => a === 'pollera', actual: [30, 40, 80, 120], prop: [32.5, 50.5, 90, 180] },
  { match: (a) => a === 'panadería' || a === 'pastelería', actual: [20, 30, 50, 100], prop: [22.5, 45, 75, 150] },
  { match: (a) => a.includes('fuente de soda') || a.includes('comida rápida'), actual: [15, 30, 40, 60], prop: [18, 37.5, 67.5, 135] },
  { match: (a) => a === 'arepera', actual: [20, 30, 50, 80], prop: [25, 45, 100, 100] },
  { match: (a) => a === 'licorería', actual: [20, 25, 35, 40], prop: [22.5, 35, 43.75, 60] },
  { match: (a) => a === 'discoteca', actual: [20, 40, 60, 90], prop: [26.25, 52.5, 87.5, 120] },
  { match: (a) => a === 'cafetería' || a === 'heladería', actual: [10, 15, 25, 30], prop: [12, 18, 30, 45] },
  { match: (a) => a.includes('automercado') || a.includes('hipermercado'), actual: [50, 150, 300, 700], prop: [50, 300, 600, 1050] },
  { match: (a) => a.includes('supermercados y bodegones'), actual: [30, 70, 120, 180], prop: [35, 70, 120, 220] },
  { match: (a) => a === 'distribuidoras', actual: [20, 40, 65, 100], prop: [27, 54, 87.75, 150] },
  { match: (a) => a === 'distribuidora de pintura', actual: [20, 30, 60, 80], prop: [22.25, 40.5, 67.5, 108] },
  { match: (a) => a === 'abastos' || a === 'bodegas', actual: [20, 30, 40, 60], prop: [25, 30, 52.5, 90] },
  { match: (a) => a === 'carnicería' || a === 'pescadería' || a === 'charcutería', actual: [25, 35, 50, 70], prop: [25, 35, 52.5, 90] },
  { match: (a) => a === 'hotel 5 estrellas', actual: [80, 120, 160, 220], prop: [80, 120, 160, 352] },
  { match: (a) => a === 'hotel 4 estrellas', actual: [60, 100, 140, 180], prop: [60, 100, 192, 288] },
  { match: (a) => a === 'hotel 3 estrellas', actual: [40, 80, 100, 160], prop: [40, 80, 160, 256] },
  { match: (a) => a === 'hotel 2 estrellas', actual: [30, 60, 120, 160], prop: [30, 96, 144, 192] },
  { match: (a) => a === 'hotel 1 estrella', actual: [20, 40, 70, 100], prop: [37.5, 67.5, 105, 150] },
  { match: (a) => a === 'posadas', actual: [20, 40, 80, 110], prop: [22.5, 45, 80, 110] },
  { match: (a) => a === 'clínica', actual: [50, 60, 100, 150], prop: [50, 75, 135, 225] },
  { match: (a) => a === 'farmacia', actual: [20, 40, 70, 100], prop: [30, 60, 105, 150] },
  { match: (a) => a === 'droguería', actual: [50, 100, 170, 260], prop: [75, 150, 260, 500] },
  { match: (a) => a === 'agencia bancaria', actual: [30, 55, 60, 90], prop: [35, 70, 113.75, 157.5] },
  { match: (a) => a === 'colegios privados', actual: [20, 30, 40, 150], prop: [22, 35, 55, 165] },
  { match: (a) => a === 'ferretería' || a === 'venta de materiales construcción', actual: [20, 25, 30, 50], prop: [20, 36, 50, 80] },
  { match: (a) => a === 'autolavado' || a === 'taller mecánico' || a === 'taller de latonería y pintura', actual: [15, 26, 29, 50], prop: [15, 26, 34, 60] },
  {
    match: (a, contrib) => (a === 'embarcadero y marina' || a === 'marinas privadas') && String(contrib || '').toLowerCase().includes('marina'),
    actual: [50, 90, 140, 200],
    prop: [98.75, 177.5, 250, 300],
    newLabel: 'Marinas Privadas',
  },
  {
    match: (a) => a === 'embarcadero y marina',
    actual: [50, 90, 140, 200],
    prop: [57.5, 103.5, 161, 230],
  },
  {
    match: (a) => a === 'telecomunicaciones / encomiendas',
    actual: [5, 10, 15, 25],
    prop: [8.75, 17.5, 26.25, 43.75],
  },
];

const NON_COMMERCIAL_ACTS = [
  'condominio residencial',
  'tipo i:',
  'tipo ii:',
  'tipo iii:',
  'tipo iv:',
  'residencial',
  'no aplica',
  'sin actividad',
  'inmueble desocupado',
  'terreno sin uso',
  'servicios especiales',
  'fábrica de hielo',
  'fabrica de hielo',
  'suministros industriales',
  'embotelladora',
  'concretera',
];

function isComercioActivo(r: any): boolean {
  const clasif = String(r.clasificacion || '').trim().toLowerCase();
  const tipo = String(r.tipo || '').trim().toLowerCase();
  const act = String(r.actividad_principal || '').trim().toLowerCase();
  if (clasif === 'residencial' || clasif === 'condominio' || clasif === 'industrial') return false;
  if (tipo === 'apartamento' || tipo === 'casa' || tipo === 'vivienda' || tipo === 'residencial' || tipo.includes('pentnhouse') || tipo.includes('tipo iii')) return false;
  if (!act || NON_COMMERCIAL_ACTS.some((p) => act.startsWith(p))) return false;
  return true;
}

function resolveNivelIdx(clasificacion: any, mmvActual: number, rule: Rule2027): number {
  const c = String(clasificacion || '').trim().toUpperCase();
  if (c === 'TIPO A' || c === 'A') return 0;
  if (c === 'TIPO B' || c === 'B') return 1;
  if (c === 'TIPO C' || c === 'C') return 2;
  if (c === 'TIPO D' || c === 'D') return 3;
  const idx = rule.actual.findIndex((x) => Math.abs(x - mmvActual) < 0.5);
  return idx; // -1 si no coincide exacto en Comercial/Institucional
}

export async function aplicarAjusteTarifarioEnero2027(supabase: SupabaseClient, force = false) {
  if (!force && Date.now() < CUTOVER_ENERO_2027_UTC_MS) {
    return { skipped: true, reason: 'Aún no son las 12:00 AM VET del 01/01/2027' };
  }

  const { data: flagRow } = await supabase
    .from('sistema_config')
    .select('valor')
    .eq('id', 'ajuste_tarifario_enero_2027')
    .maybeSingle();

  if (flagRow?.valor?.aplicado === true) {
    return { skipped: true, alreadyApplied: true };
  }

  // 1. Actualizar catálogo tarifas_ordenanza en sistema_config
  const { data: ordCfg } = await supabase
    .from('sistema_config')
    .select('valor')
    .eq('id', 'tarifas_ordenanza')
    .maybeSingle();

  if (ordCfg?.valor && typeof ordCfg.valor === 'object') {
    await supabase
      .from('sistema_config')
      .upsert(
        {
          id: 'tarifas_ordenanza',
          valor: {
            ...ordCfg.valor,
            actividadesComerciales: ACTIVIDADES_COMERCIALES_2027,
          },
        },
        { onConflict: 'id' }
      );
  }

  // 2. Obtener todos los inmuebles activos (paginado)
  let allInms: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('inmuebles')
      .select('id, identidad, contribuyente, clasificacion, tipo, actividad_principal, mmv_mes, estado')
      .eq('estado', 'Activo')
      .range(from, from + 999);
    if (error) throw error;
    if (!data || data.length === 0) break;
    allInms = allInms.concat(data);
    if (data.length < 1000) break;
    from += 1000;
  }

  const updates: { id: number; mmv_mes: number; actividad_principal?: string }[] = [];

  for (const r of allInms) {
    if (!isComercioActivo(r)) continue;
    const mmvActual = parseFloat(r.mmv_mes || 0) || 0;

    // Caso especial Mensajeros J.l,c.a (id 225) -> Telecomunicaciones / Encomiendas Nivel III
    if (r.id === 225) {
      if (mmvActual !== 26.25 || r.actividad_principal !== 'Telecomunicaciones / Encomiendas') {
        updates.push({ id: r.id, mmv_mes: 26.25, actividad_principal: 'Telecomunicaciones / Encomiendas' });
      }
      continue;
    }

    // Caso especial Nautica Montañez C.A. (id 106, nombrado en pág. 12 Autolavados y Talleres Nivel IV)
    if (r.id === 106) {
      if (mmvActual !== 60) {
        updates.push({ id: r.id, mmv_mes: 60 });
      }
      continue;
    }

    if (mmvActual <= 0) continue;

    const actClean = String(r.actividad_principal || '')
      .trim()
      .replace(/\s*\(TIPO\s+[A-D]\)\s*\([^)]*\);?$/i, '')
      .trim();
    const actLower = actClean.toLowerCase();
    const rule = RULES_2027.find((rl) => rl.match(actLower, r.contribuyente));
    if (!rule) continue;

    const nIdx = resolveNivelIdx(r.clasificacion, mmvActual, rule);
    let nuevoMmv = mmvActual;
    if (nIdx >= 0) {
      nuevoMmv = rule.prop[nIdx];
    } else {
      const sumAct = rule.actual.reduce((a, b) => a + b, 0);
      const sumProp = rule.prop.reduce((a, b) => a + b, 0);
      if (sumAct > 0) {
        nuevoMmv = parseFloat((mmvActual * (sumProp / sumAct)).toFixed(2));
      }
    }

    const upd: { id: number; mmv_mes: number; actividad_principal?: string } = {
      id: r.id,
      mmv_mes: nuevoMmv,
    };
    if (rule.newLabel && r.actividad_principal !== rule.newLabel) {
      upd.actividad_principal = rule.newLabel;
    }

    if (Math.abs(nuevoMmv - mmvActual) > 0.001 || upd.actividad_principal) {
      updates.push(upd);
    }
  }

  for (const u of updates) {
    const payload: Record<string, any> = { mmv_mes: u.mmv_mes };
    if (u.actividad_principal) payload.actividad_principal = u.actividad_principal;
    const { error } = await supabase.from('inmuebles').update(payload).eq('id', u.id);
    if (error) throw error;
  }

  const fechaIso = new Date().toISOString();
  await supabase.from('sistema_config').upsert(
    {
      id: 'ajuste_tarifario_enero_2027',
      valor: {
        aplicado: true,
        fecha: fechaIso,
        actualizados: updates.length,
      },
    },
    { onConflict: 'id' }
  );

  try {
    await supabase.from('audit_logs').insert({
      usuario: 'Sistema (Corte Enero 2027)',
      user_id: 'Sistema',
      accion: 'AJUSTE_TARIFARIO_COMERCIAL_ENERO_2027',
      action: 'AJUSTE_TARIFARIO_COMERCIAL_ENERO_2027',
      ip_address: '127.0.0.1',
      detalles: `Ajuste tarifario comercial Enero 2027 aplicado automáticamente. Inmuebles actualizados: ${updates.length}.`,
      details: `Ajuste tarifario comercial Enero 2027 aplicado automáticamente. Inmuebles actualizados: ${updates.length}.`,
    });
  } catch {}

  return { skipped: false, aplicado: true, actualizados: updates.length, fecha: fechaIso };
}

export async function ejecutarCorteCompletoEnero2027(supabase: SupabaseClient) {
  if (Date.now() < CUTOVER_ENERO_2027_UTC_MS) {
    return { skipped: true, reason: 'Aún no son las 12:00 AM VET del 01/01/2027' };
  }

  const { data: doneRow } = await supabase
    .from('sistema_config')
    .select('valor')
    .eq('id', 'corte_completo_enero_2027')
    .maybeSingle();

  if (doneRow?.valor?.completado === true) {
    return { skipped: true, alreadyCompleted: true };
  }

  const resAjuste = await aplicarAjusteTarifarioEnero2027(supabase);

  const periodoKey = '01-2027';
  const prevPeriodoKey = '12-2026';
  const emisionDate = '2027-01-01';
  const vencimientoDate = '2027-01-30';

  let tcmmv = 0;
  try {
    const res = await fetch('https://ve.dolarapi.com/v1/euros/oficial', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      tcmmv = Number(d?.promedio || 0);
    }
  } catch {}
  if (!tcmmv || tcmmv <= 0) {
    const { data: bcvRow } = await supabase
      .from('sistema_config')
      .select('valor')
      .eq('id', 'tasa_bcv_semanal')
      .maybeSingle();
    tcmmv = parseFloat(String(bcvRow?.valor || '1014.43')) || 1014.43;
  }

  const { data: inmuebles, error: inmErr } = await supabase
    .from('inmuebles')
    .select('id, identidad, contribuyente, cod_cont, inmueble, mmv_mes, cant_inmuebles, deuda_mmv')
    .eq('estado', 'Activo')
    .gt('mmv_mes', 0);
  if (inmErr) throw inmErr;

  const { data: existentesNuevo } = await supabase
    .from('facturas')
    .select('referencia, identidad')
    .like('referencia', `%-${periodoKey}`);
  const { data: existentesViejo } = await supabase
    .from('facturas')
    .select('referencia, identidad')
    .like('referencia', `CM-C-%-${periodoKey}`)
    .not('estado', 'eq', 'Pagado');
  const identidadesConFacturaVieja = new Set((existentesViejo || []).map((e: any) => e.identidad));

  const inmueblesXidentidad: Record<string, number> = {};
  (inmuebles || []).forEach((inm: any) => {
    if ((inm.inmueble || inm.cod_cont) && parseFloat(inm.mmv_mes) > 0) {
      inmueblesXidentidad[inm.identidad] = (inmueblesXidentidad[inm.identidad] || 0) + 1;
    }
  });

  const { data: prevFacturas } = await supabase
    .from('facturas')
    .select('identidad, referencia')
    .like('referencia', `%-${prevPeriodoKey}`);
  const prevRefsById: Record<string, string[]> = {};
  (prevFacturas || []).forEach((pf: any) => {
    if (!pf.identidad || !pf.referencia) return;
    prevRefsById[pf.identidad] = prevRefsById[pf.identidad] || [];
    prevRefsById[pf.identidad].push(pf.referencia);
  });

  const consolidadosRefMap: Record<string, string> = {};
  Object.entries(inmueblesXidentidad).forEach(([id, count]) => {
    if (count > 1 && prevRefsById[id] && prevRefsById[id].length === 1) {
      consolidadosRefMap[id] = prevRefsById[id][0].replace(`-${prevPeriodoKey}`, `-${periodoKey}`);
    }
  });

  const refsExistentes = new Set((existentesNuevo || []).map((e: any) => e.referencia));
  const consolidadosAcum: Record<string, { referencia: string; identidad: string; contribuyente: string; monto: number }> = {};
  const facturasNuevas: any[] = [];
  const inmueblesAActualizar: { id: number; nuevaDeudaMmv: number }[] = [];

  for (const inm of inmuebles || []) {
    if (!inm.inmueble && !inm.cod_cont) continue;
    const cant = parseFloat(inm.cant_inmuebles) || 1;
    const mmv = parseFloat(inm.mmv_mes) || 0;
    if (mmv <= 0) continue;
    const deudaAgregadaBs = parseFloat((cant * mmv * tcmmv).toFixed(2));
    const nuevaDeudaMmv = (parseFloat(inm.deuda_mmv) || 0) + cant * mmv;

    if (consolidadosRefMap[inm.identidad]) {
      const refCons = consolidadosRefMap[inm.identidad];
      if (refsExistentes.has(refCons)) continue;
      if (!consolidadosAcum[inm.identidad]) {
        consolidadosAcum[inm.identidad] = {
          referencia: refCons,
          identidad: inm.identidad,
          contribuyente: inm.contribuyente,
          monto: 0,
        };
      }
      consolidadosAcum[inm.identidad].monto = parseFloat(
        (consolidadosAcum[inm.identidad].monto + deudaAgregadaBs).toFixed(2)
      );
      inmueblesAActualizar.push({ id: inm.id, nuevaDeudaMmv });
      continue;
    }

    const inmLabel = (inm.inmueble || '').trim();
    const esGenerico = !inmLabel || /^(principal|inmueble\s*\d*|local\s*\d*)$/i.test(inmLabel);
    let refFactura = `CM-${inmLabel}-${periodoKey}`;
    if (esGenerico) {
      const baseCod = (inm.cod_cont || inm.identidad || String(inm.id)).replace(/\s+/g, '');
      const esMulti = (inmueblesXidentidad[inm.identidad] || 0) > 1;
      refFactura =
        esMulti && inmLabel
          ? `CM-${baseCod}-${inmLabel.replace(/\s+/g, '')}-${periodoKey}`
          : `CM-${baseCod}-${periodoKey}`;
    }

    if (refsExistentes.has(refFactura)) continue;
    if ((inmueblesXidentidad[inm.identidad] || 0) === 1 && identidadesConFacturaVieja.has(inm.identidad)) continue;

    facturasNuevas.push({
      referencia: refFactura,
      identidad: inm.identidad,
      contribuyente: inm.contribuyente,
      monto: deudaAgregadaBs,
      estado: 'Pendiente',
      emision: emisionDate,
      vencimiento: vencimientoDate,
    });
    refsExistentes.add(refFactura);
    inmueblesAActualizar.push({ id: inm.id, nuevaDeudaMmv });
  }

  Object.values(consolidadosAcum).forEach((c) => {
    if (c.monto > 0 && !refsExistentes.has(c.referencia)) {
      facturasNuevas.push({
        referencia: c.referencia,
        identidad: c.identidad,
        contribuyente: c.contribuyente,
        monto: c.monto,
        estado: 'Pendiente',
        emision: emisionDate,
        vencimiento: vencimientoDate,
      });
      refsExistentes.add(c.referencia);
    }
  });

  if (facturasNuevas.length > 0) {
    const { error: upErr } = await supabase
      .from('facturas')
      .upsert(facturasNuevas, { onConflict: 'referencia', ignoreDuplicates: true });
    if (upErr) throw upErr;
    await Promise.all(
      inmueblesAActualizar.map((u) =>
        supabase.from('inmuebles').update({ deuda_mmv: u.nuevaDeudaMmv }).eq('id', u.id)
      )
    );
  }

  const { count: total012027 } = await supabase
    .from('facturas')
    .select('id', { count: 'exact', head: true })
    .like('referencia', `%-${periodoKey}`);

  if ((total012027 || 0) > 0) {
    await supabase.from('sistema_config').upsert(
      {
        id: 'corte_completo_enero_2027',
        valor: {
          completado: true,
          fecha: new Date().toISOString(),
          emitidasAhora: facturasNuevas.length,
          total012027,
        },
      },
      { onConflict: 'id' }
    );
  }

  return { skipped: false, resAjuste, emitidasAhora: facturasNuevas.length, total012027 };
}
