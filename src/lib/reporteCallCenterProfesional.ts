import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { logos } from '@/lib/logosBase64';

export interface AnalistaResumenReporte {
  usuario: string;
  nombre: string;
  rol: string;
  metaLlamadasDiarias: number;
  metaCobranzaBs: number;
  totalLlamadas: number;
  contactosEfectivos: number;
  pagosReportadosCall: number;
  morososAsignados: number;
  deudaCarteraBs: number;
  recaudadoBs: number;
  cantidadPagosRecaudados: number;
  usuariosPagaron?: number;
}

export interface LlamadaDetalleReporte {
  fecha: string;
  analista: string;
  contribuyente: string;
  identidad: string;
  telefono: string;
  contactoEfectivo: boolean;
  logroPago: boolean;
  montoCompromiso: number;
  fechaProximoContacto?: string;
  observaciones: string;
}

export interface PagoRecaudadoReporte {
  fecha: string;
  analista: string;
  identidad: string;
  contribuyente: string;
  tipo: string;
  banco: string;
  referencia: string;
  monto: number;
  origen: string;
}

export interface MorosoAsignadoReporte {
  analista: string;
  identidad: string;
  contribuyente: string;
  telefono: string;
  recibosPendientes: number;
  deudaTotal: number;
}

const fmtBs = (n: number) =>
  'Bs. ' + (Number(n) || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Genera un Reporte Profesional en PDF por Analista (o consolidado de todos)
 */
export function generarReporteCallCenterPDF(params: {
  tituloAnalista: string;
  fechaDesde: string;
  fechaHasta: string;
  resumenes: AnalistaResumenReporte[];
  llamadas: LlamadaDetalleReporte[];
  pagosRecaudados: PagoRecaudadoReporte[];
}) {
  const { tituloAnalista, fechaDesde, fechaHasta, resumenes, llamadas, pagosRecaudados } = params;
  const doc = new jsPDF('p', 'pt', 'letter');
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;

  // ── CABECERA INSTITUCIONAL ──
  doc.setFillColor(15, 76, 58); // Verde institucional ISMA
  doc.rect(0, 0, pageWidth, 82, 'F');

  if (logos?.isma) {
    try {
      doc.addImage(logos.isma, 'PNG', 32, 16, 95, 36);
    } catch {}
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('ALCALDÍA DEL MUNICIPIO SILVA — ISMA', pageWidth / 2 + 25, 32, { align: 'center' });
  doc.setFontSize(11);
  doc.text('REPORTE DE GESTIÓN CALL CENTER Y RECAUDACIÓN POR ANALISTA', pageWidth / 2 + 25, 50, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Analista: ${tituloAnalista}   |   Período: ${fechaDesde || 'Inicio'} al ${fechaHasta || 'Hoy'}   |   Emitido: ${new Date().toLocaleString('es-VE')}`,
    pageWidth / 2 + 25,
    68,
    { align: 'center' }
  );

  // ── TARJETAS KPI EJECUTIVAS ──
  const totalLlamadas = resumenes.reduce((s, r) => s + r.totalLlamadas, 0);
  const totalEfectivos = resumenes.reduce((s, r) => s + r.contactosEfectivos, 0);
  const totalRecaudado = resumenes.reduce((s, r) => s + r.recaudadoBs, 0);
  const totalMetaBs = resumenes.reduce((s, r) => s + r.metaCobranzaBs, 0);
  const pctMeta = totalMetaBs > 0 ? Math.min(999, (totalRecaudado / totalMetaBs) * 100) : 0;

  const totalAsignados = resumenes.reduce((s, r) => s + r.morososAsignados, 0);
  const totalCancelaron = resumenes.reduce((s, r) => s + (r.usuariosPagaron || 0), 0);
  const pctPagoCartera = totalAsignados > 0 ? ((totalCancelaron / totalAsignados) * 100).toFixed(1) : '0.0';

  const kpiY = 98;
  const kpiW = (pageWidth - 80 - 24) / 4;
  const kpis = [
    { label: 'LLAMADAS REALIZADAS', value: totalLlamadas.toLocaleString('es-VE'), sub: `${totalEfectivos} efectivos (${totalLlamadas > 0 ? Math.round((totalEfectivos / totalLlamadas) * 100) : 0}%)`, bg: [243, 232, 255], fg: [107, 33, 168] },
    { label: 'TOTAL RECAUDADO', value: fmtBs(totalRecaudado), sub: `${pagosRecaudados.length} pago(s) · ${totalCancelaron} usuario(s)`, bg: [209, 250, 229], fg: [6, 95, 70] },
    { label: 'META DE COBRANZA', value: fmtBs(totalMetaBs), sub: totalMetaBs > 0 ? `Cumplimiento: ${pctMeta.toFixed(1)}%` : 'Sin meta fijada', bg: [224, 242, 254], fg: [3, 105, 161] },
    { label: 'ASIGNADOS / CANCELARON', value: `${totalAsignados} asig. / ${totalCancelaron} pag.`, sub: `Efectividad cartera: ${pctPagoCartera}%`, bg: [254, 226, 226], fg: [153, 27, 27] },
  ];

  kpis.forEach((k, idx) => {
    const x = 40 + idx * (kpiW + 8);
    doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]);
    doc.roundedRect(x, kpiY, kpiW, 56, 6, 6, 'F');
    doc.setTextColor(k.fg[0], k.fg[1], k.fg[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text(k.label, x + 8, kpiY + 14);
    doc.setFontSize(11);
    doc.text(k.value, x + 8, kpiY + 32);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(k.sub, x + 8, kpiY + 46);
  });

  let y = kpiY + 74;

  // ── SECCIÓN 1: RENDIMIENTO POR ANALISTA ──
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('1. RESUMEN DE DESEMPEÑO Y RECAUDACIÓN POR ANALISTA', 40, y);

  autoTable(doc, {
    startY: y + 8,
    head: [['Analista', 'Llamadas', 'Efectivos', 'Asignados', 'Cancelaron', 'Meta Bs.', 'Recaudado Bs.', '% Meta']],
    body: resumenes.map((r) => {
      const pct = r.metaCobranzaBs > 0 ? `${((r.recaudadoBs / r.metaCobranzaBs) * 100).toFixed(1)}%` : '—';
      return [
        `${r.nombre}\n(@${r.usuario})`,
        String(r.totalLlamadas),
        `${r.contactosEfectivos} (${r.totalLlamadas > 0 ? Math.round((r.contactosEfectivos / r.totalLlamadas) * 100) : 0}%)`,
        String(r.morososAsignados),
        String(r.usuariosPagaron || 0),
        fmtBs(r.metaCobranzaBs),
        fmtBs(r.recaudadoBs),
        pct,
      ];
    }),
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 4, textColor: [15, 23, 42] },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center', fontStyle: 'bold', textColor: [6, 95, 70] },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold', textColor: [6, 95, 70] },
      7: { halign: 'center', fontStyle: 'bold' },
    },
    margin: { left: 40, right: 40 },
  });

  y = (doc as any).lastAutoTable.finalY + 20;

  // ── SECCIÓN 2: RECAUDACIÓN LOGRADA ──
  if (y > pageHeight - 130) {
    doc.addPage();
    y = 45;
  }
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`2. DETALLE DE RECAUDACIÓN LOGRADA (${pagosRecaudados.length} pagos — ${fmtBs(totalRecaudado)})`, 40, y);

  if (pagosRecaudados.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No se registran pagos recaudados en el período seleccionado para este analista.', 40, y + 16);
    y += 32;
  } else {
    autoTable(doc, {
      startY: y + 8,
      head: [['Fecha', 'Analista', 'RIF / Cédula', 'Contribuyente', 'Tipo / Banco', 'Ref.', 'Monto Bs.']],
      body: pagosRecaudados.slice(0, 120).map((p) => [
        p.fecha,
        p.analista,
        p.identidad,
        (p.contribuyente || '').slice(0, 28),
        `${p.tipo} (${p.banco})`.slice(0, 22),
        p.referencia || '—',
        fmtBs(p.monto),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [15, 76, 58], textColor: 255, fontSize: 7.5 },
      styles: { fontSize: 7.5, cellPadding: 3 },
      columnStyles: { 6: { halign: 'right', fontStyle: 'bold' } },
      margin: { left: 40, right: 40 },
    });
    y = (doc as any).lastAutoTable.finalY + 20;
  }

  // ── SECCIÓN 3: BITÁCORA DE LLAMADAS REALIZADAS ──
  if (y > pageHeight - 130) {
    doc.addPage();
    y = 45;
  }
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`3. DETALLE DE LLAMADAS REALIZADAS (${llamadas.length} gestiones)`, 40, y);

  if (llamadas.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No se registran llamadas en el período seleccionado.', 40, y + 16);
  } else {
    autoTable(doc, {
      startY: y + 8,
      head: [['Fecha', 'Analista', 'Contribuyente', 'Contacto', 'Pago', 'Próx. Llamada', 'Nota / Motivo']],
      body: llamadas.slice(0, 150).map((l) => [
        l.fecha,
        l.analista,
        `${l.contribuyente} (${l.identidad})`.slice(0, 28),
        l.contactoEfectivo ? 'SÍ' : 'NO',
        l.logroPago ? 'SÍ' : 'NO',
        l.fechaProximoContacto || '—',
        (l.observaciones || '—').slice(0, 48),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [88, 28, 135], textColor: 255, fontSize: 7.5 },
      styles: { fontSize: 7.2, cellPadding: 3 },
      columnStyles: { 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' } },
      margin: { left: 40, right: 40 },
    });
  }

  // Pie de página en todas las hojas
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.line(40, pageHeight - 36, pageWidth - 40, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Alcaldía del Municipio Silva — ISMA • Gestión de Call Center y Cobranza', 40, pageHeight - 22);
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - 40, pageHeight - 22, { align: 'right' });
  }

  const slug = tituloAnalista.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Reporte_CallCenter_${slug}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Genera un Reporte Profesional en Excel multi-hoja (ExcelJS) por Analista
 */
export async function generarReporteCallCenterExcel(params: {
  tituloAnalista: string;
  fechaDesde: string;
  fechaHasta: string;
  resumenes: AnalistaResumenReporte[];
  llamadas: LlamadaDetalleReporte[];
  pagosRecaudados: PagoRecaudadoReporte[];
  morososAsignados: MorosoAsignadoReporte[];
}) {
  const { tituloAnalista, fechaDesde, fechaHasta, resumenes, llamadas, pagosRecaudados, morososAsignados } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Alcaldía del Municipio Silva — ISMA';
  wb.created = new Date();

  // ── HOJA 1: RESUMEN POR ANALISTA ──
  const ws1 = wb.addWorksheet('Resumen por Analista', { properties: { tabColor: { argb: 'FF0F4C3A' } } });
  ws1.mergeCells('A1:J1');
  const t1 = ws1.getCell('A1');
  t1.value = 'ALCALDÍA DEL MUNICIPIO SILVA — ISMA • REPORTE CALL CENTER Y RECAUDACIÓN POR ANALISTA';
  t1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  t1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C3A' } };
  t1.alignment = { vertical: 'middle', horizontal: 'center' };
  ws1.getRow(1).height = 30;

  ws1.mergeCells('A2:J2');
  const s1 = ws1.getCell('A2');
  s1.value = `Analista: ${tituloAnalista}  |  Período: ${fechaDesde || 'Inicio'} al ${fechaHasta || 'Hoy'}  |  Generado: ${new Date().toLocaleString('es-VE')}`;
  s1.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  s1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
  s1.alignment = { vertical: 'middle', horizontal: 'center' };
  ws1.getRow(2).height = 20;

  const h1 = ['ANALISTA', 'USUARIO', 'LLAMADAS', 'CONTACTOS EFECTIVOS', 'USUARIOS ASIGNADOS', 'USUARIOS CANCELARON', 'DEUDA CARTERA (Bs.)', 'META COBRANZA (Bs.)', 'RECAUDADO (Bs.)', '% CUMPLIMIENTO'];
  const hr1 = ws1.getRow(4);
  h1.forEach((txt, i) => {
    const c = hr1.getCell(i + 1);
    c.value = txt;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    c.alignment = { vertical: 'middle', horizontal: i < 2 ? 'left' : 'center', wrapText: true };
  });
  hr1.height = 26;

  resumenes.forEach((r, idx) => {
    const row = ws1.getRow(5 + idx);
    const pct = r.metaCobranzaBs > 0 ? r.recaudadoBs / r.metaCobranzaBs : 0;
    const vals = [r.nombre, `@${r.usuario}`, r.totalLlamadas, r.contactosEfectivos, r.morososAsignados, r.usuariosPagaron || 0, r.deudaCarteraBs, r.metaCobranzaBs, r.recaudadoBs, pct];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 10, bold: cIdx === 0 || cIdx === 5 || cIdx === 8, color: { argb: cIdx === 5 || cIdx === 8 ? 'FF065F46' : 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: cIdx < 2 ? 'left' : cIdx >= 6 && cIdx <= 8 ? 'right' : 'center' };
      if (cIdx >= 2 && cIdx <= 5) cell.numFmt = '#,##0';
      if (cIdx >= 6 && cIdx <= 8) cell.numFmt = '#,##0.00';
      if (cIdx === 9) cell.numFmt = '0.0%';
    });
    row.height = 20;
  });

  ws1.columns = [
    { width: 26 }, { width: 16 }, { width: 14 }, { width: 20 }, { width: 18 }, { width: 20 },
    { width: 22 }, { width: 22 }, { width: 22 }, { width: 16 }
  ];

  // ── HOJA 2: DETALLE DE LLAMADAS ──
  const ws2 = wb.addWorksheet('Llamadas Realizadas', { properties: { tabColor: { argb: 'FF7E22CE' } } });
  ws2.views = [{ state: 'frozen', ySplit: 3 }];
  ws2.mergeCells('A1:I1');
  ws2.getCell('A1').value = `DETALLE DE LLAMADAS REALIZADAS — ${tituloAnalista} (${llamadas.length} registros)`;
  ws2.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  ws2.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF581C87' } };
  ws2.getRow(1).height = 26;

  const h2 = ['#', 'FECHA', 'ANALISTA', 'RIF / CÉDULA', 'CONTRIBUYENTE', 'TELÉFONO', 'CONTACTO EFECTIVO', 'LOGRÓ PAGO', 'PRÓX. LLAMADA', 'NOTA / MOTIVO'];
  const hr2 = ws2.getRow(3);
  h2.forEach((txt, i) => {
    const c = hr2.getCell(i + 1);
    c.value = txt;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    c.alignment = { vertical: 'middle', horizontal: i === 0 || i === 6 || i === 7 || i === 8 ? 'center' : 'left' };
  });
  hr2.height = 22;

  llamadas.forEach((l, idx) => {
    const row = ws2.getRow(4 + idx);
    [idx + 1, l.fecha, l.analista, l.identidad, l.contribuyente, l.telefono, l.contactoEfectivo ? 'SÍ' : 'NO', l.logroPago ? 'SÍ' : 'NO', l.fechaProximoContacto || '—', l.observaciones].forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 9.5 };
      cell.alignment = { vertical: 'middle', horizontal: cIdx === 0 || cIdx === 6 || cIdx === 7 || cIdx === 8 ? 'center' : 'left' };
    });
  });
  ws2.columns = [{ width: 7 }, { width: 14 }, { width: 16 }, { width: 16 }, { width: 30 }, { width: 16 }, { width: 18 }, { width: 14 }, { width: 16 }, { width: 42 }];

  // ── HOJA 3: RECAUDACIÓN LOGRADA ──
  const ws3 = wb.addWorksheet('Recaudación Lograda', { properties: { tabColor: { argb: 'FF059669' } } });
  ws3.views = [{ state: 'frozen', ySplit: 3 }];
  ws3.mergeCells('A1:H1');
  ws3.getCell('A1').value = `PAGOS RECAUDADOS — ${tituloAnalista} (${pagosRecaudados.length} pagos)`;
  ws3.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  ws3.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
  ws3.getRow(1).height = 26;

  const h3 = ['#', 'FECHA', 'ANALISTA', 'RIF / CÉDULA', 'CONTRIBUYENTE', 'MÉTODO / BANCO', 'REFERENCIA', 'MONTO RECAUDADO (Bs.)'];
  const hr3 = ws3.getRow(3);
  h3.forEach((txt, i) => {
    const c = hr3.getCell(i + 1);
    c.value = txt;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  hr3.height = 22;

  pagosRecaudados.forEach((p, idx) => {
    const row = ws3.getRow(4 + idx);
    [idx + 1, p.fecha, p.analista, p.identidad, p.contribuyente, `${p.tipo} - ${p.banco}`, p.referencia, p.monto].forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 9.5, bold: cIdx === 7 };
      if (cIdx === 7) cell.numFmt = '#,##0.00';
    });
  });
  ws3.columns = [{ width: 7 }, { width: 14 }, { width: 16 }, { width: 16 }, { width: 32 }, { width: 24 }, { width: 18 }, { width: 22 }];

  // ── HOJA 4: CARTERA DE MOROSOS ASIGNADA ──
  const ws4 = wb.addWorksheet('Morosos Asignados', { properties: { tabColor: { argb: 'FFDC2626' } } });
  ws4.views = [{ state: 'frozen', ySplit: 3 }];
  ws4.mergeCells('A1:G1');
  ws4.getCell('A1').value = `CARTERA DE MOROSOS ASIGNADA — ${tituloAnalista} (${morososAsignados.length} contribuyentes)`;
  ws4.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  ws4.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
  ws4.getRow(1).height = 26;

  const h4 = ['#', 'ANALISTA ASIGNADO', 'RIF / CÉDULA', 'CONTRIBUYENTE', 'TELÉFONO', 'RECIBOS PENDIENTES', 'MONTO QUE DEBE (Bs.)'];
  const hr4 = ws4.getRow(3);
  h4.forEach((txt, i) => {
    const c = hr4.getCell(i + 1);
    c.value = txt;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  hr4.height = 22;

  morososAsignados.forEach((m, idx) => {
    const row = ws4.getRow(4 + idx);
    [idx + 1, m.analista, m.identidad, m.contribuyente, m.telefono, m.recibosPendientes, m.deudaTotal].forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 9.5, bold: cIdx === 6, color: { argb: cIdx === 6 ? 'FF991B1B' : 'FF0F172A' } };
      if (cIdx === 6) cell.numFmt = '#,##0.00';
    });
  });
  ws4.columns = [{ width: 7 }, { width: 20 }, { width: 16 }, { width: 34 }, { width: 16 }, { width: 20 }, { width: 22 }];

  const buffer = await wb.xlsx.writeBuffer();
  const slug = tituloAnalista.replace(/[^a-zA-Z0-9]/g, '_');
  saveAs(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Reporte_CallCenter_${slug}_${new Date().toISOString().split('T')[0]}.xlsx`
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// REPORTE ESTADÍSTICO PROFESIONAL POR ANALISTA (FORMATO CONTROL ALIVE + ANALÍTICA)
// ═══════════════════════════════════════════════════════════════════════════════

const detectarCanalContacto = (obs: string): { whatsapp: boolean; llamada: boolean } => {
  const txt = (obs || '').toLowerCase();
  const whatsapp =
    /whatsapp|estado de cuenta|notificaci[oó]n|mensaje|envi[oó]\s+(estado|notificaci|cobro|recibo)/i.test(txt);
  const llamada =
    /llamad|contest[oó]|tel[eé]fono|habl[oó]|buz[oó]n|apagado|repic[oó]|comunic[oó]|compromis/i.test(txt) ||
    !whatsapp;
  return { whatsapp, llamada };
};

const clasificarMetodoPago = (
  tipoRaw: string,
  obsRaw: string
): 'Web' | 'Transferencia' | 'Punto de Venta' | 'Sin Pago' => {
  const txt = `${tipoRaw || ''} ${obsRaw || ''}`.toLowerCase();
  if (!txt.trim()) return 'Sin Pago';
  if (/web|portal|en l[ií]nea|online/i.test(txt)) return 'Web';
  if (/punto|pos|d[eé]bito|cr[eé]dito|efectivo|taquilla|presencial|caja/i.test(txt)) return 'Punto de Venta';
  if (/transferencia|pago\s*m[oó]vil|dep[oó]sito|comprobante|banco/i.test(txt)) return 'Transferencia';
  return tipoRaw ? 'Transferencia' : 'Sin Pago';
};

const clasificarComportamiento = (
  pagoReal: boolean,
  contactoEfectivo: boolean,
  obsRaw: string
): string => {
  if (pagoReal) return 'Pagó (Conciliado)';
  const txt = (obsRaw || '').toLowerCase();
  if (/bloque|equivocad|no existe|err[oó]neo|sin whatsapp/i.test(txt)) return 'Bloqueó / Número Erróneo';
  if (/cerrad|cese|no opera|clausur|desocupad/i.test(txt)) return 'Local Cerrado / Cese';
  if (/convenio|revisar|descuento|reclamo|tarifa|monto alto|exoner/i.test(txt)) return 'Solicita Revisión / Convenio';
  if (/rechaz|neg[oó]|no va a pagar|molest|groser|desacuerdo/i.test(txt)) return 'Rechaza / Resistencia';
  if (/promet|compromis|cancel|pagar[aá]|lunes|martes|mi[eé]rcoles|jueves|viernes|semana|quincena|fin de mes|pronto/i.test(txt)) {
    return 'Compromiso / Promesa de Pago';
  }
  if (/no contest|sin respuesta|buz[oó]n|apagado|no respond|fuera de servicio/i.test(txt)) {
    return 'No Contesta / Sin Respuesta';
  }
  if (/estado de cuenta|notificaci[oó]n|whatsapp/i.test(txt)) {
    return 'Estado de Cuenta Enviado (En Espera)';
  }
  return contactoEfectivo ? 'Contactado (En Seguimiento)' : 'Sin Contacto Efectivo';
};

export function generarReporteEstadisticoAnalistaPDF(params: {
  tituloAnalista: string;
  fechaDesde: string;
  fechaHasta: string;
  tasaBcv: number;
  resumenes: AnalistaResumenReporte[];
  llamadas: LlamadaDetalleReporte[];
  pagosRecaudados: PagoRecaudadoReporte[];
}) {
  const { tituloAnalista, fechaDesde, fechaHasta, tasaBcv, resumenes, llamadas, pagosRecaudados } = params;
  const tasa = tasaBcv > 0 ? tasaBcv : 1;
  const doc = new jsPDF('p', 'pt', 'letter');
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  const marginX = 34;

  // ── Consolidar por contribuyente único gestionado (igual a Control de Estadísticas Alive.xlsx) ──
  interface ClienteGestion {
    identidad: string;
    contribuyente: string;
    whatsapp: boolean;
    llamada: boolean;
    contactoEfectivo: boolean;
    primeraFecha: string;
    ultimaFecha: string;
    fechaProximoContacto: string;
    notas: string[];
    pagoReal: boolean;
    metodoPago: 'Web' | 'Transferencia' | 'Punto de Venta' | 'Sin Pago';
    montoBs: number;
    fechaPago: string;
    comportamiento: string;
  }

  const clientesMap = new Map<string, ClienteGestion>();

  llamadas.forEach((l) => {
    const key = (l.identidad || l.contribuyente || '').trim().toUpperCase();
    if (!key) return;
    const canal = detectarCanalContacto(l.observaciones);
    const fecha = (l.fecha || '').slice(0, 10);
    const existing = clientesMap.get(key);
    if (!existing) {
      clientesMap.set(key, {
        identidad: l.identidad || '—',
        contribuyente: l.contribuyente || l.identidad || '—',
        whatsapp: canal.whatsapp,
        llamada: canal.llamada,
        contactoEfectivo: Boolean(l.contactoEfectivo),
        primeraFecha: fecha,
        ultimaFecha: fecha,
        fechaProximoContacto: l.fechaProximoContacto || '',
        notas: l.observaciones ? [l.observaciones] : [],
        pagoReal: false,
        metodoPago: 'Sin Pago',
        montoBs: 0,
        fechaPago: '',
        comportamiento: '',
      });
    } else {
      existing.whatsapp = existing.whatsapp || canal.whatsapp;
      existing.llamada = existing.llamada || canal.llamada;
      existing.contactoEfectivo = existing.contactoEfectivo || Boolean(l.contactoEfectivo);
      if (fecha && (!existing.primeraFecha || fecha < existing.primeraFecha)) existing.primeraFecha = fecha;
      if (fecha && (!existing.ultimaFecha || fecha > existing.ultimaFecha)) existing.ultimaFecha = fecha;
      if (l.fechaProximoContacto) existing.fechaProximoContacto = l.fechaProximoContacto;
      if (l.observaciones && !existing.notas.includes(l.observaciones)) {
        existing.notas.push(l.observaciones);
      }
    }
  });

  // Cruzar con pagos reales conciliados
  pagosRecaudados.forEach((p) => {
    const key = (p.identidad || p.contribuyente || '').trim().toUpperCase();
    if (!key) return;
    let c = clientesMap.get(key);
    if (!c) {
      c = {
        identidad: p.identidad || '—',
        contribuyente: p.contribuyente || p.identidad || '—',
        whatsapp: false,
        llamada: true,
        contactoEfectivo: true,
        primeraFecha: p.fecha || '',
        ultimaFecha: p.fecha || '',
        fechaProximoContacto: '',
        notas: [],
        pagoReal: false,
        metodoPago: 'Sin Pago',
        montoBs: 0,
        fechaPago: '',
        comportamiento: '',
      };
      clientesMap.set(key, c);
    }
    c.pagoReal = true;
    c.montoBs += Number(p.monto || 0);
    if (!c.fechaPago || (p.fecha && p.fecha < c.fechaPago)) c.fechaPago = p.fecha || '';
    const metodo = clasificarMetodoPago(p.tipo, `${p.origen || ''} ${c.notas.join(' ')}`);
    if (c.metodoPago === 'Sin Pago' || metodo === 'Web') {
      c.metodoPago = metodo;
    }
  });

  const clientes = Array.from(clientesMap.values()).map((c) => {
    const notasUnidas = c.notas.join(' | ');
    c.comportamiento = clasificarComportamiento(c.pagoReal, c.contactoEfectivo, notasUnidas);
    return c;
  });

  // ── Cálculos estadísticos ──
  const totalAtendidos = clientes.length;
  const totalWhatsApp = clientes.filter((c) => c.whatsapp).length;
  const totalLlamada = clientes.filter((c) => c.llamada).length;
  const pagaronWeb = clientes.filter((c) => c.pagoReal && c.metodoPago === 'Web');
  const pagaronTransf = clientes.filter((c) => c.pagoReal && c.metodoPago === 'Transferencia');
  const pagaronPos = clientes.filter((c) => c.pagoReal && c.metodoPago === 'Punto de Venta');
  const totalPagaron = clientes.filter((c) => c.pagoReal);
  const efectividadPct = totalAtendidos > 0 ? (totalPagaron.length / totalAtendidos) * 100 : 0;
  const totalRecaudadoBs = totalPagaron.reduce((acc, c) => acc + c.montoBs, 0);
  const totalRecaudadoUcd = tasaBcv > 0 ? totalRecaudadoBs / tasaBcv : 0;
  const ticketPromedioBs = totalPagaron.length > 0 ? totalRecaudadoBs / totalPagaron.length : 0;
  const ticketPromedioUcd = tasaBcv > 0 ? ticketPromedioBs / tasaBcv : 0;

  // Tiempo promedio de conversión (días entre primer contacto y pago)
  const diasConversion: number[] = [];
  totalPagaron.forEach((c) => {
    if (c.primeraFecha && c.fechaPago) {
      const d1 = new Date(`${c.primeraFecha}T00:00:00`).getTime();
      const d2 = new Date(`${c.fechaPago}T00:00:00`).getTime();
      if (!isNaN(d1) && !isNaN(d2) && d2 >= d1) {
        diasConversion.push(Math.round((d2 - d1) / 86400000));
      }
    }
  });
  const promDiasConversion =
    diasConversion.length > 0
      ? (diasConversion.reduce((a, b) => a + b, 0) / diasConversion.length).toFixed(1)
      : '—';

  // Efectividad por canal de contacto
  const soloWa = clientes.filter((c) => c.whatsapp && !c.llamada);
  const soloLlam = clientes.filter((c) => c.llamada && !c.whatsapp);
  const ambos = clientes.filter((c) => c.whatsapp && c.llamada);

  const canalesStats = [
    {
      canal: 'Solo WhatsApp (Estado de Cuenta)',
      atendidos: soloWa.length,
      pagaron: soloWa.filter((c) => c.pagoReal).length,
      bs: soloWa.reduce((a, c) => a + c.montoBs, 0),
    },
    {
      canal: 'Solo Llamada Telefónica',
      atendidos: soloLlam.length,
      pagaron: soloLlam.filter((c) => c.pagoReal).length,
      bs: soloLlam.reduce((a, c) => a + c.montoBs, 0),
    },
    {
      canal: 'Combinado (WhatsApp + Llamada)',
      atendidos: ambos.length,
      pagaron: ambos.filter((c) => c.pagoReal).length,
      bs: ambos.reduce((a, c) => a + c.montoBs, 0),
    },
  ].map((s) => ({
    ...s,
    efectividad: s.atendidos > 0 ? (s.pagaron / s.atendidos) * 100 : 0,
  }));

  const canalMasEfectivo = [...canalesStats]
    .filter((c) => c.atendidos > 0)
    .sort((a, b) => b.efectividad - a.efectividad || b.bs - a.bs)[0];

  const metodosPagoStats = [
    { metodo: 'Página Web (Transferencia Web)', cant: pagaronWeb.length, bs: pagaronWeb.reduce((a, c) => a + c.montoBs, 0) },
    { metodo: 'Transferencia (Comprobante Enviado)', cant: pagaronTransf.length, bs: pagaronTransf.reduce((a, c) => a + c.montoBs, 0) },
    { metodo: 'Punto de Venta / Taquilla (Presencial)', cant: pagaronPos.length, bs: pagaronPos.reduce((a, c) => a + c.montoBs, 0) },
  ];
  const metodoPagoTop = [...metodosPagoStats].sort((a, b) => b.cant - a.cant || b.bs - a.bs)[0];

  // Distribución de comportamiento / acción del usuario
  const compCounts: Record<string, number> = {};
  clientes.forEach((c) => {
    compCounts[c.comportamiento] = (compCounts[c.comportamiento] || 0) + 1;
  });
  const compList = Object.entries(compCounts).sort((a, b) => b[1] - a[1]);

  // Oportunidades accionables para aumentar recaudación
  const hoyIso = new Date().toISOString().split('T')[0];
  const enEsperaSinLlamada = clientes.filter(
    (c) => !c.pagoReal && c.whatsapp && !c.llamada
  ).length;
  const solicitanConvenio = compCounts['Solicita Revisión / Convenio'] || 0;
  const promesasPendientes = clientes.filter(
    (c) => !c.pagoReal && c.comportamiento === 'Compromiso / Promesa de Pago'
  ).length;
  const seguimientosVencidos = clientes.filter(
    (c) => !c.pagoReal && c.fechaProximoContacto && c.fechaProximoContacto <= hoyIso
  ).length;
  const totalCarteraAsignada = resumenes.reduce((a, r) => a + (r.morososAsignados || 0), 0);
  const sinTocarCartera = Math.max(0, totalCarteraAsignada - totalAtendidos);

  // ── CABECERA INSTITUCIONAL ──
  doc.setFillColor(11, 61, 46);
  doc.rect(0, 0, pageWidth, 84, 'F');
  if (logos?.isma) {
    try {
      doc.addImage(logos.isma, 'PNG', marginX, 16, 88, 34);
    } catch {}
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('INFORME ESTADÍSTICO DE GESTIÓN CALL CENTER', pageWidth - marginX, 28, { align: 'right' });
  doc.setFontSize(10);
  doc.setTextColor(187, 247, 208);
  doc.text(`ANALISTA: ${tituloAnalista.toUpperCase()}`, pageWidth - marginX, 46, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `Período: ${fechaDesde || 'Inicio'} al ${fechaHasta || 'Hoy'}   |   Tasa BCV: ${tasaBcv > 0 ? `Bs. ${tasaBcv.toFixed(2)}` : 'N/D'}   |   Emitido: ${new Date().toLocaleDateString('es-VE')}`,
    pageWidth - marginX,
    64,
    { align: 'right' }
  );

  let y = 98;

  // ── TARJETAS KPI SUPERIORES ──
  const kpis = [
    { label: 'ASIGNADOS / ATENDIDOS', val: `${totalCarteraAsignada} / ${totalAtendidos}`, sub: `${llamadas.length} gestiones totales`, color: [30, 64, 175] },
    { label: 'USUARIOS QUE CANCELARON', val: String(totalPagaron.length), sub: `Efectividad: ${efectividadPct.toFixed(1)}%`, color: [5, 150, 105] },
    { label: 'RECAUDADO (Bs.)', val: fmtBs(totalRecaudadoBs), sub: tasaBcv > 0 ? `${totalRecaudadoUcd.toFixed(2)} UCD / MMV` : 'Conciliado real', color: [15, 118, 110] },
    { label: 'TICKET PROMEDIO', val: fmtBs(ticketPromedioBs), sub: `Conversión: ${promDiasConversion} día(s)`, color: [124, 58, 237] },
  ];
  const cardGap = 10;
  const cardW = (pageWidth - marginX * 2 - cardGap * 3) / 4;
  kpis.forEach((k, i) => {
    const cx = marginX + i * (cardW + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(cx, y, cardW, 52, 5, 5, 'FD');
    doc.setFillColor(k.color[0], k.color[1], k.color[2]);
    doc.rect(cx, y, cardW, 4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, cx + 8, y + 16);
    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(k.val, cx + 8, y + 32);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(k.sub, cx + 8, y + 45);
  });

  y += 68;

  // ── SECCIÓN 1: CONTROL DE ESTADÍSTICAS (FORMATO ALIVE.XLSX) ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 76, 58);
  doc.text('1. RESUMEN DE MÉTRICAS OPERATIVAS (CONTROL DE ESTADÍSTICAS)', marginX, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Métrica', 'Resultado', 'Descripción']],
    body: [
      ['Total Usuarios Atendidos', String(totalAtendidos), 'Cantidad total de contribuyentes únicos gestionados en el período'],
      ['Estados de Cuenta Enviados por WhatsApp', String(totalWhatsApp), 'Clientes a los que se les envió estado de cuenta o notificación vía WhatsApp'],
      ['Contactados por Llamada', String(totalLlamada), 'Clientes contactados mediante llamada telefónica'],
      ['Pagaron por Web', String(pagaronWeb.length), 'Clientes contactados que cancelaron a través del portal Web'],
      ['Pagaron por Transferencia (Comprobante)', String(pagaronTransf.length), 'Clientes que pagaron por Transferencia / Pago Móvil y enviaron comprobante'],
      ['Pagaron en Punto de Venta / Taquilla', String(pagaronPos.length), 'Clientes que acudieron presencialmente a cancelar en Punto de Venta / Caja'],
      ['Total Usuarios que Pagaron (Conciliados)', String(totalPagaron.length), 'Total de usuarios con pago real conciliado y aprobado'],
      ['Tasa de Efectividad de Cobro', `${efectividadPct.toFixed(1)}%`, 'Porcentaje de usuarios atendidos que efectivamente pagaron'],
      ['Total Dinero Recaudado (Bs.)', fmtBs(totalRecaudadoBs), 'Suma total del dinero cobrado y conciliado'],
      ['Total Dinero Recaudado (UCD / MMV)', tasaBcv > 0 ? `${totalRecaudadoUcd.toFixed(2)} UCD` : 'N/D', `Equivalente a tasa BCV Bs. ${tasa.toFixed(2)}`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 76, 58], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 195 },
      1: { halign: 'center', fontStyle: 'bold', cellWidth: 88, textColor: [15, 76, 58] },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  y = (doc as any).lastAutoTable.finalY + 16;

  // ── SECCIÓN 2: MÉTODO MÁS EFECTIVO DE COBRO (CANAL + MEDIO DE PAGO) ──
  if (y > pageHeight - 190) {
    doc.addPage();
    y = 40;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 76, 58);
  doc.text('2. ANÁLISIS DE EFECTIVIDAD POR CANAL DE CONTACTO Y MÉTODO DE PAGO', marginX, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Canal de Contacto Utilizado', 'Atendidos', 'Pagaron', 'Efectividad %', 'Recaudado Bs.', 'UCD']],
    body: canalesStats.map((c) => [
      c.canal + (canalMasEfectivo && canalMasEfectivo.canal === c.canal && c.pagaron > 0 ? '  ★ MÁS EFECTIVO' : ''),
      String(c.atendidos),
      String(c.pagaron),
      `${c.efectividad.toFixed(1)}%`,
      fmtBs(c.bs),
      tasaBcv > 0 ? (c.bs / tasaBcv).toFixed(2) : '—',
    ]),
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'center', fontStyle: 'bold' },
      3: { halign: 'center', fontStyle: 'bold', textColor: [5, 150, 105] },
      4: { halign: 'right', fontStyle: 'bold' },
      5: { halign: 'right' },
    },
  });

  y = (doc as any).lastAutoTable.finalY + 10;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Método de Pago Preferido por el Contribuyente', 'Pagos', '% Participación', 'Recaudado Bs.', 'UCD']],
    body: metodosPagoStats.map((m) => {
      const pct = totalPagaron.length > 0 ? (m.cant / totalPagaron.length) * 100 : 0;
      return [
        m.metodo + (metodoPagoTop && metodoPagoTop.metodo === m.metodo && m.cant > 0 ? '  ★ PRINCIPAL' : ''),
        String(m.cant),
        `${pct.toFixed(1)}%`,
        fmtBs(m.bs),
        tasaBcv > 0 ? (m.bs / tasaBcv).toFixed(2) : '—',
      ];
    }),
    theme: 'grid',
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: 'center', fontStyle: 'bold' },
      2: { halign: 'center' },
      3: { halign: 'right', fontStyle: 'bold' },
      4: { halign: 'right' },
    },
  });

  y = (doc as any).lastAutoTable.finalY + 16;

  // ── SECCIÓN 3: COMPORTAMIENTO / RESPUESTA DEL USUARIO ──
  if (y > pageHeight - 170) {
    doc.addPage();
    y = 40;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 76, 58);
  doc.text('3. COMPORTAMIENTO Y RESPUESTA DEL USUARIO (ACCIÓN DEL CONTRIBUYENTE)', marginX, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Comportamiento / Respuesta Detectada', 'Usuarios', '% del Total', 'Distribución']],
    body:
      compList.length > 0
        ? compList.map(([label, cnt]) => {
            const pct = totalAtendidos > 0 ? (cnt / totalAtendidos) * 100 : 0;
            const bars = Math.max(1, Math.round(pct / 5));
            return [label, String(cnt), `${pct.toFixed(1)}%`, '█'.repeat(Math.min(20, bars))];
          })
        : [['Sin gestiones registradas en el período', '0', '0.0%', '—']],
    theme: 'grid',
    headStyles: { fillColor: [15, 76, 58], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: {
      0: { fontStyle: 'bold' },
      1: { halign: 'center', fontStyle: 'bold', cellWidth: 60 },
      2: { halign: 'center', cellWidth: 65 },
      3: { textColor: [5, 150, 105], cellWidth: 120 },
    },
  });

  y = (doc as any).lastAutoTable.finalY + 16;

  // ── SECCIÓN 4: DIAGNÓSTICO Y PLAN DE ACCIÓN PARA AUMENTAR RECAUDACIÓN ──
  const recomendaciones: string[] = [];
  if (canalMasEfectivo && canalMasEfectivo.pagaron > 0) {
    recomendaciones.push(
      `Canal ganador: "${canalMasEfectivo.canal}" obtuvo ${canalMasEfectivo.efectividad.toFixed(1)}% de conversión (${canalMasEfectivo.pagaron} pagos, ${fmtBs(canalMasEfectivo.bs)}). Replicar este flujo como estándar.`
    );
  }
  if (enEsperaSinLlamada > 0) {
    recomendaciones.push(
      `Oportunidad inmediata: hay ${enEsperaSinLlamada} usuario(s) a quienes solo se les envió WhatsApp/Estado de Cuenta y aún no pagan. Realizar llamada de seguimiento a las 24-48 horas suele duplicar el cierre.`
    );
  }
  if (seguimientosVencidos > 0 || promesasPendientes > 0) {
    recomendaciones.push(
      `Seguimiento de promesas: existen ${promesasPendientes} compromiso(s) de pago pendientes y ${seguimientosVencidos} fecha(s) de re-contacto vencidas hoy. Priorizar estos casos antes de llamar cartera fría.`
    );
  }
  if (solicitanConvenio > 0) {
    recomendaciones.push(
      `Convenios de pago: ${solicitanConvenio} contribuyente(s) solicitaron revisión de monto o convenio. Derivar rápidamente a Convenios de Pago para rescatar esa deuda.`
    );
  }
  if (sinTocarCartera > 0) {
    recomendaciones.push(
      `Cobertura de cartera: faltan ${sinTocarCartera} moroso(s) asignados por contactar en el período (de ${totalCarteraAsignada} en cartera).`
    );
  }
  if (recomendaciones.length === 0) {
    recomendaciones.push(
      'Mantener registro detallado de canal (WhatsApp / Llamada) y respuesta del contribuyente en cada gestión para identificar patrones de pago y optimizar la recaudación.'
    );
  }

  const boxNeeded = 30 + recomendaciones.length * 26;
  if (y + boxNeeded > pageHeight - 40) {
    doc.addPage();
    y = 40;
  }

  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(134, 239, 172);
  doc.roundedRect(marginX, y, pageWidth - marginX * 2, boxNeeded, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 95, 70);
  doc.text('4. DIAGNÓSTICO Y RECOMENDACIONES PARA AUMENTAR LA RECAUDACIÓN', marginX + 12, y + 18);

  let ry = y + 34;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  recomendaciones.forEach((rec) => {
    const lines = doc.splitTextToSize(`• ${rec}`, pageWidth - marginX * 2 - 24);
    doc.text(lines, marginX + 12, ry);
    ry += lines.length * 11 + 5;
  });

  // ── SECCIÓN 5: DETALLE DE CLIENTES GESTIONADOS (FORMATO ALIVE.XLSX) ──
  doc.addPage('letter', 'landscape');
  const lWidth = doc.internal.pageSize.width;
  doc.setFillColor(15, 76, 58);
  doc.rect(0, 0, lWidth, 42, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    `5. DETALLE DE GESTIÓN POR CONTRIBUYENTE — ${tituloAnalista.toUpperCase()} (${clientes.length} usuarios)`,
    34,
    26
  );

  autoTable(doc, {
    startY: 54,
    margin: { left: 28, right: 28 },
    head: [[
      '#',
      'RIF / C.I.',
      'Nombre del Cliente',
      'WhatsApp',
      'Llamada',
      'Comportamiento / Respuesta',
      'Método Pago',
      'Monto Bs.',
      'UCD',
      'Notas / Seguimiento',
    ]],
    body: clientes.map((c, idx) => [
      String(idx + 1),
      c.identidad,
      c.contribuyente,
      c.whatsapp ? 'S' : '—',
      c.llamada ? 'S' : '—',
      c.comportamiento,
      c.metodoPago,
      c.montoBs > 0 ? c.montoBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0,00',
      c.montoBs > 0 && tasaBcv > 0 ? (c.montoBs / tasaBcv).toFixed(2) : '0.00',
      c.notas.join(' | ').slice(0, 95) || '—',
    ]),
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 7.5, fontStyle: 'bold' },
    bodyStyles: { fontSize: 7, textColor: [30, 41, 59] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 22 },
      1: { cellWidth: 66 },
      2: { cellWidth: 130, fontStyle: 'bold' },
      3: { halign: 'center', cellWidth: 44 },
      4: { halign: 'center', cellWidth: 42 },
      5: { cellWidth: 112 },
      6: { halign: 'center', cellWidth: 62 },
      7: { halign: 'right', cellWidth: 64, fontStyle: 'bold' },
      8: { halign: 'right', cellWidth: 44 },
      9: { cellWidth: 150 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // Numeración de páginas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const pw = doc.internal.pageSize.width;
    const ph = doc.internal.pageSize.height;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Global Rec — Reporte Estadístico Call Center (${tituloAnalista}) | Página ${p} de ${totalPages}`,
      pw / 2,
      ph - 16,
      { align: 'center' }
    );
  }

  const slug = tituloAnalista.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Estadistico_CallCenter_${slug}_${new Date().toISOString().split('T')[0]}.pdf`);
}
