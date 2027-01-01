import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  aplicarAjusteTarifarioEnero2027,
  CUTOVER_ENERO_2027_UTC_MS,
} from '@/lib/ajusteTarifarioEnero2027';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
// Service role key bypasses RLS — necesario para inserts server-side
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const testMode = searchParams.get('test') === 'true';
  const testSecret = searchParams.get('secret');
  const simDateStr = searchParams.get('simDate'); // ej: 2026-09-30

  // Auth: Bearer token O secret de prueba en query param (o Vercel Cron cuando CRON_SECRET no está definido)
  const authHeader = request.headers.get('authorization');
  const userAgent = (request.headers.get('user-agent') || '').toLowerCase();
  const isVercelCron = request.headers.get('x-vercel-cron') === '1' || userAgent.includes('vercel-cron');
  const cronSecret = process.env.CRON_SECRET || 'test-billing-2026';
  const isAuthorized =
    authHeader === `Bearer ${cronSecret}` ||
    testSecret === cronSecret ||
    (!process.env.CRON_SECRET && isVercelCron);

  if (!isAuthorized) {
    return new Response('Unauthorized', { status: 401 });
  }

  // ── Verificar si hoy es el día correcto para recibir ──
  // Considerar zona horaria de Venezuela (UTC-4) si corre en servidor UTC
  const ahoraUtc = new Date();
  const ahoraVET = new Date(ahoraUtc.getTime() - (4 * 60 * 60 * 1000));
  const vetYear = simDateStr ? new Date(simDateStr + 'T12:00:00Z').getUTCFullYear() : ahoraVET.getUTCFullYear();
  const vetMonth = simDateStr ? new Date(simDateStr + 'T12:00:00Z').getUTCMonth() : ahoraVET.getUTCMonth();
  const vetDay = simDateStr ? new Date(simDateStr + 'T12:00:00Z').getUTCDate() : ahoraVET.getUTCDate();
  const lastDayOfMonth = new Date(Date.UTC(vetYear, vetMonth + 1, 0)).getUTCDate();
  const diaFacturacion = Math.min(30, lastDayOfMonth);

  // Permitir correr en los últimos 2 días del mes o día 1 si no se ha emitido
  const esFinDeMes = vetDay >= diaFacturacion || vetDay === 1;

  if (!testMode && !esFinDeMes) {
    return NextResponse.json({
      skipped: true,
      reason: `Hoy es día ${vetDay}, el día de emisión de recibos es a fin de mes (${diaFacturacion}). No se procesó.`
    });
  }

  if (!testMode && ahoraUtc.getTime() < CUTOVER_ENERO_2027_UTC_MS) {
    return NextResponse.json({
      skipped: true,
      reason: 'Corte de Enero 2027 bloqueado hasta las 12:00:00 AM hora de Venezuela (01/01/2027).'
    });
  }

  try {
    let ajusteRes: any = null;
    if (!testMode && ahoraUtc.getTime() >= CUTOVER_ENERO_2027_UTC_MS) {
      ajusteRes = await aplicarAjusteTarifarioEnero2027(supabase);
    }

    // Obtener tasa TCMMV (EUR oficial) con respaldo en sistema_config
    let tcmmv = 0;
    try {
      const eurRes = await fetch('https://ve.dolarapi.com/v1/euros/oficial', { cache: 'no-store' });
      if (eurRes.ok) {
        const eurData = await eurRes.json();
        tcmmv = Number(eurData?.promedio || 0);
      }
    } catch {}
    if (!tcmmv || tcmmv <= 0) {
      const { data: bcvRow } = await supabase
        .from('sistema_config')
        .select('valor')
        .eq('id', 'tasa_bcv_semanal')
        .maybeSingle();
      tcmmv = parseFloat(String(bcvRow?.valor || '1014.43')) || 1014.43;
    }

    // Si corre el día 1 del mes (00:00 VET = 04:00 UTC) → genera recibos de ESE MISMO mes.
    // Si corre al cierre del mes anterior (días 28-31) → genera recibos del MES SIGUIENTE.
    const mesFacturacionDate = vetDay === 1
      ? new Date(Date.UTC(vetYear, vetMonth, 1))
      : new Date(Date.UTC(vetYear, vetMonth + 1, 1));
    const mesMM = String(mesFacturacionDate.getUTCMonth() + 1).padStart(2, '0');
    const mesYYYY = String(mesFacturacionDate.getUTCFullYear());
    const periodoKey = `${mesMM}-${mesYYYY}`; // ej: 01-2027
    const mesFacturado = mesFacturacionDate.toLocaleString('es-VE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const emisionDate = new Date(Date.UTC(mesFacturacionDate.getUTCFullYear(), mesFacturacionDate.getUTCMonth(), 1)).toISOString().split('T')[0];
    const vencimientoDate = new Date(Date.UTC(mesFacturacionDate.getUTCFullYear(), mesFacturacionDate.getUTCMonth(), 30)).toISOString().split('T')[0];
    const modoTexto = testMode ? ' [MODO PRUEBA]' : '';

    // ── PASO 1: Obtener todos los inmuebles activos de una sola vez ──
    const { data: inmuebles, error: inmueblesError } = await supabase
      .from('inmuebles')
      .select('id, identidad, contribuyente, cod_cont, inmueble, mmv_mes, cant_inmuebles, deuda_mmv')
      .eq('estado', 'Activo')
      .gt('mmv_mes', 0);

    if (inmueblesError) throw inmueblesError;
    if (!inmuebles || inmuebles.length === 0) {
      return NextResponse.json({ success: true, procesados: 0, omitidos: 0, message: 'No hay inmuebles activos' });
    }

    // ── PASO 2: Obtener TODAS las referencias existentes para este período ──
    // Incluye tanto formato nuevo (CM-I-) como viejo (CM-C-) para evitar duplicados
    const todasLasRefs = inmuebles
      .filter((inm: any) => inm.inmueble)
      .map((inm: any) => `CM-${inm.inmueble}-${periodoKey}`);

    // Buscar TODAS las referencias que ya existen para este período
    const { data: existentesNuevo } = await supabase
      .from('facturas')
      .select('referencia, identidad')
      .like('referencia', `%-${periodoKey}`);

    // Buscar referencias en formato viejo (CM-C-{cod_cont}) para el mismo período
    const { data: existentesViejo } = await supabase
      .from('facturas')
      .select('referencia, identidad')
      .like('referencia', `CM-C-%-${periodoKey}`)
      .not('estado', 'eq', 'Pagado');

    // Construir Set de identidades ya cubiertas por recibo vieja CM-C- (1 recibo por contribuyente)
    // Solo aplica si el contribuyente tiene UN SOLO inmueble activo
    const identidadesConFacturaVieja = new Set((existentesViejo || []).map((e: any) => e.identidad));

    // Contar inmuebles activos por identidad (para saber si es multi-local)
    const inmueblesXidentidad: Record<string, number> = {};
    inmuebles.forEach((inm: any) => {
      if ((inm.inmueble || inm.cod_cont) && parseFloat(inm.mmv_mes) > 0) {
        inmueblesXidentidad[inm.identidad] = (inmueblesXidentidad[inm.identidad] || 0) + 1;
      }
    });

    // Detectar contribuyentes multi-inmueble que facturan CONSOLIDADO en 1 solo recibo (según el mes anterior)
    const prevDate = new Date(mesFacturacionDate.getFullYear(), mesFacturacionDate.getMonth() - 1, 1);
    const prevPeriodoKey = `${String(prevDate.getMonth() + 1).padStart(2, '0')}-${prevDate.getFullYear()}`;
    const { data: prevFacturas } = await supabase
      .from('facturas')
      .select('identidad, referencia')
      .like('referencia', `%-${prevPeriodoKey}`);

    const prevRefsById: Record<string, string[]> = {};
    (prevFacturas || []).forEach((pf: any) => {
      if (!pf.identidad || !pf.referencia) return;
      prevRefsById[pf.identidad] = prevRefsById[pf.identidad] || [];
      prevRefsById[pf.identidad].push(pf.referencia);
    });

    const consolidadosRefMap: Record<string, string> = {};
    Object.entries(inmueblesXidentidad).forEach(([id, count]) => {
      if (count > 1 && prevRefsById[id] && prevRefsById[id].length === 1) {
        consolidadosRefMap[id] = prevRefsById[id][0].replace(`-${prevPeriodoKey}`, `-${periodoKey}`);
      }
    });

    const refsExistentes = new Set((existentesNuevo || []).map((e: any) => e.referencia));
    const consolidadosAcum: Record<string, { referencia: string; identidad: string; contribuyente: string; monto: number }> = {};

    // ── PASO 3: Construir batch de recibos nuevas ──
    const facturasNuevas: any[] = [];
    const inmueblesAActualizar: { id: string; nuevaDeudaMmv: number }[] = [];

    for (const inm of inmuebles) {
      if (!inm.inmueble && !inm.cod_cont) continue;
      const cant = parseFloat(inm.cant_inmuebles) || 1;
      const mmv  = parseFloat(inm.mmv_mes) || 0;
      if (mmv <= 0) continue;

      const deudaAgregadaBs = parseFloat((cant * mmv * tcmmv).toFixed(2));
      const nuevaDeudaMmv   = (parseFloat(inm.deuda_mmv) || 0) + (cant * mmv);

      // Si el contribuyente factura consolidado en 1 solo recibo (ej. condominio/centro comercial con hijos), acumular en una sola factura
      if (consolidadosRefMap[inm.identidad]) {
        const refCons = consolidadosRefMap[inm.identidad];
        if (refsExistentes.has(refCons)) continue;
        if (!consolidadosAcum[inm.identidad]) {
          consolidadosAcum[inm.identidad] = {
            referencia: refCons,
            identidad: inm.identidad,
            contribuyente: inm.contribuyente,
            monto: 0
          };
        }
        consolidadosAcum[inm.identidad].monto = parseFloat((consolidadosAcum[inm.identidad].monto + deudaAgregadaBs).toFixed(2));
        inmueblesAActualizar.push({ id: inm.id, nuevaDeudaMmv });
        continue;
      }

      const inmLabel = (inm.inmueble || '').trim();
      const esGenerico = !inmLabel || /^(principal|inmueble\s*\d*|local\s*\d*)$/i.test(inmLabel);
      let refFactura = `CM-${inmLabel}-${periodoKey}`;
      if (esGenerico) {
        const baseCod = (inm.cod_cont || inm.identidad || String(inm.id)).replace(/\s+/g, '');
        const esMulti = (inmueblesXidentidad[inm.identidad] || 0) > 1;
        refFactura = esMulti && inmLabel
          ? `CM-${baseCod}-${inmLabel.replace(/\s+/g, '')}-${periodoKey}`
          : `CM-${baseCod}-${periodoKey}`;
      }

      // Skip si ya existe en formato nuevo CM-I- o por cod_cont
      if (refsExistentes.has(refFactura)) continue;

      // Skip si existe recibo vieja CM-C- Y el contribuyente tiene un solo inmueble
      // (la recibo vieja ya lo cubre todo)
      const esUnicoLocal = (inmueblesXidentidad[inm.identidad] || 0) === 1;
      if (esUnicoLocal && identidadesConFacturaVieja.has(inm.identidad)) continue;

      facturasNuevas.push({
        referencia:    refFactura,
        identidad:     inm.identidad,
        contribuyente: inm.contribuyente,
        monto:         deudaAgregadaBs,
        estado:        'Pendiente',
        emision:       emisionDate,
        vencimiento:   vencimientoDate
      });

      // Agregar al Set para evitar duplicados dentro de la misma ejecución
      refsExistentes.add(refFactura);
      inmueblesAActualizar.push({ id: inm.id, nuevaDeudaMmv });
    }

    // Agregar las facturas consolidadas acumuladas
    Object.values(consolidadosAcum).forEach((c) => {
      if (c.monto > 0 && !refsExistentes.has(c.referencia)) {
        facturasNuevas.push({
          referencia:    c.referencia,
          identidad:     c.identidad,
          contribuyente: c.contribuyente,
          monto:         c.monto,
          estado:        'Pendiente',
          emision:       emisionDate,
          vencimiento:   vencimientoDate
        });
        refsExistentes.add(c.referencia);
      }
    });

    const omitidos = todasLasRefs.length - facturasNuevas.length;

    if (facturasNuevas.length === 0) {
      if (!testMode && periodoKey === '01-2027') {
        await supabase.from('sistema_config').upsert(
          { id: 'corte_completo_enero_2027', valor: { completado: true, fecha: new Date().toISOString(), origen: 'vercel-cron' } },
          { onConflict: 'id' }
        );
      }
      return NextResponse.json({
        success: true,
        message: `Todas las recibos de ${mesFacturado} ya existían.${modoTexto}`,
        procesados: 0,
        omitidos,
        periodo: periodoKey,
        tasa_tcmmv: tcmmv,
        test_mode: testMode
      });
    }

    // ── PASO 4: UPSERT masivo — ignora duplicados automáticamente ──
    const { error: insertError } = await supabase
      .from('facturas')
      .upsert(facturasNuevas, { onConflict: 'referencia', ignoreDuplicates: true });

    if (insertError) throw insertError;

    // ── PASO 5: Actualizar deuda_mmv en paralelo (batch updates) ──
    await Promise.all(
      inmueblesAActualizar.map(({ id, nuevaDeudaMmv }) =>
        supabase.from('inmuebles').update({ deuda_mmv: nuevaDeudaMmv }).eq('id', id)
      )
    );

    if (!testMode && periodoKey === '01-2027') {
      await supabase.from('sistema_config').upsert(
        { id: 'corte_completo_enero_2027', valor: { completado: true, fecha: new Date().toISOString(), origen: 'vercel-cron' } },
        { onConflict: 'id' }
      );
    }

    const montoTotal = facturasNuevas.reduce((s: number, f: any) => s + f.monto, 0);

    // Audit log
    try {
      await supabase.from('audit_logs').insert({
    usuario:  'Sistema (Cron)',
    user_id:  'Sistema (Cron)',
    accion:   'FACTURACION_MENSUAL_AUTOMATICA',
    action:   'FACTURACION_MENSUAL_AUTOMATICA',
    ip_address: '127.0.0.1',
    detalles: `Período: ${mesFacturado}${modoTexto}. Procesados: ${facturasNuevas.length}. Omitidos: ${omitidos}. Monto total: Bs ${montoTotal.toFixed(2)}. Tasa TCMMV: ${tcmmv}`,
    details:  `Período: ${mesFacturado}${modoTexto}. Procesados: ${facturasNuevas.length}. Omitidos: ${omitidos}. Monto total: Bs ${montoTotal.toFixed(2)}. Tasa TCMMV: ${tcmmv}`
      });
    } catch(e) {}

    return NextResponse.json({
      success: true,
      message: `Emisión de recibos mensual completada — ${mesFacturado}${modoTexto}`,
      procesados: facturasNuevas.length,
      omitidos,
      montoTotal,
      periodo: periodoKey,
      tasa_tcmmv: tcmmv,
      ajuste_tarifario: ajusteRes,
      test_mode: testMode,
      sim_date: simDateStr || null
    });

  } catch (error: any) {
    console.error('Error en Cron Billing:', error);
    try {
      await supabase.from('audit_logs').insert({
        usuario:  'Sistema (Cron)',
        user_id:  'Sistema (Cron)',
        accion:   'ERROR_FACTURACION_MENSUAL',
        action:   'ERROR_FACTURACION_MENSUAL',
        ip_address: '127.0.0.1',
        detalles: error.message || 'Error desconocido',
        details:  error.message || 'Error desconocido'
      });
    } catch(e) {}
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
