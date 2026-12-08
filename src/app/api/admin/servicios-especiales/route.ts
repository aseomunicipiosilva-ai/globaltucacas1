import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function GET() {
  try {
    const { data, error } = await supabase
      .from('servicios_especiales')
      .select('*')
      .neq('origen', 'supervisor_ruta')
      .not('referencia', 'ilike', 'VJ-%')
      .not('referencia', 'ilike', 'CALL-%')
      .not('referencia', 'ilike', 'MULTA-%')
      .order('created_at', { ascending: false });

    if (error) {
      // Table may not exist yet
      console.error('Error fetching servicios:', error);
      return NextResponse.json([]);
    }
    const clean = (data || []).filter((s: any) => {
      const ref = String(s.referencia || '').toUpperCase();
      const desc = String(s.descripcion || '').toLowerCase();
      return s.tipo !== 'multa' && !ref.startsWith('CALL-') && !ref.startsWith('VJ-') && !ref.startsWith('MULTA-') && !desc.includes('call center');
    });
    return NextResponse.json(clean);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { tipo, identidad, contribuyente, descripcion, monto, fecha, notas, estado, referencia, origen } = body;

    if (!identidad || !descripcion) {
      return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 });
    }

    const montoNum = monto !== undefined && monto !== null && monto !== '' ? parseFloat(monto) : 0;

    const { data, error } = await supabase
      .from('servicios_especiales')
      .insert([{
        tipo,
        identidad,
        contribuyente,
        descripcion,
        monto: isNaN(montoNum) ? 0 : montoNum,
        fecha,
        notas: notas || '',
        estado: estado || 'Pendiente',
        referencia: referencia || `SRV-${Date.now()}`,
        origen: origen || 'funcionario'
      }])
      .select()
      .single();

    if (error) {
      console.error('Error inserting servicio:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (err) {
    console.error('Error:', err);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
    }

    const { error } = await supabase
      .from('servicios_especiales')
      .delete()
      .eq('id', parseInt(id));

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
