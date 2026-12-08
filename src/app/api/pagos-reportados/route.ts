import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

function parseAndStripDetalles(raw: any, createdAt: string = ''): any {
  let det: any = raw;
  // Handle single or double-stringified JSON stored in jsonb/text column
  for (let i = 0; i < 2; i++) {
    if (typeof det === 'string') {
      try {
        det = JSON.parse(det);
      } catch {
        det = {};
        break;
      }
    }
  }
  if (!det || typeof det !== 'object') det = {};

  const cajeroVal = det.cajero || det.usuario || det.operador || det.origen || det.analista || '';

  return {
    cajero: cajeroVal,
    usuario: det.usuario || '',
    operador: det.operador || '',
    origen: det.origen || '',
    analista: det.analista || '',
    banco_destino: det.banco_destino || det.banco_receptor || '',
    banco_receptor: det.banco_receptor || det.banco_destino || '',
    banco_origen: det.banco_origen || det.banco_emisor || '',
    banco_emisor: det.banco_emisor || det.banco_origen || '',
    monto_conciliado: det.monto_conciliado || '',
    recibos: Array.isArray(det.recibos) ? det.recibos : [],
    servicios: Array.isArray(det.servicios) ? det.servicios : [],
    tala_poda: Array.isArray(det.tala_poda) ? det.tala_poda : [],
    cuotas: Array.isArray(det.cuotas) ? det.cuotas : [],
    fecha_banco: det.fecha_banco || '',
    fecha_registro: det.fecha_registro || createdAt || '',
    fecha_transaccion: det.fecha_transaccion || '',
    aprobacion: det.aprobacion || '',
    lote: det.lote || '',
    saldo_favor: Number(det.saldo_favor) || 0,
    concepto: det.concepto ? String(det.concepto) : '',
    convenio_numero: det.convenio_numero || '',
    decreto: det.decreto || '',
  };
}

async function fetchDetallesByIds(ids: string[]): Promise<Map<string, any>> {
  const result = new Map<string, any>();
  if (ids.length === 0) return result;

  const BATCH = 50;
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    chunks.push(ids.slice(i, i + BATCH));
  }

  const CONC = 4;
  for (let i = 0; i < chunks.length; i += CONC) {
    const group = chunks.slice(i, i + CONC);
    const responses = await Promise.all(
      group.map((chunk) =>
        supabase
          .from('pagos_reportados')
          .select('id, created_at, detalles')
          .in('id', chunk)
      )
    );
    for (const res of responses) {
      if (!res.error && res.data) {
        for (const row of res.data) {
          result.set(String(row.id), parseAndStripDetalles(row.detalles, row.created_at || ''));
        }
      }
    }
  }
  return result;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const idsParam = searchParams.get('ids');

    // Mode 1: On-demand / background enrichment of specific IDs
    if (idsParam) {
      const ids = idsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 120);
      const detMap = await fetchDetallesByIds(ids);
      const detallesObj: Record<string, any> = {};
      detMap.forEach((v, k) => {
        detallesObj[k] = v;
      });
      return NextResponse.json({ success: true, detalles: detallesObj, count: detMap.size });
    }

    // Mode 2: Fast metadata load (no detalles, no ORDER BY to avoid Postgres timeout)
    let allMeta: any[] = [];
    let from = 0;
    const META_CHUNK = 1000;
    while (true) {
      const { data, error } = await supabase
        .from('pagos_reportados')
        .select('id, identidad, monto, banco, referencia, tipo, estado, created_at')
        .range(from, from + META_CHUNK - 1);
      if (error || !data || data.length === 0) break;
      allMeta = allMeta.concat(data);
      if (data.length < META_CHUNK) break;
      from += META_CHUNK;
    }

    // Sort newest first in JS (instant)
    allMeta.sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );

    const desde = searchParams.get('desde');
    const hasta = searchParams.get('hasta');
    const recentParam = parseInt(searchParams.get('recent') || '150', 10);
    const recentLimit = isNaN(recentParam) ? 150 : Math.min(Math.max(recentParam, 0), 300);

    let idsToEnrich: string[];
    if (desde || hasta) {
      const dStart = desde ? new Date(desde + (desde.length <= 10 ? 'T00:00:00' : '')).getTime() : 0;
      const dEnd = hasta ? new Date(hasta + (hasta.length <= 10 ? 'T23:59:59' : '')).getTime() : Infinity;
      idsToEnrich = allMeta
        .filter((r) => {
          const t = new Date(r.created_at || 0).getTime();
          return t >= dStart && t <= dEnd;
        })
        .slice(0, 300)
        .map((r) => String(r.id));
    } else {
      idsToEnrich = allMeta.slice(0, recentLimit).map((r) => String(r.id));
    }

    const detMap = await fetchDetallesByIds(idsToEnrich);

    const pagos = allMeta.map((p) => {
      const enriched = detMap.get(String(p.id));
      return {
        id: p.id,
        identidad: p.identidad,
        monto: p.monto,
        banco: p.banco,
        referencia: p.referencia,
        tipo: p.tipo,
        estado: p.estado,
        created_at: p.created_at,
        _detLoaded: !!enriched,
        detalles: enriched || {
          cajero: '',
          usuario: '',
          operador: '',
          origen: '',
          analista: '',
          banco_destino: '',
          banco_receptor: '',
          banco_origen: '',
          banco_emisor: '',
          monto_conciliado: '',
          recibos: [],
          servicios: [],
          tala_poda: [],
          cuotas: [],
          fecha_banco: '',
          fecha_registro: p.created_at || '',
          fecha_transaccion: '',
          aprobacion: '',
          lote: '',
          saldo_favor: 0,
          concepto: '',
          convenio_numero: '',
          decreto: '',
        },
      };
    });

    return NextResponse.json({
      success: true,
      pagos,
      total: pagos.length,
      enrichedCount: detMap.size,
    });
  } catch (error: any) {
    console.error('Error in /api/pagos-reportados:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Error fetching pagos' },
      { status: 500 }
    );
  }
}
