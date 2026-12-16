import ExcelJS from 'exceljs';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';

function parseMeta(conv: any): Record<string, any> {
  if (conv?.convenioMeta && typeof conv.convenioMeta === 'object') return conv.convenioMeta;
  if (typeof conv?.documento_url === 'string' && conv.documento_url.startsWith('meta:')) {
    try {
      return JSON.parse(conv.documento_url.slice(5));
    } catch {
      return {};
    }
  }
  return {};
}

function parseMonto(val: any): number {
  return parseFloat(String(val || '0').replace(/[^\d.]/g, '')) || 0;
}

/**
 * Genera y descarga un reporte Excel (.xlsx) detallado de TODOS los convenios registrados,
 * con montos pactados, montos actualizados a tasa BCV vigente, pagos aprobados,
 * cuotas pagadas vs pendientes y saldo pendiente real.
 */
export async function generarReporteDetalladoConveniosExcel(
  tcmmv: number,
  filtroTipo: 'todos' | 'convenios' | 'decretos' = 'todos'
): Promise<number> {
  const { data: convsRaw, error: convErr } = await supabase
    .from('convenios')
    .select('*')
    .order('created_at', { ascending: false });

  if (convErr) throw new Error('Error consultando convenios: ' + convErr.message);

  const esDecretoConv = (c: any) =>
    String(c?.numero || '').toUpperCase().startsWith('DEC-') ||
    String(c?.documento_url || '').includes('"decreto"');

  const convs = (convsRaw || []).filter((c: any) => {
    if (['Eliminado'].includes(String(c.estado || ''))) return false;
    if (filtroTipo === 'decretos') return esDecretoConv(c);
    if (filtroTipo === 'convenios') return !esDecretoConv(c);
    return true;
  });

  // Recolectar identidades únicas para consultar pagos aprobados (proyección liviana sin comprobante_b64)
  const idSet = new Set<string>();
  convs.forEach((c: any) => {
    if (c.identidad) {
      idSet.add(String(c.identidad));
      idSet.add(String(c.identidad).replace(/-/g, '').toUpperCase());
    }
  });
  const idList = Array.from(idSet);

  const pagosById = new Map<string, any[]>();
  for (let i = 0; i < idList.length; i += 40) {
    const chunk = idList.slice(i, i + 40);
    const { data: pagosChunk } = await supabase
      .from('pagos_reportados')
      .select(
        'id, identidad, monto, referencia, estado, tipo, created_at, cuotas:detalles->cuotas, convenio_numero:detalles->>convenio_numero, cuota_pagada:detalles->>cuota_pagada, tipo_pago:detalles->>tipo_pago, concepto:detalles->>concepto'
      )
      .in('identidad', chunk)
      .in('estado', ['Aprobado', 'Conciliado']);

    for (const p of pagosChunk || []) {
      const norm = String(p.identidad || '').replace(/-/g, '').toUpperCase();
      if (!pagosById.has(norm)) pagosById.set(norm, []);
      pagosById.get(norm)!.push(p);
    }
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'ISMA — Sistema de Gestión de Aseo Urbano';
  wb.created = new Date();

  const ws = wb.addWorksheet('Reporte Convenios');

  // Título
  ws.mergeCells('A1:S1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `REPORTE DETALLADO DE CONVENIOS Y DECRETOS — AL ${new Date().toLocaleDateString('es-VE')} (Tasa BCV: Bs. ${(tcmmv || 0).toFixed(2)})`;
  titleCell.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;

  const headers = [
    'N° Convenio',
    'Tipo',
    'RIF / Cédula',
    'Contribuyente',
    'Inmueble',
    'Fecha Inicio',
    'Modalidad',
    'Frecuencia',
    'Estado',
    'Cuotas Pactadas',
    'Cuota Inicial (Bs.)',
    'Monto Pactado (Bs.)',
    'Tasa Pactada',
    'Total Actualizado BCV (Bs.)',
    'Total Pagado Aprob. (Bs.)',
    'Cuotas Pagadas',
    'Cuotas Pendientes',
    'Saldo Pendiente BCV (Bs.)',
    'Período Amparado',
  ];

  const headerRow = ws.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  let sumPactado = 0;
  let sumActualizado = 0;
  let sumPagado = 0;
  let sumPendiente = 0;

  for (const conv of convs) {
    const meta = parseMeta(conv);
    const totalBase = parseMonto(conv.monto_total);
    const isFraccionadoMeta =
      meta.tipo_pago === 'fraccionado' ||
      (parseFloat(String(meta.pago_inicial || '0')) > 0 && conv.frecuencia !== 'Única');
    const isContado =
      !isFraccionadoMeta &&
      (conv.frecuencia === 'Única' ||
        conv.cuotas === '1' ||
        conv.cuotas === 1 ||
        meta.tipo_pago === 'contado');
    const nCuotas = isContado ? 1 : parseInt(String(conv.cuotas || '1')) || 1;
    const isSolvente = ['Solvente', 'Pagado', 'Liquidado', 'Condonado'].includes(
      String(conv.estado || '')
    );
    const isAnulado = ['Anulado', 'Rechazado', 'Cancelado', 'Reversado'].includes(
      String(conv.estado || '')
    );
    const tasaPactada = parseFloat(String(meta.tasa_aplicada || conv.tasa_bcv || '0')) || 0;
    const indexar = (base: number, pagada: boolean) =>
      !pagada && !isAnulado && tasaPactada > 0 && tcmmv > 0
        ? parseFloat(((base / tasaPactada) * tcmmv).toFixed(2))
        : parseFloat(base.toFixed(2));

    const normId = String(conv.identidad || '').replace(/-/g, '').toUpperCase();
    const userPagos = pagosById.get(normId) || [];

    // Identificar cuotas pagadas y monto total pagado asociado a este convenio
    const cuotasPagadasSet = new Set<string>();
    let totalPagadoConv = 0;
    for (const p of userPagos) {
      const cList = Array.isArray(p.cuotas) ? p.cuotas : [];
      const matchesByCuota = cList.some(
        (cq: any) =>
          String(cq.convId) === String(conv.id) ||
          String(cq.convId) === String(conv.numero) ||
          String(cq.numeroConv) === String(conv.numero)
      );
      const matchesByNum =
        p.convenio_numero === conv.numero ||
        String(p.referencia || '').includes(String(conv.numero || '___'));

      if (matchesByCuota || matchesByNum) {
        totalPagadoConv += parseMonto(p.monto);
        for (const cq of cList) {
          if (
            String(cq.convId) === String(conv.id) ||
            String(cq.convId) === String(conv.numero) ||
            String(cq.numeroConv) === String(conv.numero)
          ) {
            cuotasPagadasSet.add(`${conv.id}_${cq.cuotaId}`);
          }
        }
        if (
          p.tipo_pago === 'contado' ||
          p.cuota_pagada === 'Total' ||
          String(p.concepto || '').toLowerCase().includes('contado')
        ) {
          cuotasPagadasSet.add(`${conv.id}_1`);
        }
        if (
          String(p.cuota_pagada || '').toLowerCase().includes('inicial') ||
          String(p.concepto || '').toLowerCase().includes('inicial')
        ) {
          cuotasPagadasSet.add(`${conv.id}_0`);
        }
      }
    }

    const pagoIniBase =
      parseFloat(String(meta.pago_inicial || '0')) ||
      (nCuotas > 1 ? totalBase * 0.25 : totalBase);
    const cuotaRestBase =
      nCuotas > 1 ? Math.max(0, (totalBase - pagoIniBase) / nCuotas) : totalBase;

    let cuotasPagadasCount = 0;
    let cuotasPendientesCount = 0;
    let totalActualizadoConv = 0;
    let saldoPendienteConv = 0;

    if (isAnulado) {
      totalActualizadoConv = totalBase;
      saldoPendienteConv = 0;
    } else if (isContado) {
      const pag = isSolvente || cuotasPagadasSet.has(`${conv.id}_1`);
      const m = indexar(totalBase, pag);
      totalActualizadoConv = m;
      if (pag) {
        cuotasPagadasCount = 1;
      } else {
        cuotasPendientesCount = 1;
        saldoPendienteConv = m;
      }
    } else {
      // Cuota inicial
      const iniPag = isSolvente || cuotasPagadasSet.has(`${conv.id}_0`);
      const mIni = indexar(pagoIniBase, iniPag);
      totalActualizadoConv += mIni;
      if (!iniPag) {
        saldoPendienteConv += mIni;
      }
      // Cuotas mensuales 1..N
      for (let m = 1; m <= nCuotas; m++) {
        const pag = isSolvente || cuotasPagadasSet.has(`${conv.id}_${m}`);
        const mVal = indexar(cuotaRestBase, pag);
        totalActualizadoConv += mVal;
        if (pag) cuotasPagadasCount++;
        else {
          cuotasPendientesCount++;
          saldoPendienteConv += mVal;
        }
      }
    }

    if (!isAnulado) {
      sumPactado += totalBase;
      sumActualizado += totalActualizadoConv;
      sumPagado += totalPagadoConv;
      sumPendiente += saldoPendienteConv;
    }

    const row = ws.addRow([
      conv.numero || '',
      String(conv.numero || '').startsWith('DEC-') ? 'Decreto' : 'Convenio Ordinario',
      conv.identidad || '',
      String(conv.contribuyente || '').trim(),
      meta.codigo_inmueble || 'General',
      conv.inicio || String(conv.created_at || '').slice(0, 10),
      isContado ? 'Contado' : 'Fraccionado',
      conv.frecuencia || (isContado ? 'Única' : 'Mensual'),
      conv.estado || 'Activo',
      nCuotas,
      isContado ? totalBase : parseFloat(pagoIniBase.toFixed(2)),
      parseFloat(totalBase.toFixed(2)),
      tasaPactada > 0 ? tasaPactada : '—',
      parseFloat(totalActualizadoConv.toFixed(2)),
      parseFloat(totalPagadoConv.toFixed(2)),
      isContado ? (cuotasPagadasCount ? 'Contado Pagado' : '0') : `${cuotasPagadasCount} de ${nCuotas}${cuotasPagadasSet.has(`${conv.id}_0`) || isSolvente ? ' (+Inicial)' : ''}`,
      cuotasPendientesCount,
      parseFloat(saldoPendienteConv.toFixed(2)),
      meta.periodo_decreto || (meta.meses_amparados ? `${meta.meses_amparados} meses` : '—'),
    ]);

    [11, 12, 14, 15, 18].forEach((colIdx) => {
      row.getCell(colIdx).numFmt = '#,##0.00';
      row.getCell(colIdx).alignment = { horizontal: 'right' };
    });
    row.getCell(10).alignment = { horizontal: 'center' };
    row.getCell(17).alignment = { horizontal: 'center' };
  }

  // Fila de Totales
  const totalRow = ws.addRow([
    'TOTALES (Activos / Solventes)',
    `${convs.length} convenios`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    parseFloat(sumPactado.toFixed(2)),
    '',
    parseFloat(sumActualizado.toFixed(2)),
    parseFloat(sumPagado.toFixed(2)),
    '',
    '',
    parseFloat(sumPendiente.toFixed(2)),
    '',
  ]);
  totalRow.height = 22;
  totalRow.eachCell((cell, colNumber) => {
    cell.font = { bold: true, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    if ([12, 14, 15, 18].includes(colNumber)) {
      cell.numFmt = '#,##0.00';
      cell.alignment = { horizontal: 'right' };
    }
  });

  // Anchos de columna
  const widths = [16, 18, 15, 34, 14, 13, 13, 12, 13, 14, 18, 18, 13, 22, 20, 20, 15, 22, 28];
  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Reporte_Detallado_Convenios_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return convs.length;
}

/**
 * Elimina un convenio/decreto solicitando Clave Master + Nota/Motivo obligatorio,
 * verifica los pagos aprobados realizados por el contribuyente para ese convenio,
 * marca como Pagado únicamente los meses cubiertos por lo pagado y reasigna
 * automáticamente como Pendiente todos los meses que NO han sido pagados.
 */
export async function eliminarConvenioConReasignacion(
  conv: any
): Promise<{
  ok: boolean;
  cancelled?: boolean;
  mesesPagados: number;
  mesesPendientes: number;
  totalPagadoBs: number;
  motivo?: string;
}> {
  const password = window.prompt(
    `⚠️ ELIMINAR CONVENIO ${conv.numero}\nContribuyente: ${conv.contribuyente} (${conv.identidad})\n\nAl eliminar este convenio se reasignarán automáticamente como PENDIENTES los meses que no hayan sido cubiertos con pagos aprobados.\n\nIngrese la Clave Master para confirmar:`
  );
  if (password === null) return { ok: false, cancelled: true, mesesPagados: 0, mesesPendientes: 0, totalPagadoBs: 0 };
  if (password.trim() !== 'Omar..') {
    alert('Clave master incorrecta. No autorizado para eliminar convenios.');
    return { ok: false, cancelled: true, mesesPagados: 0, mesesPendientes: 0, totalPagadoBs: 0 };
  }

  const notaMotivo = window.prompt(
    `Ingrese la NOTA / MOTIVO de eliminación del convenio ${conv.numero} (OBLIGATORIO):\nEjemplo: "Contribuyente incumplió cuotas / Convenio cargado con error / Solicitud de anulación":`
  );
  if (notaMotivo === null) return { ok: false, cancelled: true, mesesPagados: 0, mesesPendientes: 0, totalPagadoBs: 0 };
  const notaTrim = notaMotivo.trim();
  if (notaTrim.length < 4) {
    alert('Debe escribir una nota o motivo válido (mínimo 4 caracteres) para eliminar el convenio.');
    return { ok: false, cancelled: true, mesesPagados: 0, mesesPendientes: 0, totalPagadoBs: 0 };
  }

  const meta = parseMeta(conv);
  const idRaw = String(conv.identidad || '').trim();
  const idClean = idRaw.replace(/-/g, '').toUpperCase();
  const idVariants = Array.from(new Set([idRaw, idClean].filter(Boolean)));
  const codInm = meta.codigo_inmueble || '';

  // 1. Consultar pagos aprobados asociados a este convenio
  let totalPagadoBs = 0;
  if (idVariants.length > 0) {
    const { data: pagosC } = await supabase
      .from('pagos_reportados')
      .select(
        'id, monto, referencia, estado, cuotas:detalles->cuotas, convenio_numero:detalles->>convenio_numero'
      )
      .in('identidad', idVariants)
      .in('estado', ['Aprobado', 'Conciliado']);

    for (const p of pagosC || []) {
      const cList = Array.isArray((p as any).cuotas) ? (p as any).cuotas : [];
      const matchCuota = cList.some(
        (cq: any) =>
          String(cq.convId) === String(conv.id) ||
          String(cq.convId) === String(conv.numero) ||
          String(cq.numeroConv) === String(conv.numero)
      );
      const matchNum =
        (p as any).convenio_numero === conv.numero ||
        String(p.referencia || '').includes(String(conv.numero || '___'));
      if (matchCuota || matchNum) {
        totalPagadoBs += parseMonto(p.monto);
      }
    }
  }

  // 2. Buscar todas las facturas refinanciadas de este contribuyente (filtrando por inmueble si aplica)
  let facQuery = supabase
    .from('facturas')
    .select('id, referencia, emision, monto, estado')
    .in('identidad', idVariants)
    .eq('estado', 'Refinanciado')
    .order('emision', { ascending: true });

  const { data: facsRefRaw } = await facQuery;
  let facsRef = facsRefRaw || [];

  if (codInm && codInm.length > 2 && codInm.toLowerCase() !== 'principal') {
    const codClean = codInm.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const matched = facsRef.filter((f: any) =>
      String(f.referencia || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().includes(codClean)
    );
    if (matched.length > 0) facsRef = matched;
  }

  // 3. Reasignar meses: los más antiguos cubiertos por totalPagadoBs quedan Pagado; el resto vuelve a Pendiente
  let dineroDisponible = totalPagadoBs;
  const idsPagados: any[] = [];
  const idsPendientes: any[] = [];
  const refsPendientes: string[] = [];

  for (const fac of facsRef) {
    const montoFac = parseMonto(fac.monto);
    if (dineroDisponible > 0.01 && montoFac > 0 && dineroDisponible + 0.01 >= montoFac) {
      idsPagados.push(fac.id);
      dineroDisponible = parseFloat((dineroDisponible - montoFac).toFixed(2));
    } else {
      idsPendientes.push(fac.id);
      refsPendientes.push(fac.referencia);
    }
  }

  if (idsPagados.length > 0) {
    await supabase.from('facturas').update({ estado: 'Pagado' }).in('id', idsPagados);
  }
  if (idsPendientes.length > 0) {
    await supabase.from('facturas').update({ estado: 'Pendiente' }).in('id', idsPendientes);
  }

  // 4. Desactivar banderas de convenio/decreto en inmuebles
  if (meta.inmueble_id) {
    await supabase
      .from('inmuebles')
      .update({ convenio_activo: false, decreto_activo: false })
      .eq('id', meta.inmueble_id);
  } else if (idVariants.length > 0) {
    await supabase
      .from('inmuebles')
      .update({ convenio_activo: false, decreto_activo: false })
      .in('identidad', idVariants);
  }

  // 5. Eliminar el registro del convenio
  const { error: delErr } = await supabase.from('convenios').delete().eq('id', conv.id);
  if (delErr) {
    throw new Error('Error eliminando convenio: ' + delErr.message);
  }

  // 6. Registrar en Auditoría (CRÍTICA)
  const operador =
    (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Administrador';
  await logAudit(
    'ELIMINAR_CONVENIO',
    {
      numero_convenio: conv.numero,
      identidad: conv.identidad,
      contribuyente: conv.contribuyente,
      inmueble: codInm || 'General',
      monto_pactado: conv.monto_total,
      total_pagado_aprobado_bs: parseFloat(totalPagadoBs.toFixed(2)),
      meses_cubiertos_pagados: idsPagados.length,
      meses_reasignados_pendiente: idsPendientes.length,
      referencias_pendientes: refsPendientes.slice(0, 30),
      motivo_eliminacion: notaTrim,
      autorizado_por: 'Clave Master',
      operador,
      texto: `Eliminó convenio ${conv.numero} (${conv.identidad}). Reasignados ${idsPendientes.length} mes(es) a Pendiente y ${idsPagados.length} cubiertos como Pagado. Motivo: ${notaTrim}`,
    },
    'CONVENIO'
  );

  return {
    ok: true,
    mesesPagados: idsPagados.length,
    mesesPendientes: idsPendientes.length,
    totalPagadoBs: parseFloat(totalPagadoBs.toFixed(2)),
    motivo: notaTrim,
  };
}
