'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  Users,
  Target,
  FileDown,
  RefreshCw,
  Loader2,
  BellRing,
  AlertTriangle,
  CheckCircle2,
  UserPlus,
  X,
  Save,
  ChevronLeft,
  ChevronRight,
  Edit3
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

type TipoActividadJornada = '' | 'OFICINA' | 'VISITAS' | 'CENSO' | 'TAQUILLA MÓVIL';

interface DiaJornada {
  fecha: string; // YYYY-MM-DD
  tipoActividad?: TipoActividadJornada;
  sector?: string;
  actividad: string;
  analistas: string[]; // lista de nombres/usuarios asignados
  metaComercios?: number;
  notas?: string;
}

const TIPOS_ACTIVIDAD: { id: Exclude<TipoActividadJornada, ''>; label: string; badgeCls: string }[] = [
  { id: 'OFICINA', label: 'Oficina', badgeCls: 'bg-slate-100 text-slate-700 border-slate-300' },
  { id: 'VISITAS', label: 'Visitas', badgeCls: 'bg-blue-100 text-blue-800 border-blue-300' },
  { id: 'CENSO', label: 'Censo', badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { id: 'TAQUILLA MÓVIL', label: 'Taquilla Móvil', badgeCls: 'bg-purple-100 text-purple-800 border-purple-300' },
];

const inferTipoActividad = (d?: DiaJornada): TipoActividadJornada => {
  if (!d) return '';
  if (d.tipoActividad) return d.tipoActividad;
  const txt = (d.actividad || '').toUpperCase();
  if (!txt) return '';
  if (txt.includes('TAQUILLA')) return 'TAQUILLA MÓVIL';
  if (txt.includes('CENSO')) return 'CENSO';
  if (txt.includes('OFICINA')) return 'OFICINA';
  return 'VISITAS';
};

interface Trabajador {
  id: string | number;
  nombre: string;
  usuario: string;
  rol: string;
}

const CONFIG_ID = 'jornadas_campo_cronograma';

const MESES_ES = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
];

const DIAS_HEADER = ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES'];

// Cronograma precargado de Diciembre 2026 según planificación oficial
const SEED_DICIEMBRE_2026: Record<string, DiaJornada> = {
  // Semana 1 (01/12 al 04/12 — 01/12/2026 es Martes)
  '2026-12-01': { fecha: '2026-12-01', actividad: 'OFICINA/PUNTO INFORMATIVO', analistas: [], metaComercios: 0 },
  '2026-12-02': { fecha: '2026-12-02', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-03': { fecha: '2026-12-03', actividad: 'CASCO CENTRAL', analistas: [], metaComercios: 40 },
  '2026-12-04': { fecha: '2026-12-04', actividad: 'CENSO BOCA DE AROA', analistas: [], metaComercios: 50 },
  // Semana 2 (07/12 al 11/12)
  '2026-12-07': { fecha: '2026-12-07', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-08': { fecha: '2026-12-08', actividad: 'OFICINA/PUNTO INFORMATIVO', analistas: [], metaComercios: 0 },
  '2026-12-09': { fecha: '2026-12-09', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-10': { fecha: '2026-12-10', actividad: 'AV HUGO CHAVEZ / AV LIBERTADOR', analistas: [], metaComercios: 45 },
  '2026-12-11': { fecha: '2026-12-11', actividad: 'CENSO BOCA DE AROA', analistas: [], metaComercios: 50 },
  // Semana 3 (14/12 al 18/12)
  '2026-12-14': { fecha: '2026-12-14', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-15': { fecha: '2026-12-15', actividad: 'MORON CORO', analistas: [], metaComercios: 40 },
  '2026-12-16': { fecha: '2026-12-16', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-17': { fecha: '2026-12-17', actividad: 'CASCO CENTRAL', analistas: [], metaComercios: 40 },
  '2026-12-18': { fecha: '2026-12-18', actividad: 'BOCA DE AROA', analistas: [], metaComercios: 45 },
  // Semana 4 (21/12 al 25/12)
  '2026-12-21': { fecha: '2026-12-21', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-22': { fecha: '2026-12-22', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-23': { fecha: '2026-12-23', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-24': { fecha: '2026-12-24', actividad: '', analistas: [], metaComercios: 0 },
  '2026-12-25': { fecha: '2026-12-25', actividad: '', analistas: [], metaComercios: 0 },
  // Semana 5 (28/12 al 31/12)
  '2026-12-28': { fecha: '2026-12-28', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-29': { fecha: '2026-12-29', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-30': { fecha: '2026-12-30', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-31': { fecha: '2026-12-31', actividad: '', analistas: [], metaComercios: 0 },
};

const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fmtDDMM = (iso: string) => {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
};

// Construye las semanas de un mes dado (Lunes-Viernes + opcional Sábado y/o Domingo)
function buildSemanasDelMes(year: number, monthIdx: number, incluirSabado: boolean, incluirDomingo: boolean) {
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const cols: { dow: number; label: string }[] = [
    { dow: 1, label: 'LUNES' },
    { dow: 2, label: 'MARTES' },
    { dow: 3, label: 'MIÉRCOLES' },
    { dow: 4, label: 'JUEVES' },
    { dow: 5, label: 'VIERNES' },
  ];
  if (incluirSabado) cols.push({ dow: 6, label: 'SÁBADO' });
  if (incluirDomingo) cols.push({ dow: 0, label: 'DOMINGO' });

  const weeks: { label: string; days: (string | null)[] }[] = [];
  let currentWeek: (string | null)[] = cols.map(() => null);
  let hasAnyDay = false;

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthIdx, day);
    const dow = dt.getDay(); // 0=Dom, 1=Lun .. 6=Sab
    // Nueva semana cada Lunes si ya veníamos acumulando días
    if (dow === 1 && hasAnyDay) {
      weeks.push({ label: '', days: currentWeek });
      currentWeek = cols.map(() => null);
      hasAnyDay = false;
    }
    const colIdx = cols.findIndex((c) => c.dow === dow);
    if (colIdx !== -1) {
      currentWeek[colIdx] = toIso(dt);
      hasAnyDay = true;
    }
  }
  if (hasAnyDay) {
    weeks.push({ label: '', days: currentWeek });
  }

  return {
    headers: cols.map((c) => c.label),
    weeks: weeks.map((w, idx) => {
      const valid = w.days.filter(Boolean) as string[];
      const first = valid[0] ? fmtDDMM(valid[0]) : '';
      const last = valid[valid.length - 1] ? fmtDDMM(valid[valid.length - 1]) : '';
      const rango = first && last && first !== last ? `DEL ${first} AL ${last}` : first;
      return {
        label: `SEMANA ${idx + 1} ${rango}`,
        days: w.days
      };
    })
  };
}

export default function JornadasPage() {
  const hoyDate = useMemo(() => new Date(), []);
  const hoyStr = useMemo(() => toIso(hoyDate), [hoyDate]);
  const mananaStr = useMemo(() => {
    const t = new Date(hoyDate);
    t.setDate(t.getDate() + 1);
    return toIso(t);
  }, [hoyDate]);

  const [selectedYear, setSelectedYear] = useState<number>(hoyDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(hoyDate.getMonth()); // 0..11
  const [incluirSabado, setIncluirSabado] = useState<boolean>(false);
  const [incluirDomingo, setIncluirDomingo] = useState<boolean>(false);

  // Mapa fecha (YYYY-MM-DD) -> DiaJornada
  const [diasMap, setDiasMap] = useState<Record<string, DiaJornada>>({});
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  // Modal de edición / asignación de analistas para un día específico
  const [editingFecha, setEditingFecha] = useState<string | null>(null);
  const [editTipoActividad, setEditTipoActividad] = useState<TipoActividadJornada>('');
  const [editSector, setEditSector] = useState('');
  const [editAnalistas, setEditAnalistas] = useState<string[]>([]);
  const [editMeta, setEditMeta] = useState<number>(0);
  const [editNotas, setEditNotas] = useState('');

  const cargarTodo = useCallback(async () => {
    setIsLoading(true);
    try {
      const [cfgRes, trabRes] = await Promise.all([
        supabase.from('sistema_config').select('valor').eq('id', CONFIG_ID).maybeSingle(),
        supabase.from('trabajadores').select('id, nombre, usuario, rol, estado').eq('estado', 'Activo').order('nombre', { ascending: true })
      ]);

      let loadedMap: Record<string, DiaJornada> = {};
      if (cfgRes.data?.valor) {
        try {
          const parsed = typeof cfgRes.data.valor === 'string' ? JSON.parse(cfgRes.data.valor) : cfgRes.data.valor;
          if (parsed && typeof parsed === 'object') loadedMap = parsed;
        } catch {}
      }

      // Si no hay registros de diciembre 2026 aún, precargar el cronograma oficial de diciembre
      const tieneDic2026 = Object.keys(loadedMap).some((k) => k.startsWith('2026-12-'));
      if (!tieneDic2026) {
        loadedMap = { ...SEED_DICIEMBRE_2026, ...loadedMap };
      }

      setDiasMap(loadedMap);

      if (trabRes.data) {
        const list = (trabRes.data as Trabajador[]).filter(
          (t) => t.usuario && !['super', 'catastro', 'hacienda', 'ricardo'].includes(t.usuario.toLowerCase())
        );
        setTrabajadores(list);
      }
    } catch (err) {
      console.error('Error cargando jornadas de campo:', err);
      setDiasMap({ ...SEED_DICIEMBRE_2026 });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const persistirMapa = async (nuevoMapa: Record<string, DiaJornada>) => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('sistema_config')
        .upsert({ id: CONFIG_ID, valor: JSON.stringify(nuevoMapa) });
      if (error) throw error;
      setSaveMsg('Cronograma y analistas guardados correctamente.');
      setTimeout(() => setSaveMsg(''), 3500);
    } catch (err: any) {
      alert('Error guardando cronograma: ' + (err.message || 'Error'));
    } finally {
      setIsSaving(false);
    }
  };

  const abrirEditorDia = (fecha: string) => {
    const existing = diasMap[fecha];
    const tipoInf = inferTipoActividad(existing);
    setEditingFecha(fecha);
    setEditTipoActividad(tipoInf);
    const secInicial = existing?.sector !== undefined
      ? existing.sector
      : (existing?.actividad || '')
          .replace(/^(OFICINA|VISITAS|CENSO|TAQUILLA M[OÓ]VIL)\s*[—\-:]?\s*/i, '')
          .trim();
    setEditSector(secInicial);
    setEditAnalistas(Array.isArray(existing?.analistas) ? [...existing.analistas] : []);
    setEditMeta(Number(existing?.metaComercios || 0));
    setEditNotas(existing?.notas || '');
  };

  const guardarDia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFecha) return;
    const tipoClean = editTipoActividad;
    const secClean = editSector.trim().toUpperCase();
    const actividadTexto = tipoClean
      ? (secClean ? `${tipoClean} — ${secClean}` : tipoClean)
      : secClean;

    const nextMap: Record<string, DiaJornada> = {
      ...diasMap,
      [editingFecha]: {
        fecha: editingFecha,
        tipoActividad: tipoClean,
        sector: secClean,
        actividad: actividadTexto,
        analistas: editAnalistas,
        metaComercios: Number(editMeta) || 0,
        notas: editNotas.trim()
      }
    };
    setDiasMap(nextMap);
    setEditingFecha(null);
    await persistirMapa(nextMap);
  };

  const toggleAnalistaModal = (nombre: string) => {
    setEditAnalistas((prev) =>
      prev.includes(nombre) ? prev.filter((x) => x !== nombre) : [...prev, nombre]
    );
  };

  const { headers: diasHeaderActivos, weeks: semanas } = useMemo(
    () => buildSemanasDelMes(selectedYear, selectedMonth, incluirSabado, incluirDomingo),
    [selectedYear, selectedMonth, incluirSabado, incluirDomingo]
  );
  const mesPrefix = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-`;

  // Alertas automáticas: 1 día antes (MAÑANA) y HOY si tienen jornada programada SIN analistas asignados
  const alertaManana = useMemo(() => {
    const d = diasMap[mananaStr];
    if (d && d.actividad && d.actividad.trim() !== '' && (!d.analistas || d.analistas.length === 0)) {
      return d;
    }
    return null;
  }, [diasMap, mananaStr]);

  const alertaHoy = useMemo(() => {
    const d = diasMap[hoyStr];
    if (d && d.actividad && d.actividad.trim() !== '' && (!d.analistas || d.analistas.length === 0)) {
      return d;
    }
    return null;
  }, [diasMap, hoyStr]);

  // Notificación del navegador (1 día antes) si el usuario concede permisos
  useEffect(() => {
    if (!alertaManana || typeof window === 'undefined' || !('Notification' in window)) return;
    const notifKey = `jornada_notif_${alertaManana.fecha}`;
    if (sessionStorage.getItem(notifKey)) return;

    if (Notification.permission === 'granted') {
      new Notification('⚠️ Jornada de Campo mañana sin analista', {
        body: `Mañana (${fmtDDMM(alertaManana.fecha)}) toca "${alertaManana.actividad}" y aún faltan analistas por asignar.`
      });
      sessionStorage.setItem(notifKey, '1');
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          new Notification('⚠️ Jornada de Campo mañana sin analista', {
            body: `Mañana (${fmtDDMM(alertaManana.fecha)}) toca "${alertaManana.actividad}" y aún faltan analistas por asignar.`
          });
          sessionStorage.setItem(notifKey, '1');
        }
      }).catch(() => {});
    }
  }, [alertaManana]);

  // Estadísticas del mes seleccionado
  const diasDelMesConActividad = useMemo(() => {
    return Object.values(diasMap).filter((d) => d.fecha.startsWith(mesPrefix) && d.actividad.trim() !== '');
  }, [diasMap, mesPrefix]);

  const diasSinAnalistaMes = useMemo(
    () => diasDelMesConActividad.filter((d) => !d.analistas || d.analistas.length === 0),
    [diasDelMesConActividad]
  );

  const diasConAnalistaMes = useMemo(
    () => diasDelMesConActividad.filter((d) => d.analistas && d.analistas.length > 0),
    [diasDelMesConActividad]
  );

  const cambiarMes = (delta: number) => {
    const dt = new Date(selectedYear, selectedMonth + delta, 1);
    setSelectedYear(dt.getFullYear());
    setSelectedMonth(dt.getMonth());
  };

  const exportarCSV = () => {
    const rows = [
      ['Semana', 'Fecha', 'Día', 'Actividad', 'Sector', 'Analistas Asignados', 'Notas'].join(';')
    ];
    semanas.forEach((sem) => {
      sem.days.forEach((iso, idx) => {
        if (!iso) return;
        const d = diasMap[iso];
        rows.push([
          `"${sem.label}"`,
          `"${iso}"`,
          `"${diasHeaderActivos[idx] || ''}"`,
          `"${inferTipoActividad(d) || ''}"`,
          `"${d?.sector || d?.actividad || ''}"`,
          `"${(d?.analistas || []).join(', ') || 'SIN ASIGNAR'}"`,
          `"${(d?.notas || '').replace(/"/g, '""')}"`
        ].join(';'));
      });
    });
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cronograma_Jornadas_${MESES_ES[selectedMonth]}_${selectedYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto p-4 sm:p-6 relative">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-800 uppercase tracking-wide">
              Jornadas de Campo (Censo)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Cronograma mensual por semanas, asignación de analistas y alertas automáticas
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {saveMsg && (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> {saveMsg}
            </span>
          )}
          <div className="flex items-center bg-white border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() => cambiarMes(-1)}
              className="px-2.5 py-2 hover:bg-slate-100 text-slate-600"
              title="Mes anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1.5 text-xs font-black text-slate-800 uppercase min-w-[145px] text-center">
              {MESES_ES[selectedMonth]} {selectedYear}
            </span>
            <button
              type="button"
              onClick={() => cambiarMes(1)}
              className="px-2.5 py-2 hover:bg-slate-100 text-slate-600"
              title="Mes siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={exportarCSV}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <FileDown className="w-4 h-4" /> Exportar Excel/CSV
          </button>

          <button
            type="button"
            onClick={cargarTodo}
            disabled={isLoading}
            className="p-2 bg-white border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refrescar"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* NOTIFICACIÓN AUTOMÁTICA 1 DÍA ANTES (MAÑANA) SI FALTAN ANALISTAS */}
      {alertaManana && (
        <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 animate-pulse">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black uppercase text-amber-900 tracking-wide">
                Aviso 1 día antes — Falta asignar analista para MAÑANA ({fmtDDMM(alertaManana.fecha)})
              </div>
              <p className="text-sm text-amber-800 mt-0.5">
                La jornada de mañana es <strong>{alertaManana.actividad}</strong> y todavía no tiene ningún analista asignado.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => abrirEditorDia(alertaManana.fecha)}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0"
          >
            <UserPlus className="w-4 h-4" /> Asignar Analista Ahora
          </button>
        </div>
      )}

      {/* ALERTA PARA HOY SI FALTA ANALISTA */}
      {alertaHoy && (
        <div className="bg-rose-50 border-2 border-rose-400 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black uppercase text-rose-900 tracking-wide">
                Jornada de HOY ({fmtDDMM(alertaHoy.fecha)}) sin analista asignado
              </div>
              <p className="text-sm text-rose-800 mt-0.5">
                Actividad programada hoy: <strong>{alertaHoy.actividad}</strong>. Asigna el equipo responsable.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => abrirEditorDia(alertaHoy.fecha)}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0"
          >
            <UserPlus className="w-4 h-4" /> Asignar Analista Hoy
          </button>
        </div>
      )}

      {/* TARJETAS RESUMEN */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 flex items-center gap-4">
          <div className="bg-emerald-100 p-3 rounded-xl text-emerald-700">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Jornadas Programadas ({MESES_ES[selectedMonth]})</p>
            <p className="text-2xl font-black text-slate-800">{diasDelMesConActividad.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 flex items-center gap-4">
          <div className={`p-3 rounded-xl ${diasSinAnalistaMes.length > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Días Sin Analista Asignado</p>
            <p className={`text-2xl font-black ${diasSinAnalistaMes.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {diasSinAnalistaMes.length}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 flex items-center gap-4">
          <div className="bg-blue-100 p-3 rounded-xl text-blue-700">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Días con Analista Asignado</p>
            <p className="text-2xl font-black text-emerald-700">{diasConAnalistaMes.length}</p>
          </div>
        </div>
      </div>

      {/* CRONOGRAMA MENSUAL POR SEMANAS (ESTILO TABLA VERDE OFICIAL) */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-300 overflow-hidden">
        {/* Encabezado verde principal del Mes + checks Sábado / Domingo */}
        <div className="bg-[#007a00] text-white py-3 px-4 border-b border-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="hidden sm:block w-48" />
          <div className="font-black tracking-widest text-base sm:text-lg uppercase text-center flex-1">
            {MESES_ES[selectedMonth]} {selectedYear}
          </div>
          <div className="flex items-center gap-3 text-xs font-bold bg-black/20 px-3 py-1.5 rounded-xl border border-white/20">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={incluirSabado}
                onChange={(e) => setIncluirSabado(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-emerald-400"
              />
              Sábado
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={incluirDomingo}
                onChange={(e) => setIncluirDomingo(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-emerald-400"
              />
              Domingo
            </label>
          </div>
        </div>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
            <p className="text-sm">Cargando cronograma...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[820px]">
              <tbody>
                {semanas.map((sem, sIdx) => (
                  <React.Fragment key={sIdx}>
                    {/* Franja verde de la Semana */}
                    <tr>
                      <td
                        colSpan={diasHeaderActivos.length}
                        className="bg-[#007a00] text-white text-center font-black text-xs sm:text-sm py-2 px-4 uppercase tracking-wide border-y border-emerald-900"
                      >
                        {sem.label}
                      </td>
                    </tr>
                    {/* Encabezado días activos */}
                    <tr className="bg-slate-50 border-b border-slate-300">
                      {diasHeaderActivos.map((diaNombre, dIdx) => {
                        const iso = sem.days[dIdx];
                        const isHoy = iso === hoyStr;
                        const isManana = iso === mananaStr;
                        return (
                          <th
                            key={diaNombre}
                            className={`py-2 px-2 text-center text-xs font-black border-r last:border-r-0 border-slate-300 ${
                              isHoy
                                ? 'bg-emerald-100 text-emerald-900'
                                : isManana
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'text-slate-800'
                            }`}
                          >
                            {diaNombre}
                            {iso && (
                              <span className="ml-1.5 text-[10px] font-mono font-bold opacity-75">
                                ({fmtDDMM(iso)})
                              </span>
                            )}
                            {isHoy && <span className="ml-1 text-[9px] bg-emerald-700 text-white px-1.5 py-0.5 rounded">HOY</span>}
                            {isManana && <span className="ml-1 text-[9px] bg-amber-600 text-white px-1.5 py-0.5 rounded">MAÑANA</span>}
                          </th>
                        );
                      })}
                    </tr>
                    {/* Celdas de Actividades y Analistas */}
                    <tr className="border-b border-slate-300">
                      {sem.days.map((iso, dIdx) => {
                        if (!iso) {
                          return (
                            <td
                              key={dIdx}
                              style={{ width: `${100 / diasHeaderActivos.length}%` }}
                              className="p-3 bg-slate-100/70 border-r last:border-r-0 border-slate-300 align-top"
                            />
                          );
                        }
                        const dia = diasMap[iso];
                        const actividad = dia?.actividad?.trim() || '';
                        const analistas = dia?.analistas || [];
                        const faltaAnalista = actividad !== '' && analistas.length === 0;
                        const isAlertaUrgente = faltaAnalista && (iso === mananaStr || iso === hoyStr);

                        return (
                          <td
                            key={iso}
                            onClick={() => abrirEditorDia(iso)}
                            style={{ width: `${100 / diasHeaderActivos.length}%` }}
                            className={`p-3 border-r last:border-r-0 border-slate-300 align-top cursor-pointer transition-colors group ${
                              isAlertaUrgente
                                ? 'bg-amber-50/90 hover:bg-amber-100/80'
                                : actividad
                                  ? 'bg-white hover:bg-emerald-50/50'
                                  : 'bg-slate-50/40 hover:bg-slate-100/70'
                            }`}
                            title="Haz clic para editar actividad o asignar analistas"
                          >
                            <div className="min-h-[78px] flex flex-col justify-between gap-2">
                              <div className="text-center space-y-1">
                                {actividad ? (
                                  <>
                                    {(() => {
                                      const tAct = inferTipoActividad(dia);
                                      const tMeta = TIPOS_ACTIVIDAD.find((x) => x.id === tAct);
                                      return tMeta ? (
                                        <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${tMeta.badgeCls}`}>
                                          {tMeta.label}
                                        </span>
                                      ) : null;
                                    })()}
                                    <div className="text-xs font-extrabold text-slate-800 leading-snug">
                                      {dia?.sector || actividad}
                                    </div>
                                  </>
                                ) : (
                                  <div className="text-[11px] text-slate-300 italic py-2 group-hover:text-slate-500">
                                    + Programar día
                                  </div>
                                )}
                              </div>

                              {actividad && (
                                <div className="pt-1.5 border-t border-slate-100 flex flex-col items-center gap-1">
                                  {analistas.length > 0 ? (
                                    <div className="flex flex-wrap justify-center gap-1">
                                      {analistas.map((an) => (
                                        <span
                                          key={an}
                                          className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold"
                                        >
                                          {an}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                        isAlertaUrgente
                                          ? 'bg-rose-100 text-rose-700 border-rose-300 animate-pulse'
                                          : 'bg-amber-100 text-amber-800 border-amber-200'
                                      }`}
                                    >
                                      <UserPlus className="w-3 h-3" /> Sin analista
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL PARA EDITAR DÍA Y ASIGNAR ANALISTA(S) */}
      {editingFecha && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#007a00] to-emerald-700 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <Edit3 className="w-4 h-4" /> Jornada del {editingFecha}
                </h3>
                <p className="text-xs text-emerald-100 mt-0.5">
                  Define la actividad/sector y asigna los analistas responsables
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingFecha(null)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={guardarDia} className="p-6 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-extrabold uppercase text-slate-600">
                    Actividad de la Jornada *
                  </label>
                  {editTipoActividad && (
                    <button
                      type="button"
                      onClick={() => { setEditTipoActividad(''); setEditSector(''); }}
                      className="text-[11px] font-bold text-slate-400 hover:text-rose-600"
                    >
                      Dejar día libre
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TIPOS_ACTIVIDAD.map((t) => {
                    const active = editTipoActividad === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setEditTipoActividad(t.id)}
                        className={`py-2.5 px-3 rounded-xl text-xs font-black uppercase border-2 transition-all ${
                          active
                            ? 'bg-[#007a00] text-white border-[#007a00] shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1.5">
                  Sector
                </label>
                <input
                  type="text"
                  value={editSector}
                  onChange={(e) => setEditSector(e.target.value)}
                  placeholder="Escriba el sector manualmente..."
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 uppercase focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-extrabold uppercase text-slate-600">
                    Asignar Analista(s) ({editAnalistas.length} seleccionados)
                  </label>
                  {editAnalistas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEditAnalistas([])}
                      className="text-[11px] font-bold text-rose-600 hover:underline"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/40">
                  {trabajadores.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400 text-center">No hay trabajadores activos registrados.</div>
                  ) : (
                    trabajadores.map((t) => {
                      const label = t.nombre || t.usuario;
                      const checked = editAnalistas.includes(label);
                      return (
                        <label
                          key={t.id}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs transition-colors ${
                            checked ? 'bg-emerald-50/80' : 'hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAnalistaModal(label)}
                              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <div>
                              <span className="font-bold text-slate-800">{label}</span>
                              <span className="text-[10px] font-mono text-slate-400 ml-1.5">@{t.usuario}</span>
                            </div>
                          </div>
                          <span className="text-[10px] text-slate-500">{t.rol}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1">
                  Notas / Observaciones (Opcional)
                </label>
                <input
                  type="text"
                  value={editNotas}
                  onChange={(e) => setEditNotas(e.target.value)}
                  placeholder="Punto de encuentro, hora..."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-700 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingFecha(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-[#007a00] hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-4 h-4" />
                  {isSaving ? 'Guardando...' : 'Guardar Jornada'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
