import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

const PAGOS_LIGHT_COLS = [
  'id', 'identidad', 'monto', 'banco', 'referencia', 'tipo', 'estado', 'created_at',
  'cajero:detalles->>cajero',
  'usuario_det:detalles->>usuario',
  'operador:detalles->>operador',
  'origen:detalles->>origen',
  'analista:detalles->>analista',
  'banco_destino:detalles->>banco_destino',
  'banco_receptor:detalles->>banco_receptor',
  'banco_origen:detalles->>banco_origen',
  'banco_emisor:detalles->>banco_emisor',
  'monto_conciliado:detalles->>monto_conciliado',
  'recibos:detalles->recibos',
  'servicios:detalles->servicios',
  'tala_poda:detalles->tala_poda',
  'cuotas:detalles->cuotas',
  'fecha_banco:detalles->>fecha_banco',
  'fecha_registro:detalles->>fecha_registro',
  'fecha_transaccion:detalles->>fecha_transaccion',
  'aprobacion:detalles->>aprobacion',
  'lote:detalles->>lote',
  'saldo_favor:detalles->>saldo_favor',
  'concepto:detalles->>concepto',
  'convenio_numero:detalles->>convenio_numero',
  'decreto:detalles->>decreto',
].join(', ');

export async function GET() {
  try {
    const CHUNK_SIZE = 250;
    let allRows: any[] = [];
    let from = 0;

    while (true) {
      let data: any[] | null = null;
      let lastErr: any = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await supabase
          .from('pagos_reportados')
          .select(PAGOS_LIGHT_COLS)
          .order('created_at', { ascending: false })
          .range(from, from + CHUNK_SIZE - 1);
        if (!res.error) {
          data = res.data;
          lastErr = null;
          break;
        }
        lastErr = res.error;
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
      }

      if (lastErr || !data || data.length === 0) break;
      const mapped = data.map((p: any) => ({
        id: p.id,
        identidad: p.identidad,
        monto: p.monto,
        banco: p.banco,
        referencia: p.referencia,
        tipo: p.tipo,
        estado: p.estado,
        created_at: p.created_at,
        detalles: {
          cajero: p.cajero || '',
          usuario: p.usuario_det || '',
          operador: p.operador || '',
          origen: p.origen || '',
          analista: p.analista || '',
          banco_destino: p.banco_destino || '',
          banco_receptor: p.banco_receptor || '',
          banco_origen: p.banco_origen || '',
          banco_emisor: p.banco_emisor || '',
          monto_conciliado: p.monto_conciliado || '',
          recibos: Array.isArray(p.recibos) ? p.recibos : [],
          servicios: Array.isArray(p.servicios) ? p.servicios : [],
          tala_poda: Array.isArray(p.tala_poda) ? p.tala_poda : [],
          cuotas: Array.isArray(p.cuotas) ? p.cuotas : [],
          fecha_banco: p.fecha_banco || '',
          fecha_registro: p.fecha_registro || p.created_at || '',
          fecha_transaccion: p.fecha_transaccion || '',
          aprobacion: p.aprobacion || '',
          lote: p.lote || '',
          saldo_favor: Number(p.saldo_favor) || 0,
          concepto: p.concepto || '',
          convenio_numero: p.convenio_numero || '',
          decreto: p.decreto || '',
        },
      }));
      allRows = allRows.concat(mapped);
      if (data.length < CHUNK_SIZE) break;
      from += CHUNK_SIZE;
    }

    return NextResponse.json({ success: true, pagos: allRows, total: allRows.length });
  } catch (error: any) {
    console.error('Error in /api/pagos-reportados:', error);
    return NextResponse.json({ success: false, error: error.message || 'Error fetching pagos' }, { status: 500 });
  }
}
