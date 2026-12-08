'use client';
import { procesarEstadisticasCenso, generarReporteCensoEstadisticoPDF } from '@/lib/pdfCensoReport';
import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useAppContext } from '@/store/AppContext';
import { Download, RefreshCw, BarChart3 } from 'lucide-react';
import * as xlsx from 'xlsx';
import { generarLibroVentas as generarLibroVentasExcel } from './generators/LibroVentas';
import { generarSaldosFavorExcel } from './generators/SaldoAFavor';
import { generarCorteCajaPDF, generarIngresoBancarioPDF } from './generators/PdfReports';
import { generarEmpleadosExcel } from './generators/Empleados';
import { generarFiscalizacionExcel } from './generators/Fiscalizacion';
import { generarCuadreCajaPDF } from './generators/CuadreCaja';
import { generarMorososExcel, generarMorososPDF } from './generators/Morosos';
import CajaIngresosMain from './views/CajaIngresosMain';
import CuadreCaja from './views/CuadreCaja';
import NuevosInscritosView from './views/NuevosInscritosView';
import ConveniosView from './views/ConveniosView';
import SolventesView from './views/SolventesView';
import UsuariosCancelaronView from './views/UsuariosCancelaronView';
import BitacoraView from './views/BitacoraView';
import ServiciosEspecialesReportView from './views/ServiciosEspecialesReportView';
import SupervisorRutaReportView from './views/SupervisorRutaReportView';
import CallCenterReportView from './views/CallCenterReportView';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

type ActiveView = null | 'ingresos' | 'corte' | 'libro-ventas' | 'fiscalizacion' | 'empleados' | 'saldos' | 'ingreso-bancario' | 'morosos' | 'transferencias' | 'inscritos' | 'convenios' | 'solventes' | 'usuarios-cancelaron' | 'bitacora' | 'censo' | 'servicios-especiales' | 'supervisor-ruta' | 'call-center';

const CARDS = [
  { id: 'ingresos' as ActiveView,       label: 'Caja - Ingresos',         emoji: '🖨️',  desc: 'General de Ingresos, Corte, Libro de Ventas', adminOnly: false },
  { id: 'corte' as ActiveView,          label: 'Cuadre de Caja',          emoji: '🗂️',  desc: 'Cuadre diario por cajero y forma de pago',    adminOnly: false },
  { id: 'fiscalizacion' as ActiveView,  label: 'Fiscalizacion',           emoji: '🛡️',  desc: 'Reporte de contribuyentes fiscalizados',       adminOnly: true  },
  { id: 'saldos' as ActiveView,         label: 'Saldo a Favor',           emoji: '💳',  desc: 'Contribuyentes con saldo a favor vigente',     adminOnly: true  },
  { id: 'empleados' as ActiveView,      label: 'Gestion Empleados',       emoji: '👥',  desc: 'Reporte mensual del personal',                 adminOnly: true  },
  { id: 'morosos' as ActiveView,        label: 'Reporte Morosos',         emoji: '🔴',  desc: 'Contribuyentes con deuda pendiente',           adminOnly: true  },
  { id: 'transferencias' as ActiveView,  label: 'Transferencias',          emoji: '🏦',  desc: 'Por Verificar, Pendiente, Débito y Aprobadas',  adminOnly: true  },
  { id: 'inscritos' as ActiveView,       label: 'Nuevos Inscritos',        emoji: '📋',  desc: 'Nuevos registros con filtros por fecha y sector', adminOnly: false },
  { id: 'convenios' as ActiveView,       label: 'Convenios de Pago',       emoji: '🤝',  desc: 'Convenios, cuotas pendientes y al día',         adminOnly: false },
  { id: 'solventes' as ActiveView,       label: 'Solventes',               emoji: '🎖️',  desc: 'Padrón de contribuyentes solventes por sector', adminOnly: false },
  { id: 'usuarios-cancelaron' as ActiveView, label: 'Usuarios que Pagaron', emoji: '✅', desc: 'Contribuyentes que pagaron por mes o período', adminOnly: false },
  { id: 'servicios-especiales' as ActiveView, label: 'Servicios Especiales', emoji: '🚚', desc: 'Reporte extraordinarios y especiales en Excel/PDF', adminOnly: false },
  { id: 'supervisor-ruta' as ActiveView, label: 'Supervisor de Rutas', emoji: '🚛', desc: 'Control de camiones, viajes a vertedero y pesaje', adminOnly: false },
  { id: 'call-center' as ActiveView,     label: 'Call Center & Cobranza', emoji: '📞', desc: 'Bitácora de llamadas, semáforo de cobro y metas', adminOnly: false },
  { id: 'censo' as ActiveView,           label: 'Censo Departamental',     emoji: '??',  desc: 'Reporte estad�stico mensual Catastro y Hacienda', adminOnly: false },
  { id: 'bitacora' as ActiveView,        label: 'Bitácora Auditoría',      emoji: '🛡️',  desc: 'Historial y trazabilidad de eventos del sistema', adminOnly: true  },
];

export default function ReportesPage() {
  const { contribuyentes, tcmmv } = useAppContext();
  const [activeView, setActiveView] = useState<ActiveView>(null);
  const [pagos, setPagos] = useState<any[]>([]);
  const [cajeros, setCajeros] = useState<string[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUser, setCurrentUser] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [morososData, setMorososData] = useState<{total: number; deudaTotal: number} | null>(null);
  const [loadingMorosos, setLoadingMorosos] = useState(false);
  const [loadingPagos, setLoadingPagos] = useState(true);

  useEffect(() => {
    const user = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || '';
    setCurrentUser(user);
    let adminCheck = false;
    if (typeof window !== 'undefined') {
      try {
        const userData = JSON.parse(localStorage.getItem('admin_user_data') || '{}');
        const perms = typeof userData.permisos === 'string' ? JSON.parse(userData.permisos) : (userData.permisos || {});
        const safeUser = (user || '').toLowerCase().trim();
        const safeRol = (userData.rol || '').toLowerCase().trim();
        if (
          safeRol === 'administrador' || 
          safeRol === 'superadmin' || 
          safeUser === 'administrador' || 
          safeUser === 'dzara' || 
          safeUser === 'rvillegas' || 
          safeUser === 'roselyn villegas' || 
          safeUser === 'r.villegas' ||
          perms.ver_reportes
        ) {
          adminCheck = true;
        }
      } catch(e) {}
    }
    setIsAdmin(adminCheck);
  }, []);

  const loadPagos = async () => {
    setLoadingPagos(true);
    try {
      const { data: trabData } = await supabase.from('trabajadores').select('usuario, letra, rol').eq('estado', 'Activo');
      const cajerosSet = new Set<string>();
      if (trabData) {
        trabData.forEach((t: any) => {
          if (t.usuario) {
            cajerosSet.add(t.usuario);
          }
        });
      }

      let rawData: any[] = [];
      try {
        const res = await fetch('/api/pagos-reportados', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          rawData = json.pagos || [];
        }
      } catch (err) {
        console.warn('Error fetching /api/pagos-reportados, fallback paginado:', err);
      }

      if (rawData.length === 0) {
        // Fallback paginado liviano (sin comprobante_b64) para evitar statement timeout
        const LIGHT_COLS =
          'id, identidad, monto, banco, referencia, tipo, estado, created_at, cajero:detalles->>cajero, usuario_det:detalles->>usuario, operador:detalles->>operador, origen:detalles->>origen, analista:detalles->>analista, banco_destino:detalles->>banco_destino, banco_receptor:detalles->>banco_receptor, banco_origen:detalles->>banco_origen, banco_emisor:detalles->>banco_emisor, monto_conciliado:detalles->>monto_conciliado, recibos:detalles->recibos, servicios:detalles->servicios, tala_poda:detalles->tala_poda, cuotas:detalles->cuotas, concepto:detalles->>concepto, convenio_numero:detalles->>convenio_numero, decreto:detalles->>decreto, fecha_banco:detalles->>fecha_banco, fecha_registro:detalles->>fecha_registro, fecha_transaccion:detalles->>fecha_transaccion, aprobacion:detalles->>aprobacion, lote:detalles->>lote, saldo_favor:detalles->>saldo_favor';
        const CHUNK_SIZE = 250;
        let from = 0;
        while (true) {
          let chunk: any[] | null = null;
          let errChunk: any = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            const res = await supabase
              .from('pagos_reportados')
              .select(LIGHT_COLS)
              .order('created_at', { ascending: false })
              .range(from, from + CHUNK_SIZE - 1);
            if (!res.error) {
              chunk = res.data;
              errChunk = null;
              break;
            }
            errChunk = res.error;
            await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
          }
          if (errChunk || !chunk || chunk.length === 0) break;
          rawData = rawData.concat(
            chunk.map((p: any) => ({
              ...p,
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
                concepto: p.concepto || '',
                convenio_numero: p.convenio_numero || '',
                decreto: p.decreto || '',
                fecha_banco: p.fecha_banco || '',
                fecha_registro: p.fecha_registro || p.created_at || '',
                fecha_transaccion: p.fecha_transaccion || '',
                aprobacion: p.aprobacion || '',
                lote: p.lote || '',
                saldo_favor: Number(p.saldo_favor) || 0,
              },
            }))
          );
          if (chunk.length < CHUNK_SIZE) break;
          from += CHUNK_SIZE;
        }
      }

      if (rawData) {
        const mapped = rawData.map((p: any) => {
          let det = p.detalles;
          if (typeof det === 'string') {
            try { det = JSON.parse(det); } catch(e) { det = {}; }
          } else if (!det || typeof det !== 'object') {
            det = {};
          }
          const cajeroVal = det.cajero || det.usuario || det.operador || det.origen || det.analista || p.cajero || '';
          return {
            ...p,
            detalles: {
              ...det,
              cajero: cajeroVal,
              analista: det.analista || '',
              banco_destino: det.banco_destino || det.banco_receptor || '',
              banco_receptor: det.banco_receptor || det.banco_destino || '',
              banco_origen: det.banco_origen || det.banco_emisor || '',
              banco_emisor: det.banco_emisor || det.banco_origen || '',
              monto_conciliado: det.monto_conciliado || '',
              recibos: Array.isArray(det.recibos) ? det.recibos : (typeof det.recibos === 'string' ? JSON.parse(det.recibos || '[]') : []),
              fecha_banco: det.fecha_banco || '',
              fecha_registro: det.fecha_registro || p.created_at || '',
              fecha_transaccion: det.fecha_transaccion || '',
              aprobacion: det.aprobacion || '',
              lote: det.lote || '',
              origen: det.origen || '',
              saldo_favor: det.saldo_favor || 0
            }
          };
        });
        setPagos(mapped);
        mapped.forEach((p: any) => {
          if (p.detalles.cajero) cajerosSet.add(p.detalles.cajero);
        });
      }
      setCajeros(Array.from(cajerosSet).sort());
    } catch (err) {
      console.error('Error en loadPagos:', err);
    } finally {
      setLoadingPagos(false);
    }
  };

  useEffect(() => {
    loadPagos();
  }, []);

  // --- Legacy export functions (kept for download buttons) ---
  const generarLibroVentas = (tipo: 'Diario' | 'Semanal' | 'Mensual') => {
    let pf = pagos;
    if (fechaInicio && fechaFin) {
      const s = new Date(fechaInicio + 'T00:00:00'), e = new Date(fechaFin + 'T23:59:59');
      pf = pagos.filter((p: any) => { const d = new Date(p.created_at); return d >= s && d <= e; });
    }
    generarLibroVentasExcel(pf, contribuyentes, tipo, fechaInicio, fechaFin);
  };
  const generarSaldosFavor = async () => {
    const mes = new Date().toLocaleString('es-VE', { month: 'long' });
    const { data } = await supabase.from('saldos_favor').select('*');
    generarSaldosFavorExcel(data || [], mes);
  };
  const generarCorteCaja = () => {
    const s = fechaInicio ? new Date(fechaInicio + 'T00:00:00') : new Date(new Date().setHours(0,0,0,0));
    const e = fechaFin ? new Date(fechaFin + 'T23:59:59') : new Date(new Date().setHours(23,59,59,999));
    const pf = pagos.filter((p: any) => { const d = new Date(p.created_at); return d >= s && d <= e; });
    generarCorteCajaPDF(pf, contribuyentes, fechaInicio, fechaFin);
  };
  const generarIngresoBancario = (tipo: 'Diario' | 'Semanal' | 'Mensual') => {
    let pf = pagos;
    if (fechaInicio && fechaFin) {
      const s = new Date(fechaInicio + 'T00:00:00'), e = new Date(fechaFin + 'T23:59:59');
      pf = pagos.filter((p: any) => { const d = new Date(p.created_at); return d >= s && d <= e; });
    }
    generarIngresoBancarioPDF(pf, contribuyentes, tipo, fechaInicio, fechaFin);
  };
  const generarEmpleados = async () => {
    const { data } = await supabase.from('gestion_empleados').select('*');
    if (data) generarEmpleadosExcel(data);
  };
  const generarFiscalizacion = (tipo: string) => {
    generarFiscalizacionExcel(contribuyentes.slice(0, 50), tipo);
  };

  // --- Routing ---
  if (activeView === 'ingresos') return (
    <CajaIngresosMain
      pagos={pagos} cajeros={cajeros} isAdmin={isAdmin} currentUser={currentUser}
      tcmmv={tcmmv || 0} contribuyentes={contribuyentes} onBack={() => setActiveView(null)}
      loading={loadingPagos} onRefresh={loadPagos}
    />
  );

  if (activeView === 'corte') return (
    <CuadreCaja
      pagos={pagos} cajeros={cajeros} isAdmin={isAdmin} currentUser={currentUser}
      onBack={() => setActiveView(null)}
      loading={loadingPagos} onRefresh={loadPagos}
    />
  );

  if (activeView === 'libro-ventas') return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => setActiveView(null)} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium">← Regresar</button>
        <span className="text-slate-300">|</span>
        <h1 className="text-lg font-bold text-slate-800">📊 Resumen Libro de Ventas</h1>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-3 max-w-md">
        <div className="flex gap-3 mb-4">
          <div className="flex flex-col flex-1"><label className="text-xs text-slate-500 mb-1">Desde</label><input type="date" value={fechaInicio} onChange={e => setFechaInicio(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div>
          <div className="flex flex-col flex-1"><label className="text-xs text-slate-500 mb-1">Hasta</label><input type="date" value={fechaFin} onChange={e => setFechaFin(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div>
        </div>
        {(['Diario','Semanal','Mensual'] as const).map(t => (
          <button key={t} onClick={() => generarLibroVentas(t)} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-blue-50 border border-slate-100 rounded-lg text-sm font-semibold text-slate-700 transition-colors">
            Libro de Ventas {t} <Download className="w-4 h-4 text-blue-500" />
          </button>
        ))}
      </div>
    </div>
  );

  if (activeView === 'fiscalizacion') return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => setActiveView(null)} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium">← Regresar</button>
        <span className="text-slate-300">|</span>
        <h1 className="text-lg font-bold text-slate-800">🛡️ Fiscalizacion</h1>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-3 max-w-md">
        <button onClick={() => generarFiscalizacion('General')} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-purple-50 border border-slate-100 rounded-lg text-sm font-semibold text-slate-700 transition-colors">Reporte General (Excel) <Download className="w-4 h-4 text-purple-500" /></button>
        <button onClick={() => generarFiscalizacion('Pendientes')} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-purple-50 border border-slate-100 rounded-lg text-sm font-semibold text-slate-700 transition-colors">Por Fiscalizar (Excel) <Download className="w-4 h-4 text-purple-500" /></button>
      </div>
    </div>
  );

  if (activeView === 'empleados') return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => setActiveView(null)} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium">← Regresar</button>
        <span className="text-slate-300">|</span>
        <h1 className="text-lg font-bold text-slate-800">👥 Gestion Empleados</h1>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm max-w-md">
        <button onClick={generarEmpleados} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-orange-50 border border-slate-100 rounded-lg text-sm font-semibold text-slate-700 transition-colors">Reporte Mensual (Excel) <Download className="w-4 h-4 text-orange-500" /></button>
      </div>
    </div>
  );



  const cargarMorosos = async () => {
    setLoadingMorosos(true);
    try {
      let all: any[] = []; let from = 0;
      while (true) {
        const { data: chunk } = await supabase.from('facturas').select('*')
          .in('estado', ['Pendiente', 'Abonado']).range(from, from + 999);
        if (!chunk || chunk.length === 0) break;
        all = [...all, ...chunk];
        from += 1000;
        if (chunk.length < 1000) break;
      }
      const ids = new Set(all.map((f: any) => (f.identidad || '').replace(/-/g,'').toUpperCase()).filter(Boolean));
      const totalDeuda = all.reduce((s: number, f: any) => s + (parseFloat(String(f.monto || '0').replace(/[^\d.]/g,'')) || 0), 0);
      setMorososData({ total: ids.size, deudaTotal: totalDeuda });
      return all;
    } catch(e) { console.error(e); return []; }
    finally { setLoadingMorosos(false); }
  };

  const exportarMorososExcel = async () => {
    const recibos = await cargarMorosos();
    if (recibos.length > 0) await generarMorososExcel(recibos, contribuyentes, tcmmv || 0);
  };

  const exportarMorososPDF = async () => {
    const recibos = await cargarMorosos();
    if (recibos.length > 0) await generarMorososPDF(recibos, contribuyentes, tcmmv || 0);
  };


  if (activeView === 'censo') {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <button onClick={() => setActiveView(null)} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium">? Regresar</button>
          <span className="text-slate-300">|</span>
          <h1 className="text-lg font-bold text-slate-800">?? Reporte Estad�stico de Censo (Catastro y Hacienda)</h1>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm max-w-lg space-y-4">
          <p className="text-sm text-slate-600">
            Genera un reporte cuantitativo general en <strong>PDF</strong> con la consolidaci�n mensual de registros realizados por <strong>Catastro</strong> y <strong>Hacienda</strong> (sin incluir listados nominales individuales).
          </p>
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-indigo-900 block">Formato Oficial</span>
              <span className="text-[11px] text-indigo-700">Tablas estad�sticas por mes, porcentajes de participaci�n y cuadro de operadores</span>
            </div>
            <BarChart3 className="w-8 h-8 text-indigo-500 opacity-60" />
          </div>
          <div className="space-y-3 pt-2">
            <button
              onClick={async () => {
                const { data: logs } = await supabase
                  .from('audit_logs')
                  .select('*')
                  .ilike('action', '%censo%')
                  .order('created_at', { ascending: false })
                  .limit(2000);
                const stats = procesarEstadisticasCenso(logs || []);
                generarReporteCensoEstadisticoPDF(stats);
              }}
              className="w-full flex items-center justify-between px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-bold transition-all shadow-sm"
            >
              <span>Generar y Descargar Reporte PDF</span>
              <Download className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeView === 'morosos') return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => setActiveView(null)} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium">← Regresar</button>
        <span className="text-slate-300">|</span>
        <h1 className="text-lg font-bold text-slate-800">🔴 Reporte de Morosos</h1>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm max-w-lg space-y-4">
        <p className="text-sm text-slate-600">Genera el listado de todos los contribuyentes con recibos <strong>Pendiente</strong> o <strong>Abonado</strong>, ordenados por mayor deuda y meses adeudados.</p>
        {morososData && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 grid grid-cols-2 gap-4">
            <div className="text-center">
              <div className="text-3xl font-black text-red-700">{morososData.total}</div>
              <div className="text-xs text-red-600 mt-1 font-medium">Contribuyentes Morosos</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-black text-red-700">Bs. {morososData.deudaTotal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</div>
              <div className="text-xs text-red-600 mt-1 font-medium">Deuda Total Pendiente</div>
            </div>
          </div>
        )}
        <div className="space-y-3">
          <button
            onClick={exportarMorososExcel}
            disabled={loadingMorosos}
            className="w-full flex items-center justify-between px-4 py-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-sm font-semibold text-emerald-800 transition-colors disabled:opacity-50"
          >
            {loadingMorosos ? 'Generando...' : 'Exportar a Excel (.xlsx)'} <Download className="w-4 h-4 text-emerald-600" />
          </button>
          <button
            onClick={exportarMorososPDF}
            disabled={loadingMorosos}
            className="w-full flex items-center justify-between px-4 py-3 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg text-sm font-semibold text-red-800 transition-colors disabled:opacity-50"
          >
            {loadingMorosos ? 'Generando...' : 'Exportar a PDF (landscape)'} <Download className="w-4 h-4 text-red-500" />
          </button>
        </div>
        <p className="text-[11px] text-slate-400">* Los contribuyentes con 3+ meses aparecen destacados en rojo en el PDF.</p>
      </div>
    </div>
  );

  if (activeView === 'saldos') return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => setActiveView(null)} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium">← Regresar</button>
        <span className="text-slate-300">|</span>
        <h1 className="text-lg font-bold text-slate-800">💳 Saldo a Favor</h1>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm max-w-md">
        <button onClick={generarSaldosFavor} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-teal-50 border border-slate-100 rounded-lg text-sm font-semibold text-slate-700 transition-colors">Reporte Mensual (Excel) <Download className="w-4 h-4 text-teal-500" /></button>
      </div>
    </div>
  );

  if (activeView === 'ingreso-bancario') return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => setActiveView(null)} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium">← Regresar</button>
        <span className="text-slate-300">|</span>
        <h1 className="text-lg font-bold text-slate-800">🏦 Ingreso Bancario</h1>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-3 max-w-md">
        <div className="flex gap-3 mb-4">
          <div className="flex flex-col flex-1"><label className="text-xs text-slate-500 mb-1">Desde</label><input type="date" value={fechaInicio} onChange={e => setFechaInicio(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div>
          <div className="flex flex-col flex-1"><label className="text-xs text-slate-500 mb-1">Hasta</label><input type="date" value={fechaFin} onChange={e => setFechaFin(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div>
        </div>
        {(['Diario','Semanal','Mensual'] as const).map(t => (
          <button key={t} onClick={() => generarIngresoBancario(t)} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-red-50 border border-slate-100 rounded-lg text-sm font-semibold text-slate-700 transition-colors">
            Ingreso Bancario {t} (PDF) <Download className="w-4 h-4 text-red-500" />
          </button>
        ))}
      </div>
    </div>
  );

  if (activeView === 'transferencias') {
    const fmtBsR = (n: number) => n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtDateR = (d: string) => { try { return new Date(d).toLocaleDateString('es-VE'); } catch { return d; } };
    const [tfecha, setTfecha] = React.useState(new Date().toISOString().slice(0,10));
    const [tfechaFin, setTfechaFin] = React.useState(new Date().toISOString().slice(0,10));
    const [testado, setTestado] = React.useState('Todos');
    const getNombreR = (p: any) => {
      if (!p.identidad) return p.contribuyente || '';
      const clean = (s: string) => (s||'').replace(/[-.\s]/g,'').toUpperCase();
      const id = clean(p.identidad);
      const f = contribuyentes.find((c: any) => clean(c.identidad||'')===id||clean(c.Identidad||'')===id);
      return f?.contribuyente||f?.Contribuyente||p.contribuyente||'';
    };
    const getDetR = (p: any) => { try { return typeof p.detalles==='object'?p.detalles:JSON.parse(p.detalles||'{}'); } catch { return {}; } };
    const isDebitoR = (p: any) => p.tipo==='Debito'||p.tipo==='REC'||p.tipo==='Punto de Venta';
    const pagosR = pagos.filter(p => {
      const d = new Date(p.created_at);
      const s = new Date(tfecha+'T00:00'); const e = new Date(tfechaFin+'T23:59');
      if (d < s || d > e) return false;
      if (testado !== 'Todos' && p.estado !== testado) return false;
      return true;
    }).sort((a,b) => new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
    const totalD = pagosR.filter(isDebitoR).reduce((s,p)=>s+(parseFloat(p.monto)||0),0);
    const totalT = pagosR.filter(p=>!isDebitoR(p)).reduce((s,p)=>s+(parseFloat(p.monto)||0),0);
    const estados = ['Todos','Por Verificar','Aprobado','Con Diferencia','Pendiente'];
    const getColor = (e: string) => e==='Aprobado'?'#166534':e==='Por Verificar'?'#92400e':e==='Con Diferencia'?'#5b21b6':e==='Pendiente'?'#991b1b':'#555';
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <button onClick={() => setActiveView(null)} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium">← Regresar</button>
          <span className="text-slate-300">|</span>
          <h1 className="text-lg font-bold text-slate-800">🏦 Reporte de Transferencias</h1>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex flex-wrap gap-3 mb-4 items-end">
            <div className="flex flex-col"><label className="text-xs text-slate-500 mb-1">Desde</label><input type="date" value={tfecha} onChange={e=>setTfecha(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"/></div>
            <div className="flex flex-col"><label className="text-xs text-slate-500 mb-1">Hasta</label><input type="date" value={tfechaFin} onChange={e=>setTfechaFin(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"/></div>
            <div className="flex flex-col"><label className="text-xs text-slate-500 mb-1">Estado</label>
              <select value={testado} onChange={e=>setTestado(e.target.value)} className="border rounded-lg px-3 py-2 text-sm">
                {estados.map(s=><option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="text-xs text-slate-500 self-end pb-2">
              Débito: <b className="text-emerald-700">Bs. {fmtBsR(totalD)}</b> | Transferencia: <b className="text-blue-700">Bs. {fmtBsR(totalT)}</b> | Total registros: <b>{pagosR.length}</b>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
              <thead>
                <tr style={{background:'#4a6fa5',color:'#fff'}}>
                  {['#','Fecha','Tipo','Operador','RIF/CI','Contribuyente','Recibo','Banco','Referencia','Estado','Monto'].map(h=>(
                    <th key={h} style={{padding:'6px 8px',textAlign:'left',whiteSpace:'nowrap',borderRight:'1px solid #3a5a90'}}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagosR.map((p,i)=>{
                  const det = getDetR(p);
                  let recs: string[] = [];
                  try { recs = det.recibos||[]; } catch{}
                  const cajero = det.cajero||det.analista||'-';
                  return (
                    <tr key={p.id} style={{background:i%2===0?'#fff':'#f9fafe'}}>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0'}}>{i+1}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0',whiteSpace:'nowrap'}}>{fmtDateR(p.created_at)}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0',fontWeight:700}}>{isDebitoR(p)?'Débito':'Transf.'}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0',color:'#444'}}>{cajero}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0',color:'#2a5298',fontWeight:600}}>{p.identidad||'-'}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0',maxWidth:160,overflow:'hidden',textOverflow:'ellipsis'}}>{getNombreR(p)||'-'}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0',whiteSpace:'nowrap'}}>{recs[0]||p.referencia||'-'}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0'}}>{p.banco||'-'}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0'}}>{p.referencia||'-'}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0',fontWeight:700,color:getColor(p.estado)}}>{p.estado||'-'}</td>
                      <td style={{padding:'5px 8px',borderBottom:'1px solid #f0f0f0',textAlign:'right',fontWeight:700}}>{fmtBsR(parseFloat(p.monto)||0)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{background:'#f0f4f8',fontWeight:700}}>
                  <td colSpan={10} style={{padding:'5px 8px'}}>Total: {pagosR.length} registros</td>
                  <td style={{padding:'5px 8px',textAlign:'right'}}>Bs. {fmtBsR(totalD+totalT)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    );
  }


  if (activeView === 'inscritos') return <NuevosInscritosView onBack={() => setActiveView(null)} />;
  if (activeView === 'convenios') return <ConveniosView onBack={() => setActiveView(null)} />;
  if (activeView === 'solventes') return <SolventesView onBack={() => setActiveView(null)} />;
  if (activeView === 'usuarios-cancelaron') return <UsuariosCancelaronView onBack={() => setActiveView(null)} pagos={pagos} />;
  if (activeView === 'bitacora')  return <BitacoraView onBack={() => setActiveView(null)} />;
  if (activeView === 'servicios-especiales') return <ServiciosEspecialesReportView onBack={() => setActiveView(null)} />;
  if (activeView === 'supervisor-ruta') return <SupervisorRutaReportView onBack={() => setActiveView(null)} />;
  if (activeView === 'call-center') return <CallCenterReportView onBack={() => setActiveView(null)} />;

  // --- Main landing: Cards ---
  const visibleCards = CARDS.filter(c => isAdmin || !c.adminOnly);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-800">Reportes</h1>
          <p className="text-slate-500 text-sm mt-1">Selecciona un modulo para generar o visualizar el reporte</p>
        </div>
        <button
          onClick={loadPagos}
          disabled={loadingPagos}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-sm font-bold text-slate-700 shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 text-blue-600 ${loadingPagos ? 'animate-spin' : ''}`} />
          {loadingPagos ? 'Actualizando datos...' : `Actualizar Datos (${pagos.length} pagos)`}
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {visibleCards.map(card => (
          <button
            key={card.id}
            onClick={() => setActiveView(card.id)}
            className="group bg-white border border-slate-200 rounded-xl p-5 flex flex-col items-center gap-3 text-center hover:border-blue-400 hover:shadow-md transition-all duration-200 hover:-translate-y-0.5"
          >
            <div className="text-3xl group-hover:scale-110 transition-transform duration-200">{card.emoji}</div>
            <span className="text-sm font-semibold text-slate-700 leading-tight">{card.label}</span>
            <span className="text-[11px] text-slate-400 leading-snug">{card.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

