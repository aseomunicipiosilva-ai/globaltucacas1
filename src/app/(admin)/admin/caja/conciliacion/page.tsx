'use client';
import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCheck, RefreshCw, Filter, Landmark, Eye, Download, X,
  Pencil, Mail, Building2, Trash2
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAppContext } from '@/store/AppContext';

type Pago = {
  id: string;
  identidad: string;
  cod_inmueble?: string;
  contribuyente?: string;
  referencia?: string;
  created_at?: string;
  fecha_transaccion?: string;
  tipo?: string;
  banco?: string;
  banco_destino?: string;
  estado?: string;
  monto?: string | number;
  detalles?: any;
  correo?: string;
  telefono?: string;
};

type Filtros = {
  desde: string;
  hasta: string;
  estatus: string;
  bancoDestino: string;
  formaPago: string;
  referencia: string;
  monto: string;
  nombre: string;
};

const BANCOS_DESTINO = [
  'Todos',
  'BANESCO - 0134 - 1715',
  'BANCO DE VENEZUELA - 0102',
  'BANCO MERCANTIL - 0105',
  'BANCO PROVINCIAL - 0108',
];

const FORMAS_PAGO = ['Todos', 'Transferencia', 'Transferencia (Web)', 'Punto de Venta', 'Debito', 'Efectivo'];
const ESTATUS_LIST = ['Todos', 'Pendiente', 'Por Verificar', 'Aprobado', 'Con Diferencia', 'Rechazado'];
const ESTATUS_CONCILIAR = ['Aprobado', 'Rechazado'];

function fmt(val: string | number | undefined) {
  const n = parseFloat(String(val || '0').replace(/[^0-9.]/g, ''));
  return isNaN(n) ? '0,00' : n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtFecha(iso: string | undefined) {
  if (!iso) return '---';
  try {
    return new Date(iso).toLocaleDateString('es-VE', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  } catch { return iso; }
}

function parseDetalles(raw: any): any {
  if (!raw) return {};
  let det = raw;
  for (let i = 0; i < 2; i++) {
    if (typeof det === 'string') {
      try { det = JSON.parse(det); } catch { return {}; }
    }
  }
  return det && typeof det === 'object' ? det : {};
}

// ─── MODAL COMPROBANTE ──────────────────────────────────
function ModalComprobante({ pago, onClose }: { pago: Pago; onClose: () => void }) {
  const det = parseDetalles(pago.detalles);
  const [archivos, setArchivos] = useState<{ name: string; url: string; isB64?: boolean }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const urls: { name: string; url: string; isB64?: boolean }[] = [];
      if (det.comprobante_url) {
        urls.push({ name: det.comprobante_nombre || 'comprobante.jpg', url: det.comprobante_url, isB64: false });
      }
      // 2. Fallback: comprobante_b64 (base64 guardado cuando Storage no disponible)
      if (det.comprobante_b64) {
        // Aseguramos formato data URL si no lo tiene
        let b64Str = String(det.comprobante_b64).trim();
        if (!b64Str.startsWith('data:')) {
          b64Str = `data:image/jpeg;base64,${b64Str}`;
        }
        urls.push({ name: det.comprobante_nombre || `comprobante_${pago.referencia || 'pago'}.jpg`, url: b64Str, isB64: true });
      }
      try {
        const { data: files } = await supabase.storage
          .from('comprobantes').list('pagos/' + pago.id, { limit: 20 });
        if (files && files.length > 0) {
          for (const f of files) {
            const { data: sd } = await supabase.storage.from('comprobantes')
              .createSignedUrl('pagos/' + pago.id + '/' + f.name, 3600);
            if (sd?.signedUrl) urls.push({ name: f.name, url: sd.signedUrl, isB64: false });
          }
        }
      } catch { /* sin storage */ }
      setArchivos(urls);
      setLoading(false);
    })();
  }, [pago.id, pago.referencia, det.comprobante_b64, det.comprobante_url]);

  const label = (det.cod_inmueble || pago.cod_inmueble || '') + '-' + (pago.contribuyente || pago.identidad || '');

  const isImg = (url: string) => url.startsWith('data:image') || /\.(jpg|jpeg|png|gif|webp|bmp)(\?|$)/i.test(url);

  const handleDescargar = (arch: { name: string; url: string; isB64?: boolean }) => {
    try {
      if (arch.isB64 || arch.url.startsWith('data:')) {
        const a = document.createElement('a');
        a.href = arch.url;
        a.download = arch.name || `comprobante_${pago.referencia || 'pago'}.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        window.open(arch.url, '_blank');
      }
    } catch (e) {
      console.error('Error al descargar comprobante:', e);
    }
  };

  const handleNuevaPestana = (arch: { name: string; url: string; isB64?: boolean }) => {
    try {
      if (arch.isB64 || arch.url.startsWith('data:')) {
        const win = window.open('');
        if (win) {
          win.document.write(`<html><head><title>${arch.name}</title></head><body style="margin:0;background:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;"><img src="${arch.url}" style="max-width:100%;max-height:100vh;object-contain:contain;box-shadow:0 10px 25px rgba(0,0,0,0.5);border-radius:8px;"/></body></html>`);
        }
      } else {
        window.open(arch.url, '_blank');
      }
    } catch(e) {
      console.error('Error abriendo en nueva pestaña:', e);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0 bg-slate-50 rounded-t-xl">
          <div className="flex items-center gap-2">
            <Eye className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-800 uppercase tracking-wide">Comprobante de Pago — Ref: {pago.referencia || 'S/N'}</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/60 transition-colors"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto flex-1 p-6">
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <p className="text-[10px] font-bold text-slate-500 uppercase mb-0.5">Monto Reportado</p>
              <p className="text-base font-black text-slate-800">
                Bs. {parseFloat(String(pago.monto || '0').replace(/[^0-9.]/g, '')).toLocaleString('es-VE', {minimumFractionDigits:2, maximumFractionDigits:2})}
              </p>
            </div>
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <p className="text-[10px] font-bold text-slate-500 uppercase mb-0.5">Banco / Origen</p>
              <p className="text-sm font-bold text-slate-800 truncate">{pago.banco || 'Bancarizado'}</p>
            </div>
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <p className="text-[10px] font-bold text-slate-500 uppercase mb-0.5">Tasa Utilizada</p>
              <p className="text-base font-black text-slate-800">
                {det.tasa_bcv ? 'Bs. ' + Number(det.tasa_bcv).toFixed(2) : '---'}
              </p>
            </div>
          </div>
          
          <h3 className="text-xs font-bold text-slate-700 uppercase mb-3 flex items-center gap-1.5">
            <span>📎 Documentos Adjuntos ({label})</span>
          </h3>

          {loading ? (
            <div className="text-center py-12 text-slate-400 animate-pulse">Cargando comprobantes...</div>
          ) : archivos.length === 0 ? (
            <div className="text-center py-12 text-slate-400 border-2 border-dashed border-slate-200 rounded-lg">
              <p className="mt-2 font-medium">No hay comprobante adjunto para este pago.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {archivos.map((arch, i) => (
                <div key={i} className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-slate-100 border-b border-slate-200">
                    <span className="text-xs font-mono font-semibold text-slate-700 truncate max-w-[280px]" title={arch.name}>{arch.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDescargar(arch)}
                        className="flex items-center gap-1 text-blue-700 hover:text-blue-900 bg-white hover:bg-blue-50 border border-blue-200 px-2.5 py-1 rounded text-xs font-bold shadow-sm transition-colors"
                      >
                        <Download size={13} /> Descargar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNuevaPestana(arch)}
                        className="flex items-center gap-1 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 px-2.5 py-1 rounded text-xs font-semibold shadow-sm transition-colors"
                      >
                        <Eye size={13} /> Nueva pestaña
                      </button>
                    </div>
                  </div>
                  {isImg(arch.url) ? (
                    <div className="bg-slate-950 flex items-center justify-center p-3 min-h-[300px] overflow-auto">
                      <img
                        src={arch.url}
                        alt="Comprobante"
                        className="max-w-full max-h-[600px] object-contain rounded shadow-2xl border border-slate-800"
                      />
                    </div>
                  ) : (
                    <div className="p-8 text-center text-slate-600 bg-slate-50">
                      <p className="text-sm font-medium mb-3">Archivo PDF o documento adjunto.</p>
                      <button
                        type="button"
                        onClick={() => handleNuevaPestana(arch)}
                        className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-blue-700 shadow-md transition-all"
                      >
                        <Eye size={15} /> Ver documento
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex justify-end px-6 py-3.5 border-t border-slate-200 shrink-0 bg-slate-50 rounded-b-xl">
          <button onClick={onClose} className="px-5 py-2 border border-slate-300 text-slate-700 hover:bg-white rounded-lg font-bold text-sm flex items-center gap-2 shadow-sm transition-colors">
            <X size={15} /> Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── MODAL ESTADO DE CUENTA ──────────────────────────────
function ModalEstadoCuenta({ pago, onClose }: { pago: Pago; onClose: () => void }) {
  const [recibos, setFacturas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [inmueble, setInmueble] = useState<any>(null);
  const det = parseDetalles(pago.detalles);
  const mesesNombre = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const idLimpio = (pago.identidad || '').replace(/-/g, '').trim();
        const idConGuion = idLimpio.length > 1 ? idLimpio.charAt(0) + '-' + idLimpio.slice(1) : idLimpio;
        const { data: inms } = await supabase
          .from('inmuebles')
          .select('*')
          .or(`identidad.eq.${pago.identidad},identidad.eq.${idLimpio},identidad.eq.${idConGuion}`);

        if (inms && inms.length > 0) {
          // Calcular totales
          // DEUDA TOTAL CALCULADA DE RECIBOS EN LUGAR DE INMUEBLES
          let deudaTotal = 0;
          try {
            const { data: facs } = await supabase
              .from('facturas')
              .select('monto')
              .or(`identidad.eq.${pago.identidad},identidad.eq.${idLimpio}`)
              .in('estado', ['Pendiente', 'Por Verificar', 'Abonado']);
            if (facs) {
              deudaTotal = facs.reduce((a, f) => a + (parseFloat(String(f.monto || '0').replace(/[^0-9.]/g,'')) || 0), 0);
            }
          } catch(e) {}
          const saldoFavor = inms.reduce((a: number, i: any) =>
            a + (parseFloat(i.saldo_favor_bs || '0') || 0), 0);
          const codInmDet = det.cod_inmueble || pago.cod_inmueble;
          const inmPrincipal = codInmDet
            ? (inms.find((i: any) => i.cod_cont === codInmDet || i.cod_cont === codInmDet.replace(/-/g,'')) || inms[0])
            : inms[0];
          setInmueble({ ...inmPrincipal, _deudaTotal: deudaTotal, _saldoFavor: saldoFavor, _todos: inms });
        }
        const { data: facs } = await supabase.from('facturas').select('*')
          .or(`identidad.eq.${pago.identidad},identidad.eq.${idLimpio}`)
          .order('emision', { ascending: true });
        setFacturas(facs || []);
      } catch(e) { console.error(e); }
      setLoading(false);
    })();
  }, [pago.identidad]);

  const pendientes = recibos.filter(f => f.estado === 'Pendiente' || f.estado === 'Abonado');
  const pagadas = recibos.filter(f => f.estado === 'Pagado');
  const totalDoc = parseFloat(String(pago.monto || '0').replace(/[^0-9.]/g, '').replace(',','.')) || 0;
  const totalPendiente = pendientes.reduce((a, f) => a + (parseFloat(String(f.monto||'0').replace(/[^0-9.]/g,''))||0), 0);
  const totalPagado = pagadas.reduce((a, f) => a + (parseFloat(String(f.monto||'0').replace(/[^0-9.]/g,''))||0), 0);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl my-4" onClick={e => e.stopPropagation()}>
        <div className="bg-slate-100 px-6 py-4 border-b border-slate-200 flex items-center justify-between rounded-t-xl">
          <div>
            <h1 className="text-xl font-bold text-slate-800">ESTADO DE CUENTA</h1>
            <p className="text-xs text-slate-500">Generado por: {det.origen || det.analista || 'Administrador'}</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-slate-600">Nro.: {String(pago.id || '').slice(-5).padStart(5, '0')}</p>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 mt-1"><X size={18} /></button>
          </div>
        </div>
        <div className="p-6 space-y-4">
          {loading ? <div className="text-center py-12 text-slate-400">Cargando estado de cuenta...</div> : (
            <>
              {/* DATOS COMPLETOS DEL CONTRIBUYENTE */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-slate-800 px-4 py-2">
                  <p className="text-xs font-bold text-white uppercase tracking-wide">Datos del Contribuyente</p>
                </div>
                <div className="grid grid-cols-2 gap-0 text-sm">
                  <div className="border-b border-r border-slate-100 px-3 py-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">RIF / C�dula</span>
                    <span className="font-semibold text-slate-800">{pago.identidad || '---'}</span>
                  </div>
                  <div className="border-b border-slate-100 px-3 py-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">C�digo Inmueble</span>
                    <span className="font-semibold text-slate-800">{inmueble?.cod_cont || det.cod_inmueble || pago.cod_inmueble || '---'}</span>
                  </div>
                  <div className="border-b border-r border-slate-100 px-3 py-2 col-span-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Nombre / Raz�n Social</span>
                    <span className="font-bold text-slate-900 text-base">{inmueble?.contribuyente || pago.contribuyente || '---'}</span>
                  </div>
                  <div className="border-b border-r border-slate-100 px-3 py-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Clasificaci�n / Uso</span>
                    <span className="text-slate-700">{inmueble?.clasificacion || '---'}</span>
                  </div>
                  <div className="border-b border-slate-100 px-3 py-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Actividad Principal</span>
                    <span className="text-slate-700">{inmueble?.actividad_principal || '---'}</span>
                  </div>
                  <div className="border-b border-r border-slate-100 px-3 py-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Tel�fono</span>
                    <span className="text-slate-700">{inmueble?.telefono || '---'}</span>
                  </div>
                  <div className="border-b border-slate-100 px-3 py-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Correo Electr�nico</span>
                    <span className="text-slate-700 text-xs">{inmueble?.correo_electronico || inmueble?.correo || '---'}</span>
                  </div>
                  <div className="border-b border-slate-100 px-3 py-2 col-span-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Direcci�n del Inmueble</span>
                    <span className="text-slate-700">{inmueble?.direccion || 'Tucacas Municipio Silva, Falc�n'}</span>
                  </div>
                  <div className="border-r border-slate-100 px-3 py-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Estado</span>
                    <span className={`font-bold ${inmueble?.estado === 'Activo' ? 'text-green-700' : 'text-red-600'}`}>{inmueble?.estado || 'Activo'}</span>
                  </div>
                  <div className="px-3 py-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">�rea (Mt�)</span>
                    <span className="text-slate-700">{inmueble?.area_m2 ? inmueble.area_m2 + ' Mt�' : '---'}</span>
                  </div>
                </div>
                {/* Resumen financiero total del contribuyente */}
                <div className="grid grid-cols-3 gap-0 border-t border-slate-200">
                  <div className="bg-red-50 px-3 py-2 text-center border-r border-slate-200">
                    <p className="text-[9px] font-bold text-red-500 uppercase">Deuda Total en Sistema</p>
                    <p className="text-sm font-black text-red-700">Bs. {fmt(inmueble?._deudaTotal || 0)}</p>
                  </div>
                  <div className="bg-green-50 px-3 py-2 text-center border-r border-slate-200">
                    <p className="text-[9px] font-bold text-green-500 uppercase">Saldo a Favor</p>
                    <p className="text-sm font-black text-green-700">Bs. {fmt(inmueble?._saldoFavor || 0)}</p>
                  </div>
                  <div className="bg-blue-50 px-3 py-2 text-center">
                    <p className="text-[9px] font-bold text-blue-500 uppercase">Inmuebles Registrados</p>
                    <p className="text-sm font-black text-blue-700">{inmueble?._todos?.length || 1}</p>
                  </div>
                </div>
              </div>
              <div>
                <div className="bg-slate-200 px-3 py-1.5 font-bold text-sm text-slate-700 text-center uppercase mb-2 rounded">Estado de Cuenta Resumido</div>
                <div className="space-y-1 text-sm px-2">
                  <div className="flex justify-between">
                    <span className="text-blue-600 font-semibold">Periodos Calculados ({pendientes.length}):</span>
                    <span className="font-bold">{pendientes.map(f => { const p = (f.emision||'').split('-'); return p.length>=2 ? mesesNombre[parseInt(p[1])-1]+'-'+p[0] : f.emision; }).join(', ') || '---'}</span>
                  </div>
                  <div className="flex justify-between"><span className="text-blue-600">Monto del Pago Reportado Bs.:</span><span className="font-bold">{fmt(totalDoc)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-600">Total Recibos Pendientes:</span><span className="text-red-600 font-semibold">{fmt(totalPendiente)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-600">Total Recibos Pagadas:</span><span className="text-green-600 font-semibold">{fmt(totalPagado)}</span></div>
                  <div className="flex justify-between"><span className="text-blue-600">Total Exento Bs.:</span><span>{fmt(totalDoc)}</span></div>
                  <div className="flex justify-between"><span>Base Imponible Bs.:</span><span>0,00</span></div>
                  <div className="flex justify-between"><span>IVA (16.00%) Bs.:</span><span>0,00</span></div>
                  <div className="flex justify-between border-t pt-1 mt-1"><span className="font-semibold">Total estado de cuenta Bs.:</span><span className="font-bold">{fmt(totalDoc)}</span></div>
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-300 rounded-lg px-4 py-3 flex justify-between items-center">
                <span className="text-lg font-bold text-slate-800 uppercase">Total a Pagar</span>
                <span className="text-xl font-bold text-slate-900">Bs. {fmt(totalDoc)}</span>
              </div>
              <div>
                <div className="bg-slate-200 px-3 py-1.5 font-bold text-sm text-slate-700 text-center uppercase mb-2 rounded">Estado de Cuenta Detallado</div>
                <table className="w-full text-xs border border-slate-200 rounded">
                  <thead className="bg-slate-100">
                    <tr>{['Periodo','Detalle','Recoleccion','Int Rec','Multa','IVA','Total BS'].map(h=><th key={h} className="px-3 py-2 text-left">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {pendientes.length > 0 ? pendientes.map((f,i) => {
                      const m = parseFloat(String(f.monto||'0').replace(/[^0-9.]/g,''));
                      return (
                        <tr key={i} className="border-t border-slate-100 hover:bg-slate-50">
                          <td className="px-3 py-2">{f.emision||'---'}</td>
                          <td className="px-3 py-2">{inmueble?.clasificacion ? 'Aseo '+inmueble.clasificacion : 'Aseo urbano'}</td>
                          <td className="px-3 py-2 text-right">{fmt(m)}</td>
                          <td className="px-3 py-2 text-right">0,00</td><td className="px-3 py-2 text-right">0,00</td>
                          <td className="px-3 py-2 text-right">0,00</td><td className="px-3 py-2 text-right font-bold">{fmt(m)}</td>
                        </tr>
                      );
                    }) : <tr><td colSpan={7} className="px-3 py-4 text-center text-slate-400">Sin recibos pendientes</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600">
                <p className="font-bold text-slate-700 mb-1 uppercase text-[11px]">Informacion para pagos y transferencias</p>
                <p><span className="font-semibold">Banco:</span> BANESCO (0134)</p>
                <p><span className="font-semibold">Cta:</span> 01340415144151031715</p>
                <p className="mt-1 italic">Pagos a nombre de: <strong>INST SOC MUN PARA EL AMBIENTE R.I.F.: G-200076739</strong></p>
              </div>
            </>
          )}
        </div>
        <div className="flex justify-end gap-3 px-6 pb-4">
          <button onClick={() => window.print()} className="px-5 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded font-semibold text-sm">Imprimir</button>
          <button onClick={onClose} className="px-5 py-2 border border-red-400 text-red-600 hover:bg-red-50 rounded font-semibold text-sm flex items-center gap-2"><X size={14}/> Cerrar</button>
        </div>
      </div>
    </div>
  );
}

// ─── MODAL CONCILIACION ──────────────────────────────────
function ModalConciliacion({ pago, onClose, onSuccess }: { pago: Pago; onClose: () => void; onSuccess: () => void }) {
  const det = parseDetalles(pago.detalles);

  // Informaci�n del contribuyente cargada desde Supabase (solo lectura)
  const [contribInfo, setContribInfo] = useState<any>(null);
  const [loadingContrib, setLoadingContrib] = useState(true);

  // Normalizar monto reportado (quitar formato venezolano)
  const montoReportadoNum = parseFloat(
    String(pago.monto || '0').replace(/./g, '').replace(',', '.')
  ) || parseFloat(String(pago.monto || '0').replace(/[^0-9.]/g, '')) || 0;

  const [estatus, setEstatus] = useState<string>(
    ['Aprobado','Rechazado','Con Diferencia'].includes(pago.estado || '')
      ? (pago.estado || 'Aprobado')
      : 'Aprobado'
  );
  // Monto conciliado: auto-fill segun estatus
  const [montoConciliado, setMontoConciliado] = useState<string>(
    String(det.monto_conciliado || montoReportadoNum.toFixed(2))
  );
  const [bancoEmisor, setBancoEmisor] = useState(pago.banco || '');
  const [bancoReceptor, setBancoReceptor] = useState(pago.banco_destino || 'BANESCO - 0134 - 1715');
  const [referenciaOrigen, setReferenciaOrigen] = useState(pago.referencia || '');
  const [correoResponsable, setCorreoResponsable] = useState(det.correo || '');
  const [telefonoResponsable, setTelefonoResponsable] = useState(det.telefono || '');
  const [fechaTransaccion, setFechaTransaccion] = useState(det.fecha_transaccion || new Date().toISOString().split('T')[0]);
  const [fechaBanco, setFechaBanco] = useState(det.fecha_banco || new Date().toISOString().split('T')[0]);
  const [enviarCorreo, setEnviarCorreo] = useState(true);
  const [observaciones, setObservaciones] = useState(det.observaciones || '');
  const [isProcessing, setIsProcessing] = useState(false);
  const [showComp, setShowComp] = useState(false);
  const [showEdo, setShowEdo] = useState(false);
  // Tasa personalizada para recalculo exclusivo de esta conciliacion
  const tasaOriginal = det.tasa_bcv ? Number(det.tasa_bcv) : 0;
  const [tasaCustom, setTasaCustom] = useState<string>(tasaOriginal ? tasaOriginal.toFixed(2) : '');
  const [facturasParaConciliar, setFacturasParaConciliar] = useState<any[]>([]);
  const [pagosCoincidentes, setPagosCoincidentes] = useState<any[]>([]);
  const [buscandoCoincidencias, setBuscandoCoincidencias] = useState(false);

  // Verificar coincidencias de referencia en el sistema
  useEffect(() => {
    const refVerif = (referenciaOrigen || pago.referencia || '').trim();
    if (!refVerif) {
      setPagosCoincidentes([]);
      return;
    }
    let cancel = false;
    (async () => {
      setBuscandoCoincidencias(true);
      try {
        const { data: dups } = await supabase
          .from('pagos_reportados')
          .select('id, referencia, identidad, monto, estado, created_at, banco, tipo')
          .eq('referencia', refVerif)
          .neq('id', pago.id)
          .not('estado', 'in', '("Rechazado","Anulado")');
        if (!cancel) {
          setPagosCoincidentes(dups || []);
        }
      } catch (e) {
        console.error('Error buscando coincidencias de referencia:', e);
      }
      if (!cancel) setBuscandoCoincidencias(false);
    })();
    return () => { cancel = true; };
  }, [referenciaOrigen, pago.id, pago.referencia]);

  const bancosVenezuela = [
    '100% Banco','Bancamiga','Bancaribe','Banco Activo','Banco Agricola de Venezuela',
    'Banco Bicentenario','Banco Caroni','Banco de Venezuela','Banco del Tesoro',
    'Banco Exterior','Banco Mercantil','Banco Nacional de Credito BNC','Banco Plaza',
    'Banco Provincial','Banco Sofitasa', 'Banco del Sur', 'Banesco','Banplus','Bancrecer','Mi Banco','R4 Banco Microfinanciero',
  ].sort();

  // Cargar TODA la info del contribuyente desde inmuebles
  useEffect(() => {
    (async () => {
      setLoadingContrib(true);
      try {
        const idLimpio = (pago.identidad || '').replace(/-/g, '').trim();
        const idConGuion = idLimpio.length > 1 ? idLimpio.charAt(0) + '-' + idLimpio.slice(1) : idLimpio;
        const { data: inms } = await supabase
          .from('inmuebles')
          .select('*')
          .or(`identidad.eq.${pago.identidad},identidad.eq.${idLimpio},identidad.eq.${idConGuion}`);

        // Buscar el inmueble que coincide con el cod_inmueble del pago si existe
        const detCod = det.cod_inmueble || pago.cod_inmueble;
        let inm = null;
        if (inms && inms.length > 0) {
          if (detCod) {
            inm = inms.find((i: any) => i.cod_cont === detCod || i.cod_cont === detCod.replace(/-/g,'')) || inms[0];
          } else {
            inm = inms[0];
          }
        }

        if (inm) {
          // Calcular deuda total de todos sus inmuebles
          // Sumar las recibos pendientes
          let deudaTotal = 0;
          try {
            const { data: facs } = await supabase
              .from('facturas')
              .select('monto')
              .or(`identidad.eq.${pago.identidad},identidad.eq.${idLimpio}`)
              .in('estado', ['Pendiente', 'Por Verificar', 'Abonado']);
            if (facs) {
              deudaTotal = facs.reduce((a, f) => a + (parseFloat(String(f.monto || '0').replace(/[^0-9.]/g,'')) || 0), 0);
            }
          } catch(e) {}
          const saldoFavor = (inms || []).reduce((acc: number, i: any) => {
            return acc + (parseFloat(i.saldo_favor_bs || '0') || 0);
          }, 0);
          setContribInfo({
            ...inm,
            _deudaTotal: deudaTotal,
            _saldoFavor: saldoFavor,
            _totalInmuebles: (inms || []).length,
            _todosInmuebles: inms || [],
          });
          if (!correoResponsable && (inm.correo_electronico || inm.correo)) {
            setCorreoResponsable(inm.correo_electronico || inm.correo);
          }
          if (!telefonoResponsable && inm.telefono) setTelefonoResponsable(inm.telefono);
        } else {
          // Fallback: buscar recibo por identidad para obtener nombre
          const { data: fac } = await supabase
            .from('facturas')
            .select('contribuyente, identidad')
            .eq('identidad', pago.identidad)
            .limit(1)
            .maybeSingle();
          if (fac) setContribInfo({ contribuyente: fac.contribuyente, identidad: fac.identidad, _fallback: true });
        }
      } catch(e) { console.error('[Conciliacion] Error cargando contribuyente:', e); }
      setLoadingContrib(false);
    })();
  }, [pago.identidad]);

  // Cargar recibos de los recibos seleccionados para recalculo con nueva tasa
  const recibosParaCalc: string[] = det.recibos || [];
  useEffect(() => {
    if (recibosParaCalc.length === 0) return;
    (async () => {
      const { data: facs } = await supabase.from('facturas')
        .select('referencia, monto, emision, mmv_mes, cant_inmuebles')
        .in('referencia', recibosParaCalc);
      setFacturasParaConciliar(facs || []);
    })();
  }, []);

  // Recalcular deuda cuando cambia la tasa
  const tasaNum = parseFloat(tasaCustom) || 0;
  const tasaCambio = tasaOriginal > 0 && tasaNum > 0 ? tasaNum / tasaOriginal : 1;
  const deudaRecalculada = facturasParaConciliar.length > 0 && tasaNum > 0 && tasaOriginal > 0
    ? facturasParaConciliar.reduce((sum, f) => {
        const montoOriginal = parseFloat(f.monto || '0');
        return sum + parseFloat((montoOriginal * tasaCambio).toFixed(2));
      }, 0)
    : 0;
  const hayRecalculo = tasaNum > 0 && tasaOriginal > 0 && Math.abs(tasaNum - tasaOriginal) > 0.01;

  // Auto-fill monto conciliado cuando cambia estatus
  const handleEstatusChange = (val: string) => {
    setEstatus(val);
    if (val === 'Aprobado') {
      // Auto-llenar con el monto reportado
      setMontoConciliado(montoReportadoNum.toFixed(2));
    } else if (val === 'Rechazado') {
      setMontoConciliado('0.00');
    }
    // 'Con Diferencia' → el usuario ingresa manualmente el monto de diferencia
  };

  const recibos: string[] = det.recibos || [];
  const periodos = det.periodos || (recibos.length > 0 ? recibos.join(' | ') : '---');
  // Vars usadas tanto en handleConciliar como en el render
  const montoConciliadoNum = parseFloat(montoConciliado) || 0;
  const deudaTotalContrib = contribInfo?._deudaTotal ? parseFloat(String(contribInfo._deudaTotal).replace(/[^0-9.]/g,'')) : 0;

  const handleConciliar = async () => {
    if (estatus === 'Aprobado' && pagosCoincidentes.length > 0) {
      const confirmDup = window.confirm(
        `⚠️ ALERTA DE COINCIDENCIA CRÍTICA:\n\nLa referencia "${referenciaOrigen || pago.referencia}" ya existe en otro pago en el sistema (${pagosCoincidentes.length} coincidencia(s)).\n\n¿Está ABSOLUTAMENTE SEGURO de conciliar este pago como APROBADO?`
      );
      if (!confirmDup) {
        setIsProcessing(false);
        return;
      }
    }

    if (estatus === 'Rechazado' && !observaciones.trim()) {
      alert('⚠️ Es OBLIGATORIO ingresar el motivo del rechazo para continuar.');
      return;
    }
    setIsProcessing(true);
    try {
      const tasaParaGuardar = parseFloat(tasaCustom) || tasaOriginal;
            const cajeroStr = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Administrador';
      const letraStr = (typeof window !== 'undefined' ? localStorage.getItem('adminLetra') : null);
      const current_analista = letraStr && cajeroStr !== 'Administrador' ? `${letraStr}-${cajeroStr}` : cajeroStr;

      const updatedDet = {
        analista: det.analista || current_analista,
        ...det,
        fecha_registro: det.fecha_registro || pago.created_at,
        fecha_conciliacion: new Date().toISOString(),
        correo: correoResponsable,
        telefono: telefonoResponsable,
        fecha_transaccion: fechaTransaccion,
        fecha_banco: fechaBanco,
        monto_conciliado: montoConciliado,
        observaciones,
        motivo_rechazo: estatus === 'Rechazado' ? observaciones.trim() : (det.motivo_rechazo || ''),
        enviar_correo: enviarCorreo,
        cod_inmueble: det.cod_inmueble || pago.cod_inmueble || contribInfo?.codigo,
        cajero: det.cajero || undefined,
        banco_destino: bancoReceptor,
        tasa_bcv: tasaParaGuardar,
        tasa_bcv_conciliacion: tasaParaGuardar,
        tasa_bcv_original: tasaOriginal || undefined,
      };

      // Si la tasa cambi�, actualizar montos de las recibos seleccionadas
      if (estatus === 'Aprobado' && hayRecalculo && facturasParaConciliar.length > 0) {
        const tasaCambioFinal = tasaParaGuardar / (tasaOriginal || tasaParaGuardar);
        for (const fac of facturasParaConciliar) {
          const montoOriginal = parseFloat(fac.monto || '0');
          const nuevoMonto = parseFloat((montoOriginal * tasaCambioFinal).toFixed(2));
          await supabase.from('facturas').update({ monto: nuevoMonto }).eq('referencia', fac.referencia);
        }
      }

      // Preservar comprobante_b64 para consultas y reimpresión posterior

      // Actualizar el pago
      const { error } = await supabase.from('pagos_reportados').update({
        estado: estatus,
        banco: bancoEmisor,
        tipo: pago.tipo,
        detalles: updatedDet
      }).eq('id', pago.id);
      if (error) throw error;

      // Aprobado: marcar recibos como Pagado o aplicar abono proporcional
      // Rechazado: devolver los recibos a Pendiente y restaurar saldo a favor usado si existía
      if (estatus === 'Rechazado') {
        const wasApproved = ['Aprobado', 'Conciliado'].includes(String(pago.estado || ''));

        // Verificar si existe OTRO pago Aprobado/Conciliado distinto para el mismo contribuyente
        // que cubra alguno de estos recibos (para no revertir facturas pagadas con otro pago)
        const refsCubiertosPorOtro = new Set<string>();
        if (pago.identidad && recibos.length > 0) {
          try {
            const idCleanP = String(pago.identidad).replace(/-/g, '').toUpperCase();
            const idVariantsP = Array.from(new Set([pago.identidad, idCleanP].filter(Boolean)));
            const { data: otrosAprobados } = await supabase
              .from('pagos_reportados')
              .select('id, recibos:detalles->recibos')
              .in('identidad', idVariantsP)
              .in('estado', ['Aprobado', 'Conciliado'])
              .neq('id', pago.id);
            for (const op of otrosAprobados || []) {
              const rList = Array.isArray((op as any).recibos) ? (op as any).recibos : [];
              for (const rRef of rList) refsCubiertosPorOtro.add(String(rRef));
            }
          } catch {}
        }

        if (recibos.length > 0) {
          const refsARevertir = recibos.filter((rRef: string) => !refsCubiertosPorOtro.has(String(rRef)));
          if (refsARevertir.length > 0) {
            if (wasApproved) {
              // Si ESTE pago estaba Aprobado/Conciliado y se pasó a Rechazado, revertir sus facturas a Pendiente
              await supabase.from('facturas').update({ estado: 'Pendiente' }).in('referencia', refsARevertir);
            } else {
              // Si era un pago Por Verificar antiguo, nunca revertir una factura ya marcada Pagado por otro pago
              await supabase.from('facturas').update({ estado: 'Pendiente' }).in('referencia', refsARevertir).neq('estado', 'Pagado');
            }
          }
        }
        if (det.cuotas && det.cuotas.length > 0) {
          const cuotaIds = det.cuotas.map((c: any) => typeof c === 'object' ? c.id : c);
          if (wasApproved) {
            await supabase.from('convenios_cuotas').update({ estado: 'Pendiente' }).in('id', cuotaIds);
          } else {
            await supabase.from('convenios_cuotas').update({ estado: 'Pendiente' }).in('id', cuotaIds).neq('estado', 'Pagado');
          }
        }
        if (det.servicios && det.servicios.length > 0) {
          const servRefs = det.servicios.map((s: any) => typeof s === 'string' ? s : s.referencia);
          if (wasApproved) {
            await supabase.from('servicios_especiales').update({ estado: 'Pendiente' }).in('referencia', servRefs);
          } else {
            await supabase.from('servicios_especiales').update({ estado: 'Pendiente' }).in('referencia', servRefs).neq('estado', 'Pagado');
          }
        }

        // Restaurar saldo a favor usado al rechazar el pago (evitando duplicados con bandera saldo_usado_reversado)
        const saldoUsado = parseFloat(String(det.saldo_usado || det.saldo_favor_usado || '0')) || 0;
        if (saldoUsado > 0 && !det.saldo_usado_reversado && pago.identidad) {
          try {
            const { data: userInms } = await supabase
              .from('inmuebles')
              .select('id, saldo_favor_bs')
              .eq('identidad', pago.identidad)
              .limit(1);
            if (userInms && userInms.length > 0) {
              const firstInm = userInms[0];
              const saldoActual = parseFloat(String(firstInm.saldo_favor_bs || '0')) || 0;
              await supabase
                .from('inmuebles')
                .update({ saldo_favor_bs: parseFloat((saldoActual + saldoUsado).toFixed(2)) })
                .eq('id', firstInm.id);
            }

            // Reversar el registro acompañante de Saldo a Favor (SF-...) si fue creado junto con este pago
            const pagoTime = new Date(pago.created_at || Date.now()).getTime();
            const fromIso = new Date(pagoTime - 5 * 60 * 1000).toISOString();
            const toIso = new Date(pagoTime + 5 * 60 * 1000).toISOString();
            const { data: sfPagos } = await supabase
              .from('pagos_reportados')
              .select('id, monto, estado')
              .eq('identidad', pago.identidad)
              .eq('tipo', 'Saldo a Favor')
              .eq('estado', 'Aprobado')
              .gte('created_at', fromIso)
              .lte('created_at', toIso);
            for (const sf of sfPagos || []) {
              const sfMonto = parseFloat(String(sf.monto || '0')) || 0;
              if (Math.abs(sfMonto - saldoUsado) <= 0.1) {
                await supabase.from('pagos_reportados').update({ estado: 'Reversado' }).eq('id', sf.id);
              }
            }

            // Si la factura única tuvo rebaja por el abono de saldo a favor, restaurar su monto base
            const totalSel = parseFloat(String(det.total_seleccionado || det.monto_deuda_total || '0')) || 0;
            if (recibos.length === 1 && totalSel > 0) {
              await supabase
                .from('facturas')
                .update({ monto: totalSel.toFixed(2), estado: 'Pendiente' })
                .eq('referencia', recibos[0]);
            }

            // Marcar en detalles que el saldo ya fue restaurado
            await supabase
              .from('pagos_reportados')
              .update({ detalles: { ...updatedDet, saldo_usado_reversado: true } })
              .eq('id', pago.id);
          } catch (errSf) {
            console.error('Error restaurando saldo a favor al rechazar:', errSf);
          }
        }

        // Si este pago estaba Aprobado/Conciliado y generó saldo a favor (excedente / Nota de Crédito), reversarlo
        const excedenteAcreditado = parseFloat(String(det.excedente_acreditado_bs || (wasApproved ? (det.saldo_favor || '0') : '0'))) || 0;
        if (excedenteAcreditado > 0.01 && !det.excedente_reversado && pago.identidad) {
          try {
            const { data: userInmsEx } = await supabase
              .from('inmuebles')
              .select('id, saldo_favor_bs')
              .eq('identidad', pago.identidad)
              .limit(1);
            if (userInmsEx && userInmsEx.length > 0) {
              const firstInmEx = userInmsEx[0];
              const saldoActualEx = parseFloat(String(firstInmEx.saldo_favor_bs || '0')) || 0;
              const nuevoSaldoEx = Math.max(0, parseFloat((saldoActualEx - excedenteAcreditado).toFixed(2)));
              await supabase
                .from('inmuebles')
                .update({ saldo_favor_bs: nuevoSaldoEx })
                .eq('id', firstInmEx.id);
            }
            // Anular Nota de Crédito generada en documentos por este excedente si existe
            const { data: ncDocs } = await supabase
              .from('documentos')
              .select('id, detalles')
              .eq('identidad', pago.identidad)
              .eq('tipo', 'Nota de Credito')
              .eq('estado', 'Vigente');
            for (const dNc of ncDocs || []) {
              const detStr = typeof dNc.detalles === 'string' ? dNc.detalles : JSON.stringify(dNc.detalles || {});
              if (detStr.includes(String(pago.referencia || pago.id))) {
                await supabase.from('documentos').update({ estado: 'Anulado' }).eq('id', dNc.id);
              }
            }
            await supabase
              .from('pagos_reportados')
              .update({ detalles: { ...updatedDet, excedente_reversado: true, excedente_acreditado_bs: 0 } })
              .eq('id', pago.id);
          } catch (eEx) {
            console.warn('Error reversando excedente/nota de crédito al rechazar:', eEx);
          }
        }
      }

            // Si es un pago de convenio/decreto de contado conciliado, marcar convenio como Solvente
      if ((estatus === 'Aprobado' || estatus === 'Con Diferencia') && det.convenio_numero) {
        if (det.tipo_pago === 'contado' || det.cuota_pagada === 'Total' || (det.concepto && det.concepto.toLowerCase().includes('contado'))) {
          await supabase.from('convenios').update({ estado: 'Solvente' }).eq('numero', det.convenio_numero);
        }
      }

      // Si incluye servicios especiales, marcarlos como Pagado y obtener su monto total para no acreditarlo como saldo a favor
      let montoServiciosIncluidos = 0;
      const allServRefs: string[] = [
        ...(Array.isArray(det.servicios) ? det.servicios.map((s: any) => typeof s === 'string' ? s : (s.referencia || s.id)) : []),
        ...(Array.isArray(det.tala_poda) ? det.tala_poda.map((s: any) => typeof s === 'string' ? s : (s.referencia || s.id)) : []),
      ].filter(Boolean);
      if ((estatus === 'Aprobado' || estatus === 'Con Diferencia') && allServRefs.length > 0) {
        const { data: servRows } = await supabase.from('servicios_especiales').select('referencia, monto').in('referencia', allServRefs);
        montoServiciosIncluidos = (servRows || []).reduce((acc: number, s: any) => acc + (parseFloat(String(s.monto || '0')) || 0), 0);
        await supabase.from('servicios_especiales').update({ estado: 'Pagado' }).in('referencia', allServRefs);
      }

      if ((estatus === 'Aprobado' || estatus === 'Con Diferencia') && recibos.length > 0) {
        const { data: facs } = await supabase.from('facturas').select('*').in('referencia', recibos);
        if (facs && facs.length > 0) {
          // Calcular deuda total de los recibos seleccionados
          const facsPendientes = facs.filter(f => f.estado !== 'Pagado');
          const deudaFacturasBase = facsPendientes.reduce((s, f) => s + parseFloat(f.monto || '0'), 0);
          let deudaTotal = deudaFacturasBase + montoServiciosIncluidos;

          let usarTasaPersonalizada = false;
          let factorTasa = 1;
          const totalSelNum = parseFloat(String(det.total_seleccionado || det.monto_deuda_total || '0')) || 0;
          const todasSinPagarNiAbonar =
            facsPendientes.length === facs.length &&
            facsPendientes.every((f) => f.estado !== 'Abonado');
          if (totalSelNum > 0 && todasSinPagarNiAbonar) {
            // Usar total_seleccionado SOLO cuando ninguna factura ha sido pagada/abonada aún
            // (evita inflar el saldo restante al aprobar la 2da transferencia de un pago múltiple)
            deudaTotal = totalSelNum;
            const deudaFacturasObjetivo = Math.max(0, totalSelNum - montoServiciosIncluidos);
            if (deudaFacturasBase > 0 && deudaFacturasObjetivo > 0) {
              factorTasa = deudaFacturasObjetivo / deudaFacturasBase;
              usarTasaPersonalizada = true;
            }
          }

          // Considerar saldo a favor usado tanto desde Portal (saldo_favor_usado) como desde Caja (saldo_usado)
          const saldoFavorUsadoPortal = parseFloat(String(det.saldo_favor_usado || '0')) || 0;
          const saldoUsadoCaja = parseFloat(String(det.saldo_usado || '0')) || 0;
          const montoTotalCubierto = montoConciliadoNum + saldoFavorUsadoPortal + saldoUsadoCaja;

          // Considerar abono parcial SOLO si fue marcado explícitamente como abono o si la diferencia supera la variación de tasa cambiaria (3% o más de 10 Bs)
          const diffDeuda = deudaTotal - montoTotalCubierto;
          const esDiferenciaCambiaria = diffDeuda > 0 && (diffDeuda <= 5.00 || (deudaTotal > 0 && (diffDeuda / deudaTotal) <= 0.03));
          const esAbonoParcial = (det.es_abono === true) || (montoTotalCubierto > 0 && diffDeuda > 1.00 && !esDiferenciaCambiaria);

          // Si se utilizó saldo a favor desde el Portal (no descontado aún en Caja), descontarlo del saldo a favor del inmueble
          if (saldoFavorUsadoPortal > 0) {
            const { data: inmsConSaldo } = await supabase.from('inmuebles').select('id, saldo_favor_bs').eq('identidad', pago.identidad);
            if (inmsConSaldo && inmsConSaldo.length > 0) {
              let saldoPorRestar = saldoFavorUsadoPortal;
              for (const inmItem of inmsConSaldo) {
                const sActual = parseFloat(inmItem.saldo_favor_bs || '0') || 0;
                if (sActual > 0) {
                  const deducir = Math.min(sActual, saldoPorRestar);
                  const nuevoSaldo = Math.max(0, parseFloat((sActual - deducir).toFixed(2)));
                  await supabase.from('inmuebles').update({ saldo_favor_bs: nuevoSaldo }).eq('id', inmItem.id);
                  saldoPorRestar -= deducir;
                  if (saldoPorRestar <= 0.001) break;
                }
              }
            }
          }

          if (esAbonoParcial && montoTotalCubierto > 0) {
            // Distribuir el monto entre recibos (mas antiguas primero)
            facs.sort((a, b) => new Date(a.emision || a.created_at || 0).getTime() - new Date(b.emision || b.created_at || 0).getTime());
            let dineroDisponible = montoTotalCubierto;

            for (const fac of facs) {
              if (fac.estado === 'Pagado') continue;
              const montoFacBase = parseFloat(fac.monto || '0');
              const montoFac = usarTasaPersonalizada ? parseFloat((montoFacBase * factorTasa).toFixed(2)) : montoFacBase;
              
              if (dineroDisponible >= montoFac - 1.00) {
                // Cubre la recibo completa
                dineroDisponible = Math.max(0, dineroDisponible - montoFac);
                await supabase.from('facturas').update({ estado: 'Pagado', monto: montoFac }).eq('referencia', fac.referencia);
              } else if (dineroDisponible > 1.00) {
                // Abono parcial: actualizar monto restante
                const montoRestante = parseFloat((montoFac - dineroDisponible).toFixed(2));
                await supabase.from('facturas').update({ monto: montoRestante, estado: 'Abonado' }).eq('referencia', fac.referencia);
                dineroDisponible = 0;
              } else {
                // Sin dinero: dejar pendiente, pero actualizamos el monto si hubo cambio de tasa
                const nuevoEstado = fac.estado === 'Abonado' ? 'Abonado' : 'Pendiente';
                await supabase.from('facturas').update({ estado: nuevoEstado, monto: montoFac }).eq('referencia', fac.referencia);
              }
            }

            // Descontar primero los servicios especiales incluidos para que NUNCA pasen como saldo a favor
            if (montoServiciosIncluidos > 0) {
              dineroDisponible = Math.max(0, dineroDisponible - montoServiciosIncluidos);
            }

            // Si sobro saldo real despues de pagar facturas y servicios (y por encima de total_seleccionado), registrar como saldo a favor
            // NUNCA acreditar excedente dos veces si el pago ya había sido Aprobado/Conciliado previamente
            const yaAprobadoAntes = ['Aprobado', 'Conciliado'].includes(String(pago.estado || '')) || (parseFloat(String(det.excedente_acreditado_bs || '0')) || 0) > 0;
            const sobranteReal = totalSelNum > 0
              ? Math.min(dineroDisponible, Math.max(0, montoTotalCubierto - totalSelNum))
              : dineroDisponible;
            if (sobranteReal > 0.01 && !yaAprobadoAntes) {
              const { data: inmList } = await supabase.from('inmuebles').select('id, saldo_favor_bs').eq('identidad', pago.identidad);
              if (inmList && inmList.length > 0) {
                const saldoActual = parseFloat(inmList[0].saldo_favor_bs || '0') || 0;
                await supabase.from('inmuebles').update({ saldo_favor_bs: parseFloat((saldoActual + sobranteReal).toFixed(2)) }).eq('id', inmList[0].id);
                await supabase.from('pagos_reportados').update({ detalles: { ...updatedDet, excedente_acreditado_bs: parseFloat(sobranteReal.toFixed(2)), excedente_reversado: false } }).eq('id', pago.id);
              }
            }
          } else {
            // Pago completo: marcar todas como Pagado
            if (usarTasaPersonalizada) {
              for (const fac of facs) {
              if (fac.estado === 'Pagado') continue;
              const montoFacBase = parseFloat(fac.monto || '0');
                const montoFac = parseFloat((montoFacBase * factorTasa).toFixed(2));
                await supabase.from('facturas').update({ estado: 'Pagado', monto: montoFac }).eq('referencia', fac.referencia);
              }
            } else {
              await supabase.from('facturas').update({ estado: 'Pagado' }).in('referencia', recibos);
            }
            
            // Si pago mas de la deuda, solo el excedente real va a saldo a favor
            // (evitando doble acreditación y diferencias de tasa BCV respecto a total_seleccionado en Caja)
            const deudaRealCobrada = Math.max(deudaTotal, totalSelNum || 0);
            const yaAprobadoAntesComp = ['Aprobado', 'Conciliado'].includes(String(pago.estado || '')) || (parseFloat(String(det.excedente_acreditado_bs || '0')) || 0) > 0;
            if (montoTotalCubierto > deudaRealCobrada + 0.01 && !yaAprobadoAntesComp) {
              const dineroSobrante = parseFloat((montoTotalCubierto - deudaRealCobrada).toFixed(2));
              const { data: inmList } = await supabase.from('inmuebles').select('id, saldo_favor_bs').eq('identidad', pago.identidad);
              if (inmList && inmList.length > 0) {
                const saldoActual = parseFloat(inmList[0].saldo_favor_bs || '0') || 0;
                await supabase.from('inmuebles').update({ saldo_favor_bs: parseFloat((saldoActual + dineroSobrante).toFixed(2)) }).eq('id', inmList[0].id);
                await supabase.from('pagos_reportados').update({ detalles: { ...updatedDet, excedente_acreditado_bs: dineroSobrante, excedente_reversado: false } }).eq('id', pago.id);
                try {
                  await supabase.from('documentos').insert([{
                    identidad: pago.identidad,
                    contribuyente: pago.contribuyente || contribInfo?.Contribuyente || contribInfo?.nombre || '',
                    tipo: 'Nota de Credito',
                    estado: 'Vigente',
                    detalles: JSON.stringify({
                      monto: dineroSobrante.toFixed(2),
                      origen_referencia: `Excedente de conciliación. Referencia: ${pago.referencia || pago.id}`,
                      fecha_emision: new Date().toISOString(),
                      analista: updatedDet.analista,
                    })
                  }]);
                } catch(e) {}
              }
            }
          }
        }
      }
      // Verificar si al contribuyente le quedan deudas pendientes; si no, actualizar deuda_mmv = 0 en inmuebles
      try {
        const { data: facturasRestantes } = await supabase
          .from('facturas')
          .select('id')
          .eq('identidad', pago.identidad)
          .in('estado', ['Pendiente', 'Por Verificar', 'Abonado']);
        if (!facturasRestantes || facturasRestantes.length === 0) {
          await supabase.from('inmuebles').update({ deuda_mmv: 0 }).eq('identidad', pago.identidad);
        }
      } catch (_e) {}

      alert('Conciliacion guardada exitosamente.');
      onSuccess();
    } catch (e: any) { alert('Error al conciliar: ' + e.message); }
    setIsProcessing(false);
  };

  const ic = "w-full border border-slate-300 rounded px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";
  const icRO = "w-full border border-slate-200 rounded px-3 py-1.5 text-sm bg-slate-50 text-slate-700 cursor-not-allowed font-medium";
  const lc = "block text-xs font-semibold text-blue-600 mb-1";

  // Campos reales en la tabla inmuebles: contribuyente (min), cod_cont, direccion, clasificacion, etc.
  const nombreContrib = contribInfo?.contribuyente || contribInfo?.Contribuyente || pago.contribuyente || '---';
  const codInmueble = det.cod_inmueble || pago.cod_inmueble || contribInfo?.cod_cont || contribInfo?.CodCont || '---';
  const direccion = contribInfo?.direccion || contribInfo?.Direccion || '---';
  const clasificacion = contribInfo?.clasificacion || contribInfo?.Clasificacion || '---';
  const identidad = pago.identidad || '---';
  const telefono = contribInfo?.telefono || '---';
  const correo = contribInfo?.correo_electronico || contribInfo?.correo || '---';
  const actividadPrincipal = contribInfo?.actividad_principal || contribInfo?.Actividad || '---';
  const saldoFavor = (contribInfo?._saldoFavor || 0).toFixed(2);
  const deudaTotal = (contribInfo?._deudaTotal || 0).toFixed(2);
  const totalInmuebles = contribInfo?._totalInmuebles || 1;
  const estadoCont = contribInfo?.estado || 'Activo';

  const estatusColor: Record<string,string> = {
    Aprobado: 'bg-green-100 border-green-400',
    Rechazado: 'bg-red-100 border-red-400',
    'Con Diferencia': 'bg-amber-100 border-amber-400',
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-40 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
        <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl my-4" onClick={e => e.stopPropagation()}>
          <div className="text-center py-4 border-b border-slate-200 bg-slate-50 rounded-t-xl">
            <h2 className="text-xl font-bold text-slate-800 uppercase tracking-wider">Conciliacion de Pagos</h2>
          </div>
          <div className="p-6 space-y-4">

            {/* INFO CONTRIBUYENTE � Solo lectura - TODOS los datos */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold text-blue-700 uppercase tracking-wide flex items-center gap-2">
                  <Building2 size={14}/> Informaci�n del Contribuyente
                  {loadingContrib && <span className="text-[10px] text-blue-400 font-normal animate-pulse">(cargando...)</span>}
                </p>
                <div className="flex gap-2 text-[10px]">
                  <span className={`px-2 py-0.5 rounded-full font-bold ${estadoCont === 'Activo' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{estadoCont}</span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold">{totalInmuebles} inmueble{totalInmuebles !== 1 ? 's' : ''}</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={lc}>RIF / C�dula</label>
                  <input value={identidad} readOnly className={icRO}/>
                </div>
                <div>
                  <label className={lc}>Nombre / Raz�n Social</label>
                  <input value={nombreContrib} readOnly className={icRO}/>
                </div>
                <div>
                  <label className={lc}>C�digo Inmueble</label>
                  <input value={codInmueble} readOnly className={icRO}/>
                </div>
                <div>
                  <label className={lc}>Clasificaci�n</label>
                  <input value={clasificacion} readOnly className={icRO}/>
                </div>
                <div>
                  <label className={lc}>Actividad Principal</label>
                  <input value={actividadPrincipal} readOnly className={icRO}/>
                </div>
                <div>
                  <label className={lc}>Estado</label>
                  <input value={estadoCont} readOnly className={`${icRO} ${estadoCont === 'Activo' ? 'text-green-700' : 'text-red-700'} font-bold`}/>
                </div>
                <div className="col-span-2">
                  <label className={lc}>Direcci�n</label>
                  <input value={direccion} readOnly className={icRO}/>
                </div>
                <div>
                  <label className={lc}>Tel�fono</label>
                  <input value={telefono} readOnly className={icRO}/>
                </div>
                <div className="col-span-2">
                  <label className={lc}>Correo Electr�nico</label>
                  <input value={correo} readOnly className={icRO}/>
                </div>
              </div>
              {/* Resumen financiero */}
              <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-blue-200">
                <div className="bg-red-50 border border-red-200 rounded p-2 text-center">
                  <p className="text-[10px] text-red-500 font-bold uppercase">Deuda Total en Sistema</p>
                  <p className="text-sm font-black text-red-700">Bs. {fmt(parseFloat(deudaTotal))}</p>
                  {hayRecalculo && deudaRecalculada > 0 && (
                    <p className="text-[10px] font-bold text-amber-700 mt-0.5 border-t border-red-200 pt-0.5">
                      ? Con tasa {tasaNum.toFixed(2)}: Bs. {fmt(deudaRecalculada)}
                    </p>
                  )}
                </div>
                <div className="bg-green-50 border border-green-200 rounded p-2 text-center">
                  <p className="text-[10px] text-green-500 font-bold uppercase">Saldo a Favor</p>
                  <p className="text-sm font-black text-green-700">Bs. {fmt(parseFloat(saldoFavor))}</p>
                </div>
              </div>
            </div>

            {/* Si es Pago Múltiple, mostrar desglose de cada transferencia del grupo */}
            {(() => {
              const isMult = det.pago_multiple || (det.transferencias_grupo && det.transferencias_grupo.length > 1);
              if (!isMult) return null;
              const grupo = det.transferencias_grupo || [];
              return (
                <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900 uppercase tracking-wide">
                      🔗 Pago Múltiple: {det.transferencia_num ? 'Esta es la Transferencia #' + det.transferencia_num + ' de ' + (det.total_transferencias || grupo.length) : 'Grupo de Transferencias'}
                    </span>
                    {det.monto_total_grupo && (
                      <span className="text-xs font-black text-indigo-800 bg-indigo-100 px-2 py-0.5 rounded border border-indigo-300">
                        Total Grupo: Bs. {fmt(parseFloat(det.monto_total_grupo))}
                      </span>
                    )}
                  </div>
                  {grupo.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-bold text-slate-600 uppercase">Transferencias asociadas en este pago:</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {grupo.map((tg: any, tIdx: number) => {
                          const isCurrent = tg.referencia === pago.referencia;
                          return (
                            <div key={'tg-'+tIdx} className={'p-2 rounded border text-xs flex justify-between items-center ' + (isCurrent ? 'bg-emerald-50 border-emerald-400 font-bold text-emerald-950 shadow-sm' : 'bg-white border-slate-200 text-slate-700')}>
                              <div>
                                <span className="block font-mono text-[11px]">{tg.referencia || 'S/Ref'} • {tg.banco || 'Banco'}</span>
                                <span className="text-[10px] text-slate-500">{tg.fecha || ''} {isCurrent ? '(Esta transferencia)' : ''}</span>
                              </div>
                              <span className="font-bold text-slate-900">Bs. {fmt(parseFloat(tg.monto || '0'))}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ALERTA DE COINCIDENCIA DE REFERENCIA EN OTROS PAGOS */}
            {pagosCoincidentes.length > 0 && (
              <div className="bg-red-50 border-2 border-red-500 rounded-xl p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="text-2xl">⚠️</span>
                  <div className="flex-1">
                    <h4 className="text-sm font-black text-red-800 uppercase tracking-wide">
                      ¡Alerta de Coincidencia de Referencia Detectada!
                    </h4>
                    <p className="text-xs text-red-700 mt-0.5 font-medium">
                      La referencia <strong className="font-mono bg-red-100 px-1 py-0.5 rounded border border-red-300">{referenciaOrigen || pago.referencia}</strong> ya fue registrada en {pagosCoincidentes.length} otro(s) pago(s) en el sistema:
                    </p>
                    <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {pagosCoincidentes.map((dp: any, dpIdx: number) => (
                        <div key={dpIdx} className="bg-white border border-red-200 rounded p-2 text-xs flex items-center justify-between shadow-xs">
                          <div>
                            <span className="font-bold text-slate-800">{dp.identidad}</span> • <span className="text-slate-500">{dp.banco || dp.tipo}</span>
                            <span className="block text-[10px] text-slate-400">Fecha: {new Date(dp.created_at).toLocaleDateString('es-VE')}</span>
                          </div>
                          <div className="text-right">
                            <span className="font-black text-slate-800 block">Bs. {fmt(parseFloat(dp.monto || '0'))}</span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${dp.estado === 'Aprobado' ? 'bg-emerald-100 text-emerald-800' : dp.estado === 'Rechazado' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                              {dp.estado}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* DATOS DEL PAGO */}
            {det.saldo_favor_usado > 0 && (
              <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-3 text-xs flex items-center justify-between">
                <div>
                  <span className="font-bold text-emerald-900 block">Saldo a favor aplicado en esta operación:</span>
                  <span className="text-emerald-700">El contribuyente descontó saldo a favor de su deuda al reportar este pago web.</span>
                </div>
                <div className="text-right">
                  <span className="text-sm font-black text-emerald-800">Bs. {fmt(parseFloat(det.saldo_favor_usado))}</span>
                  <span className="block text-[10px] text-emerald-600 font-semibold">Total Cubierto: Bs. {fmt(montoReportadoNum + parseFloat(det.saldo_favor_usado))}</span>
                </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lc}>Forma de Pago</label>
                <input value={pago.tipo || '---'} readOnly className={icRO}/>
              </div>
              <div><label className={lc}>Banco Emisor</label>
                <select value={bancoEmisor} onChange={e=>setBancoEmisor(e.target.value)} className={ic}>
                  <option value="">-- Seleccionar --</option>
                  {bancosVenezuela.map(b=><option key={b}>{b}</option>)}
                </select>
              </div>
              <div><label className={lc}>Referencia Origen</label>
                <input value={referenciaOrigen} onChange={e=>setReferenciaOrigen(e.target.value)} className={ic}/>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lc}>Banco Receptor</label>
                <select value={bancoReceptor} onChange={e=>setBancoReceptor(e.target.value)} className={ic}>
                  {BANCOS_DESTINO.filter(b=>b!=='Todos').map(b=><option key={b}>{b}</option>)}
                </select>
              </div>
              <div><label className={lc}>Fecha Transacci�n</label>
                <input type="date" value={fechaTransaccion} onChange={e=>setFechaTransaccion(e.target.value)} className={ic}/>
              </div>
              <div><label className={lc}>Fecha en Banco</label>
                <input type="date" value={fechaBanco} onChange={e=>setFechaBanco(e.target.value)} className={ic}/>
              </div>
            </div>

            {/* CONCILIACI�N */}
            <div className="grid grid-cols-4 gap-4">
              <div>
                <label className={lc}>Monto Reportado</label>
                <input value={fmt(montoReportadoNum)} readOnly className={icRO + ' font-bold text-slate-800'}/>
              </div>
              <div>
                <label className={lc}>
                  Tasa BCV (editable)
                  {hayRecalculo && <span className="ml-1 text-amber-600 font-bold text-[10px]">? RECALCULANDO</span>}
                </label>
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">Bs.</span>
                  <input
                    value={tasaCustom}
                    onChange={e => setTasaCustom(e.target.value)}
                    className={ic + ' pl-7 ' + (hayRecalculo ? 'border-amber-400 bg-amber-50 font-bold text-amber-800' : '')}
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder={tasaOriginal ? tasaOriginal.toFixed(2) : 'Ingrese tasa...'}
                  />
                </div>
                {tasaOriginal > 0 && <p className="text-[10px] text-slate-400 mt-0.5">Original: Bs. {tasaOriginal.toFixed(2)}</p>}
              </div>
                            <div>
                <label className={lc}>Estatus de Conciliación</label>
                <select
                  value={estatus}
                  onChange={e => handleEstatusChange(e.target.value)}
                  className={`${ic} font-bold text-sm ${estatus === 'Aprobado' ? 'text-green-700 bg-green-50 border-green-500' : 'text-red-700 bg-red-50 border-red-500'}`}
                >
                  {ESTATUS_CONCILIAR.map(s=><option key={s}>{s}</option>)}
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  {estatus === 'Aprobado' ? '✓ Conciliación directa con el monto transferido.' : '⚠️ Requiere ingresar obligatoriamente el motivo del rechazo abajo.'}
                </p>
              </div>
              <div>
                <label className={lc}>Monto Conciliado en Banco (Automático)</label>
                <input
                  value={montoConciliado}
                  readOnly
                  className={`${icRO} font-bold text-sm ${estatus === 'Aprobado' ? 'text-green-800 bg-green-50/50' : 'text-red-700 bg-red-50/50'}`}
                  type="text"
                />
                <p className="text-[10px] text-slate-400 mt-1">🔒 Monto bloqueado (auditoría automática sin manipulación manual)</p>
              </div>
            </div>

            {/* RESPONSABLE */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={lc}>Correo Responsable</label>
                <div className="flex gap-1">
                  <input value={correoResponsable} onChange={e=>setCorreoResponsable(e.target.value)} className={ic}/>
                  <span className="text-blue-500 px-1 flex items-center"><Mail size={16}/></span>
                </div>
              </div>
              <div>
                <label className={lc}>Tel�fono Responsable</label>
                <input value={telefonoResponsable} onChange={e=>setTelefonoResponsable(e.target.value)} className={ic}/>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6">
              <div>
                <p className="text-sm font-semibold text-slate-600 mb-2">Notificar al Usuario?</p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={enviarCorreo} onChange={e=>setEnviarCorreo(e.target.checked)} className="w-4 h-4 accent-blue-600"/>
                  <span className="text-sm font-medium text-slate-700">Enviar Correo</span>
                </label>
              </div>
              <div className="col-span-2">
                <label className={`block text-xs font-bold mb-1 ${estatus === 'Rechazado' ? 'text-red-600' : 'text-slate-600'}`}>
                  {estatus === 'Rechazado' ? '⚠️ Motivo del Rechazo (OBLIGATORIO) *' : 'Observaciones'}
                </label>
                <textarea value={observaciones} onChange={e=>setObservaciones(e.target.value)} rows={3}
                  placeholder={estatus === 'Rechazado' ? 'Escriba obligatoriamente el motivo por el cual se rechaza este pago...' : 'Observaciones (se copian al correo del usuario)'}
                  className={`w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 resize-none ${estatus === 'Rechazado' ? 'border-red-500 bg-red-50 focus:ring-red-500 text-red-900 placeholder-red-400 font-medium' : 'border-slate-300 focus:ring-blue-500'}`}/>
                {estatus === 'Rechazado' && !observaciones.trim() && (
                  <p className="text-[10px] text-red-600 font-bold mt-1">Debe indicar el motivo antes de guardar la conciliación.</p>
                )}
              </div>
            </div>

            {/* RESUMEN */}
            <div className={`border rounded-lg p-4 ${estatusColor[estatus] || 'bg-slate-50 border-slate-200'}`}>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-500">Periodo(s)</span>
                <span className="font-mono text-slate-700 text-xs">{periodos}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-blue-600 font-semibold">Total Documento</span>
                <span className="text-blue-600 font-bold">{fmt(hayRecalculo && deudaRecalculada > 0 ? deudaRecalculada : ((det.total_seleccionado || det.monto_deuda_total) ? parseFloat(String(det.total_seleccionado || det.monto_deuda_total)) : facturasParaConciliar.reduce((s,f) => s + parseFloat(f.monto || '0'), 0)))}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-green-600 font-semibold">Total Retenciones</span>
                <span className="text-green-600 font-bold">0,00</span>
              </div>
              <div className="flex justify-between text-sm border-t pt-1 mt-1">
                <span className="font-bold text-slate-800">Monto Transferido / Pagado</span>
                <span className="font-bold text-slate-800">{fmt(montoReportadoNum)}</span>
              </div>
              {/* Diferencia o Saldo a Favor real calculado */}
              {(() => {
                const deudaDocs = hayRecalculo && deudaRecalculada > 0 
                  ? deudaRecalculada 
                  : ((det.total_seleccionado || det.monto_deuda_total) ? parseFloat(String(det.total_seleccionado || det.monto_deuda_total)) : facturasParaConciliar.reduce((s,f) => s + parseFloat(f.monto || '0'), 0));
                
                // Si el pago no cubre el documento (diferencia en contra / deuda restante)
                if (deudaDocs > 0 && montoConciliadoNum > 0 && deudaDocs > montoConciliadoNum + 0.01) {
                  const restante = deudaDocs - montoConciliadoNum;
                  return (
                    <div className="border-t pt-2 mt-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-amber-700 font-bold">⚠️ Deuda Restante (Faltante en Contra)</span>
                        <span className="text-amber-700 font-bold">Bs. {fmt(restante)}</span>
                      </div>
                      {det.nota_cambio_tasa && (
                        <p className="text-xs text-amber-700 mt-1 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                          Ajuste por cambio de tasa BCV: {det.nota_cambio_tasa}. Tasa aplicada: {det.tasa_bcv_aplicada || det.tasa_bcv} Bs/$.
                        </p>
                      )}
                    </div>
                  );
                }

                // Si el pago excede el documento (excedente real a favor)
                if (montoConciliadoNum > 0 && (deudaDocs === 0 || montoConciliadoNum > deudaDocs + 0.01)) {
                  const excedenteReal = deudaDocs > 0 ? (montoConciliadoNum - deudaDocs) : montoConciliadoNum;
                  if (excedenteReal > 0.01) {
                    return (
                      <div className="flex justify-between text-sm border-t pt-1 mt-1 text-emerald-700 font-bold">
                        <span>Saldo a Favor a Acreditar (Excedente Real)</span>
                        <span>+ {fmt(excedenteReal)}</span>
                      </div>
                    );
                  }
                }

                return null;
              })()}
            </div>
          </div>

          <div className="flex justify-between items-center px-6 pb-5">
            <div className="flex gap-2">
              <button onClick={()=>setShowComp(true)} className="px-4 py-2 border border-red-500 text-red-600 hover:bg-red-50 rounded font-semibold text-sm">Ver Comprobante</button>
              <button onClick={()=>setShowEdo(true)} className="px-4 py-2 border border-red-500 text-red-600 hover:bg-red-50 rounded font-semibold text-sm">Ver Estado de Cuenta</button>
            </div>
            <div className="flex gap-2">
              <button onClick={onClose} className="px-4 py-2 border border-slate-400 text-slate-600 hover:bg-slate-50 rounded font-semibold text-sm flex items-center gap-1"><X size={14}/> Cerrar</button>
              <button onClick={handleConciliar} disabled={isProcessing} className="px-5 py-2 bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 rounded font-bold text-sm flex items-center gap-2">
                {isProcessing ? <RefreshCw size={14} className="animate-spin"/> : <CheckCheck size={14}/>} Conciliar
              </button>
            </div>
          </div>
        </div>
      </div>
      {showComp && <ModalComprobante pago={pago} onClose={()=>setShowComp(false)}/>}
      {showEdo && <ModalEstadoCuenta pago={pago} onClose={()=>setShowEdo(false)}/>}
    </>
  );
}

// ─── PAGINA PRINCIPAL ────────────────────────────────────
export default function ConciliacionPage() {
  const { inmuebles } = useAppContext();
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [loading, setLoading] = useState(false);
  const [filtros, setFiltros] = useState<Filtros>({
    desde: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    hasta: new Date().toISOString().split('T')[0],
    estatus: 'Por Verificar', bancoDestino: 'Todos', formaPago: 'Todos', referencia: '', monto: '', nombre: '',
  });
  const [pagoSel, setPagoSel] = useState<Pago | null>(null);
  const [mode, setMode] = useState<'conciliar'|'comprobante'|'edoCuenta'|null>(null);
  const [isCajero, setIsCajero] = useState(false);
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem('admin_user_data') || '{}');
      if (data.rol === 'Cajero' || data.rol === 'Taquilla' || (data.rol && data.rol.includes('Taquilla')) || (data.rol && data.rol.includes('Cajero')) || (data.rol && data.rol.includes('Operador'))) setIsCajero(true);
    } catch(e){}

    // Leer parámetro ?buscar= o ?identidad= de la URL para filtrar de inmediato
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const b = sp.get('buscar') || sp.get('identidad') || sp.get('referencia');
      if (b) {
        setFiltros(prev => ({ ...prev, nombre: b, estatus: 'Por Verificar' }));
      }
    }
  }, []);

  const fetchPagos = useCallback(async () => {
    setLoading(true);
    try {
      // Cuando se buscan pagos Por Verificar, NO aplicar filtro de fecha (mostrar todos)
      // El filtro de fecha solo se aplica si el estatus es 'Todos', 'Aprobado', etc.
      const soloVerificacion = filtros.estatus === 'Por Verificar';
      let q = supabase.from('pagos_reportados').select('*').order('created_at', { ascending: false }).limit(500);
      if (!soloVerificacion && filtros.desde) q = q.gte('created_at', filtros.desde + 'T04:00:00.000Z');
      if (!soloVerificacion && filtros.hasta) { const d = new Date(filtros.hasta + 'T04:00:00Z'); d.setDate(d.getDate()+1); q = q.lte('created_at', d.toISOString()); }
      if (filtros.estatus !== 'Todos') q = q.eq('estado', filtros.estatus);
      if (filtros.formaPago !== 'Todos') {
        if (filtros.formaPago === 'Transferencia') {
          q = q.in('tipo', ['Transferencia', 'Transferencia (Web)']);
        } else {
          q = q.eq('tipo', filtros.formaPago);
        }
      }
      if (filtros.referencia) q = q.ilike('referencia', '%' + filtros.referencia + '%');
      if (filtros.nombre) {
        const term = filtros.nombre.trim();
        const termClean = term.replace(/[-.\s]/g, '').toUpperCase();
        const { data: inms } = await supabase
          .from('inmuebles')
          .select('identidad, cod_cont')
          .or(`contribuyente.ilike.%${term}%,identidad.ilike.%${termClean}%,cod_cont.ilike.%${term}%`);
        
        const ids = new Set();
        // Si el término parece directamente una cédula o RIF, incluirlo de inmediato
        if (termClean.length >= 4) {
          ids.add(term);
          ids.add(termClean);
          ids.add(termClean.replace(/^([JVEG])(\d)/i, '$1-$2'));
        }
        if (inms && inms.length > 0) {
          inms.forEach(i => {
            if (i.identidad) {
              ids.add(i.identidad);
              ids.add(i.identidad.replace(/[-.\s]/g, '').toUpperCase());
              ids.add(i.identidad.replace(/-/g, '').replace(/^([JVEG])(\d)/i, '$1-$2'));
            }
          });
        }
        if (ids.size > 0) {
          q = q.in('identidad', Array.from(ids));
        } else {
          q = q.ilike('identidad', `%${termClean}%`);
        }
      }
      if (filtros.monto) q = q.eq('monto', filtros.monto);
      const { data } = await q;
      let result = data || [];
      if (filtros.bancoDestino !== 'Todos') {
        result = result.filter((p: any) => {
          const det = parseDetalles(p.detalles);
          return (p.banco_destino || det.banco_destino || '').includes(filtros.bancoDestino.split(' - ')[0]);
        });
      }
      setPagos(result);
    } catch(e) { console.error(e); }
    setLoading(false);
  }, [filtros]);

  useEffect(() => { fetchPagos(); }, [fetchPagos]);

  const abrir = (pago: Pago, m: 'conciliar'|'comprobante'|'edoCuenta') => { setPagoSel(pago); setMode(m); };
  const cerrar = () => { setPagoSel(null); setMode(null); };
  const onSuccess = () => { cerrar(); fetchPagos(); };

  const eliminarPago = async (pago: Pago) => {
    if (!window.confirm(`¿Está seguro de eliminar el pago con referencia ${pago.referencia || 'S/N'} por Bs. ${pago.monto || '0'}? Los recibos asociados volverán a estado Pendiente. Esta acción no se puede deshacer.`)) return;
    try {
      const det = parseDetalles(pago.detalles);
      const recibos: string[] = Array.isArray(det.recibos) ? det.recibos : [];
      if (recibos.length > 0) {
        await supabase.from('facturas').update({ estado: 'Pendiente' }).in('referencia', recibos);
      }
      if (Array.isArray(det.cuotas) && det.cuotas.length > 0) {
        await supabase.from('convenios_cuotas').update({ estado: 'Pendiente' }).in('id', det.cuotas.map((c: any) => typeof c === 'object' ? c.id : c));
      }
      if (Array.isArray(det.servicios) && det.servicios.length > 0) {
        await supabase.from('servicios_especiales').update({ estado: 'Pendiente' }).in('referencia', det.servicios.map((s: any) => typeof s === 'string' ? s : s.referencia));
      }

      const { error } = await supabase.from('pagos_reportados').delete().eq('id', pago.id);
      if (error) alert('Error al eliminar: ' + error.message);
      else { alert('Pago eliminado correctamente y recibos devueltos a Pendiente.'); fetchPagos(); }
    } catch(e) {
      alert('Error de conexión.');
    }
  };

  const estatusCls = (e: string) => {
    if (e === 'Aprobado') return 'text-green-600 font-bold';
    if (e === 'Con Diferencia') return 'text-amber-600 font-bold';
    if (e === 'Por Verificar' || e === 'Pendiente') return 'text-yellow-600 font-bold';
    if (e === 'Rechazado') return 'text-red-600 font-bold';
    return 'text-slate-600';
  };

  const filas: React.ReactNode[] = [];
  pagos.forEach((pago, idx) => {
    const det = parseDetalles(pago.detalles);
    const isMultiple = det.pago_multiple || (det.transferencias_grupo && det.transferencias_grupo.length > 1);
    const numTransf = det.transferencia_num ? 'Transf. #' + det.transferencia_num + ' de ' + (det.total_transferencias || 'N') : (isMultiple ? 'Pago Múltiple' : null);
    const docInfo = 'id pago => ' + pago.id + ' Documento Nro. => ' + (det.doc_nro || '') + ' Responsable => ' + (det.responsable || '') + ' Analista => ' + (det.analista || '');
    const esPendiente = pago.estado === 'Por Verificar' || pago.estado === 'Pendiente';
    const esAprobado = pago.estado === 'Aprobado';
    const m = parseFloat(String(pago.monto||'0').replace(/[^0-9.]/g,''));
    const motivoRechazo = String(det.motivo_rechazo || det.observaciones || '').trim();
    const tieneComprobante = Boolean(det.comprobante_url || det.comprobante_b64 || det.comprobante);
    filas.push(
      <tr key={'doc'+idx} className="bg-slate-100 border-t border-slate-200">
        <td colSpan={10} className="px-2.5 py-1 text-[11px] text-slate-600 font-mono">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="truncate max-w-[700px]">{docInfo}</span>
            <div className="flex items-center gap-2 shrink-0">
              {isMultiple && (
                <span className="bg-indigo-100 text-indigo-800 border border-indigo-300 font-bold px-2 py-0.5 rounded text-[10px] tracking-wide uppercase">
                  🔗 {numTransf} {det.monto_total_grupo ? '• Grupo Total: Bs. ' + fmt(parseFloat(det.monto_total_grupo)) : ''}
                </span>
              )}
              {pago.estado === 'Rechazado' && (
                <button
                  type="button"
                  onClick={() => abrir(pago, 'comprobante')}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-sans font-bold px-2.5 py-0.5 rounded text-[11px] inline-flex items-center gap-1 shadow-xs"
                  title="Ver comprobante de este pago rechazado"
                >
                  <Eye size={13} /> {tieneComprobante ? 'Ver Comprobante' : 'Ver Detalle / Comprobante'}
                </button>
              )}
            </div>
          </div>
        </td>
      </tr>,
      <tr key={'d'+idx} className="hover:bg-blue-50/30 transition-colors border-b border-slate-100">
        <td className="px-2 py-2 text-xs font-mono text-slate-700">
          {(() => {
            const inm = inmuebles.find((i: any) => (i.identidad || '').replace(/-/g, '').toUpperCase() === (pago.identidad || '').replace(/-/g, '').toUpperCase());
            const nombre = inm?.contribuyente || pago.contribuyente || '---';
            return <div className="font-bold font-sans text-[11px] truncate max-w-[140px]" title={nombre}>{nombre}</div>;
          })()}
          <div className="text-[10px] text-slate-500">{pago.identidad}</div>
        </td>
        <td className="px-2 py-2 text-[11px] text-slate-600 whitespace-nowrap">{det.cod_inmueble || pago.cod_inmueble || '---'}</td>
        <td className="px-2 py-2 text-xs font-mono text-slate-600 whitespace-nowrap">
          <div className="font-bold text-slate-800">{pago.referencia || '---'}</div>
          {isMultiple && (
            <div className="text-[10px] text-indigo-600 font-sans font-semibold mt-0.5">
              {numTransf || 'Múltiple'}
            </div>
          )}
        </td>
        <td className="px-2 py-2 text-[11px] text-slate-500 whitespace-nowrap">{fmtFecha(pago.created_at)}</td>
        <td className="px-2 py-2 text-[11px] text-slate-500 whitespace-nowrap">{det.fecha_transaccion || (pago.fecha_transaccion||'').split('T')[0] || '---'}</td>
        <td className="px-2 py-2 text-[11px] text-slate-600 whitespace-nowrap">{pago.tipo || '---'}</td>
        <td className="px-2 py-2 text-[11px] text-slate-600 max-w-[110px] truncate" title={pago.banco || ''}>{pago.banco || '---'}</td>
        <td className="px-2 py-2 text-[11px] text-slate-600 max-w-[125px] truncate" title={pago.banco_destino || det.banco_destino || 'BANESCO - 0134 - 1715'}>{pago.banco_destino || det.banco_destino || 'BANESCO - 0134 - 1715'}</td>
        <td className={'px-2 py-2 text-xs whitespace-nowrap '+estatusCls(pago.estado||'')}>
          <div className="font-bold">{pago.estado || '---'}</div>
        </td>
        <td className="px-2 py-2 text-xs font-bold text-right text-slate-800 whitespace-nowrap">
          <div className="flex items-center justify-end gap-1.5">
            <span>{fmt(m)}</span>
            {esPendiente && !isCajero && <button onClick={()=>abrir(pago,'conciliar')} title="Conciliar pago" className="text-slate-500 hover:text-blue-700 transition-colors"><Landmark size={17}/></button>}
            {(tieneComprobante || pago.estado === 'Rechazado') && <button onClick={()=>abrir(pago,'comprobante')} title="Ver comprobante de esta transferencia" className="text-blue-600 hover:text-blue-800 transition-colors"><Eye size={17}/></button>}
            {(esAprobado || pago.estado === 'Con Diferencia') && !isCajero && <button onClick={()=>abrir(pago,'conciliar')} title="Ver / Editar Conciliación" className="text-emerald-600 hover:text-emerald-800 transition-colors"><Pencil size={15}/></button>}
            {!isCajero && <button onClick={()=>eliminarPago(pago)} title="Eliminar" className="text-red-500 hover:text-red-700 transition-colors"><Trash2 size={15}/></button>}
          </div>
        </td>
      </tr>
    );
    if (pago.estado === 'Rechazado') {
      filas.push(
        <tr key={'rej'+idx} className="bg-red-50/90 border-b border-red-200">
          <td colSpan={10} className="px-3 py-2 text-xs text-red-900">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-red-600 text-white font-bold text-[10px] uppercase">Rechazado</span>
                <span>
                  <strong className="text-red-800">Motivo del rechazo:</strong>{' '}
                  {motivoRechazo || 'Sin motivo registrado'}
                </span>
                <span className="text-slate-600 font-mono text-[11px]">
                  | Monto: <strong className="text-slate-900">Bs. {fmt(m)}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => abrir(pago, 'comprobante')}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1 rounded text-xs inline-flex items-center gap-1.5 shadow-xs shrink-0"
              >
                <Eye size={14} /> Ver Comprobante
              </button>
            </div>
          </td>
        </tr>
      );
    }
  });

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto p-4">
      <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
        <CheckCheck className="w-7 h-7 text-slate-700"/>
        <h1 className="text-2xl font-bold text-slate-800 uppercase tracking-wide">Conciliacion</h1>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50 rounded-t-xl">
          <span className="font-bold text-slate-700 text-sm uppercase tracking-wide flex items-center gap-2"><Filter size={15}/> Seleccione los Filtros</span>
          <button onClick={fetchPagos} disabled={loading} className="flex items-center gap-2 bg-cyan-500 hover:bg-cyan-600 text-white px-4 py-2 rounded-lg font-semibold text-sm transition-colors disabled:opacity-50">
            <Filter size={14}/> {loading ? 'Cargando...' : 'Aplicar Filtros'}
          </button>
        </div>
        <div className="p-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-8 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 mb-1">Rango de Fechas</label>
            <div className="flex gap-1">
              <input type="date" value={filtros.desde} onChange={e=>setFiltros(f=>({...f,desde:e.target.value}))} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400"/>
              <input type="date" value={filtros.hasta} onChange={e=>setFiltros(f=>({...f,hasta:e.target.value}))} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400"/>
            </div>
          </div>
          <div><label className="block text-xs font-semibold text-slate-500 mb-1">Estatus</label><select value={filtros.estatus} onChange={e=>setFiltros(f=>({...f,estatus:e.target.value}))} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400">{ESTATUS_LIST.map(s=><option key={s}>{s}</option>)}</select></div>
          <div><label className="block text-xs font-semibold text-slate-500 mb-1">Banco Destino</label><select value={filtros.bancoDestino} onChange={e=>setFiltros(f=>({...f,bancoDestino:e.target.value}))} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400">{BANCOS_DESTINO.map(b=><option key={b}>{b}</option>)}</select></div>
          <div><label className="block text-xs font-semibold text-slate-500 mb-1">Forma de pago</label><select value={filtros.formaPago} onChange={e=>setFiltros(f=>({...f,formaPago:e.target.value}))} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400">{FORMAS_PAGO.map(fp=><option key={fp}>{fp}</option>)}</select></div>
          <div><label className="block text-xs font-semibold text-slate-500 mb-1">Nombre</label><input value={filtros.nombre} onChange={e=>setFiltros(f=>({...f,nombre:e.target.value}))} placeholder="Nombre..." className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400" /></div>
          <div><label className="block text-xs font-semibold text-slate-500 mb-1">Referencia de Pago</label><input value={filtros.referencia} onChange={e=>setFiltros(f=>({...f,referencia:e.target.value}))} placeholder="Referencia..." className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400" /></div>
          <div><label className="block text-xs font-semibold text-slate-500 mb-1">Monto</label><input value={filtros.monto} onChange={e=>setFiltros(f=>({...f,monto:e.target.value}))} placeholder="Monto exacto" type="number" className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400" /></div>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-400"><RefreshCw size={24} className="animate-spin mr-3"/> Cargando pagos...</div>
        ) : pagos.length === 0 ? (
          <div className="text-center py-16 text-slate-400"><Building2 size={40} className="mx-auto mb-3 opacity-30"/><p>No se encontraron pagos. Aplique filtros y haga clic en "Aplicar Filtros".</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-100 border-b border-slate-300">
                <tr>{['Contribuyente','Inmueble','Referencia','Reportado','Transaccion','Tipo','Banco Orig','Banco Dest','Estatus','Monto'].map(h=><th key={h} className="px-2 py-2 text-[10px] font-bold text-slate-600 uppercase tracking-wide whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody>{filas}</tbody>
            </table>
          </div>
        )}
        {!loading && pagos.length > 0 && <div className="px-4 py-2 border-t border-slate-100 text-xs text-slate-400 bg-slate-50">{pagos.length} registro(s) encontrados</div>}
      </div>
      {pagoSel && mode === 'conciliar' && <ModalConciliacion pago={pagoSel} onClose={cerrar} onSuccess={onSuccess}/>}
      {pagoSel && mode === 'comprobante' && <ModalComprobante pago={pagoSel} onClose={cerrar}/>}
      {pagoSel && mode === 'edoCuenta' && <ModalEstadoCuenta pago={pagoSel} onClose={cerrar}/>}
    </div>
  );
}







