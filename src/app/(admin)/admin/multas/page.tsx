'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Gavel,
  Plus,
  Search,
  FileText,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Settings,
  RefreshCw,
  ShieldAlert,
  Building2,
  X,
  Save,
  Bell,
  Ban,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAppContext } from '@/store/AppContext';
import {
  CATALOGO_INFRACCIONES,
  CategoriaMultaUsuario,
  DEFAULT_MULTA_PARAMS,
  MULTA_PARAMS_CONFIG_ID,
  MultaMetadata,
  MultaParametrosConfig,
  calcularInteresMoratorioBs,
  calcularMmvInfraccion,
  generarBoletaMultaPDF,
  generarOficioDebidoProcesoPDF,
  inferirCategoriaUsuario,
  parseMultaNotas,
} from '@/lib/multasOrdenanza';

const NOTIF_CONFIG_ID = 'aseo_multas_notificaciones';

interface MultaRow {
  id: number | string;
  referencia: string;
  identidad: string;
  contribuyente: string;
  descripcion: string;
  monto: number;
  fecha: string;
  estado: string;
  created_at?: string;
  notas?: any;
  meta: MultaMetadata;
}

interface NotifRegistro {
  paso: number; // 1, 2, 3, 4 (citacion), 5 (cierre), 6 (hacienda)
  fecha: string;
  usuario: string;
}

export default function MultasSancionesPage() {
  const { tcmmv, addAuditLog } = useAppContext();
  const [tab, setTab] = useState<'multas' | 'debido_proceso' | 'parametros'>('multas');
  const [loading, setLoading] = useState(true);
  const [tasaBcv, setTasaBcv] = useState<number>(tcmmv || 1012.07);

  const [multas, setMultas] = useState<MultaRow[]>([]);
  const [params, setParams] = useState<MultaParametrosConfig>(DEFAULT_MULTA_PARAMS);
  const [notifsMap, setNotifsMap] = useState<Record<string, NotifRegistro[]>>({});
  const [inmueblesDb, setInmueblesDb] = useState<any[]>([]);
  const [facturasPendDb, setFacturasPendDb] = useState<any[]>([]);
  const [conveniosActivosIds, setConveniosActivosIds] = useState<Set<string>>(new Set());

  // Filtros
  const [search, setSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<string>('TODOS');
  const [dpSearch, setDpSearch] = useState('');
  const [savingParams, setSavingParams] = useState(false);
  const [msgOk, setMsgOk] = useState('');

  // Modal nueva multa
  const [showNewModal, setShowNewModal] = useState(false);
  const [contribQuery, setContribQuery] = useState('');
  const [selectedInm, setSelectedInm] = useState<any | null>(null);
  const [manualIdentidad, setManualIdentidad] = useState('');
  const [manualNombre, setManualNombre] = useState('');
  const [manualDireccion, setManualDireccion] = useState('');
  const [categoria, setCategoria] = useState<CategoriaMultaUsuario>('Comercial');
  const [codInfraccion, setCodInfraccion] = useState<string>('ART14_MORA');
  const [mesesMora, setMesesMora] = useState<number>(1);
  const [reincidencia, setReincidencia] = useState<boolean>(false);
  const [interesesBs, setInteresesBs] = useState<number>(0);
  const [cuotasFraccion, setCuotasFraccion] = useState<number>(1);
  const [observaciones, setObservaciones] = useState<string>('');
  const [savingMulta, setSavingMulta] = useState(false);
  const [aplicandoMasivo, setAplicandoMasivo] = useState(false);

  const currentUser =
    typeof window !== 'undefined' ? localStorage.getItem('adminUser') || 'Administrador' : 'Administrador';

  const normId = (s: any) => String(s || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

  const cargarTodo = async () => {
    setLoading(true);
    try {
      const fetchAll = async (table: string, cols: string, filterFn?: (q: any) => any) => {
        let all: any[] = [];
        let from = 0;
        while (true) {
          let q = supabase.from(table).select(cols).range(from, from + 999);
          if (filterFn) q = filterFn(q);
          const { data, error } = await q;
          if (error || !data || data.length === 0) break;
          all = all.concat(data);
          if (data.length < 1000) break;
          from += 1000;
        }
        return all;
      };

      const [multasRes, paramsRes, notifsRes, tasaRes, inms, facs, convs] = await Promise.all([
        supabase
          .from('servicios_especiales')
          .select('*')
          .ilike('referencia', 'MULTA-%')
          .order('created_at', { ascending: false }),
        supabase.from('sistema_config').select('valor').eq('id', MULTA_PARAMS_CONFIG_ID).maybeSingle(),
        supabase.from('sistema_config').select('valor').eq('id', NOTIF_CONFIG_ID).maybeSingle(),
        supabase.from('sistema_config').select('valor').eq('id', 'tasa_bcv_semanal').maybeSingle(),
        fetchAll(
          'inmuebles',
          'id, cod_cont, inmueble, identidad, contribuyente, clasificacion, actividad_principal, cant_inmuebles, mmv_mes, direccion, sector, convenio_activo, decreto_activo, estado',
          (q) => q.neq('estado', 'Eliminado')
        ),
        fetchAll(
          'facturas',
          'id, identidad, contribuyente, referencia, monto, emision, vencimiento, estado',
          (q) => q.in('estado', ['Pendiente', 'Abonado'])
        ),
        supabase
          .from('convenios')
          .select('identidad, estado')
          .not('estado', 'in', '(Anulado,Rechazado)'),
      ]);

      if (tasaRes.data?.valor) {
        const t = parseFloat(String(tasaRes.data.valor));
        if (!isNaN(t) && t > 0) setTasaBcv(t);
      }
      if (paramsRes.data?.valor) {
        try {
          const p = typeof paramsRes.data.valor === 'string' ? JSON.parse(paramsRes.data.valor) : paramsRes.data.valor;
          setParams({ ...DEFAULT_MULTA_PARAMS, ...p });
        } catch {}
      }
      if (notifsRes.data?.valor) {
        try {
          const n = typeof notifsRes.data.valor === 'string' ? JSON.parse(notifsRes.data.valor) : notifsRes.data.valor;
          if (n && typeof n === 'object') setNotifsMap(n);
        } catch {}
      }

      const parsedMultas: MultaRow[] = ((multasRes.data as any[]) || []).map((m) => ({
        ...m,
        monto: parseFloat(String(m.monto || '0')) || 0,
        meta: parseMultaNotas(m.notas),
      }));
      setMultas(parsedMultas);
      setInmueblesDb(inms);
      setFacturasPendDb(facs);

      const convSet = new Set<string>();
      ((convs.data as any[]) || []).forEach((c) => {
        if (c.identidad) convSet.add(normId(c.identidad));
      });
      inms.forEach((i: any) => {
        if (i.convenio_activo || i.decreto_activo) convSet.add(normId(i.identidad));
      });
      setConveniosActivosIds(convSet);
    } catch (e) {
      console.error('Error cargando módulo de multas:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  const selectedInf = useMemo(
    () => CATALOGO_INFRACCIONES.find((x) => x.codigo === codInfraccion) || CATALOGO_INFRACCIONES[0],
    [codInfraccion]
  );

  // Detección automática de reincidencia para Art. 80 / Art. 81
  useEffect(() => {
    const idTarget = normId(selectedInm?.identidad || manualIdentidad);
    if (!idTarget) return;
    const previa = multas.some(
      (m) =>
        normId(m.identidad) === idTarget &&
        m.meta.codigo_infraccion === codInfraccion &&
        m.estado !== 'Anulado'
    );
    if (previa && selectedInf.mmvReincidencia) {
      setReincidencia(true);
    }
  }, [selectedInm, manualIdentidad, codInfraccion, multas, selectedInf]);

  const montoMmvCalculado = useMemo(
    () => calcularMmvInfraccion(selectedInf, categoria, reincidencia, mesesMora),
    [selectedInf, categoria, reincidencia, mesesMora]
  );

  const montoBsCalculado = useMemo(
    () => Number((montoMmvCalculado * tasaBcv + (interesesBs || 0)).toFixed(2)),
    [montoMmvCalculado, tasaBcv, interesesBs]
  );

  const resultadosBusquedaInm = useMemo(() => {
    const q = contribQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return inmueblesDb
      .filter(
        (i) =>
          String(i.contribuyente || '').toLowerCase().includes(q) ||
          String(i.identidad || '').toLowerCase().includes(q) ||
          String(i.cod_cont || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [contribQuery, inmueblesDb]);

  const guardarMulta = async (e: React.FormEvent) => {
    e.preventDefault();
    const identidad = (selectedInm?.identidad || manualIdentidad).trim();
    const contribuyente = (selectedInm?.contribuyente || manualNombre).trim();
    if (!identidad || !contribuyente) {
      alert('Selecciona un contribuyente o ingresa su RIF/C.I. y Nombre.');
      return;
    }
    if (montoMmvCalculado <= 0) {
      alert('El monto de la sanción debe ser mayor a 0 TCMV-BCV.');
      return;
    }

    setSavingMulta(true);
    try {
      const ref = `MULTA-${Math.floor(100000 + Math.random() * 900000)}`;
      const hoy = new Date().toISOString().split('T')[0];
      const meta: MultaMetadata = {
        codigo_infraccion: selectedInf.codigo,
        articulo: selectedInf.articulo,
        titulo_infraccion: selectedInf.titulo,
        grupo: selectedInf.grupo,
        categoria,
        monto_mmv: montoMmvCalculado,
        meses_mora: selectedInf.codigo === 'ART14_MORA' ? mesesMora : undefined,
        intereses_bs: interesesBs > 0 ? interesesBs : 0,
        tasa_bcv: tasaBcv,
        reincidencia,
        cod_cont: selectedInm?.cod_cont || '',
        inmueble_id: selectedInm?.id || '',
        direccion: selectedInm?.direccion || manualDireccion || 'Municipio Silva, Falcón',
        fiscal: currentUser,
        cuotas_fraccion: cuotasFraccion,
        observaciones: observaciones.trim(),
      };

      const { error } = await supabase.from('servicios_especiales').insert([
        {
          tipo: 'especial',
          identidad,
          contribuyente,
          descripcion: `Multa ${selectedInf.articulo}: ${selectedInf.titulo}${reincidencia ? ' (Reincidencia)' : ''}`,
          monto: montoBsCalculado,
          fecha: hoy,
          estado: 'Pendiente',
          referencia: ref,
          origen: 'fiscalizacion_multas',
          creado_por: currentUser,
          notas: JSON.stringify(meta),
        },
      ]);
      if (error) throw error;

      if (addAuditLog) {
        await addAuditLog(
          'EMITIR_MULTA',
          `Acta ${ref} emitida a ${contribuyente} (${identidad}) por ${selectedInf.articulo}: ${montoMmvCalculado} TCMV-BCV (Bs. ${montoBsCalculado.toFixed(2)})`
        );
      }

      setShowNewModal(false);
      setSelectedInm(null);
      setContribQuery('');
      setManualIdentidad('');
      setManualNombre('');
      setManualDireccion('');
      setObservaciones('');
      setInteresesBs(0);
      setReincidencia(false);
      setCuotasFraccion(1);
      setMsgOk(`Acta de multa ${ref} emitida correctamente.`);
      setTimeout(() => setMsgOk(''), 4000);
      await cargarTodo();
    } catch (err: any) {
      alert('Error emitiendo multa: ' + (err.message || err));
    } finally {
      setSavingMulta(false);
    }
  };

  const cambiarEstadoMulta = async (m: MultaRow, nuevoEstado: 'Exonerado' | 'Anulado') => {
    const motivo = window.prompt(
      `Ingresa el motivo obligatorio para marcar el acta ${m.referencia} (${m.contribuyente}) como ${nuevoEstado.toUpperCase()}:`
    );
    if (!motivo || !motivo.trim()) return;

    const updatedMeta: MultaMetadata = {
      ...m.meta,
      motivo_anulacion: motivo.trim(),
      anulado_por: currentUser,
    };
    const { error } = await supabase
      .from('servicios_especiales')
      .update({ estado: nuevoEstado, notas: JSON.stringify(updatedMeta) })
      .eq('id', m.id);
    if (error) {
      alert('Error actualizando estado: ' + error.message);
      return;
    }
    if (addAuditLog) {
      await addAuditLog(`MULTA_${nuevoEstado.toUpperCase()}`, `${m.referencia} (${m.identidad}) — Motivo: ${motivo.trim()}`);
    }
    await cargarTodo();
  };

  const guardarParametros = async () => {
    setSavingParams(true);
    try {
      const { error } = await supabase
        .from('sistema_config')
        .upsert({ id: MULTA_PARAMS_CONFIG_ID, valor: JSON.stringify(params) }, { onConflict: 'id' });
      if (error) throw error;
      setMsgOk('Parámetros de Ordenanza guardados correctamente.');
      setTimeout(() => setMsgOk(''), 3500);
    } catch (e: any) {
      alert('Error guardando parámetros: ' + (e.message || e));
    } finally {
      setSavingParams(false);
    }
  };

  // Cálculo de Morosos elegibles para Debido Proceso (Art. 14 y 87) — agrupado por INMUEBLE independiente
  const morososDebidoProceso = useMemo(() => {
    const hoyMs = Date.now();
    const inmsById = new Map<string, any[]>();
    inmueblesDb.forEach((i) => {
      const k = normId(i.identidad);
      if (!k) return;
      if (!inmsById.has(k)) inmsById.set(k, []);
      inmsById.get(k)!.push(i);
    });

    const map = new Map<
      string,
      {
        identidad: string;
        contribuyente: string;
        codCont: string;
        inmuebleLabel: string;
        direccion: string;
        categoria: CategoriaMultaUsuario;
        mesesVencidos: number;
        capitalBs: number;
        interesesBs: number;
        multaMmv: number;
        tieneConvenio: boolean;
      }
    >();

    facturasPendDb.forEach((f) => {
      const k = normId(f.identidad);
      if (!k) return;
      const tieneConv = conveniosActivosIds.has(k);
      if (params.excluirConConvenio && tieneConv) return;

      const emision = String(f.emision || '').slice(0, 10);
      if (!emision) return;
      const dt = new Date(emision + 'T12:00:00');
      if (isNaN(dt.getTime())) return;
      const dias = Math.floor((hoyMs - dt.getTime()) / (1000 * 60 * 60 * 24));
      if (dias < params.diasGraciaMora) return;

      const userInms = inmsById.get(k) || [];
      const refNorm = normId(f.referencia);
      let inm = userInms.find((i) => {
        const iNorm = normId(i.inmueble);
        return iNorm.length > 2 && iNorm !== 'PRINCIPAL' && refNorm.includes(iNorm);
      });
      if (!inm) {
        inm = userInms.find((i) => {
          const cNorm = normId(i.cod_cont);
          return cNorm.length > 2 && refNorm.includes(cNorm);
        });
      }
      if (!inm) inm = userInms[0];

      const inmLabel =
        inm?.inmueble && inm.inmueble !== 'Principal'
          ? String(inm.inmueble)
          : String(inm?.cod_cont || 'Principal');
      const groupKey = userInms.length > 1 && inm?.id ? `${k}::${inm.id}` : k;

      const m = parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
      const intFac = calcularInteresMoratorioBs(m, dias - params.diasGraciaMora, params.tasaActivaBcvAnual);
      const cat = inferirCategoriaUsuario(inm);

      if (!map.has(groupKey)) {
        map.set(groupKey, {
          identidad: f.identidad,
          contribuyente: inm?.contribuyente || f.contribuyente || f.identidad,
          codCont: inm?.cod_cont || '',
          inmuebleLabel: inmLabel,
          direccion: inm?.direccion || '',
          categoria: cat,
          mesesVencidos: 0,
          capitalBs: 0,
          interesesBs: 0,
          multaMmv: 0,
          tieneConvenio: tieneConv,
        });
      }
      const row = map.get(groupKey)!;
      row.mesesVencidos += 1;
      row.capitalBs += m;
      row.interesesBs += intFac;
    });

    const art14 = CATALOGO_INFRACCIONES[0];
    const minMeses = Math.max(1, params.mesesMinimosMora || 4);
    return Array.from(map.values())
      .filter((r) => r.mesesVencidos >= minMeses)
      .map((r) => {
        const mesesAplicables = Math.min(r.mesesVencidos, Math.max(1, params.topeMesesMulta));
        return {
          ...r,
          multaMmv: calcularMmvInfraccion(art14, r.categoria, false, mesesAplicables),
        };
      })
      .filter((r) => {
        const q = dpSearch.trim().toLowerCase();
        if (!q) return true;
        return (
          r.contribuyente.toLowerCase().includes(q) ||
          r.identidad.toLowerCase().includes(q) ||
          r.codCont.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.capitalBs - a.capitalBs);
  }, [facturasPendDb, inmueblesDb, conveniosActivosIds, params, dpSearch]);

  const registrarYDescargarOficio = async (
    m: (typeof morososDebidoProceso)[number],
    tipoDoc: 'NOTIFICACION_1' | 'NOTIFICACION_2' | 'NOTIFICACION_3' | 'CITACION' | 'CIERRE_TEMPORAL' | 'REMISION_HACIENDA',
    pasoNum: number
  ) => {
    generarOficioDebidoProcesoPDF({
      tipoDoc,
      contribuyente: m.contribuyente,
      identidad: m.identidad,
      codCont: m.codCont,
      direccion: m.direccion,
      categoria: m.categoria,
      mesesVencidos: m.mesesVencidos,
      deudaCapitalBs: m.capitalBs,
      multaEstimadaMmv: m.multaMmv,
      interesesBs: m.interesesBs,
      tasaBcv,
    });

    const k = normId(m.identidad);
    const prevList = notifsMap[k] || [];
    const nextList = [
      ...prevList,
      { paso: pasoNum, fecha: new Date().toISOString().split('T')[0], usuario: currentUser },
    ];
    const nextAll = { ...notifsMap, [k]: nextList };
    setNotifsMap(nextAll);
    await supabase
      .from('sistema_config')
      .upsert({ id: NOTIF_CONFIG_ID, valor: JSON.stringify(nextAll) }, { onConflict: 'id' });
  };

  const emitirMultasMasivasArt14 = async () => {
    const yaTienenPend = new Set(
      multas
        .filter((m) => m.estado === 'Pendiente' && m.meta.codigo_infraccion === 'ART14_MORA')
        .map((m) => {
          const inmTag = normId((m.meta as any)?.inmueble || m.meta.cod_cont || '');
          return inmTag ? `${normId(m.identidad)}::${inmTag}` : normId(m.identidad);
        })
    );
    const pendientes = morososDebidoProceso.filter((m) => {
      const kBase = normId(m.identidad);
      const kInm = `${kBase}::${normId(m.inmuebleLabel || m.codCont)}`;
      return !yaTienenPend.has(kBase) && !yaTienenPend.has(kInm);
    });
    if (pendientes.length === 0) {
      alert('Todos los morosos elegibles ya tienen una multa Art. 14 pendiente.');
      return;
    }
    if (
      !confirm(
        `¿Aplicar Multas Art. 14 MASIVAMENTE a ${pendientes.length} contribuyentes con ≥${params.mesesMinimosMora || 4} meses vencidos (>${params.diasGraciaMora} días)?\n\nCada multa podrá eliminarse individualmente desde Caja o desde este módulo.`
      )
    ) {
      return;
    }
    setAplicandoMasivo(true);
    try {
      const hoy = new Date().toISOString().split('T')[0];
      const rowsToInsert = pendientes.map((m, idx) => {
        const ref = `MULTA-${String(Date.now()).slice(-5)}${String(idx).padStart(3, '0')}`;
        const montoBs = Number((m.multaMmv * tasaBcv + m.interesesBs).toFixed(2));
        const meta: MultaMetadata & { inmueble?: string } = {
          codigo_infraccion: 'ART14_MORA',
          articulo: 'Art. 14 / 84–86',
          titulo_infraccion: 'Falta de Pago / Morosidad Mensual',
          grupo: 'Mora',
          categoria: m.categoria,
          monto_mmv: m.multaMmv,
          meses_mora: Math.min(m.mesesVencidos, Math.max(1, params.topeMesesMulta)),
          intereses_bs: Number(m.interesesBs.toFixed(2)),
          tasa_bcv: tasaBcv,
          reincidencia: false,
          cod_cont: m.codCont,
          inmueble: m.inmuebleLabel,
          direccion: m.direccion,
          fiscal: currentUser,
          cuotas_fraccion: 1,
          observaciones: `Multa masiva Art. 14 — Inmueble ${m.inmuebleLabel} por ${m.mesesVencidos} mes(es) vencidos (> ${params.diasGraciaMora} días).`,
        };
        return {
          tipo: 'especial',
          identidad: m.identidad,
          contribuyente: m.contribuyente,
          descripcion: `Multa Art. 14 — ${m.inmuebleLabel} (${m.mesesVencidos}m vencidos — ${m.categoria})`,
          monto: montoBs,
          fecha: hoy,
          estado: 'Pendiente',
          referencia: ref,
          origen: 'fiscalizacion_multas',
          creado_por: currentUser,
          notas: JSON.stringify(meta),
        };
      });

      for (let i = 0; i < rowsToInsert.length; i += 50) {
        const { error } = await supabase.from('servicios_especiales').insert(rowsToInsert.slice(i, i + 50));
        if (error) throw error;
      }

      if (addAuditLog) {
        await addAuditLog('MULTAS_MASIVAS_ART14', `Aplicadas ${rowsToInsert.length} multas Art. 14 masivamente por ${currentUser}`);
      }
      setMsgOk(`Se aplicaron ${rowsToInsert.length} multas Art. 14 masivamente.`);
      setTimeout(() => setMsgOk(''), 5000);
      await cargarTodo();
      setTab('multas');
    } catch (e: any) {
      alert('Error aplicando multas masivas: ' + (e.message || e));
    } finally {
      setAplicandoMasivo(false);
    }
  };

  const eliminarTodasPendientes = async () => {
    const pend = multas.filter((m) => m.estado === 'Pendiente');
    if (pend.length === 0) return alert('No hay multas pendientes para eliminar.');
    if (!confirm(`¿ELIMINAR las ${pend.length} multas pendientes del sistema? (Las pagadas no se tocan)`)) return;
    setAplicandoMasivo(true);
    try {
      const ids = pend.map((m) => m.id);
      for (let i = 0; i < ids.length; i += 100) {
        const { error } = await supabase.from('servicios_especiales').delete().in('id', ids.slice(i, i + 100));
        if (error) throw error;
      }
      setMsgOk(`Se eliminaron ${ids.length} multas pendientes.`);
      setTimeout(() => setMsgOk(''), 4000);
      await cargarTodo();
    } catch (e: any) {
      alert('Error eliminando multas: ' + (e.message || e));
    } finally {
      setAplicandoMasivo(false);
    }
  };

  const emitirMultaDirectaDesdeMoroso = (m: (typeof morososDebidoProceso)[number]) => {
    const inm = inmueblesDb.find((i) => normId(i.identidad) === normId(m.identidad)) || null;
    setSelectedInm(inm);
    setManualIdentidad(m.identidad);
    setManualNombre(m.contribuyente);
    setManualDireccion(m.direccion);
    setCategoria(m.categoria);
    setCodInfraccion('ART14_MORA');
    setMesesMora(Math.min(m.mesesVencidos, Math.max(1, params.topeMesesMulta)));
    setInteresesBs(Number(m.interesesBs.toFixed(2)));
    setReincidencia(false);
    setObservaciones(
      `Multa Art. 14 por ${m.mesesVencidos} mes(es) vencidos (> ${params.diasGraciaMora} días). Capital adeudado: Bs. ${m.capitalBs.toLocaleString('es-VE', { minimumFractionDigits: 2 })}.`
    );
    setShowNewModal(true);
  };

  const multasFiltradas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return multas.filter((m) => {
      if (estadoFiltro !== 'TODOS' && m.estado !== estadoFiltro) return false;
      if (!q) return true;
      return (
        m.referencia.toLowerCase().includes(q) ||
        m.identidad.toLowerCase().includes(q) ||
        m.contribuyente.toLowerCase().includes(q) ||
        m.meta.articulo.toLowerCase().includes(q) ||
        m.meta.titulo_infraccion.toLowerCase().includes(q)
      );
    });
  }, [multas, search, estadoFiltro]);

  const kpis = useMemo(() => {
    const pend = multas.filter((m) => m.estado === 'Pendiente');
    const pag = multas.filter((m) => m.estado === 'Pagado');
    const montoPendBs = pend.reduce(
      (s, m) => s + (m.meta.monto_mmv > 0 ? m.meta.monto_mmv * tasaBcv + (m.meta.intereses_bs || 0) : m.monto),
      0
    );
    const montoPagBs = pag.reduce((s, m) => s + m.monto, 0);
    return {
      pendCount: pend.length,
      montoPendBs,
      pagCount: pag.length,
      montoPagBs,
      morososElegibles: morososDebidoProceso.length,
    };
  }, [multas, tasaBcv, morososDebidoProceso]);

  const fmtBs = (n: number) =>
    `Bs. ${n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto p-4 sm:p-6">
      {/* CABECERA */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-700">
            <Gavel className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-800 uppercase tracking-wide">
              Multas, Sanciones y Debido Proceso
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Ordenanza de Aseo Urbano del Municipio José Laurencio Silva (Art. 11, 14, 33, 80–87) · Tasa TCMV-BCV: <strong>{fmtBs(tasaBcv)}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-black border ${
              params.modoActivo
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
          >
            {params.modoActivo ? '● COBRO ACTIVO EN CAJA' : '● MODO INFORMATIVO / PILOTO'}
          </span>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Imponer Multa / Acta
          </button>
          <button
            type="button"
            onClick={cargarTodo}
            disabled={loading}
            className="p-2 bg-white border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-50"
            title="Refrescar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-rose-600' : ''}`} />
          </button>
        </div>
      </div>

      {msgOk && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {msgOk}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Multas Pendientes</div>
          <div className="text-2xl font-black text-rose-700 mt-1">{kpis.pendCount}</div>
          <div className="text-xs font-bold text-slate-600 mt-0.5 font-mono">{fmtBs(kpis.montoPendBs)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Multas Recaudadas (Pagadas)</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{kpis.pagCount}</div>
          <div className="text-xs font-bold text-slate-600 mt-0.5 font-mono">{fmtBs(kpis.montoPagBs)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Morosos Elegibles (≥{params.mesesMinimosMora || 4} meses)</div>
          <div className="text-2xl font-black text-amber-700 mt-1">{kpis.morososElegibles}</div>
          <div className="text-xs text-slate-500 mt-0.5">Sin convenio activo · Art. 14 y 87</div>
        </div>
      </div>

      {/* PESTAÑAS */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => setTab('multas')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
            tab === 'multas' ? 'bg-rose-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Gavel className="w-4 h-4" /> Actas y Multas Emitidas ({multas.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('debido_proceso')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
            tab === 'debido_proceso' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Bell className="w-4 h-4" /> Debido Proceso / Morosos Art. 87 ({morososDebidoProceso.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('parametros')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
            tab === 'parametros' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Settings className="w-4 h-4" /> Parámetros de Ordenanza
        </button>
      </div>

      {/* TAB 1: MULTAS EMITIDAS */}
      {tab === 'multas' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por acta, RIF, contribuyente o artículo..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl outline-none focus:border-rose-500"
              />
            </div>
            <div className="flex gap-1.5 text-xs flex-wrap items-center">
              {['TODOS', 'Pendiente', 'Pagado', 'Exonerado', 'Anulado'].map((est) => (
                <button
                  key={est}
                  type="button"
                  onClick={() => setEstadoFiltro(est)}
                  className={`px-3 py-1.5 rounded-lg font-bold ${
                    estadoFiltro === est ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {est}
                </button>
              ))}
              {kpis.pendCount > 0 && (
                <button
                  type="button"
                  disabled={aplicandoMasivo}
                  onClick={eliminarTodasPendientes}
                  className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 font-bold"
                >
                  Eliminar Pendientes ({kpis.pendCount})
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Acta / Fecha</th>
                  <th className="py-3 px-3">Contribuyente</th>
                  <th className="py-3 px-3">Artículo / Infracción</th>
                  <th className="py-3 px-3 text-center">TCMV-BCV</th>
                  <th className="py-3 px-3 text-right">Monto Actual (Bs.)</th>
                  <th className="py-3 px-3 text-center">Estado</th>
                  <th className="py-3 px-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {multasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No hay actas de multa registradas con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  multasFiltradas.map((m) => {
                    const montoActual =
                      m.estado === 'Pendiente' && m.meta.monto_mmv > 0
                        ? m.meta.monto_mmv * tasaBcv + (m.meta.intereses_bs || 0)
                        : m.monto;
                    return (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-black text-rose-700">{m.referencia}</div>
                          <div className="text-[10px] text-slate-500">{m.fecha}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-800">{m.contribuyente}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {m.identidad} {m.meta.cod_cont ? `· ${m.meta.cod_cont}` : ''} · {m.meta.categoria}
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-[280px]">
                          <div className="font-bold text-slate-800">
                            {m.meta.articulo}{' '}
                            {m.meta.reincidencia && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-black">
                                REINCIDENCIA
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{m.meta.titulo_infraccion}</div>
                          {(m.meta as any)?.motivo_eliminacion && (
                            <div className="mt-1.5 px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-[10px] text-amber-950 whitespace-normal">
                              <span className="font-bold text-amber-800">Nota eliminación:</span> {(m.meta as any).motivo_eliminacion}
                              {(m.meta as any).eliminado_por && (
                                <span className="block text-[9px] text-amber-700 mt-0.5">
                                  Por: {(m.meta as any).eliminado_por}
                                  {(m.meta as any).fecha_eliminacion
                                    ? ` · ${new Date((m.meta as any).fecha_eliminacion).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                                    : ''}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-slate-800">
                          {m.meta.monto_mmv > 0 ? `${m.meta.monto_mmv.toFixed(0)} MMV` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                          {fmtBs(montoActual)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                              m.estado === 'Pagado'
                                ? 'bg-emerald-100 text-emerald-800'
                                : m.estado === 'Pendiente'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {m.estado}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const MESES_NOM = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
                                const idKey = normId(m.identidad);
                                const userInms = inmueblesDb.filter((i) => normId(i.identidad) === idKey);
                                const targetInmNorm = normId((m.meta as any)?.inmueble || '');
                                const allFacsContrib = facturasPendDb
                                  .filter((f) => normId(f.identidad) === idKey)
                                  .sort((a, b) => String(a.emision || '').localeCompare(String(b.emision || '')));
                                const facsDelInmueble =
                                  userInms.length > 1 && targetInmNorm && targetInmNorm !== 'PRINCIPAL'
                                    ? allFacsContrib.filter((f) => normId(f.referencia).includes(targetInmNorm))
                                    : allFacsContrib;
                                const facsContrib = facsDelInmueble.length > 0 ? facsDelInmueble : allFacsContrib;

                                const mesesPendientesLista: string[] = [];
                                const deudaCapitalBs = facsContrib.reduce((sum, f) => {
                                  const ref = String(f.referencia || '');
                                  const em = String(f.emision || '').slice(0, 7);
                                  if (/^\d{4}-\d{2}$/.test(em)) {
                                    const [yy, mm] = em.split('-');
                                    const lbl = `${MESES_NOM[parseInt(mm, 10) - 1] || mm} ${yy}`;
                                    mesesPendientesLista.push(lbl);
                                  } else if (ref) {
                                    mesesPendientesLista.push(ref);
                                  }

                                  let mFac = parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
                                  if (ref.startsWith('CM-') && f.estado !== 'Abonado' && tasaBcv > 0 && userInms.length > 0) {
                                    const refNorm = ref.replace(/[^A-Z0-9]/gi, '').toUpperCase();
                                    let targetInms = userInms.filter((inm: any) => {
                                      const inmNorm = String(inm.inmueble || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
                                      return inmNorm.length >= 3 && inmNorm !== 'PRINCIPAL' && refNorm.includes(inmNorm);
                                    });
                                    if (targetInms.length === 0) {
                                      targetInms = userInms.filter((inm: any) => {
                                        const codNorm = String(inm.cod_cont || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
                                        return codNorm.length >= 3 && refNorm.includes(codNorm);
                                      });
                                    }
                                    if (targetInms.length === 0) targetInms = userInms;
                                    const monthlyMmv = targetInms.reduce(
                                      (acc: number, inm: any) => acc + (parseFloat(inm.mmv_mes || '0') || 0) * (parseFloat(inm.cant_inmuebles || '1') || 1),
                                      0
                                    );
                                    if (monthlyMmv > 0) mFac = monthlyMmv * tasaBcv;
                                  }
                                  return sum + mFac;
                                }, 0);

                                const hoyMs = Date.now();
                                let diasMoraMax = 0;
                                facsContrib.forEach((f) => {
                                  const em = String(f.emision || '').slice(0, 10);
                                  const dt = em ? new Date(em + 'T12:00:00') : null;
                                  if (dt && !isNaN(dt.getTime())) {
                                    const d = Math.floor((hoyMs - dt.getTime()) / 86400000) - params.diasGraciaMora;
                                    if (d > diasMoraMax) diasMoraMax = d;
                                  }
                                });

                                generarBoletaMultaPDF({
                                  referencia: m.referencia,
                                  fecha: m.fecha,
                                  identidad: m.identidad,
                                  contribuyente: m.contribuyente,
                                  monto: montoActual,
                                  estado: m.estado,
                                  meta: m.meta,
                                  tasaActual: tasaBcv,
                                  mesesDeudaTotal: facsContrib.length,
                                  mesesPendientesLista,
                                  deudaCapitalBs,
                                  tasaActivaBcvAnual: params.tasaActivaBcvAnual,
                                  diasMoraMax: diasMoraMax > 0 ? diasMoraMax : undefined,
                                });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] inline-flex items-center gap-1"
                            >
                              <FileText className="w-3.5 h-3.5" /> Boleta PDF
                            </button>
                            {m.estado === 'Pendiente' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => cambiarEstadoMulta(m, 'Exonerado')}
                                  className="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-bold text-[11px]"
                                  title="Exonerar multa (requiere motivo)"
                                >
                                  Exonerar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => cambiarEstadoMulta(m, 'Anulado')}
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]"
                                  title="Anular acta"
                                >
                                  Anular
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DEBIDO PROCESO (ART. 14 Y 87) */}
      {tab === 'debido_proceso' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 bg-amber-50/50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                Flujo Legal de 3 Notificaciones (cada 15 días), Citación, Cierre y Hacienda
              </h2>
              <p className="text-[11px] text-slate-600">
                Contribuyentes con ≥{params.mesesMinimosMora || 4} meses vencidos (&gt;{params.diasGraciaMora} días) {params.excluirConConvenio ? '(excluye convenios/decretos activos)' : ''}.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={aplicandoMasivo || morososDebidoProceso.length === 0}
                onClick={emitirMultasMasivasArt14}
                className="px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs"
              >
                <Gavel className="w-4 h-4" />
                {aplicandoMasivo ? 'Aplicando...' : `Aplicar Multas Art. 14 Masivamente (${morososDebidoProceso.length})`}
              </button>
              <div className="relative min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={dpSearch}
                  onChange={(e) => setDpSearch(e.target.value)}
                  placeholder="Buscar contribuyente o RIF..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Contribuyente</th>
                  <th className="py-3 px-3 text-center">Meses Venc.</th>
                  <th className="py-3 px-3 text-right">Capital Vencido</th>
                  <th className="py-3 px-3 text-right">Multa Art. 14 Est.</th>
                  <th className="py-3 px-3 text-center">Notificaciones</th>
                  <th className="py-3 px-4 text-center">Oficios y Sanción (PDF)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {morososDebidoProceso.slice(0, 120).map((m) => {
                  const hist = notifsMap[normId(m.identidad)] || [];
                  const maxPaso = hist.reduce((mx, h) => Math.max(mx, h.paso), 0);
                  const nextNotif = Math.min(3, maxPaso + 1) as 1 | 2 | 3;
                  return (
                    <tr key={m.identidad} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{m.contribuyente}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {m.identidad} {m.codCont ? `· ${m.codCont}` : ''} · {m.categoria}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-black">
                          {m.mesesVencidos} m
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                        {fmtBs(m.capitalBs)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="font-mono font-black text-rose-700">{m.multaMmv} MMV</div>
                        <div className="text-[10px] font-mono text-slate-500">{fmtBs(m.multaMmv * tasaBcv)}</div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px]">
                          {Math.min(3, maxPaso)}/3 enviadas
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              registrarYDescargarOficio(
                                m,
                                nextNotif === 1 ? 'NOTIFICACION_1' : nextNotif === 2 ? 'NOTIFICACION_2' : 'NOTIFICACION_3',
                                nextNotif
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[10px]"
                          >
                            Notif. #{nextNotif}
                          </button>
                          <button
                            type="button"
                            onClick={() => registrarYDescargarOficio(m, 'CITACION', 4)}
                            className="px-2 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 font-bold text-[10px]"
                          >
                            Citación
                          </button>
                          <button
                            type="button"
                            onClick={() => registrarYDescargarOficio(m, 'CIERRE_TEMPORAL', 5)}
                            className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold text-[10px]"
                          >
                            Cierre 3d
                          </button>
                          <button
                            type="button"
                            onClick={() => registrarYDescargarOficio(m, 'REMISION_HACIENDA', 6)}
                            className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-[10px]"
                          >
                            Hacienda
                          </button>
                          <button
                            type="button"
                            onClick={() => emitirMultaDirectaDesdeMoroso(m)}
                            className="px-2 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold text-[10px]"
                          >
                            + Multa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PARÁMETROS */}
      {tab === 'parametros' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl space-y-5 shadow-xs">
          <div>
            <h2 className="text-base font-black text-slate-800">Configuración Legal de Multas e Intereses</h2>
            <p className="text-xs text-slate-500">
              Controla cuándo se muestran y cobran multas en Caja y los parámetros de mora de la Ordenanza.
            </p>
          </div>

          <label className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <div>
              <div className="text-xs font-black text-slate-800">Activar Cobro de Multas en Caja</div>
              <div className="text-[11px] text-slate-500">
                Si se desactiva, el módulo funciona en Modo Informativo / Piloto sin mostrar multas para cobro en Caja.
              </div>
            </div>
            <input
              type="checkbox"
              checked={params.modoActivo}
              onChange={(e) => setParams({ ...params, modoActivo: e.target.checked })}
              className="w-5 h-5 accent-emerald-600"
            />
          </label>

          <label className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <div>
              <div className="text-xs font-black text-slate-800">Excluir Contribuyentes con Convenio / Decreto Activo</div>
              <div className="text-[11px] text-slate-500">
                Evita notificar o multar por mora a usuarios que ya firmaron acuerdo de regularización.
              </div>
            </div>
            <input
              type="checkbox"
              checked={params.excluirConConvenio}
              onChange={(e) => setParams({ ...params, excluirConConvenio: e.target.checked })}
              className="w-5 h-5 accent-emerald-600"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tasa Activa BCV (% anual)</label>
              <input
                type="number"
                step="0.1"
                value={params.tasaActivaBcvAnual}
                onChange={(e) => setParams({ ...params, tasaActivaBcvAnual: parseFloat(e.target.value) || 0 })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Meses Mínimos Vencidos (Multa)</label>
              <input
                type="number"
                min={1}
                value={params.mesesMinimosMora || 4}
                onChange={(e) => setParams({ ...params, mesesMinimosMora: Math.max(1, parseInt(e.target.value) || 4) })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Días de Gracia (Art. 84)</label>
              <input
                type="number"
                value={params.diasGraciaMora}
                onChange={(e) => setParams({ ...params, diasGraciaMora: parseInt(e.target.value) || 30 })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tope Meses Multa (COT)</label>
              <input
                type="number"
                value={params.topeMesesMulta}
                onChange={(e) => setParams({ ...params, topeMesesMulta: parseInt(e.target.value) || 12 })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-bold"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={guardarParametros}
            disabled={savingParams}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" /> {savingParams ? 'Guardando...' : 'Guardar Parámetros'}
          </button>
        </div>
      )}

      {/* MODAL IMPONER NUEVA MULTA */}
      {showNewModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="bg-rose-800 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gavel className="w-5 h-5" />
                <h2 className="font-black text-sm uppercase">Imponer Multa / Acta de Sanción (Ordenanza Silva)</h2>
              </div>
              <button type="button" onClick={() => setShowNewModal(false)} className="text-rose-200 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={guardarMulta} className="p-5 space-y-4 overflow-y-auto text-xs">
              {/* Buscador contribuyente */}
              <div className="space-y-2">
                <label className="font-bold text-slate-700 block">Buscar Contribuyente en Base Oficial</label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={contribQuery}
                    onChange={(e) => setContribQuery(e.target.value)}
                    placeholder="Escribe nombre, RIF/C.I. o Cuenta Contrato..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl outline-none focus:border-rose-500"
                  />
                </div>
                {resultadosBusquedaInm.length > 0 && (
                  <div className="border border-slate-200 rounded-xl max-h-40 overflow-y-auto divide-y divide-slate-100 bg-slate-50">
                    {resultadosBusquedaInm.map((inm) => (
                      <button
                        key={inm.id}
                        type="button"
                        onClick={() => {
                          setSelectedInm(inm);
                          setManualIdentidad(inm.identidad || '');
                          setManualNombre(inm.contribuyente || '');
                          setManualDireccion(inm.direccion || '');
                          setCategoria(inferirCategoriaUsuario(inm));
                          setContribQuery('');
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-rose-50 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-slate-800">{inm.contribuyente}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {inm.identidad} · {inm.cod_cont || 'S/C'} · {inm.actividad_principal || inm.clasificacion}
                          </div>
                        </div>
                        <Building2 className="w-4 h-4 text-slate-400" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={manualIdentidad}
                    onChange={(e) => setManualIdentidad(e.target.value)}
                    placeholder="RIF / C.I. (ej. J-123456789)"
                    className="border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold"
                  />
                  <input
                    type="text"
                    required
                    value={manualNombre}
                    onChange={(e) => setManualNombre(e.target.value)}
                    placeholder="Razón Social / Nombre del Infractor"
                    className="border border-slate-300 rounded-xl px-3 py-2 font-bold"
                  />
                </div>
              </div>

              {/* Infracción */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Infracción / Artículo de Ordenanza</label>
                  <select
                    value={codInfraccion}
                    onChange={(e) => {
                      setCodInfraccion(e.target.value);
                      setReincidencia(false);
                    }}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-semibold bg-white"
                  >
                    {CATALOGO_INFRACCIONES.map((inf) => (
                      <option key={inf.codigo} value={inf.codigo}>
                        [{inf.articulo}] {inf.titulo}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Categoría de Usuario</label>
                  <select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value as CategoriaMultaUsuario)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-semibold bg-white"
                  >
                    <option value="Residencial">Residencial</option>
                    <option value="Comercial">Comercial</option>
                    <option value="Multifamiliar / Industrial">Multifamiliar / Condominio / Industrial</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600">
                <strong>Base legal ({selectedInf.articulo}):</strong> {selectedInf.descripcion}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {selectedInf.codigo === 'ART14_MORA' && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Meses Impagos</label>
                    <input
                      type="number"
                      min={1}
                      max={36}
                      value={mesesMora}
                      onChange={(e) => setMesesMora(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold"
                    />
                  </div>
                )}
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Intereses Moratorios (Bs.)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={interesesBs}
                    onChange={(e) => setInteresesBs(parseFloat(e.target.value) || 0)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Fraccionamiento (hasta 3 cuotas)</label>
                  <select
                    value={cuotasFraccion}
                    onChange={(e) => setCuotasFraccion(parseInt(e.target.value) || 1)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold bg-white"
                  >
                    <option value={1}>Pago Único (1 cuota)</option>
                    <option value={2}>Fraccionar en 2 cuotas</option>
                    <option value={3}>Fraccionar en 3 cuotas (máx.)</option>
                  </select>
                </div>
              </div>

              {selectedInf.mmvReincidencia && (
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reincidencia}
                    onChange={(e) => setReincidencia(e.target.checked)}
                    className="w-4 h-4 accent-rose-700"
                  />
                  <span className="font-bold text-rose-900">
                    Aplicar tarifa por REINCIDENCIA ({selectedInf.mmvReincidencia} TCMV-BCV)
                  </span>
                </label>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">Observaciones / Hechos del Acta</label>
                <textarea
                  rows={2}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Describe los hechos, ubicación o detalles de la fiscalización..."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2"
                />
              </div>

              {/* Resumen */}
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs font-black text-rose-900">TOTAL SANCIÓN A EMITIR</div>
                  <div className="text-[11px] text-rose-700">
                    {montoMmvCalculado.toFixed(2)} TCMV-BCV × {fmtBs(tasaBcv)}
                    {interesesBs > 0 ? ` + ${fmtBs(interesesBs)} intereses` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black font-mono text-rose-700">{fmtBs(montoBsCalculado)}</div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingMulta}
                  className="px-5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black inline-flex items-center gap-1.5"
                >
                  <Gavel className="w-4 h-4" /> {savingMulta ? 'Emitiendo...' : 'Emitir Acta de Multa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
