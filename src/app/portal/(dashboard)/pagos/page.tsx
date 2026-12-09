'use client';
import { useState, useEffect } from 'react';
import { CreditCard, FileText, Upload, Send, Building, CheckSquare, AlertCircle, CheckCircle2, MapPin, ArrowRightLeft, AlertTriangle, Info } from 'lucide-react';
import { useAppContext } from '@/store/AppContext';
import { supabase } from '@/lib/supabase';
import { formatBs } from '@/lib/formatCurrency';

type Metodo = 'transferencia' | '';

export default function DondePagarPage() {
  const [metodo, setMetodo] = useState<Metodo>('');
  const [formData, setFormData] = useState({
    bancoOrigen: '',
    referencia: '',
    monto: '',
    fecha: '',
    comprobante: null as File | null
  });
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<{type: 'success' | 'approved' | 'error', msg: string} | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmAceptado, setConfirmAceptado] = useState(false);

  const { recibos, convenios, setFacturas, inmuebles, tcmmv } = useAppContext();
  const [pagosPorVerificar, setPagosPorVerificar] = useState<any[]>([]);
  const [pagosAprobados, setPagosAprobados] = useState<any[]>([]);
  const [facturasAjustes, setFacturasAjustes] = useState<Record<string, any>>({});
  const [deudas, setDeudas] = useState<any[]>([]);

  useEffect(() => {
    const fetchPagos = async () => {
      const portalDoc = localStorage.getItem('portal_doc') || '';
      if (!portalDoc) return;
      const docNorm = portalDoc.replace(/-/g, '').toUpperCase();
      const docFmt = docNorm ? docNorm.charAt(0) + '-' + docNorm.slice(1) : '';
      const soloNum = portalDoc.replace(/\D/g, '');

      try {
        const { data: allPagosData } = await supabase.from('pagos_reportados')
          .select('referencia, monto, estado, detalles, created_at')
          .or('identidad.eq.' + docFmt + ',identidad.eq.' + docNorm + ',identidad.eq.' + portalDoc.toUpperCase() + ',identidad.eq.' + soloNum);
        
        const pend = (allPagosData || []).filter((p: any) => p.estado === 'Por Verificar');
        const aprob = (allPagosData || []).filter((p: any) => p.estado === 'Aprobado' || p.estado === 'Conciliado');
        setPagosPorVerificar(pend);
        setPagosAprobados(aprob);

        // Cargar ajustes de actividad/tarifa mensual de sistema_config
        const { data: cfgRow } = await supabase.from('sistema_config').select('valor').eq('id', 'facturas_ajustes_meses').maybeSingle();
        if (cfgRow?.valor) setFacturasAjustes(cfgRow.valor);
      } catch (e) {
        console.error(e);
      }
    };
    fetchPagos();
  }, []);

  useEffect(() => {
    const portalDoc = localStorage.getItem('portal_doc') || '';
    const portalUser = localStorage.getItem('portal_user') || '';

    const docNorm = portalDoc.replace(/-/g, '').toUpperCase();
    const docFmt = docNorm ? docNorm.charAt(0) + '-' + docNorm.slice(1) : '';
    const soloNum = portalDoc.replace(/\D/g, '');

    const facturasPendientes = [...recibos]
      .sort((a: any, b: any) => (a.emision || '').localeCompare(b.emision || ''))
      .filter((f: any) => {
        if (f.estado !== 'Pendiente' && f.estado !== 'Abonado') return false;
        const fIdent = (f.identidad || '').replace(/-/g, '').toUpperCase();
        const fNum = (f.identidad || '').replace(/\D/g, '');
        const matchIdent = docNorm && (fIdent === docNorm || fIdent === docFmt || (soloNum && fNum === soloNum));
        const matchUser = (portalUser && f.contribuyente && f.contribuyente.trim().toLowerCase() === portalUser.trim().toLowerCase()) ||
                          (portalDoc && f.contribuyente && f.contribuyente.trim().toLowerCase() === portalDoc.trim().toLowerCase());
        return matchIdent || matchUser;
      })
      .map((f: any) => {
        let baseMonto = parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
        
        const docNorm = portalDoc.replace(/-/g, '').toUpperCase();
        const docFmt = docNorm ? docNorm.charAt(0) + '-' + docNorm.slice(1) : '';
        const soloNum = portalDoc.replace(/\D/g, '');
        const misInmuebles = inmuebles.filter((inm: any) => {
          const id = (inm.identidad || '').replace(/-/g, '').toUpperCase();
          const idFmt2 = id.charAt(0) + '-' + id.slice(1);
          return portalDoc && (id === docNorm || idFmt2 === docFmt || id === portalDoc.toUpperCase() || id === soloNum);
        });

        // 1. Ajuste mensual específico (ej. Inmueble desocupado)
        const ajuste = facturasAjustes[f.referencia];
        if (ajuste) {
          if (ajuste.mmv_mes && ajuste.mmv_mes > 0 && tcmmv > 0) {
            baseMonto = parseFloat((ajuste.mmv_mes * tcmmv).toFixed(2));
          } else if (ajuste.monto) {
            baseMonto = parseFloat(ajuste.monto);
          }
        } else if (tcmmv > 0 && f.referencia?.startsWith('CM-') && f.estado !== 'Abonado') {
          const refNorm = String(f.referencia || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
          let targetInms = misInmuebles.filter((inm: any) => {
            const inmNorm = String(inm.inmueble || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
            return inmNorm.length >= 3 && inmNorm !== 'PRINCIPAL' && refNorm.includes(inmNorm);
          });
          if (targetInms.length === 0) {
            targetInms = misInmuebles.filter((inm: any) => {
              const codNorm = String(inm.cod_cont || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
              return codNorm.length >= 3 && refNorm.includes(codNorm);
            });
          }
          if (targetInms.length === 0) targetInms = misInmuebles;

          let monthlyMMV = 0;
          targetInms.forEach((inm: any) => {
            const cant = parseFloat(inm.cant_inmuebles || 1);
            const mmv  = parseFloat(inm.mmv_mes || 0);
            if (mmv > 0) monthlyMMV += cant * mmv;
          });
          if (monthlyMMV > 0) baseMonto = monthlyMMV * tcmmv;
        }

        // 2. Descontar abonos ya aprobados para este recibo
        let totalAbonado = 0;
        pagosAprobados.forEach((p: any) => {
          let det: any = {};
          try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) {}
          const refs: string[] = det.recibos || [];
          if (refs.includes(f.referencia)) {
            const montoPago = parseFloat(String(p.monto || '0').replace(/[^0-9.]/g, '')) || 0;
            if (refs.length > 0) totalAbonado += (montoPago / refs.length);
          }
        });

        if (totalAbonado > 0) {
          baseMonto = Math.max(0, baseMonto - totalAbonado);
        } else if (f.estado === 'Abonado') {
          baseMonto = parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
        }

        // 3. Descontar pagos pendientes de verificación
        let montoPendiente = 0;
        pagosPorVerificar.forEach((p) => {
          let det: any = {};
          try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) {}
          const refs = det.recibos || [];
          if (refs.includes(f.referencia)) {
            const montoPago = parseFloat(String(p.monto || '0').replace(/[^0-9.]/g, '')) || 0;
            if (refs.length > 0) montoPendiente += (montoPago / refs.length);
          }
        });

        const finalMonto = Math.max(0, baseMonto - montoPendiente);

        // Extraer identificador de inmueble de la referencia si existe (ej. CM-I-000651-...)
        const refParts = (f.referencia || '').split('-');
        const inmuebleRef = refParts.length >= 3 ? `${refParts[1]}-${refParts[2]}` : '';

        return {
          id: f.id,
          dbId: f.id,
          referencia: f.referencia,
          emision: f.emision || '',
          inmuebleRef,
          concepto: `Recibo ${f.referencia} - ${f.emision}`,
          monto: finalMonto,
          seleccionado: false,
          tipo: 'recibo'
        };
      });

    const conveniosActivos = convenios
      .filter((c: any) => (c.estado === 'Activo') &&
        (c.contribuyente === portalUser || c.contribuyente === portalDoc))
      .map((c: any) => ({
        id: `conv_${c.id}`,
        dbId: c.id,
        concepto: `Convenio de Pago ${c.numero} (${c.cuotas})`,
        monto: parseFloat((c.monto_total || '0').toString().replace(/[^\d.,]/g, '').replace(',', '.')) || 0,
        seleccionado: false,
        tipo: 'convenio'
      }));

    setDeudas([...facturasPendientes, ...conveniosActivos]);
  }, [recibos, convenios, inmuebles, tcmmv, pagosPorVerificar, pagosAprobados, facturasAjustes]);

  const bancos = [
    '100% Banco', 'Bancamiga', 'Bancaribe', 'Banco Activo', 'Banco Bicentenario',
    'Banco Caroní', 'Banco de Venezuela', 'Banco del Tesoro', 'Banco Exterior',
    'Banco Mercantil', 'Banco Nacional de Crédito (BNC)', 'Banco Plaza',
    'Banco Provincial', 'Banco Sofitasa', 'Banco del Sur', 'Banesco', 'Banplus', 'Bancrecer',
    'Mi Banco', 'R4 Banco Microfinanciero', 'Banco Internacional (BIB)', 'Banco Venezolano de Crédito (BVC)',
    'BanFanb', 'Bancovi', 'Instituto Municipal de Crédito Popular (IMCP)',
    'Fondemi', 'Microfinanzas', 'Pagomovil BDV', 'Otro'].sort();

  const totalSaldoFavor = inmuebles.filter((inm: any) => {
    const portalDoc = typeof window !== 'undefined' ? (localStorage.getItem('portal_doc') || '') : '';
    const docNorm = portalDoc.replace(/-/g, '').toUpperCase();
    const docFmt = docNorm ? docNorm.charAt(0) + '-' + docNorm.slice(1) : '';
    const soloNum = portalDoc.replace(/\D/g, '');
    const id = (inm.identidad || '').replace(/-/g, '').toUpperCase();
    const idFmt2 = id.charAt(0) + '-' + id.slice(1);
    return portalDoc && (id === docNorm || idFmt2 === docFmt || id === portalDoc.toUpperCase() || id === soloNum);
  }).reduce((acc: number, inm: any) => acc + (parseFloat(inm.saldo_favor_bs || '0') || 0), 0);

  const [usarSaldoFavor, setUsarSaldoFavor] = useState(true);

  const montoTotal = deudas.filter(d => d.seleccionado).reduce((acc, curr) => acc + curr.monto, 0);
  const saldoFavorAplicado = (usarSaldoFavor && totalSaldoFavor > 0 && montoTotal > 0)
    ? Math.min(montoTotal, totalSaldoFavor)
    : 0;
  const montoPagarFinal = Math.max(0, montoTotal - saldoFavorAplicado);

  const hasUnselectedDebts = deudas.some(d => !d.seleccionado);

  useEffect(() => {
    setFormData(prev => ({ ...prev, monto: montoPagarFinal > 0 ? formatBs(montoPagarFinal) : '' }));
    setConfirmAceptado(false);
  }, [montoTotal, montoPagarFinal, usarSaldoFavor]);

  // Manejo de monto editable y cálculo de diferencia respecto al monto neto a pagar
  const montoIngresadoNum = (() => {
    if (!formData.monto) return 0;
    const clean = formData.monto.replace(/\./g, '').replace(',', '.').replace(/[^0-9.]/g, '');
    return parseFloat(clean) || 0;
  })();

  const diferenciaMonto = montoIngresadoNum - montoPagarFinal;

  const toggleDeuda = (id: string | number) => {
    const target = deudas.find(d => d.id === id);
    if (!target) return;

    if (!target.seleccionado) {
      // Validar orden cronológico: si es recibo, no permitir saltarse recibos anteriores más antiguos del mismo inmueble
      if (target.tipo === 'recibo') {
        const facturasMismoInmueble = deudas
          .filter(d => d.tipo === 'recibo' && (!target.inmuebleRef || d.inmuebleRef === target.inmuebleRef))
          .sort((a, b) => (a.emision || '').localeCompare(b.emision || ''));

        const targetIdx = facturasMismoInmueble.findIndex(d => d.id === target.id);
        if (targetIdx > 0) {
          const anterioresPendientes = facturasMismoInmueble.slice(0, targetIdx);
          const faltaAnterior = anterioresPendientes.some(d => !d.seleccionado);
          if (faltaAnterior) {
            alert('¡Debe seleccionar los recibos en orden cronológico! Cancele primero los meses más antiguos.');
            return;
          }
        }
      }
      setDeudas(deudas.map(d => d.id === id ? { ...d, seleccionado: true } : d));
    } else {
      // Al desmarcar un recibo, desmarcar también los posteriores más recientes del mismo inmueble
      if (target.tipo === 'recibo') {
        const facturasMismoInmueble = deudas
          .filter(d => d.tipo === 'recibo' && (!target.inmuebleRef || d.inmuebleRef === target.inmuebleRef))
          .sort((a, b) => (a.emision || '').localeCompare(b.emision || ''));

        const targetIdx = facturasMismoInmueble.findIndex(d => d.id === target.id);
        const posteriores = targetIdx >= 0 ? facturasMismoInmueble.slice(targetIdx).map(d => d.id) : [id];
        setDeudas(deudas.map(d => posteriores.includes(d.id) ? { ...d, seleccionado: false } : d));
      } else {
        setDeudas(deudas.map(d => d.id === id ? { ...d, seleccionado: false } : d));
      }
    }
  };

  const compressImage = (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) { resolve(file); return; }
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let [w, h] = [img.width, img.height];
          const MAX = 1000;
          if (w > h) { if (w > MAX) { h *= MAX / w; w = MAX; } }
          else { if (h > MAX) { w *= MAX / h; h = MAX; } }
          canvas.width = w; canvas.height = h;
          canvas.getContext('2d')?.drawImage(img, 0, 0, w, h);
          canvas.toBlob((blob) => {
            if (blob) resolve(new File([blob], file.name.replace(/\.[^/.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: Date.now() }));
            else resolve(file);
          }, 'image/jpeg', 0.6);
        };
        img.onerror = reject;
      };
      reader.onerror = reject;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // Prevent double clicks
    if (montoTotal === 0) { alert('Debe seleccionar al menos una deuda.'); return; }
    if (!metodo) { alert('Debe seleccionar el método de pago.'); return; }
    if (metodo === 'transferencia' && !formData.bancoOrigen) { alert('Seleccione el banco origen.'); return; }
    if (metodo === 'transferencia' && !formData.referencia) { alert('Ingrese el número de referencia.'); return; }
    if (metodo === 'transferencia' && !formData.comprobante) { alert('⚠️ COMPROBANTE OBLIGATORIO: Adjunte la captura o foto del comprobante de transferencia bancaria.'); return; }

    // Validación de discrepancia: saldo por arriba o por abajo
    // Si hay diferencia y el usuario aún no ha aceptado en la ventana emergente, mostrarla
    const hayDiferencia = Math.abs(diferenciaMonto) > 0.01;
    if (hayDiferencia && !confirmAceptado) {
      setShowConfirmModal(true);
      return;
    }

    setIsSubmitting(true);
    setResult(null);

    const seleccionadas = deudas.filter(d => d.seleccionado);
    const facturaIds = seleccionadas.filter(d => d.tipo === 'recibo').map(d => d.dbId);
    const convenioIds = seleccionadas.filter(d => d.tipo === 'convenio').map(d => d.dbId);
    const identidad = localStorage.getItem('portal_doc') || '';

    try {
      let compB64 = '';
      if (formData.comprobante) {
        try {
          compB64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(formData.comprobante as File);
          });
        } catch(e) {
          console.warn('Error leyendo comprobante:', e);
        }
      }

      if (metodo === 'transferencia' && !compB64) {
        alert('⚠️ COMPROBANTE OBLIGATORIO: Debe seleccionar el archivo o captura del comprobante.');
        setIsSubmitting(false);
        return;
      }

      const res = await fetch('/api/contribuyente/pago', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metodo,
          facturaIds,
          convenioIds,
          monto: montoIngresadoNum > 0 ? montoIngresadoNum : montoPagarFinal,
          monto_deuda_total: montoTotal,
          saldo_favor_usado: saldoFavorAplicado,
          referencia: formData.referencia,
          banco: formData.bancoOrigen,
          fecha: formData.fecha,
          identidad,
          comprobante_b64: compB64,
          comprobante_nombre: formData.comprobante?.name || 'comprobante.jpg'
        })
      });

      const data = await res.json();

      if (res.ok) {
        if (data.status === 'approved') {
          setResult({ type: 'approved', msg: '¡Pago por Punto de Venta aplicado exitosamente! Su deuda ha sido actualizada.' });
          // Reset deudas seleccionadas y forzar refresh
          setDeudas(prev => prev.map(d => ({ ...d, seleccionado: false })));
          // Optimistically remove paid items from local view
          setDeudas(prev => prev.filter(d => !d.seleccionado));
        } else {
          setResult({ type: 'success', msg: '¡Pago reportado! Su comprobante está en proceso de validación por el equipo administrativo.' });
          setDeudas(prev => prev.map(d => ({ ...d, seleccionado: false })));
        }
        setFormData({ bancoOrigen: '', referencia: '', monto: '', fecha: '', comprobante: null });
        setConfirmAceptado(false);
        setMetodo('');
      } else {
        setResult({ type: 'error', msg: data.error || 'Error al procesar el pago.' });
      }
    } catch {
      setResult({ type: 'error', msg: 'Error de conexión. Intente de nuevo.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto mt-6 pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Columna Izquierda */}
        <div className="lg:col-span-1 space-y-6">
          
          {/* Cuentas Recaudadoras */}
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
            <div className="bg-indigo-50 px-4 py-4 border-b border-indigo-100 flex items-center justify-center">
              <h2 className="font-semibold text-indigo-900 uppercase flex items-center gap-2 text-sm">
                <Building className="w-4 h-4 text-indigo-600" />
                Cuentas Recaudadoras
              </h2>
            </div>
            <div className="p-6 space-y-5 text-sm">
              <div className="space-y-1">
                <span className="text-slate-500 font-medium block text-xs">Banco:</span>
                <span className="text-slate-800 font-bold block">BANESCO (0134)</span>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500 font-medium block text-xs">Cta Corriente Nro.:</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono bg-slate-100 px-2 py-1.5 rounded text-slate-800 font-semibold border border-slate-200 w-full text-center">
                    01340415144151031715
                  </span>
                  <button 
                    className="text-blue-500 hover:text-blue-700 transition-colors p-2 bg-blue-50 hover:bg-blue-100 rounded border border-blue-100" 
                    title="Copiar número"
                    onClick={() => navigator.clipboard?.writeText('01340415144151031715')}
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="pt-5 mt-2 border-t border-slate-200">
                <span className="text-slate-500 font-medium block text-xs mb-1">A nombre de:</span>
                <strong className="text-slate-800 block">Instituto Socialista Municipal para el Ambiente</strong>
                <span className="text-slate-600 block mt-1 font-medium">R.I.F.: G-200076739</span>
              </div>
            </div>
          </div>

          {/* Selección de Deudas */}
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
            <div className="bg-amber-50 px-4 py-3 border-b border-amber-100 flex items-center justify-between">
              <h2 className="font-semibold text-amber-900 uppercase flex items-center gap-2 text-sm">
                <CheckSquare className="w-4 h-4 text-amber-600" />
                Seleccionar Pagos
              </h2>
            </div>
            <div className="p-4 space-y-3">
              {deudas.map((deuda) => (
                <label key={deuda.id} className={`flex items-start gap-3 p-3 rounded-lg border transition-colors cursor-pointer ${deuda.seleccionado ? 'border-amber-500 bg-amber-50/50' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <div className="pt-0.5">
                    <input 
                      type="checkbox" 
                      className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500"
                      checked={deuda.seleccionado}
                      onChange={() => toggleDeuda(deuda.id)}
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start">
                      <span className="font-medium text-sm text-slate-700 block">{deuda.concepto}</span>
                      <span className="font-bold text-sm text-slate-800 block whitespace-nowrap ml-2">Bs. {formatBs(deuda.monto)}</span>
                    </div>
                    {deuda.tipo === 'convenio' && (
                      <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-semibold uppercase mt-1 inline-block">Convenio</span>
                    )}
                  </div>
                </label>
              ))}
              {deudas.length === 0 && (
                <div className="text-center py-6 text-slate-500 text-sm">
                  No tiene deudas pendientes.
                </div>
              )}
            </div>
            {totalSaldoFavor > 0 && (
              <div className="bg-emerald-50 px-4 py-3 border-t border-emerald-200 text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-emerald-800">Saldo a Favor disponible:</span>
                  <span className="font-extrabold text-emerald-700">Bs. {formatBs(totalSaldoFavor)}</span>
                </div>
                {montoTotal > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer pt-1 border-t border-emerald-200/60">
                    <input
                      type="checkbox"
                      checked={usarSaldoFavor}
                      onChange={(e) => setUsarSaldoFavor(e.target.checked)}
                      className="w-4 h-4 text-emerald-600 rounded border-emerald-300 focus:ring-emerald-500"
                    />
                    <span className="text-[11px] font-semibold text-emerald-900">
                      Aplicar saldo a favor a esta transacción ({formatBs(saldoFavorAplicado)} Bs)
                    </span>
                  </label>
                )}
              </div>
            )}
            <div className="bg-slate-50 p-4 border-t border-slate-200 space-y-1">
              {saldoFavorAplicado > 0 && (
                <div className="flex justify-between items-center text-xs text-slate-500">
                  <span>Total recibos:</span>
                  <span>Bs. {formatBs(montoTotal)}</span>
                </div>
              )}
              {saldoFavorAplicado > 0 && (
                <div className="flex justify-between items-center text-xs text-emerald-700 font-medium">
                  <span>Saldo a favor aplicado:</span>
                  <span>- Bs. {formatBs(saldoFavorAplicado)}</span>
                </div>
              )}
              <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                <span className="font-semibold text-slate-600 text-sm">Monto a pagar:</span>
                <span className="font-bold text-lg text-amber-600">Bs. {formatBs(montoPagarFinal)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Lado derecho: Formulario de Reporte */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
              <h2 className="font-semibold text-slate-700 uppercase flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                Reportar Pago
              </h2>
              <p className="text-xs text-slate-500 mt-1">Seleccione el método con el que realizó el pago.</p>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {/* Resultado */}
              {result && (
                <div className={`px-4 py-3 rounded flex items-start gap-2 text-sm animate-in fade-in border ${
                  result.type === 'approved' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
                  result.type === 'success' ? 'bg-blue-50 border-blue-200 text-blue-800' :
                  'bg-red-50 border-red-200 text-red-800'
                }`}>
                  {result.type === 'error' ? <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" /> : <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />}
                  <span className="font-medium">{result.msg}</span>
                </div>
              )}

              {montoTotal === 0 && !result && (
                <div className="bg-amber-50 border border-amber-200 text-amber-700 px-4 py-3 rounded text-sm flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Seleccione los conceptos a pagar</span>
                    Marque en la lista de la izquierda las deudas que desea cancelar.
                  </div>
                </div>
              )}

              {/* Selector de Método de Pago */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-2">Método de Pago <span className="text-red-500">*</span></label>

                {/* Aviso: punto de venta solo en oficina */}
                <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3 text-sm">
                  <MapPin className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-800">Pago con tarjeta de débito</p>
                    <p className="text-amber-700 text-xs mt-0.5">El pago por <strong>Punto de Venta</strong> solo se realiza presencialmente en nuestras oficinas. Diríjase a la sede más cercana con su cédula de identidad.</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={montoTotal === 0}
                  onClick={() => setMetodo('transferencia')}
                  className={`w-full p-4 rounded-lg border-2 text-left transition-all flex items-start gap-3 disabled:opacity-40 disabled:cursor-not-allowed ${
                    metodo === 'transferencia'
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <ArrowRightLeft className={`w-5 h-5 mt-0.5 flex-shrink-0 ${metodo === 'transferencia' ? 'text-blue-600' : 'text-slate-400'}`} />
                  <div>
                    <p className="font-bold text-sm text-slate-800">Transferencia Bancaria</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">Requiere validación administrativa (24-48 hrs)</p>
                  </div>
                </button>
              </div>



              {/* Transferencia: formulario completo */}
              {metodo === 'transferencia' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="block text-xs font-semibold text-slate-600">Monto Transferido (Bs) <span className="text-red-500">*</span></label>
                        {montoPagarFinal > 0 && formData.monto !== formatBs(montoPagarFinal) && (
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, monto: formatBs(montoPagarFinal) }))}
                            className="text-[10px] text-blue-600 hover:text-blue-800 font-medium underline"
                          >
                            Restablecer monto a pagar
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-semibold">Bs.</span>
                        <input 
                          type="text"
                          value={formData.monto}
                          placeholder="0.00"
                          onChange={(e) => { setFormData(prev => ({ ...prev, monto: e.target.value })); setConfirmAceptado(false); }}
                          className="w-full border border-slate-300 bg-white rounded pl-9 pr-3 py-2 text-sm text-slate-800 outline-none font-mono focus:border-blue-500 font-bold shadow-sm"
                          required
                        />
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1 block">
                        Monto neto a transferir: <strong>Bs. {formatBs(montoPagarFinal)}</strong>{saldoFavorAplicado > 0 ? ` (descontando Bs. ${formatBs(saldoFavorAplicado)} de saldo a favor)` : ''}.
                      </span>

                      {/* Alerta de saldo por arriba o saldo por abajo */}
                      {montoPagarFinal > 0 && montoIngresadoNum > 0 && Math.abs(diferenciaMonto) > 0.01 && (
                        <div className={`mt-2 p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                          diferenciaMonto > 0.01 
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800' 
                            : 'bg-amber-50 border-amber-300 text-amber-800'
                        }`}>
                          {diferenciaMonto > 0.01 ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <div>
                                <strong className="block font-semibold">Saldo por arriba (+Bs. {formatBs(diferenciaMonto)})</strong>
                                El monto transferido supera el total a pagar. La diferencia de <strong>Bs. {formatBs(diferenciaMonto)}</strong> quedará como saldo a favor en su cuenta al ser conciliado.
                              </div>
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <div>
                                <strong className="block font-semibold">Saldo por abajo (-Bs. {formatBs(Math.abs(diferenciaMonto))})</strong>
                                El monto colocado es menor al total neto a pagar. Faltan <strong>Bs. {formatBs(Math.abs(diferenciaMonto))}</strong> para cubrir la totalidad de lo seleccionado. Se registrará como abono parcial.
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">Banco Origen <span className="text-red-500">*</span></label>
                      <select 
                        value={formData.bancoOrigen}
                        onChange={(e) => setFormData({...formData, bancoOrigen: e.target.value})}
                        className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 bg-white"
                        required
                      >
                        <option value="">-- Seleccione el banco --</option>
                        {bancos.map(b => <option key={b} value={b}>{b}</option>)}
                        <option value="OTRO">OTRO BANCO</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nro. de Referencia <span className="text-red-500">*</span></label>
                      <input 
                        type="text"
                        placeholder="Ej. 12345678"
                        value={formData.referencia}
                        onChange={(e) => setFormData({...formData, referencia: e.target.value.replace(/\D/g, '')})}
                        className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 font-mono"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">Fecha de la Transferencia <span className="text-red-500">*</span></label>
                      <input 
                        type="date"
                        value={formData.fecha}
                        max={new Date().toISOString().split('T')[0]}
                        onChange={(e) => setFormData({...formData, fecha: e.target.value})}
                        className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Comprobante de Pago <span className="text-red-500">*</span></label>
                    <div className="border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center text-center relative border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                      <input 
                        type="file"
                        accept="image/*,.pdf"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        onChange={async (e) => {
                          if (e.target.files?.[0]) {
                            const file = e.target.files[0];
                            try { setFormData({...formData, comprobante: await compressImage(file)}); }
                            catch { setFormData({...formData, comprobante: file}); }
                          }
                        }}
                        required={!formData.comprobante}
                      />
                      <Upload className={`w-7 h-7 mb-2 ${formData.comprobante ? 'text-emerald-500' : 'text-slate-400'}`} />
                      {formData.comprobante ? (
                        <>
                          <span className="text-sm font-semibold text-emerald-600 truncate max-w-full px-4">{formData.comprobante.name}</span>
                          <span className="text-xs text-slate-500 mt-1">Haz clic para cambiar</span>
                        </>
                      ) : (
                        <>
                          <span className="text-sm font-medium text-slate-700">Haz clic o arrastra tu archivo</span>
                          <span className="text-xs text-slate-500 mt-1">JPG, PNG, PDF (Max. 5MB)</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Botón Enviar */}
              {metodo && (
                <div className="pt-4 border-t border-slate-200 flex justify-end">
                  <button 
                    type="submit"
                    disabled={isSubmitting || montoTotal === 0}
                    className={`px-8 py-2.5 rounded text-sm font-semibold flex items-center gap-2 disabled:opacity-50 shadow-sm transition-colors text-white ${
                      confirmAceptado 
                        ? 'bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-300' 
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {isSubmitting ? 'Procesando...' : (
                      confirmAceptado ? (
                        <><CheckCircle2 className="w-4 h-4" /> Confirmar y Reportar Transferencia</>
                      ) : (
                        <><Send className="w-4 h-4" /> Reportar Transferencia</>
                      )
                    )}
                  </button>
                </div>
              )}

            </form>
          </div>
        </div>
      </div>

      {/* Ventana Emergente de Confirmación por Diferencia de Monto */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95 duration-200">
            
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                diferenciaMonto > 0.01 ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'
              }`}>
                {diferenciaMonto > 0.01 ? <CheckCircle2 className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  {diferenciaMonto > 0.01 ? 'Notificación de Saldo por Arriba' : 'Notificación de Saldo por Abajo'}
                </h3>
                <p className="text-xs text-slate-500">Confirmación de reporte financiero</p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2 text-sm text-slate-700">
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">Total Recibos Seleccionados:</span>
                <span className="font-semibold text-slate-800">Bs. {formatBs(montoTotal)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">Monto Reportado en Comprobante:</span>
                <span className="font-bold text-slate-900">Bs. {formatBs(montoIngresadoNum)}</span>
              </div>
              <div className={`flex justify-between py-1.5 font-bold rounded px-2 ${
                diferenciaMonto > 0.01 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
              }`}>
                <span>{diferenciaMonto > 0.01 ? 'Excedente a Favor (Sobrante):' : 'Diferencia Faltante (En Contra):'}</span>
                <span>{diferenciaMonto > 0.01 ? `+Bs. ${formatBs(diferenciaMonto)}` : `-Bs. ${formatBs(Math.abs(diferenciaMonto))}`}</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {diferenciaMonto > 0.01 ? (
                <>Ha ingresado un monto <strong>superior</strong> al total de sus recibos seleccionados. La diferencia sobrante de <strong>Bs. {formatBs(diferenciaMonto)}</strong> se acreditará automáticamente como saldo a favor en su estado de cuenta una vez conciliado por la administración.</>
              ) : (
                <>Ha ingresado un monto <strong>menor</strong> al total de sus recibos seleccionados. El pago cubrirá parcialmente la deuda y restará un saldo pendiente de <strong>Bs. {formatBs(Math.abs(diferenciaMonto))}</strong>.</>
              )}
            </p>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-900 font-medium flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
              <span>¿Está de acuerdo en realizar este pago con la diferencia indicada? Presione <strong>Aceptar</strong> y luego presione nuevamente <strong>Reportar Transferencia</strong> para finalizar.</span>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors border border-slate-200"
              >
                Cancelar y Revisar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmAceptado(true);
                  setShowConfirmModal(false);
                }}
                className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Aceptar
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
