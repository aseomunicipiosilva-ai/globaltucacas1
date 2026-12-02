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

  const kpiY = 98;
  const kpiW = (pageWidth - 80 - 24) / 4;
  const kpis = [
    { label: 'LLAMADAS REALIZADAS', value: totalLlamadas.toLocaleString('es-VE'), sub: `${totalEfectivos} efectivos (${totalLlamadas > 0 ? Math.round((totalEfectivos / totalLlamadas) * 100) : 0}%)`, bg: [243, 232, 255], fg: [107, 33, 168] },
    { label: 'TOTAL RECAUDADO', value: fmtBs(totalRecaudado), sub: `${pagosRecaudados.length} pago(s) conciliados`, bg: [209, 250, 229], fg: [6, 95, 70] },
    { label: 'META DE COBRANZA', value: fmtBs(totalMetaBs), sub: totalMetaBs > 0 ? `Cumplimiento: ${pctMeta.toFixed(1)}%` : 'Sin meta fijada', bg: [224, 242, 254], fg: [3, 105, 161] },
    { label: 'CARTERA ASIGNADA', value: `${resumenes.reduce((s, r) => s + r.morososAsignados, 0)} morosos`, sub: fmtBs(resumenes.reduce((s, r) => s + r.deudaCarteraBs, 0)), bg: [254, 226, 226], fg: [153, 27, 27] },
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
    head: [['Analista', 'Llamadas', 'Efectivos', 'Morosos', 'Meta Bs.', 'Recaudado Bs.', '% Meta']],
    body: resumenes.map((r) => {
      const pct = r.metaCobranzaBs > 0 ? `${((r.recaudadoBs / r.metaCobranzaBs) * 100).toFixed(1)}%` : '—';
      return [
        `${r.nombre}\n(@${r.usuario})`,
        String(r.totalLlamadas),
        `${r.contactosEfectivos} (${r.totalLlamadas > 0 ? Math.round((r.contactosEfectivos / r.totalLlamadas) * 100) : 0}%)`,
        String(r.morososAsignados),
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
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold', textColor: [6, 95, 70] },
      6: { halign: 'center', fontStyle: 'bold' },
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
  ws1.mergeCells('A1:I1');
  const t1 = ws1.getCell('A1');
  t1.value = 'ALCALDÍA DEL MUNICIPIO SILVA — ISMA • REPORTE CALL CENTER Y RECAUDACIÓN POR ANALISTA';
  t1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  t1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C3A' } };
  t1.alignment = { vertical: 'middle', horizontal: 'center' };
  ws1.getRow(1).height = 30;

  ws1.mergeCells('A2:I2');
  const s1 = ws1.getCell('A2');
  s1.value = `Analista: ${tituloAnalista}  |  Período: ${fechaDesde || 'Inicio'} al ${fechaHasta || 'Hoy'}  |  Generado: ${new Date().toLocaleString('es-VE')}`;
  s1.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  s1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
  s1.alignment = { vertical: 'middle', horizontal: 'center' };
  ws1.getRow(2).height = 20;

  const h1 = ['ANALISTA', 'USUARIO', 'LLAMADAS', 'CONTACTOS EFECTIVOS', 'MOROSOS ASIGNADOS', 'DEUDA CARTERA (Bs.)', 'META COBRANZA (Bs.)', 'RECAUDADO (Bs.)', '% CUMPLIMIENTO'];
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
    const vals = [r.nombre, `@${r.usuario}`, r.totalLlamadas, r.contactosEfectivos, r.morososAsignados, r.deudaCarteraBs, r.metaCobranzaBs, r.recaudadoBs, pct];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 10, bold: cIdx === 0 || cIdx === 7, color: { argb: cIdx === 7 ? 'FF065F46' : 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: cIdx < 2 ? 'left' : cIdx >= 5 && cIdx <= 7 ? 'right' : 'center' };
      if (cIdx >= 2 && cIdx <= 4) cell.numFmt = '#,##0';
      if (cIdx >= 5 && cIdx <= 7) cell.numFmt = '#,##0.00';
      if (cIdx === 8) cell.numFmt = '0.0%';
    });
    row.height = 20;
  });

  ws1.columns = [
    { width: 26 }, { width: 16 }, { width: 14 }, { width: 20 }, { width: 18 },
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
