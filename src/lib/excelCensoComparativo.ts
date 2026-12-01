import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export interface NoRegistradoRow {
  id: number | string;
  departamento: 'CATASTRO' | 'HACIENDA';
  origen: string;
  identidad: string;
  contribuyente: string;
  tipo: string;
  actividad: string;
  telefono: string;
  direccion: string;
  is_condominio: boolean;
  cantidad_inmuebles: number;
  created_at: string;
  enAmbos?: boolean;
}

export interface ComparativoResumen {
  catastro: {
    total: number;
    registrados: number;
    noRegistrados: number;
    noRegistradosUnicos: number;
  };
  hacienda: {
    total: number;
    registrados: number;
    noRegistrados: number;
    noRegistradosUnicos: number;
  };
  coincidentesEnAmbos: number;
  totalUnicosNoRegistrados: number;
}

const fmtDateVE = (iso: string) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
};

function styleDetailSheet(
  ws: ExcelJS.Worksheet,
  title: string,
  subtitle: string,
  rows: NoRegistradoRow[],
  headerColorHex: string
) {
  ws.views = [{ state: 'frozen', ySplit: 5 }];

  // Título institucional
  ws.mergeCells('A1:L1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `ISMA - ALCALDÍA DEL MUNICIPIO SILVA (TUCACAS) — ${title}`;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 28;

  // Subtítulo con fecha de emisión y conteo
  ws.mergeCells('A2:L2');
  const subCell = ws.getCell('A2');
  subCell.value = `${subtitle}  |  Total registros: ${rows.length.toLocaleString('es-VE')}  |  Generado: ${new Date().toLocaleString('es-VE')}`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;

  ws.getRow(3).height = 8;

  // Encabezados de tabla (fila 5, dejando fila 4 libre o fila 4 encabezados -> pongamos fila 4 como info y fila 5 encabezados)
  ws.mergeCells('A4:L4');
  const noteCell = ws.getCell('A4');
  noteCell.value = 'Estado en Sistema ISMA: Todos los registros listados a continuación NO figuran actualmente en el padrón oficial de inmuebles/contribuyentes.';
  noteCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF991B1B' } };
  noteCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
  noteCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(4).height = 18;

  const headers = [
    '#',
    'DEPARTAMENTO',
    'ORIGEN CENSO',
    'RIF / CÉDULA',
    'CONTRIBUYENTE / RAZÓN SOCIAL',
    'TIPO',
    'ACTIVIDAD / CLASIFICACIÓN',
    'TELÉFONO / CONTACTO',
    'DIRECCIÓN / DOMICILIO FISCAL',
    'CONDOMINIO',
    'UNIDADES',
    'FECHA DE CENSO',
  ];

  const headerRow = ws.getRow(5);
  headers.forEach((h, idx) => {
    const c = headerRow.getCell(idx + 1);
    c.value = h;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    c.alignment = { vertical: 'middle', horizontal: idx === 0 || idx === 9 || idx === 10 ? 'center' : 'left', wrapText: true };
    c.border = {
      top: { style: 'thin', color: { argb: 'FF0F172A' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });
  headerRow.height = 24;

  // Datos
  rows.forEach((r, idx) => {
    const rowNum = 6 + idx;
    const row = ws.getRow(rowNum);
    const values = [
      idx + 1,
      r.departamento,
      r.origen || `Censo - ${r.departamento}`,
      r.identidad || 'SIN ID',
      r.contribuyente || '—',
      r.tipo || '—',
      r.actividad || '—',
      r.telefono || '—',
      r.direccion || '—',
      r.is_condominio ? 'SÍ' : 'NO',
      r.cantidad_inmuebles || 1,
      fmtDateVE(r.created_at),
    ];

    const isZebra = idx % 2 === 1;
    values.forEach((v, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isZebra ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      cell.border = {
        top: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
      };

      if (colIdx === 0 || colIdx === 9 || colIdx === 10) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: colIdx === 8 };
      }

      // Badge visual para Departamento
      if (colIdx === 1) {
        const isCat = r.departamento === 'CATASTRO';
        cell.font = {
          name: 'Calibri',
          size: 9.5,
          bold: true,
          color: { argb: isCat ? 'FF1D4ED8' : 'FFB45309' },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isCat ? 'FFDBEAFE' : 'FFFEF3C7' },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }

      // Negrita en RIF/Cédula
      if (colIdx === 3) {
        cell.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
      }
    });
    row.height = 19;
  });

  // AutoFilter
  ws.autoFilter = {
    from: { row: 5, column: 1 },
    to: { row: Math.max(5, 5 + rows.length), column: 12 },
  };

  // Anchos de columna
  ws.columns = [
    { width: 7 },   // #
    { width: 15 },  // Departamento
    { width: 26 },  // Origen
    { width: 18 },  // RIF / Cédula
    { width: 34 },  // Contribuyente
    { width: 16 },  // Tipo
    { width: 28 },  // Actividad
    { width: 18 },  // Teléfono
    { width: 42 },  // Dirección
    { width: 13 },  // Condominio
    { width: 11 },  // Unidades
    { width: 22 },  // Fecha
  ];
}

export async function generarExcelCensoComparativo(
  resumen: ComparativoResumen,
  todosNoReg: NoRegistradoRow[],
  soloUnicos: boolean = false
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sistema ISMA - Tucacas';
  wb.created = new Date();

  const catNoReg = todosNoReg.filter((r) => r.departamento === 'CATASTRO');
  const hacNoReg = todosNoReg.filter((r) => r.departamento === 'HACIENDA');

  // ═══════════════════════════════════════════════════════
  // HOJA 1: RESUMEN COMPARATIVO EJECUTIVO
  // ═══════════════════════════════════════════════════════
  const wsRes = wb.addWorksheet('Resumen Comparativo', {
    properties: { tabColor: { argb: 'FF0F4C3A' } },
  });

  wsRes.mergeCells('A1:G1');
  const h1 = wsRes.getCell('A1');
  h1.value = 'INSTITUTO SOCIALISTA MUNICIPAL PARA EL AMBIENTE (ISMA) — MUNICIPIO SILVA';
  h1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  h1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C3A' } };
  h1.alignment = { vertical: 'middle', horizontal: 'center' };
  wsRes.getRow(1).height = 32;

  wsRes.mergeCells('A2:G2');
  const h2 = wsRes.getCell('A2');
  h2.value = 'REPORTE COMPARATIVO: CONTRIBUYENTES CENSADOS POR CATASTRO Y HACIENDA NO REGISTRADOS EN EL SISTEMA';
  h2.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F4C3A' } };
  h2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
  h2.alignment = { vertical: 'middle', horizontal: 'center' };
  wsRes.getRow(2).height = 24;

  wsRes.mergeCells('A3:G3');
  const h3 = wsRes.getCell('A3');
  h3.value = `Fecha de Emisión: ${new Date().toLocaleString('es-VE')}  |  Modo de exportación: ${soloUnicos ? 'Contribuyentes Únicos por RIF/Cédula' : 'Todos los Registros de Censo'}`;
  h3.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  h3.alignment = { vertical: 'middle', horizontal: 'center' };
  wsRes.getRow(3).height = 20;

  wsRes.getRow(4).height = 10;

  // Cabecera de tabla comparativa
  const compHeaders = [
    'DEPARTAMENTO',
    'TOTAL CENSADOS',
    'YA REGISTRADOS EN SISTEMA',
    'NO REGISTRADOS (TOTAL)',
    'NO REGISTRADOS (ÚNICOS)',
    '% BRECHA (SIN REGISTRO)',
    '% COBERTURA EN SISTEMA',
  ];
  const compHdrRow = wsRes.getRow(5);
  compHeaders.forEach((h, i) => {
    const c = compHdrRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    c.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center', wrapText: true };
    c.border = {
      top: { style: 'thin', color: { argb: 'FF0F172A' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });
  compHdrRow.height = 28;

  const totalCensados = resumen.catastro.total + resumen.hacienda.total;
  const totalReg = resumen.catastro.registrados + resumen.hacienda.registrados;
  const totalNoReg = resumen.catastro.noRegistrados + resumen.hacienda.noRegistrados;

  const compData = [
    {
      dep: 'CATASTRO',
      total: resumen.catastro.total,
      reg: resumen.catastro.registrados,
      noReg: resumen.catastro.noRegistrados,
      unicos: resumen.catastro.noRegistradosUnicos,
      bg: 'FFEFF6FF',
      fg: 'FF1D4ED8',
    },
    {
      dep: 'HACIENDA',
      total: resumen.hacienda.total,
      reg: resumen.hacienda.registrados,
      noReg: resumen.hacienda.noRegistrados,
      unicos: resumen.hacienda.noRegistradosUnicos,
      bg: 'FFFFFBEB',
      fg: 'FFB45309',
    },
    {
      dep: 'TOTAL CONSOLIDADO',
      total: totalCensados,
      reg: totalReg,
      noReg: totalNoReg,
      unicos: resumen.totalUnicosNoRegistrados,
      bg: 'FFF1F5F9',
      fg: 'FF0F172A',
      isTotal: true,
    },
  ];

  compData.forEach((item, idx) => {
    const rNum = 6 + idx;
    const row = wsRes.getRow(rNum);
    const pctBrecha = item.total > 0 ? item.noReg / item.total : 0;
    const pctCob = item.total > 0 ? item.reg / item.total : 0;

    const vals = [item.dep, item.total, item.reg, item.noReg, item.unicos, pctBrecha, pctCob];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: item.bg } };
      cell.font = {
        name: 'Calibri',
        size: item.isTotal ? 11 : 10.5,
        bold: item.isTotal || cIdx === 0 || cIdx === 3 || cIdx === 4,
        color: { argb: cIdx === 0 ? item.fg : cIdx === 3 ? 'FFB91C1C' : 'FF0F172A' },
      };
      cell.alignment = { vertical: 'middle', horizontal: cIdx === 0 ? 'left' : 'center' };
      cell.border = {
        top: { style: item.isTotal ? 'medium' : 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: item.isTotal ? 'double' : 'thin', color: { argb: item.isTotal ? 'FF0F172A' : 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (cIdx >= 1 && cIdx <= 4) cell.numFmt = '#,##0';
      if (cIdx >= 5) cell.numFmt = '0.0%';
    });
    row.height = item.isTotal ? 26 : 22;
  });

  // Bloque de indicadores adicionales
  wsRes.getRow(10).height = 12;
  wsRes.mergeCells('A11:G11');
  const kpiHdr = wsRes.getCell('A11');
  kpiHdr.value = 'INDICADORES CLAVE DEL CRUCE DE DATOS';
  kpiHdr.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  kpiHdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
  kpiHdr.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsRes.getRow(11).height = 22;

  const kpis = [
    ['Total contribuyentes únicos censados por Catastro + Hacienda que NO están en el sistema', resumen.totalUnicosNoRegistrados],
    ['Contribuyentes NO registrados que aparecen censados por AMBOS departamentos (Catastro y Hacienda)', resumen.coincidentesEnAmbos],
    ['Registros no registrados provenientes exclusivamente de CATASTRO', resumen.catastro.noRegistrados],
    ['Registros no registrados provenientes exclusivamente de HACIENDA', resumen.hacienda.noRegistrados],
  ];

  kpis.forEach(([label, val], i) => {
    const r = wsRes.getRow(12 + i);
    wsRes.mergeCells(`A${12 + i}:E${12 + i}`);
    wsRes.mergeCells(`F${12 + i}:G${12 + i}`);
    const lc = r.getCell(1);
    lc.value = label;
    lc.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
    lc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC' } };
    lc.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    lc.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FFE2E8F0' } } };

    const vc = r.getCell(6);
    vc.value = val;
    vc.numFmt = '#,##0';
    vc.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F4C3A' } };
    vc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC' } };
    vc.alignment = { vertical: 'middle', horizontal: 'center' };
    vc.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    r.height = 22;
  });

  wsRes.columns = [
    { width: 26 },
    { width: 18 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
  ];

  // ═══════════════════════════════════════════════════════
  // HOJA 2: CONSOLIDADO NO REGISTRADOS (CATASTRO + HACIENDA)
  // ═══════════════════════════════════════════════════════
  const wsAll = wb.addWorksheet('No Registrados - Todos', {
    properties: { tabColor: { argb: 'FFDC2626' } },
  });
  styleDetailSheet(
    wsAll,
    'CONSOLIDADO DE USUARIOS NO REGISTRADOS (CATASTRO + HACIENDA)',
    'Listado completo de contribuyentes censados por Catastro y Hacienda que aún no figuran en el sistema ISMA',
    todosNoReg,
    'FF0F4C3A'
  );

  // ═══════════════════════════════════════════════════════
  // HOJA 3: NO REGISTRADOS - CATASTRO
  // ═══════════════════════════════════════════════════════
  const wsCat = wb.addWorksheet('No Registrados - Catastro', {
    properties: { tabColor: { argb: 'FF2563EB' } },
  });
  styleDetailSheet(
    wsCat,
    'USUARIOS CENSADOS POR CATASTRO NO REGISTRADOS',
    'Contribuyentes empadronados por el departamento de Catastro pendientes de incorporación al sistema',
    catNoReg,
    'FF1D4ED8'
  );

  // ═══════════════════════════════════════════════════════
  // HOJA 4: NO REGISTRADOS - HACIENDA
  // ═══════════════════════════════════════════════════════
  const wsHac = wb.addWorksheet('No Registrados - Hacienda', {
    properties: { tabColor: { argb: 'FFD97706' } },
  });
  styleDetailSheet(
    wsHac,
    'USUARIOS CENSADOS POR HACIENDA NO REGISTRADOS',
    'Contribuyentes fiscalizados/censados por el departamento de Hacienda pendientes de incorporación al sistema',
    hacNoReg,
    'FFB45309'
  );

  const buffer = await wb.xlsx.writeBuffer();
  const fechaTag = new Date().toISOString().split('T')[0];
  saveAs(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Comparativo_No_Registrados_Catastro_Hacienda_${fechaTag}.xlsx`
  );
}
