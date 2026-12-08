'use client';

import { useState, useEffect } from 'react';
import { 
  Phone, 
  PhoneCall, 
  PhoneForwarded, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Plus, 
  User, 
  Search, 
  Calendar, 
  TrendingUp, 
  Award, 
  RefreshCw,
  FileSpreadsheet,
  Download,
  Clock,
  Users,
  Save,
  Target,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  FileText,
  X,
  CheckSquare
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import * as xlsx from 'xlsx';
import {
  generarReporteCallCenterPDF,
  generarReporteCallCenterExcel,
  generarReporteEstadisticoAnalistaPDF,
  AnalistaResumenReporte,
  LlamadaDetalleReporte,
  PagoRecaudadoReporte,
  MorosoAsignadoReporte,
} from '@/lib/reporteCallCenterProfesional';

interface AnalistaRow {
  id: string;
  nombre: string;
  usuario: string;
  rol: string;
  estado: string;
}

interface MorosoRow {
  identidad: string;
  contribuyente: string;
  telefono: string;
  recibosPendientes: number;
  deudaTotal: number;
  mesMasAntiguo: string;
}

interface CallCenterConfig {
  metas: Record<string, { llamadasDiarias: number; cobranzaBs: number }>;
  asignaciones: Record<string, string>; // identidad -> usuario del analista
  excluidos?: string[]; // usuarios excluidos del módulo de Call Center
}

const normUser = (s: string) => (s || '').replace(/^[A-Z]-/, '').trim().toLowerCase();

export default function CallCenterReportView({ onBack }: { onBack?: () => void }) {
  const [activeTab, setActiveTab] = useState<'analistas' | 'morosos' | 'bitacora'>('analistas');
  const [llamadas, setLlamadas] = useState<any[]>([]);
  const [pagosAprobados, setPagosAprobados] = useState<any[]>([]);
  const [analistas, setAnalistas] = useState<AnalistaRow[]>([]);
  const [morosos, setMorosos] = useState<MorosoRow[]>([]);
  const [ccConfig, setCcConfig] = useState<CallCenterConfig>({ metas: {}, asignaciones: {} });
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMorosos, setLoadingMorosos] = useState(false);

  // Rango de fechas para Reporte Profesional por Analista
  const firstOfMonth = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  })();
  const todayIso = new Date().toISOString().split('T')[0];
  const [repFechaDesde, setRepFechaDesde] = useState<string>(firstOfMonth);
  const [repFechaHasta, setRepFechaHasta] = useState<string>(todayIso);
  const [loadingPagos, setLoadingPagos] = useState<boolean>(true);
  const [contribNombreMapState, setContribNombreMapState] = useState<Record<string, string>>({});

  // Modal de Asignación de Metas y Selección de Morosos por Analista
  const [assignModalAnalista, setAssignModalAnalista] = useState<AnalistaRow | null>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [modalFilter, setModalFilter] = useState<'disponibles' | 'asignados' | 'todos'>('disponibles');
  const [modalMetaLlamadas, setModalMetaLlamadas] = useState<number>(30);
  const [modalMetaCobranza, setModalMetaCobranza] = useState<number>(0);
  const [modalSelectedIds, setModalSelectedIds] = useState<Set<string>>(new Set());

  // Modal de Asignación Aleatoria según Meta por Trabajador
  const [showRandomModal, setShowRandomModal] = useState(false);
  const [randomSelectedUsers, setRandomSelectedUsers] = useState<Set<string>>(new Set());

  // Filtros bitácora
  const [search, setSearch] = useState('');
  const [filtroEfectivo, setFiltroEfectivo] = useState<string>('todos');
  const [filtroPago, setFiltroPago] = useState<string>('todos');
  const [metaDiaria, setMetaDiaria] = useState<number>(30); // Meta por defecto: 30 llamadas

  // Filtros morosos
  const [morosoSearch, setMorosoSearch] = useState('');
  const [morosoAnalistaFilter, setMorosoAnalistaFilter] = useState<string>('todos');
  const [morosoPage, setMorosoPage] = useState(1);

  // Formulario de nueva llamada
  const [showModal, setShowModal] = useState(false);
  const [contribuyente, setContribuyente] = useState('');
  const [identidad, setIdentidad] = useState('');
  const [telefono, setTelefono] = useState('');
  const [contactoEfectivo, setContactoEfectivo] = useState<boolean>(true);
  const [logroPago, setLogroPago] = useState<boolean>(false);
  const [montoCompromiso, setMontoCompromiso] = useState<string>('');
  const [fechaCompromiso, setFechaCompromiso] = useState<string>('');
  const [observaciones, setObservaciones] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const currentUser = typeof window !== 'undefined' ? (localStorage.getItem('adminUser') || 'Analista') : 'Analista';

  // Carga rápida y filtrada por período de pagos_reportados (evita escanear meses viejos / statement timeout)
  const cargarPagosPeriodo = async (
    desdeStr: string,
    hastaStr: string,
    nombreMapOverride?: Record<string, string>
  ) => {
    setLoadingPagos(true);
    try {
      const addDaysIso = (ymd: string, delta: number, endOfDay = false) => {
        const d = new Date((ymd || todayIso) + 'T12:00:00Z');
        if (isNaN(d.getTime())) return endOfDay ? '2099-12-31T23:59:59Z' : '2025-01-01T00:00:00Z';
        d.setUTCDate(d.getUTCDate() + delta);
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${day}T${endOfDay ? '23:59:59Z' : '00:00:00Z'}`;
      };

      const desdeIso = desdeStr ? addDaysIso(desdeStr, -10, false) : '2025-01-01T00:00:00Z';
      const hastaIso = hastaStr ? addDaysIso(hastaStr, 2, true) : '2099-12-31T23:59:59Z';

      const fetchPagosWithCols = async (cols: string) => {
        let all: any[] = [];
        let from = 0;
        const chunkSize = 250;
        while (true) {
          let data: any[] | null = null;
          let lastErr: any = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            const res = await supabase
              .from('pagos_reportados')
              .select(cols)
              .in('estado', ['Aprobado', 'Con Diferencia', 'Rechazado'])
              .gte('created_at', desdeIso)
              .lte('created_at', hastaIso)
              .order('created_at', { ascending: false })
              .range(from, from + chunkSize - 1);
            if (!res.error) {
              data = res.data;
              lastErr = null;
              break;
            }
            lastErr = res.error;
            await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
          }
          if (lastErr) return { ok: false, rows: all };
          if (!data || data.length === 0) break;
          all = all.concat(data);
          if (data.length < chunkSize) break;
          from += chunkSize;
        }
        return { ok: true, rows: all };
      };

      // Intento principal con proyección JSONB (solo 3 campos livianos)
      let resPagos = await fetchPagosWithCols(
        'id, identidad, monto, banco, referencia, tipo, estado, created_at, monto_conciliado:detalles->>monto_conciliado, fecha_registro:detalles->>fecha_registro, fecha_transaccion:detalles->>fecha_transaccion'
      );
      // Fallback ultrarrápido sin detalles si Postgres estuviera bajo carga extrema
      if (!resPagos.ok && resPagos.rows.length === 0) {
        resPagos = await fetchPagosWithCols('id, identidad, monto, banco, referencia, tipo, estado, created_at');
      }

      const nameMap = nombreMapOverride || contribNombreMapState;
      setPagosAprobados(
        (resPagos.rows || []).map((p: any) => ({
          ...p,
          detalles: {
            monto_conciliado: p.monto_conciliado,
            fecha_registro: p.fecha_registro,
            fecha_transaccion: p.fecha_transaccion,
          },
          _contribuyente: nameMap[(p.identidad || '').trim().toUpperCase()] || p.identidad,
        }))
      );
    } catch (e) {
      console.error('Error cargando pagos del período:', e);
    } finally {
      setLoadingPagos(false);
    }
  };

  const cargarTodo = async () => {
    setLoading(true);
    setLoadingMorosos(true);
    try {
      // Helper paginado con reintentos automáticos y tamaño de lote configurable
      const fetchAll = async (
        table: string,
        cols: string,
        filterFn?: (q: any) => any,
        chunkSize = 1000
      ) => {
        let all: any[] = [];
        let from = 0;
        while (true) {
          let data: any[] | null = null;
          let lastErr: any = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            let q = supabase.from(table).select(cols).range(from, from + chunkSize - 1);
            if (filterFn) q = filterFn(q);
            const res = await q;
            if (!res.error) {
              data = res.data;
              lastErr = null;
              break;
            }
            lastErr = res.error;
            await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          }
          if (lastErr || !data || data.length === 0) break;
          all = all.concat(data);
          if (data.length < chunkSize) break;
          from += chunkSize;
        }
        return all;
      };

      const [callsAllRows, trabRes, cfgRes] = await Promise.all([
        fetchAll(
          'servicios_especiales',
          '*',
          (q) => q.ilike('referencia', 'CALL-%').order('created_at', { ascending: false }),
          1000
        ),
        supabase.from('trabajadores').select('id, nombre, usuario, rol, estado').eq('estado', 'Activo').order('nombre', { ascending: true }),
        supabase.from('sistema_config').select('valor').eq('id', 'call_center_config').maybeSingle(),
      ]);

      setLlamadas(callsAllRows || []);
      if (trabRes.data) {
        const list = (trabRes.data as AnalistaRow[]).filter(
          (t) => t.usuario && !['super', 'catastro', 'hacienda', 'ricardo'].includes(t.usuario.toLowerCase())
        );
        if (!list.some((t) => t.usuario.toLowerCase() === 'dzara')) {
          list.unshift({
            id: 'master-dzara',
            nombre: 'David Zara (Master)',
            usuario: 'dzara',
            rol: 'Administrador',
            estado: 'Activo',
          });
        }
        setAnalistas(list);
      }
      if (cfgRes.data?.valor) {
        try {
          const parsed = typeof cfgRes.data.valor === 'string' ? JSON.parse(cfgRes.data.valor) : cfgRes.data.valor;
          setCcConfig({
            metas: parsed?.metas || {},
            asignaciones: parsed?.asignaciones || {},
            excluidos: Array.isArray(parsed?.excluidos) ? parsed.excluidos : [],
          });
        } catch {}
      }

      // Cargar facturas, inmuebles y pagos del período en paralelo
      const [facsPend, inmsTel] = await Promise.all([
        fetchAll('facturas', 'identidad, contribuyente, monto, emision, estado', (q) => q.in('estado', ['Pendiente', 'Abonado', 'Por Verificar']), 1000),
        fetchAll('inmuebles', 'identidad, telefono, contribuyente', undefined, 1000),
      ]);

      const contribNombreMap: Record<string, string> = {};
      inmsTel.forEach((i: any) => {
        const k = (i.identidad || '').trim().toUpperCase();
        if (k && i.contribuyente && !contribNombreMap[k]) contribNombreMap[k] = i.contribuyente;
      });
      setContribNombreMapState(contribNombreMap);

      await cargarPagosPeriodo(repFechaDesde, repFechaHasta, contribNombreMap);

      const telMap: Record<string, string> = {};
      inmsTel.forEach((i: any) => {
        const k = (i.identidad || '').trim().toUpperCase();
        if (k && i.telefono && !telMap[k]) telMap[k] = i.telefono;
      });

      const morMap: Record<string, MorosoRow> = {};
      facsPend.forEach((f: any) => {
        const idKey = (f.identidad || '').trim().toUpperCase();
        if (!idKey) return;
        const m = parseFloat(String(f.monto || '0').replace(/[^0-9.]/g, '')) || 0;
        if (!morMap[idKey]) {
          morMap[idKey] = {
            identidad: (f.identidad || '').trim(),
            contribuyente: (f.contribuyente || '').trim() || 'Sin nombre',
            telefono: telMap[idKey] || '—',
            recibosPendientes: 0,
            deudaTotal: 0,
            mesMasAntiguo: f.emision || '',
          };
        }
        morMap[idKey].recibosPendientes += 1;
        morMap[idKey].deudaTotal += m;
        if (f.emision && (!morMap[idKey].mesMasAntiguo || f.emision < morMap[idKey].mesMasAntiguo)) {
          morMap[idKey].mesMasAntiguo = f.emision;
        }
      });

      const sortedMorosos = Object.values(morMap).sort((a, b) => b.deudaTotal - a.deudaTotal);
      setMorosos(sortedMorosos);
    } catch (err) {
      console.error('Error cargando datos de call center:', err);
    } finally {
      setLoading(false);
      setLoadingMorosos(false);
    }
  };

  const cargarLlamadas = cargarTodo;

  const guardarConfiguracion = async (nextConfig?: CallCenterConfig) => {
    const cfgToSave = nextConfig || ccConfig;
    setSavingConfig(true);
    setConfigMsg('');
    try {
      const { error } = await supabase
        .from('sistema_config')
        .upsert({ id: 'call_center_config', valor: JSON.stringify(cfgToSave) }, { onConflict: 'id' });
      if (error) throw error;
      setConfigMsg('Metas y asignaciones guardadas correctamente.');
      setTimeout(() => setConfigMsg(''), 3500);
    } catch (err: any) {
      alert('Error guardando metas/asignaciones: ' + (err.message || 'Error desconocido'));
    } finally {
      setSavingConfig(false);
    }
  };

  const updateMetaAnalista = (usuario: string, field: 'llamadasDiarias' | 'cobranzaBs', val: number) => {
    setCcConfig((prev) => ({
      ...prev,
      metas: {
        ...prev.metas,
        [usuario]: {
          llamadasDiarias: prev.metas[usuario]?.llamadasDiarias ?? 30,
          cobranzaBs: prev.metas[usuario]?.cobranzaBs ?? 0,
          [field]: val,
        },
      },
    }));
  };

  const asignarMoroso = (identidadMoroso: string, usuarioAnalista: string) => {
    setCcConfig((prev) => {
      const nextAsig = { ...prev.asignaciones };
      if (!usuarioAnalista) {
        delete nextAsig[identidadMoroso];
        return { ...prev, asignaciones: nextAsig };
      }
      nextAsig[identidadMoroso] = usuarioAnalista;
      const uNorm = normUser(usuarioAnalista);
      const totalAsignados = morosos.filter((m) => normUser(nextAsig[m.identidad] || '') === uNorm).length;
      const metaPrev = prev.metas[usuarioAnalista] || { llamadasDiarias: 0, cobranzaBs: 0 };
      const nextMetas =
        totalAsignados > (metaPrev.llamadasDiarias || 0)
          ? {
              ...prev.metas,
              [usuarioAnalista]: { ...metaPrev, llamadasDiarias: totalAsignados },
            }
          : prev.metas;
      return { ...prev, metas: nextMetas, asignaciones: nextAsig };
    });
  };

  const excluidosSet = new Set((ccConfig.excluidos || []).map((u) => normUser(u)));
  const analistasVisibles = analistas.filter((a) => !excluidosSet.has(normUser(a.usuario)));
  const analistasExcluidos = analistas.filter((a) => excluidosSet.has(normUser(a.usuario)));

  const quitarAnalistaCallCenter = async (a: AnalistaRow) => {
    if (!confirm(`¿Quitar a "${a.nombre}" (@${a.usuario}) del módulo de Call Center?\n\nSus morosos asignados quedarán sin asignar y NO recibirá usuarios al repartir.`)) return;
    const uNorm = normUser(a.usuario);
    const nextExcluidos = Array.from(new Set([...(ccConfig.excluidos || []), a.usuario]));
    const nextAsig: Record<string, string> = {};
    Object.entries(ccConfig.asignaciones || {}).forEach(([id, u]) => {
      if (normUser(u) !== uNorm) nextAsig[id] = u;
    });
    const nextCfg: CallCenterConfig = { ...ccConfig, excluidos: nextExcluidos, asignaciones: nextAsig };
    setCcConfig(nextCfg);
    await guardarConfiguracion(nextCfg);
  };

  const reintegrarAnalistaCallCenter = async (usuario: string) => {
    const uNorm = normUser(usuario);
    const nextExcluidos = (ccConfig.excluidos || []).filter((u) => normUser(u) !== uNorm);
    const nextCfg: CallCenterConfig = { ...ccConfig, excluidos: nextExcluidos };
    setCcConfig(nextCfg);
    await guardarConfiguracion(nextCfg);
  };

  const getConteoAsignadosAnalista = (usuario: string) => {
    const uNorm = normUser(usuario);
    return morosos.filter((m) => normUser(ccConfig.asignaciones[m.identidad] || '') === uNorm).length;
  };

  const abrirModalAsignacionAleatoria = () => {
    if (analistasVisibles.length === 0) return alert('No hay analistas activos en Call Center para repartir morosos.');
    const sinAsignar = morosos.filter((m) => !ccConfig.asignaciones[m.identidad]);
    if (sinAsignar.length === 0) return alert('Todos los morosos ya tienen un analista asignado.');

    // Pre-seleccionar por defecto los analistas que aún tienen cupo disponible en su meta
    const conCupo = analistasVisibles
      .filter((a) => {
        const meta = ccConfig.metas[a.usuario]?.llamadasDiarias ?? 30;
        const ya = getConteoAsignadosAnalista(a.usuario);
        return meta > ya;
      })
      .map((a) => a.usuario);
    setRandomSelectedUsers(new Set(conCupo));
    setShowRandomModal(true);
  };

  const ejecutarAsignacionAleatoria = async () => {
    if (randomSelectedUsers.size === 0) {
      return alert('Seleccione al menos un trabajador para asignarle morosos.');
    }
    const sinAsignar = morosos.filter((m) => !ccConfig.asignaciones[m.identidad]);
    if (sinAsignar.length === 0) {
      setShowRandomModal(false);
      return alert('No hay morosos sin asignar disponibles.');
    }

    // Mezclar aleatoriamente (Fisher-Yates)
    const pool = [...sinAsignar];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const nextAsig = { ...ccConfig.asignaciones };
    let cursor = 0;
    let totalAsignados = 0;
    const resumenPorAnalista: string[] = [];

    const seleccionados = analistasVisibles.filter((a) => randomSelectedUsers.has(a.usuario));
    for (const a of seleccionados) {
      const meta = ccConfig.metas[a.usuario]?.llamadasDiarias ?? 30;
      const ya = getConteoAsignadosAnalista(a.usuario);
      const cupo = Math.max(0, meta - ya);
      if (cupo <= 0) continue;

      let countA = 0;
      while (countA < cupo && cursor < pool.length) {
        nextAsig[pool[cursor].identidad] = a.usuario;
        cursor++;
        countA++;
        totalAsignados++;
      }
      if (countA > 0) {
        resumenPorAnalista.push(`${a.nombre}: +${countA}`);
      }
    }

    if (totalAsignados === 0) {
      return alert('Los trabajadores seleccionados ya tienen su meta completa (o su meta es 0). Ajusta la meta primero.');
    }

    const nextCfg = { ...ccConfig, asignaciones: nextAsig };
    setCcConfig(nextCfg);
    setShowRandomModal(false);
    await guardarConfiguracion(nextCfg);
    setConfigMsg(`Asignados ${totalAsignados} morosos aleatorios (${resumenPorAnalista.join(', ')})`);
    setTimeout(() => setConfigMsg(''), 6000);
  };

  const abrirLlamadaDesdeMoroso = (m: MorosoRow) => {
    setContribuyente(m.contribuyente);
    setIdentidad(m.identidad);
    setTelefono(m.telefono === '—' ? '' : m.telefono);
    setMontoCompromiso(m.deudaTotal.toFixed(2));
    setObservaciones('');
    setShowModal(true);
  };

  const exportarMorososExcel = () => {
    const rows = morososFiltrados.map((m, i) => {
      const asigUser = ccConfig.asignaciones[m.identidad] || '';
      const analistaObj = analistas.find((a) => a.usuario === asigUser);
      return {
        '#': i + 1,
        'Analista Asignado': analistaObj ? `${analistaObj.nombre} (${analistaObj.usuario})` : (asigUser || 'Sin asignar'),
        'RIF / Cédula': m.identidad,
        'Contribuyente': m.contribuyente,
        'Teléfono': m.telefono,
        'Recibos Pendientes': m.recibosPendientes,
        'Deuda Total (Bs)': Number(m.deudaTotal.toFixed(2)),
        'Deuda Desde': m.mesMasAntiguo || '—',
      };
    });
    const ws = xlsx.utils.json_to_sheet(rows);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Morosos Cobranza');
    xlsx.writeFile(wb, `CallCenter_Morosos_${hoyStr}.xlsx`);
  };

  const handleReiniciarMetas = async () => {
    if (
      !confirm(
        '¿Estás seguro de REINICIAR TODAS LAS METAS Y ASIGNACIONES del mes? Todos los analistas quedarán en 0 y los morosos quedarán disponibles para volver a asignarse.'
      )
    ) {
      return;
    }
    const emptyCfg: CallCenterConfig = {
      metas: {},
      asignaciones: {},
      excluidos: ccConfig.excluidos || [],
    };
    setCcConfig(emptyCfg);
    await guardarConfiguracion(emptyCfg);
    setConfigMsg('Metas y asignaciones reiniciadas correctamente.');
    setTimeout(() => setConfigMsg(''), 3500);
  };

  const abrirModalAsignacion = (a: AnalistaRow) => {
    const metaObj = ccConfig.metas[a.usuario] || { llamadasDiarias: 30, cobranzaBs: 0 };
    const yaAsignados = new Set<string>();
    Object.entries(ccConfig.asignaciones).forEach(([id, user]) => {
      if (user === a.usuario) yaAsignados.add(id);
    });
    setAssignModalAnalista(a);
    setModalMetaLlamadas(metaObj.llamadasDiarias);
    setModalMetaCobranza(metaObj.cobranzaBs);
    setModalSelectedIds(yaAsignados);
    setModalSearch('');
    setModalFilter('disponibles');
  };

  const guardarModalAsignacion = async () => {
    if (!assignModalAnalista) return;
    const u = assignModalAnalista.usuario;
    const nextAsig: Record<string, string> = { ...ccConfig.asignaciones };

    // Quitar los que antes estaban asignados a este analista y ya no están seleccionados
    Object.keys(nextAsig).forEach((id) => {
      if (nextAsig[id] === u && !modalSelectedIds.has(id)) {
        delete nextAsig[id];
      }
    });
    // Asignar todos los seleccionados a este analista
    modalSelectedIds.forEach((id) => {
      nextAsig[id] = u;
    });

    const finalMetaLlamadas = Math.max(modalMetaLlamadas, modalSelectedIds.size);
    const nextCfg: CallCenterConfig = {
      ...ccConfig,
      metas: {
        ...ccConfig.metas,
        [u]: { llamadasDiarias: finalMetaLlamadas, cobranzaBs: modalMetaCobranza },
      },
      asignaciones: nextAsig,
      excluidos: ccConfig.excluidos || [],
    };
    setCcConfig(nextCfg);
    await guardarConfiguracion(nextCfg);
    setAssignModalAnalista(null);
  };

  // Construye los datos de llamadas y recaudación real dentro del rango [repFechaDesde, repFechaHasta]
  const buildDatosReporte = (usuarioFiltro?: string) => {
    const desde = repFechaDesde ? new Date(repFechaDesde + 'T00:00:00') : null;
    const hasta = repFechaHasta ? new Date(repFechaHasta + 'T23:59:59.999') : null;
    const enRango = (fechaStr?: string) => {
      if (!fechaStr) return true;
      const d = new Date(fechaStr.length <= 10 ? fechaStr + 'T12:00:00' : fechaStr);
      if (isNaN(d.getTime())) return true;
      if (desde && d < desde) return false;
      if (hasta && d > hasta) return false;
      return true;
    };

    const listaAnalistas = usuarioFiltro
      ? analistas.filter((a) => a.usuario === usuarioFiltro)
      : analistasVisibles;

    const llamadasEnRango: LlamadaDetalleReporte[] = [];
    const pagosEnRango: PagoRecaudadoReporte[] = [];
    const morososEnReporte: MorosoAsignadoReporte[] = [];
    const resumenes: AnalistaResumenReporte[] = [];

    // Pre-procesar pagos aprobados en rango
    const pagosValidos = pagosAprobados.filter((p) => {
      let det: any = {};
      try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch {}
      const fBase = det.fecha_registro || det.fecha_transaccion || p.created_at;
      return enRango(fBase);
    });

    listaAnalistas.forEach((a) => {
      const uNorm = normUser(a.usuario);
      const metaObj = ccConfig.metas[a.usuario] || { llamadasDiarias: 30, cobranzaBs: 0 };

      // 1. Llamadas de este analista en el período
      const callsA = llamadas.filter((l) => {
        const lUser = normUser(l.creado_por || '');
        const fBase = l.fecha || l.created_at;
        return lUser === uNorm && enRango(fBase);
      });

      let efectivos = 0;
      let pagosCall = 0;
      const identidadesLlamadas = new Set<string>();
      callsA.forEach((l) => {
        let p: any = {};
        try { p = typeof l.notas === 'string' ? JSON.parse(l.notas) : (l.notas || {}); } catch {}
        if (p.contacto_efectivo === true) efectivos++;
        if (p.logro_pago === true) pagosCall++;
        if (l.identidad) identidadesLlamadas.add(l.identidad.trim().toUpperCase());
        llamadasEnRango.push({
          fecha: l.fecha || (l.created_at ? l.created_at.split('T')[0] : '—'),
          analista: a.nombre,
          contribuyente: l.contribuyente || '—',
          identidad: l.identidad || '—',
          telefono: p.telefono || '—',
          contactoEfectivo: p.contacto_efectivo === true,
          logroPago: p.logro_pago === true,
          montoCompromiso: Number(l.monto) || 0,
          fechaProximoContacto: p.fecha_proximo_contacto || p.fecha_compromiso || '—',
          observaciones: p.observaciones || p.motivo_no_pago || l.descripcion || '—',
        });
      });

      // 2. Morosos asignados a este analista
      const morososA = morosos.filter((m) => ccConfig.asignaciones[m.identidad] === a.usuario);
      const idsCartera = new Set(morososA.map((m) => m.identidad.trim().toUpperCase()));
      const deudaCarteraBs = morososA.reduce((s, m) => s + m.deudaTotal, 0);
      morososA.forEach((m) => {
        morososEnReporte.push({
          analista: `${a.nombre} (@${a.usuario})`,
          identidad: m.identidad,
          contribuyente: m.contribuyente,
          telefono: m.telefono,
          recibosPendientes: m.recibosPendientes,
          deudaTotal: m.deudaTotal,
        });
      });

      // 3. Recaudación real: REGLA ESTRICTA -> solo se suman pagos posteriores/mismo día SI Y SOLO SI el analista registró llamada a ese contribuyente
      const primeraLlamadaPorId: Record<string, string> = {};
      callsA.forEach((l) => {
        const k = (l.identidad || '').trim().toUpperCase();
        const fLlam = (l.fecha || (l.created_at ? l.created_at.split('T')[0] : '')).slice(0, 10);
        if (k && fLlam) {
          if (!primeraLlamadaPorId[k] || fLlam < primeraLlamadaPorId[k]) {
            primeraLlamadaPorId[k] = fLlam;
          }
        }
      });

      const pagosA = pagosValidos.filter((p) => {
        const pId = (p.identidad || '').trim().toUpperCase();
        const fechaLlamada = primeraLlamadaPorId[pId];
        if (!fechaLlamada) return false;
        let det: any = {};
        try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch {}
        const fechaPago = (det.fecha_transaccion || p.created_at || '').toString().slice(0, 10);
        if (fechaPago && fechaPago < fechaLlamada) return false;
        return true;
      });

      let recaudadoBs = 0;
      const idsPagadosDb = new Set<string>();
      const idsRechazadosDb = new Set<string>();
      let pagosAprobadosCount = 0;
      pagosA.forEach((p) => {
        const pId = (p.identidad || '').trim().toUpperCase();
        if (p.estado === 'Rechazado') {
          idsRechazadosDb.add(pId);
          return;
        }
        let det: any = {};
        try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch {}
        const mConc = parseFloat(det.monto_conciliado);
        const montoReal = !isNaN(mConc) && mConc > 0 ? mConc : (parseFloat(p.monto || '0') || 0);
        recaudadoBs += montoReal;
        idsPagadosDb.add(pId);
        pagosAprobadosCount++;
        const fechaPago = (det.fecha_transaccion || p.created_at || '').toString().split('T')[0];
        pagosEnRango.push({
          fecha: fechaPago || '—',
          analista: a.nombre,
          identidad: p.identidad || '—',
          contribuyente: p._contribuyente || p.identidad || '—',
          tipo: p.tipo || 'Pago',
          banco: p.banco || '—',
          referencia: p.referencia || '—',
          monto: montoReal,
          origen: 'Pago Post-Llamada (Conciliado)',
        });
      });

      // Solo suman a la meta los pagos realmente conciliados y aprobados (Aprobado / Con Diferencia)
      resumenes.push({
        usuario: a.usuario,
        nombre: a.nombre,
        rol: a.rol,
        metaLlamadasDiarias: metaObj.llamadasDiarias,
        metaCobranzaBs: metaObj.cobranzaBs,
        totalLlamadas: callsA.length,
        contactosEfectivos: efectivos,
        pagosReportadosCall: pagosCall,
        morososAsignados: morososA.length,
        deudaCarteraBs,
        recaudadoBs,
        cantidadPagosRecaudados: pagosAprobadosCount,
        usuariosPagaron: idsPagadosDb.size,
      });
    });

    const tituloAnalista = usuarioFiltro
      ? (analistas.find((a) => a.usuario === usuarioFiltro)?.nombre || usuarioFiltro)
      : 'Todos los Analistas';

    return { tituloAnalista, resumenes, llamadas: llamadasEnRango, pagosRecaudados: pagosEnRango, morososAsignados: morososEnReporte };
  };

  const handleDescargarReportePDF = (usuarioFiltro?: string) => {
    const data = buildDatosReporte(usuarioFiltro);
    generarReporteCallCenterPDF({
      tituloAnalista: data.tituloAnalista,
      fechaDesde: repFechaDesde,
      fechaHasta: repFechaHasta,
      resumenes: data.resumenes,
      llamadas: data.llamadas,
      pagosRecaudados: data.pagosRecaudados,
    });
  };

  const handleDescargarEstadisticoPDF = async (usuarioFiltro?: string) => {
    const data = buildDatosReporte(usuarioFiltro);
    let tasaBcv = 0;
    try {
      const { data: bcvCfg } = await supabase
        .from('sistema_config')
        .select('valor')
        .eq('id', 'tasa_bcv_semanal')
        .maybeSingle();
      if (bcvCfg?.valor) {
        try {
          const parsed = typeof bcvCfg.valor === 'string' ? JSON.parse(bcvCfg.valor) : bcvCfg.valor;
          tasaBcv = Number(parsed?.tasa || parsed?.tcmmv || parsed || 0);
        } catch {
          tasaBcv = Number(bcvCfg.valor || 0);
        }
      }
      if (!tasaBcv) {
        const res = await fetch('/api/bcv');
        const d = await res.json();
        tasaBcv = Number(d?.tcmmv || d?.eur || d?.usd || 0);
      }
    } catch {}
    generarReporteEstadisticoAnalistaPDF({
      tituloAnalista: data.tituloAnalista,
      fechaDesde: repFechaDesde,
      fechaHasta: repFechaHasta,
      tasaBcv,
      resumenes: data.resumenes,
      llamadas: data.llamadas,
      pagosRecaudados: data.pagosRecaudados,
    });
  };

  const handleDescargarReporteExcel = async (usuarioFiltro?: string) => {
    const data = buildDatosReporte(usuarioFiltro);
    await generarReporteCallCenterExcel({
      tituloAnalista: data.tituloAnalista,
      fechaDesde: repFechaDesde,
      fechaHasta: repFechaHasta,
      resumenes: data.resumenes,
      llamadas: data.llamadas,
      pagosRecaudados: data.pagosRecaudados,
      morososAsignados: data.morososAsignados,
    });
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  useEffect(() => {
    if (Object.keys(contribNombreMapState).length > 0) {
      cargarPagosPeriodo(repFechaDesde, repFechaHasta, contribNombreMapState);
    }
  }, [repFechaDesde, repFechaHasta]);

  const handleGuardarLlamada = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribuyente.trim()) return alert('Ingrese el nombre del contribuyente.');
    if (!observaciones.trim()) return alert('Ingrese las observaciones de la llamada.');

    setIsSaving(true);
    try {
      const refCall = `CALL-${Date.now().toString().slice(-6)}`;
      const payloadNotas = {
        subtipo: 'gestion_telefonica',
        contacto_efectivo: contactoEfectivo,
        logro_pago: logroPago,
        telefono: telefono.trim(),
        monto_compromiso: parseFloat(montoCompromiso) || 0,
        fecha_compromiso: fechaCompromiso || null,
        observaciones: observaciones.trim(),
        analista: currentUser
      };

      const { error } = await supabase.from('servicios_especiales').insert({
        tipo: 'especial',
        identidad: identidad.trim() || 'S/R',
        contribuyente: contribuyente.trim(),
        descripcion: `Gestión Call Center: ${contribuyente.trim()} — Contacto: ${contactoEfectivo ? 'SÍ' : 'NO'} | Pago: ${logroPago ? 'SÍ' : 'NO'}`,
        monto: parseFloat(montoCompromiso) || 0,
        fecha: new Date().toISOString().split('T')[0],
        notas: JSON.stringify(payloadNotas),
        estado: logroPago ? 'Pagado' : 'Pendiente',
        referencia: refCall,
        creado_por: currentUser,
        origen: 'funcionario'
      });

      if (error) throw error;

      logAudit('Registro de Llamada Call Center', {
        contribuyente,
        contacto_efectivo: contactoEfectivo,
        logro_pago: logroPago,
        referencia: refCall
      }, 'CALL_CENTER');

      alert('✅ Gestión telefónica registrada exitosamente.');
      setShowModal(false);
      setContribuyente('');
      setIdentidad('');
      setTelefono('');
      setContactoEfectivo(true);
      setLogroPago(false);
      setMontoCompromiso('');
      setFechaCompromiso('');
      setObservaciones('');
      cargarLlamadas();
    } catch (err: any) {
      alert('Error registrando llamada: ' + (err.message || 'Error desconocido'));
    } finally {
      setIsSaving(false);
    }
  };

  // Filtrado
  const llamadasFiltradas = llamadas.filter((item: any) => {
    let parsed: any = {};
    try {
      parsed = typeof item.notas === 'string' ? JSON.parse(item.notas) : (item.notas || {});
    } catch {}

    const q = search.toLowerCase();
    const matchText = 
      (item.contribuyente || '').toLowerCase().includes(q) ||
      (item.identidad || '').toLowerCase().includes(q) ||
      (parsed.telefono || '').toLowerCase().includes(q) ||
      (parsed.observaciones || '').toLowerCase().includes(q) ||
      (item.creado_por || '').toLowerCase().includes(q);

    if (!matchText) return false;

    if (filtroEfectivo === 'si' && parsed.contacto_efectivo !== true) return false;
    if (filtroEfectivo === 'no' && parsed.contacto_efectivo === true) return false;

    if (filtroPago === 'si' && parsed.logro_pago !== true) return false;
    if (filtroPago === 'no' && parsed.logro_pago === true) return false;

    return true;
  });

  // Estadísticas y Metas Mensuales (REQ-CC-03)
  const hoyStr = new Date().toISOString().split('T')[0];
  const mesPrefix = hoyStr.slice(0, 7);
  const llamadasHoy = llamadas.filter((l: any) => (l.fecha === hoyStr || (l.created_at && l.created_at.startsWith(hoyStr))));
  const llamadasMes = llamadas.filter((l: any) => ((l.fecha || l.created_at || '').startsWith(mesPrefix)));
  const llamadasMesAnalista = llamadasMes.filter((l: any) => normUser(l.creado_por || '') === normUser(currentUser));
  
  const miMetaMesUser = Object.entries(ccConfig.metas).find(([k]) => normUser(k) === normUser(currentUser))?.[1]?.llamadasDiarias;
  const metaMesDisplay = miMetaMesUser && miMetaMesUser > 0 ? miMetaMesUser : metaDiaria;
  const totalHoy = llamadasMesAnalista.length;

  // Conteo de contactos efectivos y usuarios que pagaron en el mes (post-llamada o confirmados)
  const efectivosHoy = llamadasMesAnalista.filter((l: any) => {
    try {
      const p = typeof l.notas === 'string' ? JSON.parse(l.notas) : (l.notas || {});
      return p.contacto_efectivo === true;
    } catch { return false; }
  }).length;

  const primeraLlamadaMesAnalista: Record<string, string> = {};
  llamadasMesAnalista.forEach((l: any) => {
    const k = (l.identidad || '').trim().toUpperCase();
    if (!k || k === 'S/R') return;
    const f = (l.fecha || l.created_at || '').toString().slice(0, 10);
    if (!primeraLlamadaMesAnalista[k] || (f && f < primeraLlamadaMesAnalista[k])) {
      primeraLlamadaMesAnalista[k] = f;
    }
  });

  const idsPagadosMesAnalista = new Set<string>();
  pagosAprobados.forEach((p: any) => {
    if (p.estado === 'Rechazado') return;
    const pId = (p.identidad || '').trim().toUpperCase();
    const fLlam = primeraLlamadaMesAnalista[pId];
    if (!fLlam) return;
    let det: any = {};
    try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch {}
    const fBase = (det.fecha_registro || det.fecha_transaccion || p.created_at || '').toString();
    if (!fBase.startsWith(mesPrefix)) return;
    const fPago = (det.fecha_transaccion || p.created_at || '').toString().slice(0, 10);
    if (fPago && fPago < fLlam) return;
    idsPagadosMesAnalista.add(pId);
  });

  const pagosHoy = idsPagadosMesAnalista.size;
  const porcentajeAvance = metaMesDisplay > 0 ? Math.min(100, Math.round((pagosHoy / metaMesDisplay) * 100)) : 0;

  // Filtrado de morosos
  const morososFiltrados = morosos.filter((m) => {
    const asig = ccConfig.asignaciones[m.identidad] || '';
    if (morosoAnalistaFilter === 'sin_asignar' && asig) return false;
    if (morosoAnalistaFilter !== 'todos' && morosoAnalistaFilter !== 'sin_asignar' && asig !== morosoAnalistaFilter) return false;
    if (morosoSearch.trim()) {
      const q = morosoSearch.trim().toLowerCase();
      return (
        m.contribuyente.toLowerCase().includes(q) ||
        m.identidad.toLowerCase().includes(q) ||
        m.telefono.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Exportar Excel
  const exportarExcel = () => {
    const dataToExport = llamadasFiltradas.map((l: any, i: number) => {
      let p: any = {};
      try { p = typeof l.notas === 'string' ? JSON.parse(l.notas) : (l.notas || {}); } catch {}
      return {
        '#': i + 1,
        'Fecha': l.fecha,
        'Analista': l.creado_por || 'S/A',
        'Contribuyente': l.contribuyente,
        'Cédula / RIF': l.identidad,
        'Teléfono': p.telefono || '—',
        '¿Contacto Efectivo?': p.contacto_efectivo ? 'SÍ' : 'NO',
        '¿Logró Pago?': p.logro_pago ? 'SÍ' : 'NO',
        'Monto Compromiso (Bs)': l.monto || 0,
        'Fecha Compromiso': p.fecha_compromiso || '—',
        'Observaciones': p.observaciones || l.descripcion
      };
    });

    const ws = xlsx.utils.json_to_sheet(dataToExport);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Gestión Call Center');
    xlsx.writeFile(wb, `CallCenter_Gestion_${hoyStr}.xlsx`);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center text-purple-700">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-800">
                Call Center y Cobranza Preventiva
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                Bitácora de llamadas, seguimiento y metas de cobro municipal
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportarExcel}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <FileSpreadsheet className="w-4 h-4" /> Exportar Excel
          </button>
          <button
            onClick={cargarLlamadas}
            disabled={loading}
            className="p-2 bg-white border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-50"
            title="Refrescar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* TABLERO GERENCIAL DE RECAUDACIÓN CALL CENTER */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Tarjeta Principal: Monto Recaudado vs. Falta por Recaudar */}
        {(() => {
          const { resumenes } = buildDatosReporte();
          const totalRecaudadoBs = resumenes.reduce((s, r) => s + (r.recaudadoBs || 0), 0);
          const totalPorRecaudarBs = resumenes.reduce((s, r) => s + (r.deudaCarteraBs || 0), 0);
          const totalPagosConc = resumenes.reduce((s, r) => s + (r.cantidadPagosRecaudados || 0), 0);
          const totalUsrPagaron = resumenes.reduce((s, r) => s + (r.usuariosPagaron || 0), 0);
          const totalMorososAsig = resumenes.reduce((s, r) => s + (r.morososAsignados || 0), 0);
          const baseTotalBs = totalRecaudadoBs + totalPorRecaudarBs;
          const pctRec = baseTotalBs > 0 ? Math.min(100, (totalRecaudadoBs / baseTotalBs) * 100) : 0;

          return (
            <div className="md:col-span-2 bg-gradient-to-br from-purple-900 to-indigo-950 text-white p-5 rounded-3xl shadow-xl flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between mb-2 z-10 gap-2">
                <span className="text-xs uppercase tracking-wider font-extrabold text-purple-200 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  Recaudación Global Call Center
                </span>
                <span className="text-[10px] font-bold bg-white/10 text-purple-100 px-2.5 py-1 rounded-lg whitespace-nowrap">
                  {repFechaDesde} al {repFechaHasta}
                </span>
              </div>

              <div className="my-2 z-10 space-y-2.5">
                <div className="grid grid-cols-2 gap-3 items-end">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wide text-purple-300 font-bold">
                      Recaudado en Período
                    </span>
                    <span className="text-xl sm:text-2xl font-black font-mono text-emerald-300 leading-tight">
                      {loadingPagos
                        ? 'Cargando...'
                        : `Bs. ${totalRecaudadoBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] uppercase tracking-wide text-purple-300 font-bold">
                      Falta por Recaudar
                    </span>
                    <span className="text-base sm:text-lg font-black font-mono text-amber-200 leading-tight">
                      Bs. {totalPorRecaudarBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* Barra de progreso limpia (sin animación) */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                    <span className="text-purple-200">Avance sobre cartera asignada</span>
                    <span className="text-emerald-300 font-mono">{pctRec.toFixed(1)}%</span>
                  </div>
                  <div className="w-full bg-purple-950/90 rounded-full h-3 border border-purple-700/50 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                      style={{ width: `${Math.max(pctRec > 0 ? 2 : 0, pctRec)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-purple-200 z-10 pt-2 border-t border-purple-800/50">
                <span>Usuarios que Pagaron: <strong className="text-white">{totalUsrPagaron}</strong></span>
                <span>Pagos Conciliados: <strong className="text-white">{totalPagosConc}</strong></span>
                <span>Cartera: <strong className="text-white">{totalMorososAsig} morosos</strong></span>
              </div>
            </div>
          );
        })()}

        {/* Métrica 2: Contactos Efectivos Globales */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
            <span>Contactados Totales</span>
            <PhoneForwarded className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-3xl font-black text-slate-800 my-2">
            {llamadas.filter((l: any) => {
              try { return JSON.parse(l.notas).contacto_efectivo === true; } catch { return false; }
            }).length}
          </div>
          <p className="text-[11px] text-slate-500">Contribuyentes que atendieron</p>
        </div>

        {/* Métrica 3: Pagos / Acuerdos Concretados */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
            <span>Pagos Concretados</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-3xl font-black text-emerald-600 my-2">
            {llamadas.filter((l: any) => {
              try { return JSON.parse(l.notas).logro_pago === true; } catch { return false; }
            }).length}
          </div>
          <p className="text-[11px] text-slate-500">Compromisos de pago cerrados</p>
        </div>
      </div>

      {/* PESTAÑAS PRINCIPALES DE CALL CENTER */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-2 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('analistas')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeTab === 'analistas'
                ? 'bg-purple-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4" /> Analistas y Metas ({analistasVisibles.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('morosos')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeTab === 'morosos'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Target className="w-4 h-4" /> Morosos para Cobranza ({morosos.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bitacora')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeTab === 'bitacora'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <PhoneCall className="w-4 h-4" /> Bitácora de Llamadas ({llamadas.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {configMsg && (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
              {configMsg}
            </span>
          )}
          {(activeTab === 'analistas' || activeTab === 'morosos') && (
            <>
              <button
                type="button"
                onClick={handleReiniciarMetas}
                disabled={savingConfig}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 transition-all"
                title="Reiniciar todas las metas a 0 y liberar los morosos asignados"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reiniciar Metas
              </button>
              <button
                type="button"
                onClick={() => guardarConfiguracion()}
                disabled={savingConfig}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
              >
                <Save className="w-4 h-4" />
                {savingConfig ? 'Guardando...' : 'Guardar Metas y Asignaciones'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* VISTA 1: ANALISTAS Y METAS INDIVIDUALES */}
      {activeTab === 'analistas' && (
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Users className="w-4 h-4 text-purple-600" />
                Gestión de Metas, Cartera de Morosos y Recaudación por Analista
              </h2>
              <p className="text-[11px] text-slate-500">
                Asigna metas y selecciona qué usuarios morosos debe llamar cada analista, y genera reportes profesionales de llamadas y recaudación.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="date"
                  value={repFechaDesde}
                  onChange={(e) => setRepFechaDesde(e.target.value)}
                  className="text-xs font-semibold text-slate-700 outline-none bg-transparent"
                  title="Desde"
                />
                <span className="text-slate-400">—</span>
                <input
                  type="date"
                  value={repFechaHasta}
                  onChange={(e) => setRepFechaHasta(e.target.value)}
                  className="text-xs font-semibold text-slate-700 outline-none bg-transparent"
                  title="Hasta"
                />
              </div>
              <button
                type="button"
                onClick={abrirModalAsignacionAleatoria}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs"
                title="Seleccionar trabajadores y asignarles morosos aleatorios según su meta"
              >
                <Shuffle className="w-3.5 h-3.5" /> Asignación Aleatoria
              </button>
              <button
                type="button"
                onClick={() => handleDescargarReporteExcel()}
                className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Reporte General Excel
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 uppercase tracking-wider font-extrabold text-[10px]">
                  <th className="py-3 px-4">Analista</th>
                  <th className="py-3 px-3 text-center">Meta Usuarios / Mes</th>
                  <th className="py-3 px-3 text-center">Meta Cobranza (Bs.)</th>
                  <th className="py-3 px-3 text-center">Llamadas Realizadas</th>
                  <th className="py-3 px-3">Usuarios que Pagaron</th>
                  <th className="py-3 px-3 text-center">Morosos Asignados</th>
                  <th className="py-3 px-3 text-right">Deuda Cartera</th>
                  <th className="py-3 px-3 text-right bg-emerald-50/70 text-emerald-800">Recaudado (Bs.)</th>
                  <th className="py-3 px-4 text-center">Acciones / Reporte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">Cargando analistas...</td>
                  </tr>
                ) : analistasVisibles.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">No hay analistas activos en Call Center.</td>
                  </tr>
                ) : (
                  (() => {
                    const datosPeriodo = buildDatosReporte();
                    return analistasVisibles.map((a) => {
                      const metaObj = ccConfig.metas[a.usuario] || { llamadasDiarias: 30, cobranzaBs: 0 };
                      const resA = datosPeriodo.resumenes.find((r) => r.usuario === a.usuario);
                      const callsMesA = resA?.totalLlamadas || 0;
                      const usuariosPagaron = resA?.usuariosPagaron ?? (resA?.cantidadPagosRecaudados || 0);
                      const pctUsuarios = metaObj.llamadasDiarias > 0 ? Math.min(100, Math.round((usuariosPagaron / metaObj.llamadasDiarias) * 100)) : 0;
                      const recaudado = resA?.recaudadoBs || 0;
                      const pctRec = metaObj.cobranzaBs > 0 ? Math.min(999, Math.round((recaudado / metaObj.cobranzaBs) * 100)) : 0;

                      return (
                        <tr key={a.id} className="hover:bg-purple-50/30 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-800">{a.nombre}</div>
                            <div className="text-[10px] font-mono text-slate-500">@{a.usuario} • {a.rol}</div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <input
                              type="number"
                              min={0}
                              max={500}
                              value={metaObj.llamadasDiarias}
                              onChange={(e) => updateMetaAnalista(a.usuario, 'llamadasDiarias', parseInt(e.target.value) || 0)}
                              className="w-16 border border-slate-300 rounded-lg px-2 py-1 text-center font-mono font-bold text-slate-800 focus:border-purple-500 outline-none"
                            />
                          </td>
                          <td className="py-3 px-3 text-center">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={metaObj.cobranzaBs}
                              onChange={(e) => updateMetaAnalista(a.usuario, 'cobranzaBs', parseFloat(e.target.value) || 0)}
                              className="w-28 border border-slate-300 rounded-lg px-2 py-1 text-right font-mono font-bold text-emerald-700 focus:border-emerald-500 outline-none"
                            />
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200 font-black font-mono">
                              {callsMesA}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-0.5">llamadas</div>
                          </td>
                          <td className="py-3 px-3 min-w-[140px]">
                            <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                              <span className="text-slate-700">{usuariosPagaron} <span className="text-[10px] font-normal text-slate-400">/ {metaObj.llamadasDiarias} usr</span></span>
                              <span className={pctUsuarios >= 100 ? 'text-emerald-600' : 'text-purple-700'}>{pctUsuarios}%</span>
                            </div>
                            <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                              <div className={`h-full rounded-full ${pctUsuarios >= 100 ? 'bg-emerald-500' : 'bg-purple-600'}`} style={{ width: `${pctUsuarios}%` }} />
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-black font-mono">
                              {resA?.morososAsignados || 0}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-slate-700 whitespace-nowrap">
                            Bs. {(resA?.deudaCarteraBs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3 text-right bg-emerald-50/40 whitespace-nowrap">
                            <div className="font-mono font-black text-emerald-700">
                              Bs. {recaudado.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div className="text-[10px] text-emerald-600 font-semibold">
                              {resA?.cantidadPagosRecaudados || 0} pago(s){metaObj.cobranzaBs > 0 ? ` • ${pctRec}% meta` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => abrirModalAsignacion(a)}
                                className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-xs"
                                title="Asignar meta y seleccionar usuarios morosos para este analista"
                              >
                                <CheckSquare className="w-3.5 h-3.5" /> Asignar Morosos
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDescargarReporteExcel(a.usuario)}
                                className="px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px]"
                                title="Descargar Reporte Profesional Excel de este analista"
                              >
                                Excel
                              </button>
                              <button
                                type="button"
                                onClick={() => quitarAnalistaCallCenter(a)}
                                className="px-2 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-[11px]"
                                title="Quitar a este trabajador del módulo de Call Center"
                              >
                                Quitar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  })()
                )}
              </tbody>
            </table>
          </div>

          {analistasExcluidos.length > 0 && (
            <div className="p-4 border-t border-slate-200 bg-slate-50/80">
              <div className="text-[11px] font-extrabold uppercase text-slate-500 mb-2">
                Trabajadores excluidos del Call Center ({analistasExcluidos.length}) — No reciben morosos al repartir
              </div>
              <div className="flex flex-wrap gap-2">
                {analistasExcluidos.map((a) => (
                  <div
                    key={a.id}
                    className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs shadow-2xs"
                  >
                    <span className="font-bold text-slate-700">{a.nombre}</span>
                    <span className="text-[10px] font-mono text-slate-400">@{a.usuario}</span>
                    <button
                      type="button"
                      onClick={() => reintegrarAnalistaCallCenter(a.usuario)}
                      className="text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg"
                    >
                      + Reintegrar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VISTA 2: LISTADO DE MOROSOS Y ASIGNACIÓN A ANALISTAS */}
      {activeTab === 'morosos' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar moroso por nombre, RIF/Cédula o teléfono..."
                value={morosoSearch}
                onChange={(e) => { setMorosoSearch(e.target.value); setMorosoPage(1); }}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-slate-500 font-semibold">Analista:</span>
              <select
                value={morosoAnalistaFilter}
                onChange={(e) => { setMorosoAnalistaFilter(e.target.value); setMorosoPage(1); }}
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-700"
              >
                <option value="todos">Todos los morosos ({morosos.length})</option>
                <option value="sin_asignar">Sin asignar ({morosos.filter((m) => !ccConfig.asignaciones[m.identidad]).length})</option>
                {analistasVisibles.map((a) => (
                  <option key={a.id} value={a.usuario}>
                    {a.nombre} (@{a.usuario}) — {morosos.filter((m) => ccConfig.asignaciones[m.identidad] === a.usuario).length}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={abrirModalAsignacionAleatoria}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs"
                title="Seleccionar a qué trabajadores asignar morosos aleatorios según su meta"
              >
                <Shuffle className="w-3.5 h-3.5" /> Asignación Aleatoria
              </button>

              <button
                type="button"
                onClick={exportarMorososExcel}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel Morosos
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-extrabold text-[10px]">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">RIF / Cédula</th>
                    <th className="py-3 px-4">Contribuyente</th>
                    <th className="py-3 px-4">Teléfono</th>
                    <th className="py-3 px-4 text-center">Recibos</th>
                    <th className="py-3 px-4 text-right">Deuda Total (Bs.)</th>
                    <th className="py-3 px-4">Analista Asignado</th>
                    <th className="py-3 px-4 text-center">Gestión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingMorosos ? (
                    <tr><td colSpan={8} className="py-10 text-center text-slate-400">Cargando cartera de morosos...</td></tr>
                  ) : morososFiltrados.length === 0 ? (
                    <tr><td colSpan={8} className="py-10 text-center text-slate-400">No se encontraron morosos con los filtros seleccionados.</td></tr>
                  ) : (
                    (() => {
                      const pageSize = 50;
                      const startIdx = (morosoPage - 1) * pageSize;
                      return morososFiltrados.slice(startIdx, startIdx + pageSize).map((m, idx) => (
                        <tr key={m.identidad} className="hover:bg-rose-50/30 transition-colors">
                          <td className="py-2.5 px-4 font-mono text-slate-400">{startIdx + idx + 1}</td>
                          <td className="py-2.5 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">{m.identidad}</td>
                          <td className="py-2.5 px-4 font-semibold text-slate-800 max-w-[240px] truncate" title={m.contribuyente}>{m.contribuyente}</td>
                          <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">{m.telefono}</td>
                          <td className="py-2.5 px-4 text-center">
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                              {m.recibosPendientes}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-black text-rose-700 whitespace-nowrap">
                            Bs. {m.deudaTotal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-4">
                            <select
                              value={ccConfig.asignaciones[m.identidad] || ''}
                              onChange={(e) => asignarMoroso(m.identidad, e.target.value)}
                              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 focus:border-purple-500 outline-none"
                            >
                              <option value="">— Sin asignar —</option>
                              {analistasVisibles.map((a) => (
                                <option key={a.id} value={a.usuario}>
                                  {a.nombre} (@{a.usuario})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => abrirLlamadaDesdeMoroso(m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px]"
                            >
                              <Phone className="w-3 h-3" /> Llamar
                            </button>
                          </td>
                        </tr>
                      ));
                    })()
                  )}
                </tbody>
              </table>
            </div>

            {morososFiltrados.length > 50 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Mostrando <strong>{((morosoPage - 1) * 50) + 1}</strong> – <strong>{Math.min(morosoPage * 50, morososFiltrados.length)}</strong> de <strong>{morososFiltrados.length}</strong> morosos
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={morosoPage <= 1}
                    onClick={() => setMorosoPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                  </button>
                  <span className="px-2 font-mono font-bold">
                    Pág. {morosoPage} / {Math.ceil(morososFiltrados.length / 50)}
                  </span>
                  <button
                    type="button"
                    disabled={morosoPage >= Math.ceil(morososFiltrados.length / 50)}
                    onClick={() => setMorosoPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold"
                  >
                    Siguiente <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VISTA 3: BITÁCORA DE LLAMADAS */}
      {activeTab === 'bitacora' && (
      <>
      {/* FILTROS Y BÚSQUEDA */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[260px]">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por contribuyente, RIF, teléfono, observaciones..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs outline-none focus:border-purple-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-500 font-semibold">¿Contacto?:</span>
          <select
            value={filtroEfectivo}
            onChange={e => setFiltroEfectivo(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="todos">Todos</option>
            <option value="si">Solo Efectivos (SÍ)</option>
            <option value="no">Sin Contacto (NO)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-500 font-semibold">¿Logró Pago?:</span>
          <select
            value={filtroPago}
            onChange={e => setFiltroPago(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="todos">Todos</option>
            <option value="si">Concretó Pago (SÍ)</option>
            <option value="no">No Concretó Pago (NO)</option>
          </select>
        </div>
      </div>

      {/* TABLA DE BITÁCORA CON SEMAFORIZACIÓN VISUAL (REQ-CC-01 y REQ-CC-02) */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-extrabold text-[10px]">
                <th className="py-3.5 px-4">#</th>
                <th className="py-3.5 px-4">Fecha / Hora</th>
                <th className="py-3.5 px-4">Contribuyente</th>
                <th className="py-3.5 px-4">Cédula / RIF</th>
                <th className="py-3.5 px-4">Teléfono</th>
                <th className="py-3.5 px-4">Contacto</th>
                <th className="py-3.5 px-4">¿Logró Pago?</th>
                <th className="py-3.5 px-4">Observaciones y Resultado</th>
                <th className="py-3.5 px-4">Analista</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-600" />
                    Cargando bitácora de llamadas...
                  </td>
                </tr>
              ) : llamadasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No se encontraron gestiones registradas.
                  </td>
                </tr>
              ) : (
                llamadasFiltradas.map((l: any, idx: number) => {
                  let p: any = {};
                  try { p = typeof l.notas === 'string' ? JSON.parse(l.notas) : (l.notas || {}); } catch {}
                  
                  // REQ-CC-02: Semaforización automática si hubo contacto efectivo pero NO se logró pago
                  const contactoSi = p.contacto_efectivo === true;
                  const pagoSi = p.logro_pago === true;
                  const alertaContactoSinPago = contactoSi && !pagoSi;

                  return (
                    <tr 
                      key={l.id || idx} 
                      className={`transition-colors ${
                        pagoSi 
                          ? 'bg-emerald-50/40 hover:bg-emerald-50' 
                          : alertaContactoSinPago 
                            ? 'bg-amber-50/70 hover:bg-amber-100/70 border-l-4 border-l-amber-500' 
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {l.fecha}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800">
                        {l.contribuyente}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {l.identidad}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {p.telefono || '—'}
                      </td>
                      <td className="py-3 px-4">
                        {contactoSi ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] bg-sky-100 text-sky-800 border border-sky-300">
                            <CheckCircle2 className="w-3 h-3 text-sky-600" /> SÍ CONTACTADO
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] bg-slate-100 text-slate-600">
                            <XCircle className="w-3 h-3 text-slate-400" /> NO CONTACTADO
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {pagoSi ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> SÍ (PAGÓ / ACORDÓ)
                          </span>
                        ) : alertaContactoSinPago ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-black text-[10px] bg-amber-200 text-amber-900 border border-amber-400 animate-pulse">
                            <AlertTriangle className="w-3 h-3 text-amber-700" /> NO (SEGUIMIENTO)
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-slate-700 font-medium line-clamp-2">{p.observaciones || l.descripcion}</p>
                        {p.monto_compromiso > 0 && (
                          <span className="text-[10px] text-emerald-700 font-bold block mt-0.5">
                            Compromiso: Bs. {Number(p.monto_compromiso).toLocaleString('es-VE', {minimumFractionDigits:2})}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">
                        {l.creado_por || 'Analista'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* MODAL PARA REGISTRAR NUEVA LLAMADA (REQ-CC-01) */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 w-full max-w-lg shadow-2xl relative">
            <h2 className="text-lg font-black text-slate-800 flex items-center gap-2 mb-1">
              <PhoneCall className="w-5 h-5 text-purple-600" /> Registrar Gestión Telefónica
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Bitácora de contacto para cobro preventivo y acuerdos de pago
            </p>

            <form onSubmit={handleGuardarLlamada} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre o Razón Social del Contribuyente *</label>
                <input
                  type="text"
                  value={contribuyente}
                  onChange={e => setContribuyente(e.target.value)}
                  placeholder="Ej. Comercial Silva, C.A."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs outline-none focus:border-purple-600 font-semibold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cédula / RIF</label>
                  <input
                    type="text"
                    value={identidad}
                    onChange={e => setIdentidad(e.target.value)}
                    placeholder="J-12345678-0"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono Llamado</label>
                  <input
                    type="text"
                    value={telefono}
                    onChange={e => setTelefono(e.target.value)}
                    placeholder="0414-0000000"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              {/* BIFURCACIÓN DE CONTACTO Y PAGO (REQ-CC-01 y REQ-CC-02) */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">¿Contacto Efectivo? *</label>
                  <select
                    value={contactoEfectivo ? 'si' : 'no'}
                    onChange={e => setContactoEfectivo(e.target.value === 'si')}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white text-slate-800"
                  >
                    <option value="si">SÍ - Atendió</option>
                    <option value="no">NO - Buzón / No contesta</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">¿Logró Pago? *</label>
                  <select
                    value={logroPago ? 'si' : 'no'}
                    onChange={e => setLogroPago(e.target.value === 'si')}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white text-slate-800"
                  >
                    <option value="no">NO (Compromiso / Negativa)</option>
                    <option value="si">SÍ (Pagó / Reportó Pago)</option>
                  </select>
                </div>
              </div>

              {contactoEfectivo && !logroPago && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-xs text-amber-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Esta llamada se marcará en color ámbar para seguimiento prioritario de cobro.</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Monto de Compromiso (Bs)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={montoCompromiso}
                    onChange={e => setMontoCompromiso(e.target.value)}
                    placeholder="0.00"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs outline-none focus:border-purple-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Fecha de Compromiso de Pago</label>
                  <input
                    type="date"
                    value={fechaCompromiso}
                    onChange={e => setFechaCompromiso(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Observaciones de la Conversación *</label>
                <textarea
                  value={observaciones}
                  onChange={e => setObservaciones(e.target.value)}
                  placeholder="Detallar lo conversado, motivos expresados, fecha pactada o actitud..."
                  rows={3}
                  className="w-full border border-slate-300 rounded-xl p-3 text-xs outline-none focus:border-purple-600"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black shadow-sm"
                >
                  {isSaving ? 'Guardando...' : 'Registrar Gestión'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DEL SUPERVISOR: ASIGNAR METAS Y SELECCIONAR MOROSOS CON MONTO DE DEUDA */}
      {assignModalAnalista && (() => {
        const u = assignModalAnalista.usuario;
        // Exclusividad estricta: nunca mostrar morosos que ya estén asignados a OTRO analista
        const listaModal = morosos.filter((m) => {
          const asigActual = ccConfig.asignaciones[m.identidad] || '';
          if (asigActual && asigActual !== u) return false;
          if (modalFilter === 'asignados' && !modalSelectedIds.has(m.identidad)) return false;
          if (modalSearch.trim()) {
            const q = modalSearch.trim().toLowerCase();
            return (
              m.contribuyente.toLowerCase().includes(q) ||
              m.identidad.toLowerCase().includes(q) ||
              m.telefono.toLowerCase().includes(q)
            );
          }
          return true;
        });

        const totalDeudaSeleccionada = morosos
          .filter((m) => modalSelectedIds.has(m.identidad))
          .reduce((s, m) => s + m.deudaTotal, 0);

        const limiteMeta = modalMetaLlamadas > 0 ? modalMetaLlamadas : 0;
        const faltanParaMeta = limiteMeta > 0 ? Math.max(0, limiteMeta - modalSelectedIds.size) : 0;
        const cupoLleno = limiteMeta > 0 && modalSelectedIds.size >= limiteMeta;

        const toggleId = (id: string) => {
          setModalSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
              next.delete(id);
            } else {
              next.add(id);
              if (next.size > modalMetaLlamadas) {
                setModalMetaLlamadas(next.size);
              }
            }
            return next;
          });
        };

        const completarHastaMeta = () => {
          if (limiteMeta <= 0) return alert('Coloca primero el número de Meta al Mes.');
          setModalSelectedIds((prev) => {
            const next = new Set(prev);
            for (const m of listaModal) {
              if (next.size >= limiteMeta) break;
              if (!next.has(m.identidad)) {
                next.add(m.identidad);
              }
            }
            return next;
          });
        };

        return (
          <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
              {/* Cabecera */}
              <div className="px-6 py-4 bg-gradient-to-r from-purple-900 to-indigo-900 text-white flex items-center justify-between shrink-0">
                <div>
                  <h2 className="text-base font-black flex items-center gap-2">
                    <CheckSquare className="w-5 h-5 text-emerald-300" />
                    Asignar Meta Mensual y Cartera — {assignModalAnalista.nombre} (@{assignModalAnalista.usuario})
                  </h2>
                  <p className="text-[11px] text-purple-200 mt-0.5">
                    Coloca la meta del mes y selecciona exactamente hasta ese número de morosos. Los morosos asignados a otros analistas no aparecen aquí.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignModalAnalista(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Metas + Resumen en vivo */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3 shrink-0">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                    Meta al Mes (Cant. Morosos)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={modalMetaLlamadas}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setModalMetaLlamadas(val);
                      if (val > 0 && modalSelectedIds.size > val) {
                        setModalSelectedIds(new Set(Array.from(modalSelectedIds).slice(0, val)));
                      }
                    }}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-800 outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                    Meta Cobranza Mes (Bs.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={modalMetaCobranza}
                    onChange={(e) => setModalMetaCobranza(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-bold text-emerald-700 outline-none focus:border-emerald-500"
                  />
                </div>
                <div className={`border rounded-xl p-2.5 flex flex-col justify-center ${cupoLleno ? 'bg-emerald-50 border-emerald-300' : 'bg-purple-50 border-purple-200'}`}>
                  <span className={`text-[10px] font-bold uppercase ${cupoLleno ? 'text-emerald-700' : 'text-purple-700'}`}>
                    Morosos Seleccionados
                  </span>
                  <span className={`text-xl font-black font-mono ${cupoLleno ? 'text-emerald-800' : 'text-purple-900'}`}>
                    {modalSelectedIds.size} {limiteMeta > 0 ? `/ ${limiteMeta}` : ''}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {limiteMeta > 0 ? (cupoLleno ? 'Meta completa ✓' : `Faltan ${faltanParaMeta} por escoger`) : 'Sin límite fijado'}
                  </span>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 flex flex-col justify-center">
                  <span className="text-[10px] font-bold uppercase text-rose-700">Deuda Total Asignada</span>
                  <span className="text-base font-black text-rose-800 font-mono">
                    Bs. {totalDeudaSeleccionada.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Barra de búsqueda y selección rápida */}
              <div className="px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white shrink-0 text-xs">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Buscar moroso disponible por nombre, RIF/Cédula o teléfono..."
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs outline-none focus:border-purple-500"
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {([
                    ['disponibles', `Disponibles (${listaModal.length})`],
                    ['asignados', `Seleccionados (${modalSelectedIds.size})`],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setModalFilter(key)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] border ${
                        modalFilter === key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  {limiteMeta > 0 && faltanParaMeta > 0 && (
                    <button
                      type="button"
                      onClick={completarHastaMeta}
                      className="px-2.5 py-1.5 rounded-lg font-bold text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                    >
                      Completar Meta (+{faltanParaMeta})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setModalSelectedIds(new Set())}
                    className="px-2.5 py-1.5 rounded-lg font-bold text-[11px] bg-slate-100 text-slate-600 hover:bg-slate-200"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              {/* Lista scrolleable con checkboxes y monto adeudado */}
              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-extrabold z-10">
                    <tr>
                      <th className="py-2.5 px-4 w-10 text-center">Sel.</th>
                      <th className="py-2.5 px-3">RIF / Cédula</th>
                      <th className="py-2.5 px-3">Contribuyente</th>
                      <th className="py-2.5 px-3">Teléfono</th>
                      <th className="py-2.5 px-3 text-center">Recibos</th>
                      <th className="py-2.5 px-4 text-right">Monto que Debe (Bs.)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {listaModal.slice(0, 250).map((m) => {
                      const checked = modalSelectedIds.has(m.identidad);
                      return (
                        <tr
                          key={m.identidad}
                          onClick={() => toggleId(m.identidad)}
                          className={`transition-colors cursor-pointer ${
                            checked ? 'bg-purple-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {}}
                              className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">{m.identidad}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800 max-w-[260px] truncate">
                            {m.contribuyente}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">{m.telefono}</td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                              {m.recibosPendientes}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-black text-rose-700 whitespace-nowrap">
                            Bs. {m.deudaTotal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })}
                    {listaModal.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-400">No hay morosos disponibles con ese filtro (los asignados a otros analistas están ocultos).</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer con botón guardar */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                <span className="text-xs text-slate-600">
                  Mostrando morosos disponibles exclusivos ({listaModal.length} libres).
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignModalAnalista(null)}
                    className="px-4 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={guardarModalAsignacion}
                    disabled={savingConfig}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Save className="w-4 h-4" />
                    {savingConfig
                      ? 'Guardando...'
                      : `Guardar Meta (${modalSelectedIds.size}${limiteMeta > 0 ? `/${limiteMeta}` : ''} Morosos)`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {/* MODAL DE ASIGNACIÓN ALEATORIA POR TRABAJADOR SEGÚN META */}
      {showRandomModal && (() => {
        const sinAsignarCount = morosos.filter((m) => !ccConfig.asignaciones[m.identidad]).length;
        const totalCupoSeleccionado = analistasVisibles
          .filter((a) => randomSelectedUsers.has(a.usuario))
          .reduce((acc, a) => {
            const meta = ccConfig.metas[a.usuario]?.llamadasDiarias ?? 30;
            const ya = getConteoAsignadosAnalista(a.usuario);
            return acc + Math.max(0, meta - ya);
          }, 0);
        const totalAAsignar = Math.min(sinAsignarCount, totalCupoSeleccionado);

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
              <div className="px-6 py-4 bg-gradient-to-r from-indigo-700 to-purple-700 text-white flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base font-black flex items-center gap-2">
                    <Shuffle className="w-5 h-5" /> Asignación Aleatoria según Meta
                  </h3>
                  <p className="text-xs text-indigo-100 mt-0.5">
                    Selecciona a qué trabajadores asignar morosos al azar hasta completar su meta mensual ({sinAsignarCount} sin asignar disponibles).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRandomModal(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs shrink-0">
                <span className="font-bold text-slate-600">
                  Trabajadores seleccionados: <strong className="text-indigo-700">{randomSelectedUsers.size}</strong> de {analistasVisibles.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const conCupo = analistasVisibles
                        .filter((a) => (ccConfig.metas[a.usuario]?.llamadasDiarias ?? 30) > getConteoAsignadosAnalista(a.usuario))
                        .map((a) => a.usuario);
                      setRandomSelectedUsers(new Set(conCupo));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold border border-indigo-200"
                  >
                    Todos con cupo
                  </button>
                  <button
                    type="button"
                    onClick={() => setRandomSelectedUsers(new Set())}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 font-bold border border-slate-200"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {analistasVisibles.map((a) => {
                  const meta = ccConfig.metas[a.usuario]?.llamadasDiarias ?? 30;
                  const ya = getConteoAsignadosAnalista(a.usuario);
                  const cupo = Math.max(0, meta - ya);
                  const checked = randomSelectedUsers.has(a.usuario);

                  return (
                    <label
                      key={a.id}
                      className={`px-6 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        cupo === 0 ? 'opacity-60 bg-slate-50/70' : checked ? 'bg-indigo-50/50 hover:bg-indigo-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={cupo === 0}
                          onChange={() => {
                            setRandomSelectedUsers((prev) => {
                              const next = new Set(prev);
                              if (next.has(a.usuario)) next.delete(a.usuario);
                              else next.add(a.usuario);
                              return next;
                            });
                          }}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 text-xs truncate">{a.nombre}</div>
                          <div className="text-[10px] font-mono text-slate-500">@{a.usuario} • {a.rol}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-[11px]">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-mono font-bold">
                          Meta: {meta}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 font-mono font-bold">
                          Tiene: {ya}
                        </span>
                        {cupo > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono font-black">
                            +{cupo} a asignar
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-600 font-bold">
                            Meta completa
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
                <div className="text-xs text-slate-600">
                  Se asignarán <strong className="text-indigo-700">{totalAAsignar}</strong> morosos aleatorios (sin repetir).
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRandomModal(false)}
                    className="px-4 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={ejecutarAsignacionAleatoria}
                    disabled={savingConfig || totalAAsignar === 0}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Shuffle className="w-4 h-4" />
                    {savingConfig ? 'Asignando...' : `Asignar ${totalAAsignar} Aleatorios`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
