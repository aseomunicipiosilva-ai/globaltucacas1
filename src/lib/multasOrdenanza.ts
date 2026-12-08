import jsPDF from 'jspdf';
import { logos } from '@/lib/logosBase64';

export type CategoriaMultaUsuario = 'Residencial' | 'Comercial' | 'Multifamiliar / Industrial';

export interface InfraccionOrdenanza {
  codigo: string;
  articulo: string;
  titulo: string;
  descripcion: string;
  grupo: 'Mora' | 'Registro RAS' | 'Recipientes' | 'Ambiental';
  mmvPorCategoria?: Record<CategoriaMultaUsuario, number>;
  mmvFijo?: number;
  mmvReincidencia?: number;
  permiteRetencionVehiculo?: boolean;
  cobraLimpieza?: boolean;
}

export interface MultaParametrosConfig {
  modoActivo: boolean; // false = Modo Informativo / Piloto, true = Cobro Activo en Caja
  tasaActivaBcvAnual: number; // % anual promedio 6 bancos BCV para intereses moratorios (Art. 84-86)
  diasGraciaMora: number; // Art. 84-86: 30 días
  fechaVigenciaMora: string; // YYYY-MM-DD desde la cual aplica multa automática por mora
  excluirConConvenio: boolean; // Excluir contribuyentes con decreto/convenio activo
  topeMesesMulta: number; // Tope referencial de meses acumulables (COT)
}

export const DEFAULT_MULTA_PARAMS: MultaParametrosConfig = {
  modoActivo: true,
  tasaActivaBcvAnual: 59.5,
  diasGraciaMora: 30,
  fechaVigenciaMora: '2026-12-01',
  excluirConConvenio: true,
  topeMesesMulta: 12,
};

export const MULTA_PARAMS_CONFIG_ID = 'aseo_multas_parametros';

export const CATALOGO_INFRACCIONES: InfraccionOrdenanza[] = [
  {
    codigo: 'ART14_MORA',
    articulo: 'Art. 14 / 84–86',
    titulo: 'Falta de Pago / Morosidad Mensual',
    descripcion: 'Incumplimiento de la obligación de pago mensual del servicio de aseo urbano (por cada mes impago vencido >30 días).',
    grupo: 'Mora',
    mmvPorCategoria: {
      Residencial: 1,
      Comercial: 20,
      'Multifamiliar / Industrial': 50,
    },
  },
  {
    codigo: 'ART33_RAS',
    articulo: 'Art. 32 y 33',
    titulo: 'Falta de Inscripción en el Registro del Aseo (RAS)',
    descripcion: 'Omisión de inscripción o falta de suministro de datos fidedignos en el Registro del Aseo de Silva (RAS).',
    grupo: 'Registro RAS',
    mmvPorCategoria: {
      Residencial: 3,
      Comercial: 5,
      'Multifamiliar / Industrial': 30,
    },
  },
  {
    codigo: 'ART11_RECIPIENTES',
    articulo: 'Art. 11 (Parág. 3°)',
    titulo: 'Recipientes o Bolsas Inadecuadas',
    descripcion: 'Uso de cajas, envases no técnicos o bolsas no aptas que generen dispersión de residuos o riesgo sanitario.',
    grupo: 'Recipientes',
    mmvPorCategoria: {
      Residencial: 5,
      Comercial: 30,
      'Multifamiliar / Industrial': 60,
    },
  },
  {
    codigo: 'ART80_VOLUMINOSOS',
    articulo: 'Art. 80',
    titulo: 'Objetos Voluminosos / Escombros en Vía Pública',
    descripcion: 'Depositar en vías o sitios públicos enseres, escombros, cauchos, chatarras, animales muertos o desechos vegetales voluminosos.',
    grupo: 'Ambiental',
    mmvFijo: 50,
    mmvReincidencia: 80,
  },
  {
    codigo: 'ART81_HORARIO',
    articulo: 'Art. 81',
    titulo: 'Basura Fuera de Contenedores u Horario',
    descripcion: 'Sacar basura fuera de los contenedores establecidos o colocar bolsas en espacios públicos fuera de la frecuencia y horario del IMA.',
    grupo: 'Ambiental',
    mmvFijo: 30,
    mmvReincidencia: 60,
  },
  {
    codigo: 'ART82_1_ESCOMBROS',
    articulo: 'Art. 82 (Num. 1)',
    titulo: 'Arrojar Residuos/Escombros en Vías, Plazas o Drenajes',
    descripcion: 'Arrojar o acumular residuos, restos de construcción o demolición en calles, aceras, plazas, drenajes o canales.',
    grupo: 'Ambiental',
    mmvFijo: 60,
    permiteRetencionVehiculo: true,
  },
  {
    codigo: 'ART82_2_QUEMA',
    articulo: 'Art. 82 (Num. 2)',
    titulo: 'Quema de Desechos sin Autorización',
    descripcion: 'Quemar desechos u otras materias dentro de la jurisdicción del Municipio José Laurencio Silva sin autorización.',
    grupo: 'Ambiental',
    mmvFijo: 100,
    permiteRetencionVehiculo: true,
  },
  {
    codigo: 'ART82_3_VEHICULOS',
    articulo: 'Art. 82 (Num. 3)',
    titulo: 'Abandono de Vehículos en Vías Públicas',
    descripcion: 'Abandonar vehículos de cualquier tipo en avenidas, calles o lugares públicos (incluye remoción).',
    grupo: 'Ambiental',
    mmvFijo: 40,
    permiteRetencionVehiculo: true,
  },
  {
    codigo: 'ART82_4_ANIMALES',
    articulo: 'Art. 82 (Num. 4)',
    titulo: 'Abandono de Animales Muertos en Vía Pública',
    descripcion: 'Abandonar animales muertos, heridos o moribundos en avenidas, calles, parques o lugares públicos.',
    grupo: 'Ambiental',
    mmvFijo: 50,
  },
  {
    codigo: 'ART82_5_LANZAR',
    articulo: 'Art. 82 (Num. 5)',
    titulo: 'Lanzar Desechos o Volantes desde Vehículos/Balcones',
    descripcion: 'Lanzar desde vehículos, balcones, ventanas o azoteas material de construcción, volantes publicitarios o desechos.',
    grupo: 'Ambiental',
    mmvFijo: 20,
  },
  {
    codigo: 'ART82_6_AGUAS',
    articulo: 'Art. 82 (Num. 6)',
    titulo: 'Arrojar Aguas Servidas o Desechos Peligrosos en Vías',
    descripcion: 'Arrojar a aceras, calzadas o lugares públicos aguas servidas, sustancias peligrosas o desperdicios líquidos.',
    grupo: 'Ambiental',
    mmvFijo: 40,
    permiteRetencionVehiculo: true,
  },
  {
    codigo: 'ART82_7_CUERPOS_AGUA',
    articulo: 'Art. 82 (Num. 7)',
    titulo: 'Verter Desechos/Aguas Residuales en Cuerpos de Agua',
    descripcion: 'Verter o arrojar agentes biológicos, aguas residuales u objetos en cuerpos de agua, riberas o cuencas hidrográficas.',
    grupo: 'Ambiental',
    mmvFijo: 80,
    permiteRetencionVehiculo: true,
  },
  {
    codigo: 'ART82_8_PELIGROSOS',
    articulo: 'Art. 82 (Num. 8)',
    titulo: 'Desechos Peligrosos en Recipientes Comunes',
    descripcion: 'Colocar en recipientes comunes desechos peligrosos para su manipulación o la salubridad pública.',
    grupo: 'Ambiental',
    mmvFijo: 30,
  },
  {
    codigo: 'ART83_TERRENO',
    articulo: 'Art. 83',
    titulo: 'Terreno Abandonado / Sin Cerca / Botadero Clandestino',
    descripcion: 'Mantener terrenos sin cerca, con maleza alta o usados como botaderos clandestinos (más costos de limpieza).',
    grupo: 'Ambiental',
    mmvFijo: 200,
    cobraLimpieza: true,
  },
];

export function inferirCategoriaUsuario(inm?: {
  clasificacion?: string;
  actividad_principal?: string;
  cant_inmuebles?: number | null;
  contribuyente?: string;
}): CategoriaMultaUsuario {
  if (!inm) return 'Comercial';
  const txt = `${inm.clasificacion || ''} ${inm.actividad_principal || ''} ${inm.contribuyente || ''}`.toLowerCase();
  if (
    (Number(inm.cant_inmuebles) || 1) > 1 ||
    /condominio|multifamiliar|centro\s*comercial|industrial|industria|f[aá]brica/i.test(txt)
  ) {
    return 'Multifamiliar / Industrial';
  }
  if (/residencial|vivienda|casa|apartamento|tipo\s*i+[:\s]/i.test(txt)) {
    return 'Residencial';
  }
  return 'Comercial';
}

export function calcularMmvInfraccion(
  inf: InfraccionOrdenanza,
  categoria: CategoriaMultaUsuario,
  reincidencia = false,
  mesesMora = 1
): number {
  if (inf.mmvPorCategoria) {
    const base = inf.mmvPorCategoria[categoria] ?? inf.mmvPorCategoria.Comercial;
    return inf.codigo === 'ART14_MORA' ? base * Math.max(1, mesesMora) : base;
  }
  if (reincidencia && inf.mmvReincidencia) return inf.mmvReincidencia;
  return inf.mmvFijo || 0;
}

export function calcularInteresMoratorioBs(
  capitalBs: number,
  diasVencidos: number,
  tasaAnualPct: number
): number {
  if (capitalBs <= 0 || diasVencidos <= 0 || tasaAnualPct <= 0) return 0;
  // Interés simple diario según tasa activa anual publicada por BCV
  return Number(((capitalBs * (tasaAnualPct / 100) * diasVencidos) / 365).toFixed(2));
}

export interface MultaMetadata {
  codigo_infraccion: string;
  articulo: string;
  titulo_infraccion: string;
  grupo: string;
  categoria: CategoriaMultaUsuario;
  monto_mmv: number;
  meses_mora?: number;
  intereses_bs?: number;
  tasa_bcv: number;
  reincidencia: boolean;
  cod_cont?: string;
  inmueble_id?: number | string;
  direccion?: string;
  fiscal?: string;
  cuotas_fraccion?: number; // hasta 3 cuotas según Ordenanza
  observaciones?: string;
  notificaciones?: { num: number; fecha: string; medio: string; usuario: string }[];
  motivo_anulacion?: string;
  anulado_por?: string;
}

export function parseMultaNotas(raw: any): MultaMetadata {
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw || {};
    return obj as MultaMetadata;
  } catch {
    return {
      codigo_infraccion: 'ART14_MORA',
      articulo: 'Art. 14',
      titulo_infraccion: 'Sanción Administrativa',
      grupo: 'Mora',
      categoria: 'Comercial',
      monto_mmv: 0,
      tasa_bcv: 0,
      reincidencia: false,
    };
  }
}

export function generarBoletaMultaPDF(multa: {
  referencia: string;
  fecha: string;
  identidad: string;
  contribuyente: string;
  monto: number;
  estado: string;
  meta: MultaMetadata;
  tasaActual: number;
  mesesDeudaTotal?: number;
  mesesPendientesLista?: string[];
  deudaCapitalBs?: number;
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const mx = 16;
  const cw = pw - mx * 2;

  // Cabecera institucional
  doc.setFillColor(127, 29, 29); // Rojo institucional
  doc.rect(0, 0, pw, 30, 'F');
  try {
    doc.addImage(logos.isma, 'PNG', mx, 4.5, 34, 21);
  } catch {}

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text('BOLETA OFICIAL DE DEUDA', pw - mx, 12.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Acta N° ${multa.referencia}   |   Fecha: ${multa.fecha}`, pw - mx, 19.5, { align: 'right' });
  doc.setFontSize(7.8);
  doc.text('Instituto Municipal del Ambiente (ISMA) — Alcaldía del Municipio José Laurencio Silva', pw - mx, 25.5, { align: 'right' });

  let y = 38;

  // Datos del Contribuyente
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(mx, y, cw, 30, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(127, 29, 29);
  doc.text('DATOS DEL CONTRIBUYENTE', mx + 4, y + 6.5);

  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(`Contribuyente: ${multa.contribuyente}`, mx + 4, y + 13);
  doc.setFont('helvetica', 'normal');
  doc.text(`RIF / C.I.: ${multa.identidad}   |   Cuenta Contrato: ${multa.meta.cod_cont || 'N/A'}   |   Categoría: ${multa.meta.categoria}`, mx + 4, y + 19);
  const dirLines = doc.splitTextToSize(`Dirección: ${multa.meta.direccion || 'Municipio José Laurencio Silva, Estado Falcón'}`, cw - 8).slice(0, 2);
  doc.text(dirLines, mx + 4, y + 24.5);

  y += 38;

  // Liquidación completa: Meses Completos de Aseo + Multa + Intereses
  const fmt = (n: number) =>
    `Bs. ${n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const multaBaseBs = multa.meta.monto_mmv > 0 && multa.tasaActual > 0
    ? multa.meta.monto_mmv * multa.tasaActual
    : Math.max(0, multa.monto - (multa.meta.intereses_bs || 0));
  const interesesBs = multa.meta.intereses_bs || 0;
  const totalMultaYIntBs = multaBaseBs + interesesBs;
  const deudaCapBs = Math.max(0, multa.deudaCapitalBs || 0);
  const totalGeneralBs = deudaCapBs + totalMultaYIntBs;
  const mesesLista = multa.mesesPendientesLista || [];
  const mesesDeuda = multa.mesesDeudaTotal ?? (mesesLista.length || multa.meta.meses_mora || 0);
  const mesesMulta = multa.meta.meses_mora || (multa.meta.codigo_infraccion === 'ART14_MORA' ? 1 : 0);

  const mesesTexto =
    mesesLista.length > 0
      ? mesesLista.join(', ')
      : `${mesesDeuda} mes(es) pendientes`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('DETALLE DE DEUDA, MESES COMPLETOS Y MULTA', mx, y);
  y += 2;
  doc.setDrawColor(127, 29, 29);
  doc.setLineWidth(0.4);
  doc.line(mx, y, mx + cw, y);
  y += 7;

  const rows: { k: string; v: string; highlight?: boolean; multiline?: boolean }[] = [
    { k: 'Cantidad de Meses que Debe:', v: `${mesesDeuda} mes(es) completos pendientes de Aseo Urbano` },
    { k: 'Meses Completos a Pagar:', v: mesesTexto, multiline: true },
    { k: 'Deuda por Meses Completos:', v: fmt(deudaCapBs) },
    { k: 'Meses Aplicados por Multa:', v: mesesMulta > 0 ? `${mesesMulta} mes(es) vencidos (>30 días)` : 'Sanción fija / operativa' },
    { k: 'Fundamento Legal / Artículo:', v: `${multa.meta.articulo} — ${multa.meta.titulo_infraccion}${multa.meta.reincidencia ? ' (REINCIDENCIA)' : ''}` },
    { k: 'Multa Aplicada:', v: `${multa.meta.monto_mmv.toFixed(2)} TCMV-BCV  (${fmt(multaBaseBs)})` },
    { k: 'Tasa TCMV-BCV Vigente:', v: fmt(multa.tasaActual) },
    ...(interesesBs > 0
      ? [
          { k: 'Intereses Moratorios (Art. 84–86):', v: fmt(interesesBs) },
          { k: 'Subtotal Multa + Intereses:', v: fmt(totalMultaYIntBs) },
        ]
      : []),
    {
      k: 'DEUDA TOTAL A PAGAR:',
      v: `${fmt(totalGeneralBs)}  (${interesesBs > 0 ? 'Meses + Multa + Intereses' : 'Meses + Multa'})`,
      highlight: true,
    },
    ...(multa.meta.cuotas_fraccion && multa.meta.cuotas_fraccion > 1
      ? [{ k: 'Fraccionamiento Autorizado:', v: `${multa.meta.cuotas_fraccion} cuotas (máx. 3 cuotas según Ordenanza)` }]
      : []),
    { k: 'Fiscal / Emisor:', v: multa.meta.fiscal || 'Fiscalización ISMA / Global Green' },
    { k: 'Estado Actual:', v: multa.estado.toUpperCase() },
  ];

  rows.forEach(({ k, v, highlight, multiline }, idx) => {
    doc.setFontSize(highlight ? 9.2 : 8.5);
    const valLines = doc.splitTextToSize(v, cw - 72).slice(0, multiline ? 4 : 1);
    const rowH = highlight ? 9.5 : Math.max(7.2, valLines.length * 4.2 + 3.2);

    if (highlight) {
      doc.setFillColor(254, 226, 226);
      doc.rect(mx, y - 4.3, cw, rowH, 'F');
    } else if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(mx, y - 4, cw, rowH, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(highlight ? 127 : 71, highlight ? 29 : 85, highlight ? 29 : 105);
    doc.text(k, mx + 3, y + 0.8);
    doc.setFont('helvetica', highlight || k.includes('Deuda por Meses') || k.includes('Multa Aplicada') ? 'bold' : 'normal');
    doc.setTextColor(highlight ? 153 : 15, highlight ? 27 : 23, highlight ? 27 : 42);
    doc.text(valLines, mx + 68, y + 0.8);
    y += rowH;
  });

  if (multa.meta.observaciones) {
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text('Observaciones del Fiscal:', mx, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    const obsLines = doc.splitTextToSize(multa.meta.observaciones, cw);
    doc.text(obsLines, mx, y);
    y += obsLines.length * 4.5 + 4;
  }

  // Aviso legal del debido proceso
  y += 5;
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(252, 165, 165);
  const aviso =
    'BASE LEGAL: Conforme a los Artículos 14, 84, 86 y 87 de la Ordenanza vigente, el contribuyente dispone de treinta (30) días continuos para cancelar lo adeudado o solicitar fraccionamiento (hasta en 3 cuotas). El incumplimiento persistente faculta al ISMA a aplicar medida cautelar de cierre temporal hasta por tres (3) días y remitir expediente a la Dirección de Hacienda Municipal para evaluación de suspensión/revocación de la Licencia de Actividades Económicas.';
  const avLines = doc.splitTextToSize(aviso, cw - 8);
  const avH = avLines.length * 4.4 + 6;
  doc.roundedRect(mx, y, cw, avH, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(127, 29, 29);
  doc.text(avLines, mx + 4, y + 5.2);

  // Firma
  const sigY = ph - 28;
  doc.setDrawColor(148, 163, 184);
  doc.line(mx + 12, sigY, mx + 76, sigY);
  doc.line(pw - mx - 76, sigY, pw - mx - 12, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Coordinación Global Green / ISMA', mx + 44, sigY + 5, { align: 'center' });
  doc.text('Firma / Recibido Contribuyente', pw - mx - 44, sigY + 5, { align: 'center' });

  doc.save(`Boleta_Oficial_Deuda_${multa.referencia}.pdf`);
}

export function generarOficioDebidoProcesoPDF(params: {
  tipoDoc: 'NOTIFICACION_1' | 'NOTIFICACION_2' | 'NOTIFICACION_3' | 'CITACION' | 'CIERRE_TEMPORAL' | 'REMISION_HACIENDA';
  contribuyente: string;
  identidad: string;
  codCont: string;
  direccion: string;
  categoria: CategoriaMultaUsuario;
  mesesVencidos: number;
  deudaCapitalBs: number;
  multaEstimadaMmv: number;
  interesesBs: number;
  tasaBcv: number;
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const mx = 18;
  const cw = pw - mx * 2;
  const hoy = new Date().toLocaleDateString('es-VE');

  const titulos: Record<typeof params.tipoDoc, { title: string; color: [number, number, number]; sub: string }> = {
    NOTIFICACION_1: { title: 'PRIMERA NOTIFICACIÓN DE MOROSIDAD (ART. 87)', color: [15, 76, 58], sub: 'Aviso Preventivo — Plazo 15 días continuos' },
    NOTIFICACION_2: { title: 'SEGUNDA NOTIFICACIÓN DE MOROSIDAD (ART. 87)', color: [180, 83, 9], sub: 'Aviso con Proyección de Sanción — Plazo 15 días continuos' },
    NOTIFICACION_3: { title: 'TERCERA Y ÚLTIMA NOTIFICACIÓN PREVIA A CITACIÓN', color: [185, 28, 28], sub: 'Último Aviso Administrativo — Art. 87 Parágrafo Único' },
    CITACION: { title: 'BOLETA DE CITACIÓN FISCAL — ISMA MUNICIPIO SILVA', color: [127, 29, 29], sub: 'Comparecencia Obligatoria para Regularización / Convenio' },
    CIERRE_TEMPORAL: { title: 'ACTA DE MEDIDA CAUTELAR DE CIERRE TEMPORAL', color: [127, 29, 29], sub: 'Máximo Tres (3) Días Continuos — Art. 87 Parágrafo Único' },
    REMISION_HACIENDA: { title: 'OFICIO DE REMISIÓN A DIRECCIÓN DE HACIENDA MUNICIPAL', color: [30, 64, 175], sub: 'Solicitud de Evaluación de Suspensión/Revocación de Licencia (Art. 84/86)' },
  };
  const cfg = titulos[params.tipoDoc];

  doc.setFillColor(cfg.color[0], cfg.color[1], cfg.color[2]);
  doc.rect(0, 0, pw, 30, 'F');
  try {
    doc.addImage(logos.isma, 'PNG', mx, 4.5, 34, 21);
  } catch {}

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(cfg.title, pw - mx, 12.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(cfg.sub, pw - mx, 19.5, { align: 'right' });
  doc.text(`Tucacas, Municipio José Laurencio Silva — Fecha: ${hoy}`, pw - mx, 25.5, { align: 'right' });

  let y = 40;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    params.tipoDoc === 'REMISION_HACIENDA'
      ? 'PARA: DIRECCIÓN DE HACIENDA MUNICIPAL — ALCALDÍA DEL MUNICIPIO JOSÉ LAURENCIO SILVA'
      : `CONTRIBUYENTE: ${params.contribuyente}`,
    mx,
    y
  );
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`RIF / C.I.: ${params.identidad}   |   Cuenta Contrato: ${params.codCont || 'N/A'}   |   Categoría: ${params.categoria}`, mx, y);
  y += 5.5;
  const dirL = doc.splitTextToSize(`Dirección: ${params.direccion || 'Tucacas, Municipio Silva, Falcón'}`, cw);
  doc.text(dirL, mx, y);
  y += dirL.length * 4.8 + 6;

  const multaBs = params.multaEstimadaMmv * params.tasaBcv;
  const fmt = (n: number) => `Bs. ${n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  let cuerpo = '';
  if (params.tipoDoc === 'REMISION_HACIENDA') {
    cuerpo =
      `De conformidad con el Parágrafo Segundo de los Artículos 84 y 86 de la Ordenanza del Servicio Público Municipal de Gestión y Manejo Integral de la Recolección y Tratamiento de Residuos y Desechos Sólidos del Municipio José Laurencio Silva, se remite a esa Dirección el expediente del contribuyente ${params.contribuyente} (${params.identidad}), quien presenta ${params.mesesVencidos} mes(es) vencidos impagos por concepto de Aseo Urbano, habiéndose agotado el debido proceso de las tres (3) notificaciones y citación fiscal sin que regularizara su situación.\n\nEn tal sentido, se solicita respetuosamente a la Dirección de Hacienda Municipal evaluar la suspensión y/o revocación de la Licencia de Actividades Económicas correspondiente hasta tanto obtenga la solvencia del servicio de aseo urbano.`;
  } else if (params.tipoDoc === 'CIERRE_TEMPORAL') {
    cuerpo =
      `Visto que el contribuyente ${params.contribuyente} (${params.identidad}) acumula ${params.mesesVencidos} mes(es) vencidos impagos y no compareció ante la citación formal practicada por los fiscales del Instituto Municipal del Ambiente (ISMA) tras haberse agotado las tres (3) notificaciones reglamentarias establecidas en el Parágrafo Único del Artículo 87 de la Ordenanza vigente, se procede a ejecutar la MEDIDA CAUTELAR DE CIERRE TEMPORAL DEL ESTABLECIMIENTO por un lapso máximo de tres (3) días continuos, hasta tanto regularice su situación mediante pago total o suscripción de convenio de pago.`;
  } else if (params.tipoDoc === 'CITACION') {
    cuerpo =
      `Habiéndose cumplido las tres (3) notificaciones escritas/digitales con intervalos de quince (15) días continuos establecidas en el Parágrafo Único del Artículo 87 de la Ordenanza vigente, se CITA FORMALMENTE al representante legal o propietario de ${params.contribuyente} (${params.identidad}) a comparecer ante la sede administrativa del ISMA / Global Green dentro de los cinco (5) días hábiles siguientes a la recepción de la presente, a fin de presentar sus alegatos y defensas, cancelar lo adeudado o suscribir convenio de pago.\n\nSe advierte que la incomparecencia acarreará la medida cautelar de cierre temporal hasta por tres (3) días continuos.`;
  } else {
    cuerpo =
      `Por medio de la presente le notificamos que, según los registros oficiales del Instituto Municipal del Ambiente (ISMA) y Global Green, su cuenta presenta ${params.mesesVencidos} mes(es) vencidos impagos por concepto del Servicio Público Municipal de Aseo Urbano.\n\nDe acuerdo con los Artículos 14, 84, 85, 86 y 87 de la Ordenanza vigente, le exhortamos a regularizar su situación de pago o solicitar un convenio dentro de los próximos quince (15) días continuos, a fin de evitar la imposición de multas mensuales, intereses moratorios y medidas coercitivas administrativas.`;
  }

  const bodyLines = doc.splitTextToSize(cuerpo, cw);
  doc.setFontSize(9.8);
  doc.text(bodyLines, mx, y);
  y += bodyLines.length * 5.2 + 8;

  // Cuadro resumen financiero
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(mx, y, cw, 34, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('RESUMEN DE DEUDA Y PROYECCIÓN SANCIONATORIA', mx + 4, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(`• Meses vencidos (>30 días): ${params.mesesVencidos} mes(es)   |   Capital Aseo Urbano: ${fmt(params.deudaCapitalBs)}`, mx + 4, y + 13.5);
  doc.text(`• Multa Art. 14 (${params.categoria}): ${params.multaEstimadaMmv.toFixed(2)} TCMV-BCV ≈ ${fmt(multaBs)}`, mx + 4, y + 20);
  doc.text(`• Intereses Moratorios estimados (Art. 84–86): ${fmt(params.interesesBs)}   |   Tasa BCV: ${fmt(params.tasaBcv)}`, mx + 4, y + 26.5);

  const sigY = ph - 32;
  doc.setDrawColor(148, 163, 184);
  doc.line(mx + 12, sigY, mx + 76, sigY);
  doc.line(pw - mx - 76, sigY, pw - mx - 12, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Coordinación Global Green / ISMA', mx + 44, sigY + 5, { align: 'center' });
  doc.text(
    params.tipoDoc === 'REMISION_HACIENDA' ? 'Recibido Dirección de Hacienda' : 'Firma / Recibido Contribuyente',
    pw - mx - 44,
    sigY + 5,
    { align: 'center' }
  );

  doc.save(`${params.tipoDoc}_${params.identidad.replace(/[^A-Z0-9]/gi, '')}.pdf`);
}
