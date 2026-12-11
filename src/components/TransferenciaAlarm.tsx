'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import { BellRing, X, CheckCircle, ChevronRight, ChevronLeft, Volume2, VolumeX } from 'lucide-react';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface Alerta {
  id: string;
  key?: string;
  estado?: string;
  identidad: string;
  monto: string;
  banco: string;
  referencia: string;
  created_at: string;
}

export default function TransferenciaAlarm() {
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [visible, setVisible] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [silenced, setSilenced] = useState(false);
  const [connected, setConnected] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem('alarma_widget_collapsed') === '1') {
        setCollapsed(true);
      }
    } catch {}
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('alarma_widget_collapsed', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const seenIds = useRef<Set<string>>(new Set());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const alarmInterval = useRef<NodeJS.Timeout | null>(null);
  const lastCheckRef = useRef<string>(new Date().toISOString());

  // ── Crear y desbloquear AudioContext en la primera interacción del usuario ──
  const unlockAudio = useCallback(() => {
    if (audioUnlocked) return;
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      // Reproducir silencio para desbloquear
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      audioCtxRef.current = ctx;
      setAudioUnlocked(true);
    } catch (e) {
      console.warn('No se pudo desbloquear audio:', e);
    }
  }, [audioUnlocked]);

  // Desbloquear en cualquier interacción del usuario
  useEffect(() => {
    const events = ['click', 'keydown', 'touchstart', 'mousedown'];
    const handler = () => { unlockAudio(); };
    events.forEach(e => document.addEventListener(e, handler, { once: false }));
    return () => events.forEach(e => document.removeEventListener(e, handler));
  }, [unlockAudio]);

  // ── Voz con SpeechSynthesis ──
  const speakAlert = useCallback((texto: string) => {
    if (silenced) return;
    try {
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(texto);
      utter.lang = 'es-VE';
      utter.rate = 0.92;
      utter.pitch = 1.0;
      utter.volume = 1.0;
      // Precargar voces y elegir española
      const setVoice = () => {
        const voces = window.speechSynthesis.getVoices();
        const vozEs = voces.find(v => v.lang.startsWith('es')) || null;
        if (vozEs) utter.voice = vozEs;
        window.speechSynthesis.speak(utter);
      };
      if (window.speechSynthesis.getVoices().length > 0) {
        setVoice();
      } else {
        window.speechSynthesis.onvoiceschanged = setVoice;
      }
    } catch (e) {
      console.warn('SpeechSynthesis no disponible:', e);
    }
  }, [silenced]);

  // ── Reproducir alarma: pitidos + voz ──
  const playAlarm = useCallback((alerta?: Alerta) => {
    if (silenced) return;
    try {
      let ctx = audioCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') ctx.resume();

      const playTone = (freq: number, start: number, dur: number, vol = 0.5) => {
        const osc = ctx!.createOscillator();
        const gain = ctx!.createGain();
        osc.connect(gain);
        gain.connect(ctx!.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx!.currentTime + start);
        gain.gain.setValueAtTime(0, ctx!.currentTime + start);
        gain.gain.linearRampToValueAtTime(vol, ctx!.currentTime + start + 0.02);
        gain.gain.linearRampToValueAtTime(0, ctx!.currentTime + start + dur);
        osc.start(ctx!.currentTime + start);
        osc.stop(ctx!.currentTime + start + dur + 0.05);
      };

      // Pitidos urgentes
      playTone(1046, 0.00, 0.12);
      playTone(784,  0.14, 0.12);
      playTone(1046, 0.40, 0.12);
      playTone(784,  0.54, 0.12);
      playTone(1046, 0.80, 0.12);
      playTone(784,  0.94, 0.12);

      // Voz después de los pitidos
      const montoFmt = alerta
        ? Number(alerta.monto).toLocaleString('es-VE', { minimumFractionDigits: 2 })
        : '';
      const tituloVoz =
        alerta?.estado === 'Por Verificar'
          ? 'Nueva transferencia por conciliar'
          : alerta?.estado === 'Rechazado'
          ? 'Transferencia rechazada'
          : 'Transferencia aprobada';
      const mensaje = alerta
        ? `Atención. ${tituloVoz}. Contribuyente: ${alerta.identidad}. Monto: ${montoFmt} bolívares.`
        : 'Atención. Alerta de conciliación activa.';
      setTimeout(() => speakAlert(mensaje), 1300);
    } catch (e) {
      console.warn('Error reproduciendo alarma:', e);
    }
  }, [silenced, speakAlert]);

  const triggerAlarm = useCallback((pago: Alerta) => {
    const dedupKey = pago.key || `${pago.id}:${pago.estado || 'Aprobado'}`;
    if (seenIds.current.has(dedupKey)) return;
    seenIds.current.add(dedupKey);

    setAlertas(prev => [{ ...pago, key: dedupKey }, ...prev].slice(0, 15));
    setVisible(true);
    setPulsing(true);
    setTimeout(() => setPulsing(false), 3000);

    playAlarm(pago);
    if (alarmInterval.current) clearInterval(alarmInterval.current);
    alarmInterval.current = setInterval(() => playAlarm(pago), 8000);
  }, [playAlarm]);

  const triggerAlarmRef = useRef(triggerAlarm);
  useEffect(() => {
    triggerAlarmRef.current = triggerAlarm;
  }, [triggerAlarm]);

  const stopAlarm = useCallback(() => {
    if (alarmInterval.current) {
      clearInterval(alarmInterval.current);
      alarmInterval.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    setVisible(false);
    stopAlarm();
  }, [stopAlarm]);

  // ── Supabase Realtime (sin filtro para máxima compatibilidad) ──
  useEffect(() => {
    const channel = supabase
      .channel('transferencias-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pagos_reportados' },
        (payload) => {
          const pago = payload.new as any;
          if (!pago) return;
          const esTransf = String(pago.tipo || '').toLowerCase().includes('transferencia');
          const estado = String(pago.estado || '');
          const esAlertable =
            estado === 'Por Verificar' ||
            estado === 'Aprobado' ||
            estado === 'Con Diferencia' ||
            estado === 'Rechazado';
          if (esTransf && esAlertable) {
            triggerAlarmRef.current({
              id: String(pago.id || Date.now()),
              key: `${pago.id}:${estado}`,
              estado,
              identidad: pago.identidad || '---',
              monto: pago.monto || '0',
              banco: pago.banco || 'Transferencia',
              referencia: pago.referencia || '---',
              created_at: pago.created_at || new Date().toISOString(),
            });
          }
        }
      )
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED');
      });

    return () => { supabase.removeChannel(channel); };
  }, []);

  // ── Polling confiable cada 15s por ID:estado (detecta nuevas Por Verificar y recién conciliadas) ──
  useEffect(() => {
    let seeded = false;
    let cancelled = false;

    const fetchRecentTransf = async () => {
      const sinceIso = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
      const { data } = await supabase
        .from('pagos_reportados')
        .select('id, identidad, monto, banco, referencia, tipo, estado, created_at')
        .in('estado', ['Por Verificar', 'Aprobado', 'Con Diferencia', 'Rechazado'])
        .gte('created_at', sinceIso);
      return (data || []).filter((p: any) =>
        String(p.tipo || '').toLowerCase().includes('transferencia')
      );
    };

    const seedInitial = async () => {
      try {
        const rows = await fetchRecentTransf();
        if (cancelled) return;
        rows.forEach((p: any) => seenIds.current.add(`${p.id}:${p.estado}`));
        seeded = true;
      } catch {
        seeded = true;
      }
    };

    const poll = async () => {
      if (!seeded || cancelled) return;
      try {
        const rows = await fetchRecentTransf();
        if (cancelled) return;
        rows.forEach((pago: any) => {
          const estado = String(pago.estado || '');
          const key = `${pago.id}:${estado}`;
          if (!seenIds.current.has(key)) {
            triggerAlarmRef.current({
              id: String(pago.id),
              key,
              estado,
              identidad: pago.identidad || '---',
              monto: pago.monto || '0',
              banco: pago.banco || 'Transferencia',
              referencia: pago.referencia || '---',
              created_at: pago.created_at || new Date().toISOString(),
            });
          }
        });
      } catch {}
    };

    seedInitial();
    const interval = setInterval(poll, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // ── UI ──
  return (
    <>
      {/* Indicador de conexión + botón de silencio (ocultable/desplegable para todos) */}
      <div className={`fixed bottom-4 z-50 flex flex-col items-end gap-2 ${collapsed ? 'right-0' : 'right-4'}`}>
        {collapsed ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`flex items-center justify-center w-6 h-8 rounded-l-full shadow border border-r-0 transition-all ${
              silenced
                ? 'bg-slate-100/90 text-slate-500 border-slate-300 hover:bg-slate-200'
                : 'bg-emerald-50/90 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
            }`}
            title="Desplegar controles de Alarma"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              {/* Botón silenciar/activar */}
              <button
                type="button"
                onClick={() => { setSilenced(s => !s); unlockAudio(); }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow transition-all ${
                  silenced
                    ? 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                    : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                }`}
                title={silenced ? 'Activar alarma' : 'Silenciar alarma'}
              >
                {silenced ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                {silenced ? 'Alarma silenciada' : 'Alarma activa'}
                <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-yellow-400'} animate-pulse`} />
              </button>

              {/* Botón ocultar controles */}
              <button
                type="button"
                onClick={toggleCollapsed}
                className="p-1.5 rounded-full bg-white/90 hover:bg-slate-100 text-slate-500 hover:text-slate-800 border border-slate-200 shadow transition-all"
                title="Ocultar controles de alarma"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Botón probar sonido */}
            <button
              type="button"
              onClick={() => { unlockAudio(); setTimeout(() => playAlarm(undefined), 100); }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-600 hover:bg-blue-100 shadow transition-all"
              title="Probar sonido de alarma"
            >
              <BellRing className="w-3 h-3" /> Probar sonido
            </button>
          </>
        )}

        {/* Badge de alertas pendientes */}
        {alertas.length > 0 && !visible && (
          <button
            type="button"
            onClick={() => { setVisible(true); unlockAudio(); }}
            className="bg-orange-500 hover:bg-orange-600 text-white rounded-full px-3 py-2 shadow-lg flex items-center gap-2 transition-all"
          >
            <BellRing className="w-4 h-4 animate-bounce" />
            <span className="text-xs font-bold">{alertas.length} pendiente{alertas.length > 1 ? 's' : ''}</span>
          </button>
        )}
      </div>

      {/* Panel de alarma */}
      {visible && alertas.length > 0 && (
        <div className="fixed top-4 right-4 z-[9999] w-[400px] max-w-[95vw]">
          <div className={`rounded-xl shadow-2xl overflow-hidden border-2 ${pulsing ? 'border-yellow-300' : 'border-orange-400'}`}>
            {/* Header */}
            <div className={`bg-orange-600 px-4 py-3 flex items-center gap-3 ${pulsing ? 'animate-pulse' : ''}`}>
              <div className="bg-white/20 rounded-full p-2">
                <BellRing className="w-5 h-5 text-white animate-bounce" />
              </div>
              <div className="flex-1">
                <div className="font-black text-white text-sm">
                  {alertas[0]?.estado === 'Por Verificar'
                    ? '🔔 NUEVA TRANSFERENCIA POR CONCILIAR'
                    : alertas[0]?.estado === 'Rechazado'
                    ? '❌ TRANSFERENCIA RECHAZADA'
                    : '✅ TRANSFERENCIA APROBADA'}
                </div>
                <div className="text-orange-100 text-[11px]">
                  {alertas[0]?.estado === 'Por Verificar'
                    ? 'Hay una nueva transferencia pendiente de conciliación'
                    : alertas[0]?.estado === 'Rechazado'
                    ? 'Una transferencia fue rechazada en conciliación'
                    : 'La transferencia ha sido conciliada con éxito'}
                </div>
              </div>
              <button onClick={dismiss} className="bg-white/20 hover:bg-white/30 rounded-full p-1.5 transition-colors">
                <X className="w-4 h-4 text-white" />
              </button>
            </div>

            {/* Lista */}
            <div className="bg-white max-h-[280px] overflow-y-auto divide-y divide-orange-50">
              {alertas.map((a, i) => (
                <div key={a.id} className={`px-4 py-3 ${i === 0 ? 'bg-yellow-50' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        {i === 0 && <span className="text-[9px] bg-red-500 text-white rounded px-1.5 py-0.5 font-black shrink-0 animate-pulse">NUEVA</span>}
                        <span className="font-bold text-slate-800 text-sm truncate">{a.identidad}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 space-x-1">
                        <span>{a.banco}</span>
                        <span>·</span>
                        <span className="font-mono font-semibold">Ref: {a.referencia}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-emerald-700 text-sm">Bs. {Number(a.monto).toLocaleString('es-VE', { minimumFractionDigits: 2 })}</div>
                      <div className="text-[10px] text-slate-400">{new Date(a.created_at).toLocaleTimeString('es-VE')}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="bg-orange-50 border-t border-orange-100 px-4 py-2.5 flex items-center justify-between gap-2">
              <a
                href="/admin/estado-cuenta"
                onClick={dismiss}
                className="flex items-center gap-1 text-orange-700 text-xs font-bold hover:text-orange-900 transition-colors"
              >
                Ver detalles <ChevronRight className="w-3 h-3" />
              </a>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => { setSilenced(s => !s); }}
                  className="text-slate-400 hover:text-slate-600 text-[11px] flex items-center gap-1"
                >
                  {silenced ? <><Volume2 className="w-3 h-3" /> Activar</> : <><VolumeX className="w-3 h-3" /> Silenciar</>}
                </button>
                <button
                  onClick={() => { setAlertas([]); dismiss(); }}
                  className="flex items-center gap-1 text-slate-400 hover:text-slate-600 text-[11px]"
                >
                  <CheckCircle className="w-3 h-3" /> Limpiar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
