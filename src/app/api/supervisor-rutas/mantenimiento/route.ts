import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const CONFIG_KEY = 'flota_mantenimiento_registros';

export interface MantenimientoRecord {
  id: string;
  tipo_vehiculo: string;
  unidad: string;
  chofer?: string;
  supervisor: string;
  motivo: string;
  tiempo_estimado: string;
  fecha_estimada_salida?: string;
  fecha_reporte: string;
  hora_reporte: string;
  estado: 'En Mantenimiento' | 'Operativo';
  fecha_salida_real?: string;
  cerrado_por?: string;
  created_at: string;
}

async function readRecords(): Promise<MantenimientoRecord[]> {
  const { data, error } = await supabase
    .from('sistema_config')
    .select('valor')
    .eq('id', CONFIG_KEY)
    .maybeSingle();

  if (error || !data?.valor) return [];
  try {
    const parsed = typeof data.valor === 'string' ? JSON.parse(data.valor) : data.valor;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeRecords(records: MantenimientoRecord[]) {
  const { error } = await supabase
    .from('sistema_config')
    .upsert({
      id: CONFIG_KEY,
      valor: JSON.stringify(records)
    });
  if (error) throw error;
}

export async function GET() {
  try {
    const records = await readRecords();
    const sorted = [...records].sort((a, b) => {
      if (a.estado === 'En Mantenimiento' && b.estado !== 'En Mantenimiento') return -1;
      if (a.estado !== 'En Mantenimiento' && b.estado === 'En Mantenimiento') return 1;
      return (b.created_at || '').localeCompare(a.created_at || '');
    });
    return NextResponse.json(sorted);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Error leyendo mantenimientos' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      tipo_vehiculo,
      unidad,
      chofer,
      supervisor,
      motivo,
      tiempo_estimado,
      fecha_estimada_salida
    } = body;

    if (!unidad || !String(unidad).trim()) {
      return NextResponse.json({ error: 'Debe seleccionar o indicar el vehículo/unidad.' }, { status: 400 });
    }
    if (!tiempo_estimado || !String(tiempo_estimado).trim()) {
      return NextResponse.json({ error: 'Debe indicar el tiempo estimado en salir de mantenimiento.' }, { status: 400 });
    }

    const now = new Date();
    const nuevo: MantenimientoRecord = {
      id: `MANT-${Date.now()}`,
      tipo_vehiculo: (tipo_vehiculo || 'Compactadora').trim(),
      unidad: String(unidad).trim(),
      chofer: chofer ? String(chofer).trim() : '',
      supervisor: supervisor ? String(supervisor).trim() : 'Supervisor de Ruta',
      motivo: motivo ? String(motivo).trim() : 'Mantenimiento preventivo / correctivo',
      tiempo_estimado: String(tiempo_estimado).trim(),
      fecha_estimada_salida: fecha_estimada_salida || '',
      fecha_reporte: now.toISOString().split('T')[0],
      hora_reporte: now.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
      estado: 'En Mantenimiento',
      created_at: now.toISOString()
    };

    const records = await readRecords();
    records.unshift(nuevo);
    await writeRecords(records.slice(0, 500));

    try {
      await supabase.from('audit_logs').insert([{
        user_id: nuevo.supervisor,
        action: 'REPORTE_MANTENIMIENTO_VEHICULO',
        ip_address: 'Módulo Supervisor de Ruta',
        details: `Vehículo reportado EN MANTENIMIENTO: ${nuevo.unidad} (${nuevo.tipo_vehiculo}). Tiempo estimado: ${nuevo.tiempo_estimado}${nuevo.fecha_estimada_salida ? ` (Salida est.: ${nuevo.fecha_estimada_salida})` : ''}. Motivo: ${nuevo.motivo}`
      }]);
    } catch {}

    return NextResponse.json(nuevo);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Error guardando mantenimiento' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, estado, cerrado_por } = body;
    if (!id) {
      return NextResponse.json({ error: 'ID de mantenimiento requerido.' }, { status: 400 });
    }

    const records = await readRecords();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: 'Registro no encontrado.' }, { status: 404 });
    }

    const now = new Date();
    records[idx] = {
      ...records[idx],
      estado: estado === 'En Mantenimiento' ? 'En Mantenimiento' : 'Operativo',
      fecha_salida_real: estado === 'En Mantenimiento' ? '' : now.toISOString().split('T')[0],
      cerrado_por: cerrado_por || 'Supervisor de Ruta'
    };

    await writeRecords(records);

    try {
      await supabase.from('audit_logs').insert([{
        user_id: cerrado_por || 'Supervisor de Ruta',
        action: 'SALIDA_MANTENIMIENTO_VEHICULO',
        ip_address: 'Módulo Supervisor de Ruta',
        details: `Vehículo marcado como OPERATIVO: ${records[idx].unidad} (${records[idx].tipo_vehiculo}). Reportado el ${records[idx].fecha_reporte}.`
      }]);
    } catch {}

    return NextResponse.json(records[idx]);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Error actualizando mantenimiento' }, { status: 500 });
  }
}
