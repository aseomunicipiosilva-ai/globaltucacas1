import ExcelJS from 'exceljs';

export const generarGeneralIngresosExcel = async (
  pagosFiltrados: any[],
  cajeroNombre: string,
  fechaInicio: string,
  fechaFin: string,
  contribuyentes: any[] = [],
  tasaReferencial: number = 0
) => {
  if (!pagosFiltrados || pagosFiltrados.length === 0) {
    alert('No hay registros en el rango seleccionado para exportar.');
    return;
  }

  function parseDet(p: any): any {
    if (!p?.detalles) return {};
    let det = p.detalles;
    for (let i = 0; i < 2; i++) {
      if (typeof det === 'string') {
        try {
          det = JSON.parse(det);
        } catch {
          return {};
        }
      }
    }
    return det && typeof det === 'object' ? det : {};
  }

  function isDebito(p: any) {
    return p.tipo === 'Debito' || p.tipo === 'REC' || p.tipo === 'Punto de Venta';
  }
  function isSaldo(p: any) {
    return p.tipo === 'Saldo a Favor';
  }

  function getContribLabel(p: any): string {
    const id = String(p.identidad || '');
    if (p.contribuyente) return `${id} ${p.contribuyente}`.trim();
    if (contribuyentes.length > 0 && id) {
      const clean = (s: string) => (s || '').replace(/[-.\s]/g, '').toUpperCase();
      const idClean = clean(id);
      const found = contribuyentes.find((c: any) => clean(c.identidad || c.Identidad || '') === idClean);
      const nombre = found?.contribuyente || found?.Contribuyente || '';
      if (nombre) return `${id} ${nombre}`.trim();
    }
    return id;
  }

  function safeDateStr(val: any): string {
    if (!val) return '-';
    const d = new Date(val);
    return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('es-VE');
  }

  function getConceptoPago(p: any, det: any): string {
    const conceptos: string[] = [];
    const add = (label: string) => {
      if (label && !conceptos.includes(label)) conceptos.push(label);
    };

    const recs: string[] = Array.isArray(det.recibos) ? det.recibos : [];
    const servs: any[] = Array.isArray(det.servicios) ? det.servicios : [];
    const talas: any[] = Array.isArray(det.tala_poda) ? det.tala_poda : [];
    const cuotas: any[] = Array.isArray(det.cuotas) ? det.cuotas : [];
    const conceptoTxt = String(det.concepto || '').toLowerCase();
    const refTxt = String(p.referencia || '').toUpperCase();

    if (recs.length > 0) add('Pago de Aseo Urbano');

    if (
      cuotas.length > 0 ||
      det.convenio_numero ||
      det.decreto ||
      refTxt.startsWith('DEC-') ||
      conceptoTxt.includes('convenio') ||
      conceptoTxt.includes('decreto')
    ) {
      add('Convenio / Decreto');
    }

    servs.forEach((s: any) => {
      const sStr =
        typeof s === 'string'
          ? s
          : `${s?.referencia || ''} ${s?.tipo || ''} ${s?.descripcion || ''}`;
      const u = sStr.toUpperCase();
      if (u.includes('MULTA-')) add('Multa / Sanción');
      else if (u.includes('SRV-EXT') || u.includes('EXTRAORDINAR')) add('Servicio Extraordinario');
      else if (u.includes('VB-') || u.includes('VISTO') || u.includes('AMBIENT')) add('Visto Bueno Ambiental');
      else if (u.includes('INSP') || u.includes('INSPECC')) add('Inspección Técnica');
      else if (u.includes('TALA') || u.includes('PODA')) add('Tala y Poda');
      else add('Servicio Especial');
    });

    if (talas.length > 0) add('Tala y Poda');

    if (conceptos.length === 0 && conceptoTxt) {
      if (conceptoTxt.includes('extraordinario')) add('Servicio Extraordinario');
      else if (conceptoTxt.includes('visto bueno')) add('Visto Bueno Ambiental');
      else if (conceptoTxt.includes('inspecci')) add('Inspección Técnica');
      else if (conceptoTxt.includes('tala') || conceptoTxt.includes('poda')) add('Tala y Poda');
      else if (conceptoTxt.includes('multa') || conceptoTxt.includes('sanci')) add('Multa / Sanción');
      else if (conceptoTxt.includes('especial')) add('Servicio Especial');
      else add(String(det.concepto));
    }

    if (conceptos.length === 0) {
      if (refTxt.startsWith('SRV-EXT')) add('Servicio Extraordinario');
      else if (refTxt.startsWith('VB-')) add('Visto Bueno Ambiental');
      else if (refTxt.startsWith('INSP')) add('Inspección Técnica');
      else if (refTxt.startsWith('MULTA-')) add('Multa / Sanción');
      else add('Pago de Aseo Urbano');
    }

    return conceptos.join(' + ');
  }

  const debitos = pagosFiltrados.filter((p) => isDebito(p));
  const transferencias = pagosFiltrados.filter((p) => !isDebito(p) && !isSaldo(p));
  const saldos = pagosFiltrados.filter((p) => isSaldo(p));

  const defaultRate = tasaReferencial > 0 ? tasaReferencial : 1017.4;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Global Green - ISMA';
  wb.created = new Date();
  const ws = wb.addWorksheet('General de Ingresos', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  ws.columns = [
    { width: 3 },  // A margin
    { width: 10 }, // B #
    { width: 14 }, // C
    { width: 14 }, // D
    { width: 22 }, // E
    { width: 28 }, // F Concepto del Pago
    { width: 22 }, // G Cajero / Operador
    { width: 44 }, // H Contribuyente
    { width: 22 }, // I Recibo
    { width: 22 }, // J Banco
    { width: 16 }, // K Referencia
    { width: 24 }, // L Banco Destino
    { width: 18 }, // M Monto Bs
    { width: 16 }, // N Monto EUR
  ];

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  const styleBanner = (rowNum: number, text: string, italic = false, sz = 12) => {
    ws.mergeCells(rowNum, 2, rowNum, 14);
    const cell = ws.getCell(rowNum, 2);
    cell.value = text;
    cell.font = { name: 'Calibri', size: sz, bold: !italic, italic, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF315BA1' } };
    cell.alignment = { horizontal: 'right', vertical: 'middle' };
    ws.getRow(rowNum).height = italic ? 20 : 24;
  };

  const styleSection = (rowNum: number, text: string, lastCol = 14) => {
    ws.mergeCells(rowNum, 2, rowNum, lastCol);
    const cell = ws.getCell(rowNum, 2);
    cell.value = text;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF497AC9' } };
    cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(rowNum).height = 22;
  };

  const styleHeaderRow = (rowNum: number, headers: string[]) => {
    const row = ws.getRow(rowNum);
    row.height = 22;
    headers.forEach((h, idx) => {
      const cell = row.getCell(idx + 2);
      cell.value = h;
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF315BA1' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E9F3' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF315BA1' } },
        bottom: { style: 'thin', color: { argb: 'FF315BA1' } },
        left: { style: 'thin', color: { argb: 'FF94A3B8' } },
        right: { style: 'thin', color: { argb: 'FF94A3B8' } },
      };
    });
  };

  // Banners (rows 2-4)
  const fechas = fechaInicio === fechaFin ? fechaInicio : `${fechaInicio} al ${fechaFin}`;
  styleBanner(2, 'ALCALDÍA DEL MUNICIPIO SILVA - ISMA', false, 13);
  styleBanner(3, 'REPORTE GENERAL DE INGRESOS - DETALLADO POR TRANSACCIONES', false, 11);
  styleBanner(
    4,
    `Fecha de Reporte: ${fechas} | Registros Totales: ${pagosFiltrados.length} | Cajero / Operador: ${cajeroNombre || 'Todos'}`,
    true,
    10
  );

  // Row 6: Editable rate
  ws.getCell(6, 2).value = 'Tasa de Cambio Referencial (Bs. / EUR):';
  ws.getCell(6, 2).font = { name: 'Calibri', size: 10, bold: true };
  ws.mergeCells(6, 2, 6, 3);

  const rateCell = ws.getCell(6, 4);
  rateCell.value = defaultRate;
  rateCell.numFmt = '#,##0.0000';
  rateCell.font = { name: 'Calibri', size: 11, bold: true };
  rateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFCC' } };
  rateCell.alignment = { horizontal: 'right', vertical: 'middle' };
  rateCell.border = thinBorder;

  ws.mergeCells(6, 5, 6, 9);
  ws.getCell(6, 5).value = '*Celda editable (D6): Tasa tomada para la conversión exacta a Euros*';
  ws.getCell(6, 5).font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };

  // Totals
  const totalDebito = debitos.reduce((s, p) => s + (parseFloat(p.monto) || 0), 0);
  const totalTransf = transferencias.reduce((s, p) => {
    const d = parseDet(p);
    return s + (parseFloat(d.monto_conciliado || p.monto) || 0);
  }, 0);
  const totalSaldo = saldos.reduce((s, p) => s + (parseFloat(p.monto) || 0), 0);
  const totalGeneral = totalDebito + totalTransf + totalSaldo;

  // RESUMEN (row 8)
  let r = 8;
  styleSection(r++, 'RESUMEN DE OPERACIONES', 6);
  styleHeaderRow(r++, ['Concepto', 'Transacciones', 'Monto Total (Bs.)', 'Monto Total (EUR)', '']);
  ws.mergeCells(r - 1, 5, r - 1, 6);

  const resumenStart = r;
  const resumenItems = [
    ['Tarjeta de Débito (Punto de Venta)', debitos.length, totalDebito],
    ['Transferencias Bancarias', transferencias.length, totalTransf],
    ['Saldo a Favor', saldos.length, totalSaldo],
  ] as const;

  resumenItems.forEach(([label, count, amt]) => {
    const row = ws.getRow(r);
    row.getCell(2).value = label;
    row.getCell(3).value = count;
    row.getCell(4).value = amt;
    row.getCell(5).value = { formula: `IF($D$6>0, D${r}/$D$6, 0)`, result: defaultRate > 0 ? amt / defaultRate : 0 };
    ws.mergeCells(r, 5, r, 6);

    row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(4).numFmt = '#,##0.00';
    row.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(5).numFmt = '#,##0.00';
    for (let c = 2; c <= 6; c++) row.getCell(c).border = thinBorder;
    r++;
  });

  // Total General row
  const totRow = ws.getRow(r);
  totRow.getCell(2).value = 'TOTAL GENERAL';
  totRow.getCell(3).value = pagosFiltrados.length;
  totRow.getCell(4).value = { formula: `SUM(D${resumenStart}:D${r - 1})`, result: totalGeneral };
  totRow.getCell(5).value = {
    formula: `SUM(E${resumenStart}:E${r - 1})`,
    result: defaultRate > 0 ? totalGeneral / defaultRate : 0,
  };
  ws.mergeCells(r, 5, r, 6);
  for (let c = 2; c <= 6; c++) {
    const cell = totRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E9F3' } };
    cell.border = thinBorder;
  }
  totRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
  totRow.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
  totRow.getCell(4).numFmt = '#,##0.00';
  totRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
  totRow.getCell(5).numFmt = '#,##0.00';
  r += 2;

  // SECTION: DEBITO
  styleSection(r++, 'TRANSACCIONES DE PUNTO DE VENTA (DÉBITO) - VISTA DETALLADA', 12);
  styleHeaderRow(r++, [
    '#',
    'Fecha',
    'Tipo',
    'Concepto del Pago',
    'Cajero / Operador',
    'Contribuyente (RIF / Razón Social)',
    'Recibo Sistema',
    'Aprobación',
    'Lote',
    'Monto (Bs.)',
    'Monto (EUR)',
  ]);

  debitos.forEach((p, i) => {
    const det = parseDet(p);
    const recs = Array.isArray(det.recibos) ? det.recibos : [];
    const monto = parseFloat(p.monto) || 0;
    const row = ws.getRow(r);
    const vals = [
      i + 1,
      safeDateStr(p.created_at),
      'Debito',
      getConceptoPago(p, det),
      det.cajero || det.origen || '-',
      getContribLabel(p),
      recs[0] || p.referencia || '-',
      det.aprobacion || '-',
      det.lote || '-',
      monto,
      { formula: `IF($D$6>0, K${r}/$D$6, 0)`, result: defaultRate > 0 ? monto / defaultRate : 0 },
    ];
    vals.forEach((v, idx) => {
      const cell = row.getCell(idx + 2);
      cell.value = v as any;
      cell.font = { name: 'Calibri', size: 10 };
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: idx === 3 || idx === 5 ? 'left' : idx >= 9 ? 'right' : 'center',
        vertical: 'middle',
      };
      if (idx >= 9) cell.numFmt = '#,##0.00';
    });
    r++;
  });

  // Total Debito
  ws.mergeCells(r, 2, r, 10);
  const debTot = ws.getRow(r);
  debTot.getCell(2).value = `Total Items: ${debitos.length}`;
  debTot.getCell(11).value = totalDebito;
  debTot.getCell(12).value = {
    formula: `IF($D$6>0, K${r}/$D$6, 0)`,
    result: defaultRate > 0 ? totalDebito / defaultRate : 0,
  };
  for (let c = 2; c <= 12; c++) {
    const cell = debTot.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E9F3' } };
    cell.border = thinBorder;
  }
  debTot.getCell(11).numFmt = '#,##0.00';
  debTot.getCell(11).alignment = { horizontal: 'right', vertical: 'middle' };
  debTot.getCell(12).numFmt = '#,##0.00';
  debTot.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' };
  r += 2;

  // SECTION: TRANSFERENCIAS
  styleSection(r++, 'TRANSFERENCIAS REGISTRADAS EN EL SISTEMA (CON CONCEPTO Y OPERADOR)', 14);
  styleHeaderRow(r++, [
    '#',
    'Conciliado',
    'Registro',
    'Tipo',
    'Concepto del Pago',
    'Cajero / Operador',
    'Contribuyente (RIF / Razón Social)',
    'Recibo Sistema',
    'Banco',
    'Referencia',
    'Banco Destino',
    'Monto (Bs.)',
    'Monto (EUR)',
  ]);

  transferencias.forEach((p, i) => {
    const det = parseDet(p);
    const recs = Array.isArray(det.recibos) ? det.recibos : [];
    const isConciliado = p.estado === 'Aprobado' || p.estado === 'Con Diferencia';
    const concDate = isConciliado ? safeDateStr(p.created_at) : '-';
    const regDate = safeDateStr(
      det.fecha_registro || (isConciliado && det.fecha_transaccion ? det.fecha_transaccion : p.created_at)
    );
    const monto = parseFloat(det.monto_conciliado || p.monto) || 0;
    const row = ws.getRow(r);
    const vals = [
      i + 1,
      concDate,
      regDate,
      p.tipo || 'Transferencia',
      getConceptoPago(p, det),
      det.cajero || det.origen || '-',
      getContribLabel(p),
      recs[0] || '-',
      p.banco || '-',
      p.referencia || '-',
      det.banco_destino || det.banco_receptor || '-',
      monto,
      { formula: `IF($D$6>0, M${r}/$D$6, 0)`, result: defaultRate > 0 ? monto / defaultRate : 0 },
    ];
    vals.forEach((v, idx) => {
      const cell = row.getCell(idx + 2);
      cell.value = v as any;
      cell.font = { name: 'Calibri', size: 10 };
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: idx === 4 || idx === 6 ? 'left' : idx >= 11 ? 'right' : 'center',
        vertical: 'middle',
      };
      if (idx >= 11) cell.numFmt = '#,##0.00';
    });
    r++;
  });

  // Total Transferencias
  ws.mergeCells(r, 2, r, 12);
  const trTot = ws.getRow(r);
  trTot.getCell(2).value = `Total Items: ${transferencias.length}`;
  trTot.getCell(13).value = totalTransf;
  trTot.getCell(14).value = {
    formula: `IF($D$6>0, M${r}/$D$6, 0)`,
    result: defaultRate > 0 ? totalTransf / defaultRate : 0,
  };
  for (let c = 2; c <= 14; c++) {
    const cell = trTot.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E9F3' } };
    cell.border = thinBorder;
  }
  trTot.getCell(13).numFmt = '#,##0.00';
  trTot.getCell(13).alignment = { horizontal: 'right', vertical: 'middle' };
  trTot.getCell(14).numFmt = '#,##0.00';
  trTot.getCell(14).alignment = { horizontal: 'right', vertical: 'middle' };
  r += 2;

  // SECTION: SALDOS A FAVOR
  if (saldos.length > 0) {
    styleSection(r++, 'SALDOS A FAVOR REGISTRADOS', 10);
    styleHeaderRow(r++, [
      '#',
      'Fecha',
      'Tipo',
      'Concepto del Pago',
      'Cajero / Operador',
      'Contribuyente (RIF / Razón Social)',
      'Aplicado a',
      'Monto (Bs.)',
      'Monto (EUR)',
    ]);

    saldos.forEach((p, i) => {
      const det = parseDet(p);
      const monto = parseFloat(p.monto) || 0;
      const row = ws.getRow(r);
      const vals = [
        i + 1,
        safeDateStr(p.created_at),
        'Saldo a Favor',
        getConceptoPago(p, det),
        det.cajero || det.origen || cajeroNombre || '-',
        getContribLabel(p),
        p.referencia || '-',
        monto,
        { formula: `IF($D$6>0, I${r}/$D$6, 0)`, result: defaultRate > 0 ? monto / defaultRate : 0 },
      ];
      vals.forEach((v, idx) => {
        const cell = row.getCell(idx + 2);
        cell.value = v as any;
        cell.font = { name: 'Calibri', size: 10 };
        cell.border = thinBorder;
        cell.alignment = {
          horizontal: idx === 3 || idx === 5 ? 'left' : idx >= 7 ? 'right' : 'center',
          vertical: 'middle',
        };
        if (idx >= 7) cell.numFmt = '#,##0.00';
      });
      r++;
    });

    ws.mergeCells(r, 2, r, 8);
    const sfTot = ws.getRow(r);
    sfTot.getCell(2).value = `Total Items: ${saldos.length}`;
    sfTot.getCell(9).value = totalSaldo;
    sfTot.getCell(10).value = {
      formula: `IF($D$6>0, I${r}/$D$6, 0)`,
      result: defaultRate > 0 ? totalSaldo / defaultRate : 0,
    };
    for (let c = 2; c <= 10; c++) {
      const cell = sfTot.getCell(c);
      cell.font = { name: 'Calibri', size: 10, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E9F3' } };
      cell.border = thinBorder;
    }
    sfTot.getCell(9).numFmt = '#,##0.00';
    sfTot.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
    sfTot.getCell(10).numFmt = '#,##0.00';
    sfTot.getCell(10).alignment = { horizontal: 'right', vertical: 'middle' };
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const filename = `General_Ingresos_${new Date().getTime()}.xlsx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
};
