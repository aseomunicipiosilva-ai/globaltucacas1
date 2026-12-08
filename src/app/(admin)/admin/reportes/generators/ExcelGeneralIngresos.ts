import * as XLSX from 'xlsx-js-style';
import { saveAs } from 'file-saver';

export const generarGeneralIngresosExcel = (
  pagosFiltrados: any[], 
  cajeroNombre: string, 
  fechaInicio: string, 
  fechaFin: string,
  contribuyentes: any[] = []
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
        try { det = JSON.parse(det); } catch { return {}; }
      }
    }
    return det && typeof det === 'object' ? det : {};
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
  function isDebito(p: any) { return p.tipo === 'Debito' || p.tipo === 'REC' || p.tipo === 'Punto de Venta'; }
  function isSaldo(p: any) { return p.tipo === 'Saldo a Favor'; }

  function getConceptoPago(p: any, det: any): string {
    const conceptos: string[] = [];
    const add = (label: string) => { if (!conceptos.includes(label)) conceptos.push(label); };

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
      const sStr = typeof s === 'string' ? s : `${s?.referencia || ''} ${s?.tipo || ''} ${s?.descripcion || ''}`;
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

  const debitos = pagosFiltrados.filter(p => isDebito(p));
  const transferencias = pagosFiltrados.filter(p => !isDebito(p) && !isSaldo(p));
  const saldos = pagosFiltrados.filter(p => isSaldo(p));

  const defaultRate = 976.9007;
  const wb = XLSX.utils.book_new();

  // STYLES
  const TITLE_STYLE = {
    font: { bold: true, color: { rgb: "FFFFFF" }, sz: 12 },
    fill: { fgColor: { rgb: "315ba1" } },
    alignment: { horizontal: "right", vertical: "center" }
  };
  const SUBTITLE_STYLE = {
    font: { color: { rgb: "FFFFFF" }, sz: 10, italic: true },
    fill: { fgColor: { rgb: "315ba1" } },
    alignment: { horizontal: "right", vertical: "center" }
  };
  const SECTION_STYLE = {
    font: { bold: true, color: { rgb: "FFFFFF" }, sz: 11 },
    fill: { fgColor: { rgb: "497ac9" } }, // Slightly lighter blue
    alignment: { horizontal: "left", vertical: "center" }
  };
  const HEADER_STYLE = {
    font: { bold: true, color: { rgb: "315ba1" }, sz: 10 },
    fill: { fgColor: { rgb: "e2e9f3" } },
    alignment: { horizontal: "center", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "000000" } },
      bottom: { style: "thin", color: { rgb: "000000" } },
      left: { style: "thin", color: { rgb: "000000" } },
      right: { style: "thin", color: { rgb: "000000" } }
    }
  };
  const CELL_STYLE = {
    font: { sz: 10 },
    alignment: { horizontal: "center", vertical: "center" },
    border: {
      bottom: { style: "hair", color: { rgb: "cccccc" } },
      left: { style: "thin", color: { rgb: "000000" } },
      right: { style: "thin", color: { rgb: "000000" } }
    }
  };
  const MONEY_STYLE = {
    ...CELL_STYLE,
    alignment: { horizontal: "right", vertical: "center" },
    numFmt: "#,##0.00"
  };
  const EDITABLE_STYLE = {
    font: { bold: true, color: { rgb: "000000" }, sz: 11 },
    fill: { fgColor: { rgb: "ffffcc" } },
    alignment: { horizontal: "right", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "000000" } },
      bottom: { style: "thin", color: { rgb: "000000" } },
      left: { style: "thin", color: { rgb: "000000" } },
      right: { style: "thin", color: { rgb: "000000" } }
    },
    numFmt: "#,##0.0000"
  };

  const wsData: any[][] = [];
  const merges: any[] = [];

  // ROW 1: Margin
  wsData.push([]); 

  // ROW 2: Header 1
  wsData.push([{ v: "", s: TITLE_STYLE }, { v: "ALCALDÍA DEL MUNICIPIO SILVA - ISMA", s: TITLE_STYLE }]);
  merges.push({ s: { r: 1, c: 1 }, e: { r: 1, c: 13 } });

  // ROW 3: Header 2
  wsData.push([{ v: "", s: TITLE_STYLE }, { v: "REPORTE GENERAL DE INGRESOS - DETALLADO POR TRANSACCIONES", s: TITLE_STYLE }]);
  merges.push({ s: { r: 2, c: 1 }, e: { r: 2, c: 13 } });

  // ROW 4: Header 3
  const fechas = fechaInicio === fechaFin ? fechaInicio : `${fechaInicio} al ${fechaFin}`;
  wsData.push([{ v: "", s: SUBTITLE_STYLE }, { v: `Fecha de Reporte: ${fechas} | Registros Totales: ${pagosFiltrados.length} | Cajero / Operador: ${cajeroNombre || 'Todos'}`, s: SUBTITLE_STYLE }]);
  merges.push({ s: { r: 3, c: 1 }, e: { r: 3, c: 13 } });

  // ROW 5: Empty
  wsData.push([]);

  // ROW 6: Tasa
  wsData.push([
    "", 
    { v: "Tasa de Cambio Referencial (Bs. / EUR):", s: { font: { bold: true } } }, 
    { v: defaultRate, t: 'n', s: EDITABLE_STYLE }, 
    { v: "*Celda editable: Tasa tomada para la conversión exacta a Euros*", s: { font: { italic: true, color: { rgb: "666666" } } } }
  ]);
  merges.push({ s: { r: 5, c: 3 }, e: { r: 5, c: 6 } }); // Merge the text cell

  // ROW 7: Empty
  wsData.push([]);

  // RESUMEN
  wsData.push([{ v: "", s: SECTION_STYLE }, { v: "RESUMEN DE OPERACIONES", s: SECTION_STYLE }]);
  merges.push({ s: { r: 7, c: 1 }, e: { r: 7, c: 12 } });

  wsData.push([
    "", 
    { v: "Concepto", s: HEADER_STYLE }, 
    { v: "Transacciones", s: HEADER_STYLE }, 
    { v: "Monto Total (Bs.)", s: HEADER_STYLE }, 
    { v: "Monto Total (EUR)", s: HEADER_STYLE }
  ]);
  
  const totalDebito = debitos.reduce((s, p) => s + (parseFloat(p.monto) || 0), 0);
  const totalTransf = transferencias.reduce((s, p) => { const d = parseDet(p); return s + (parseFloat(d.monto_conciliado || p.monto) || 0); }, 0);
  const totalSaldo = saldos.reduce((s, p) => s + (parseFloat(p.monto) || 0), 0);
  const totalGeneral = totalDebito + totalTransf + totalSaldo;

  const rowBaseBs = wsData.length;
  wsData.push(["", { v: "Tarjeta de Débito (Punto de Venta)", s: CELL_STYLE }, { v: debitos.length, s: CELL_STYLE }, { v: totalDebito, t: 'n', s: MONEY_STYLE }, { v: totalDebito / defaultRate, t: 'n', f: `IF($C$6>0, D${rowBaseBs + 1}/$C$6, 0)`, s: MONEY_STYLE }]);
  wsData.push(["", { v: "Transferencias Bancarias", s: CELL_STYLE }, { v: transferencias.length, s: CELL_STYLE }, { v: totalTransf, t: 'n', s: MONEY_STYLE }, { v: totalTransf / defaultRate, t: 'n', f: `IF($C$6>0, D${rowBaseBs + 2}/$C$6, 0)`, s: MONEY_STYLE }]);
  wsData.push(["", { v: "Saldo a Favor", s: CELL_STYLE }, { v: saldos.length, s: CELL_STYLE }, { v: totalSaldo, t: 'n', s: MONEY_STYLE }, { v: totalSaldo / defaultRate, t: 'n', f: `IF($C$6>0, D${rowBaseBs + 3}/$C$6, 0)`, s: MONEY_STYLE }]);
  
  wsData.push([
    "", 
    { v: "TOTAL GENERAL", s: { ...CELL_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: pagosFiltrados.length, s: { ...CELL_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { t: 'n', f: `SUM(D${rowBaseBs + 1}:D${rowBaseBs + 3})`, s: { ...MONEY_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: totalGeneral / defaultRate, t: 'n', f: `SUM(E${rowBaseBs + 1}:E${rowBaseBs + 3})`, s: { ...MONEY_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }
  ]);
  
  wsData.push([]);

  // DEBITOS
  let curRow = wsData.length;
  wsData.push([{ v: "", s: SECTION_STYLE }, { v: "TRANSACCIONES DE PUNTO DE VENTA (DÉBITO) - VISTA DETALLADA CON CAJERO Y SISTEMA", s: SECTION_STYLE }]);
  merges.push({ s: { r: curRow, c: 1 }, e: { r: curRow, c: 13 } });

  wsData.push([
    "", 
    { v: "#", s: HEADER_STYLE }, 
    { v: "Fecha", s: HEADER_STYLE }, 
    { v: "Tipo", s: HEADER_STYLE }, 
    { v: "Concepto del Pago", s: HEADER_STYLE },
    { v: "Cajero / Operador", s: HEADER_STYLE }, 
    { v: "Contribuyente (RIF / Nombre)", s: HEADER_STYLE }, 
    { v: "Recibo Sistema", s: HEADER_STYLE }, 
    { v: "Aprobación", s: HEADER_STYLE }, 
    { v: "Lote", s: HEADER_STYLE }, 
    { v: "Monto (Bs.)", s: HEADER_STYLE }, 
    { v: "Monto (EUR)", s: HEADER_STYLE }
  ]);
  
  debitos.forEach((p, i) => {
    const det = parseDet(p);
    const recs = Array.isArray(det.recibos) ? det.recibos : [];
    const date = safeDateStr(p.created_at);
    const monto = parseFloat(p.monto) || 0;
    const rIdx = wsData.length + 1;
    wsData.push([
      "", 
      { v: i + 1, s: CELL_STYLE }, 
      { v: date, s: CELL_STYLE }, 
      { v: "Debito", s: CELL_STYLE }, 
      { v: getConceptoPago(p, det), s: { ...CELL_STYLE, alignment: { horizontal: "left" } } },
      { v: det.cajero || det.origen || '-', s: CELL_STYLE }, 
      { v: getContribLabel(p), s: { ...CELL_STYLE, alignment: { horizontal: "left" } } },
      { v: recs[0] || p.referencia || '-', s: CELL_STYLE }, 
      { v: det.aprobacion || '-', s: CELL_STYLE }, 
      { v: det.lote || '-', s: CELL_STYLE }, 
      { v: monto, t: 'n', s: MONEY_STYLE }, 
      { t: 'n', f: `IF($C$6>0, K${rIdx}/$C$6, 0)`, s: MONEY_STYLE }
    ]);
  });
  
  wsData.push([
    "", 
    { v: `Total Items: ${debitos.length}`, s: { ...CELL_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: totalDebito, t: 'n', s: { ...MONEY_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: totalDebito / defaultRate, t: 'n', f: `IF($C$6>0, K${wsData.length + 1}/$C$6, 0)`, s: { ...MONEY_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }
  ]);
  merges.push({ s: { r: wsData.length - 1, c: 1 }, e: { r: wsData.length - 1, c: 9 } });
  wsData.push([]);

  // TRANSFERENCIAS
  curRow = wsData.length;
  wsData.push([{ v: "", s: SECTION_STYLE }, { v: "TRANSFERENCIAS REGISTRADAS EN EL SISTEMA (VISTA DE PANTALLA COMPLETA CON OPERADOR / CAJERO)", s: SECTION_STYLE }]);
  merges.push({ s: { r: curRow, c: 1 }, e: { r: curRow, c: 13 } });

  wsData.push([
    "", 
    { v: "#", s: HEADER_STYLE }, 
    { v: "Conciliado", s: HEADER_STYLE }, 
    { v: "Registro", s: HEADER_STYLE }, 
    { v: "Tipo", s: HEADER_STYLE }, 
    { v: "Concepto del Pago", s: HEADER_STYLE },
    { v: "Cajero / Operador", s: HEADER_STYLE }, 
    { v: "Contribuyente (RIF / Razón Social)", s: HEADER_STYLE }, 
    { v: "Recibo Sistema", s: HEADER_STYLE }, 
    { v: "Banco", s: HEADER_STYLE }, 
    { v: "Referencia", s: HEADER_STYLE }, 
    { v: "Banco Destino", s: HEADER_STYLE }, 
    { v: "Monto (Bs.)", s: HEADER_STYLE }, 
    { v: "Monto (EUR)", s: HEADER_STYLE }
  ]);
  
  transferencias.forEach((p, i) => {
    const det = parseDet(p);
    const recs = Array.isArray(det.recibos) ? det.recibos : [];
    const isConciliado = p.estado === 'Aprobado' || p.estado === 'Con Diferencia';
    const concDate = isConciliado ? safeDateStr(p.created_at) : '-';
    const regDate = safeDateStr(det.fecha_registro || (isConciliado && det.fecha_transaccion ? det.fecha_transaccion : p.created_at));
    const monto = parseFloat(det.monto_conciliado || p.monto) || 0;
    const rIdx = wsData.length + 1;
    wsData.push([
      "", 
      { v: i + 1, s: CELL_STYLE }, 
      { v: concDate, s: CELL_STYLE }, 
      { v: regDate, s: CELL_STYLE }, 
      { v: p.tipo || "Transferencia", s: CELL_STYLE }, 
      { v: getConceptoPago(p, det), s: { ...CELL_STYLE, alignment: { horizontal: "left" } } },
      { v: det.cajero || det.origen || '-', s: CELL_STYLE }, 
      { v: getContribLabel(p), s: { ...CELL_STYLE, alignment: { horizontal: "left" } } },
      { v: recs[0] || '-', s: CELL_STYLE }, 
      { v: p.banco || '-', s: CELL_STYLE }, 
      { v: p.referencia || '-', s: CELL_STYLE }, 
      { v: det.banco_destino || det.banco_receptor || '-', s: CELL_STYLE }, 
      { v: monto, t: 'n', s: MONEY_STYLE },
      { t: 'n', f: `IF($C$6>0, M${rIdx}/$C$6, 0)`, s: MONEY_STYLE }
    ]);
  });
  
  wsData.push([
    "", 
    { v: `Total Items: ${transferencias.length}`, s: { ...CELL_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: totalTransf, t: 'n', s: { ...MONEY_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
    { v: totalTransf / defaultRate, t: 'n', f: `IF($C$6>0, M${wsData.length + 1}/$C$6, 0)`, s: { ...MONEY_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }
  ]);
  merges.push({ s: { r: wsData.length - 1, c: 1 }, e: { r: wsData.length - 1, c: 11 } });
  wsData.push([]);

  // SALDOS
  if (saldos.length > 0) {
    curRow = wsData.length;
    wsData.push([{ v: "", s: SECTION_STYLE }, { v: "SALDOS A FAVOR REGISTRADOS", s: SECTION_STYLE }]);
    merges.push({ s: { r: curRow, c: 1 }, e: { r: curRow, c: 13 } });

    wsData.push([
      "", 
      { v: "#", s: HEADER_STYLE }, 
      { v: "Fecha", s: HEADER_STYLE }, 
      { v: "Tipo", s: HEADER_STYLE }, 
      { v: "Concepto del Pago", s: HEADER_STYLE },
      { v: "Cajero / Operador", s: HEADER_STYLE }, 
      { v: "Contribuyente (RIF / Razón Social)", s: HEADER_STYLE }, 
      { v: "Aplicado a", s: HEADER_STYLE }, 
      { v: "Monto (Bs.)", s: HEADER_STYLE }, 
      { v: "Monto (EUR)", s: HEADER_STYLE }
    ]);
    
    saldos.forEach((p, i) => {
      const det = parseDet(p);
      const date = safeDateStr(p.created_at);
      const monto = parseFloat(p.monto) || 0;
      const rIdx = wsData.length + 1;
      wsData.push([
        "", 
        { v: i + 1, s: CELL_STYLE }, 
        { v: date, s: CELL_STYLE }, 
        { v: "Saldo a Favor", s: CELL_STYLE }, 
        { v: getConceptoPago(p, det), s: { ...CELL_STYLE, alignment: { horizontal: "left" } } },
        { v: det.cajero || det.origen || cajeroNombre || '-', s: CELL_STYLE }, 
        { v: getContribLabel(p), s: { ...CELL_STYLE, alignment: { horizontal: "left" } } },
        { v: p.referencia || '-', s: CELL_STYLE }, 
        { v: monto, t: 'n', s: MONEY_STYLE },
        { t: 'n', f: `IF($C$6>0, I${rIdx}/$C$6, 0)`, s: MONEY_STYLE }
      ]);
    });
    
    wsData.push([
      "", 
      { v: `Total Items: ${saldos.length}`, s: { ...CELL_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
      { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
      { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
      { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
      { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
      { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
      { v: "", s: { ...CELL_STYLE, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
      { v: totalSaldo, t: 'n', s: { ...MONEY_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }, 
      { v: totalSaldo / defaultRate, t: 'n', f: `IF($C$6>0, I${wsData.length + 1}/$C$6, 0)`, s: { ...MONEY_STYLE, font: { bold: true }, fill: { fgColor: { rgb: "e2e9f3" } } } }
    ]);
    merges.push({ s: { r: wsData.length - 1, c: 1 }, e: { r: wsData.length - 1, c: 7 } });
  }

  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!merges'] = merges;
  ws['!cols'] = [
    { wch: 2 }, { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 28 }, { wch: 28 }, { wch: 20 }, { wch: 46 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 22 }, { wch: 18 }, { wch: 18 }
  ];
  
  XLSX.utils.book_append_sheet(wb, ws, "General de Ingresos");
  const filename = `General_Ingresos_${new Date().getTime()}.xlsx`;
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, filename);
};
