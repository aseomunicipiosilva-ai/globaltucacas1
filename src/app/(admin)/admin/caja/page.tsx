'use client';
import React, { useState, useEffect } from 'react';
import { exportToExcelWithLogos } from '@/lib/excelExport';
import { TreePine, Search, CreditCard, Landmark, CheckCircle, XCircle, FileText, Handshake, Calendar as CalendarIcon, Wrench, ShieldCheck, ClipboardCheck, FlaskConical, Printer, X, RefreshCw, Trash2, Building2, Gavel, AlertCircle, ChevronDown, ChevronRight } from 'lucide-react';
import { useAppContext } from '@/store/AppContext';
import { supabase } from '@/lib/supabase';
import { formatBs } from '@/lib/formatCurrency';
import { ReciboImprimible } from '@/components/ReciboImprimible';
import { logAudit } from '@/lib/audit';
import { CondoSelectorModal } from '@/components/CondoSelectorModal';

export default function CajaPage() {
  const { inmuebles, convenios, contribuyentes, documentos, tcmmv } = useAppContext();
  
  // Navigation Tabs
  const [activeTab, setActiveTab] = useState<'Pagos' | 'NotasCredito'>('Pagos');

  // Search State
  const [docType, setDocType] = useState('V');
  const [docNumber, setDocNumber] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [foundUser, setFoundUser] = useState<any>(null);
  
  // Debt State
  const [recibos, setRecibos] = useState<any[]>([]);
  const [userInmuebles, setUserInmuebles] = useState<any[]>([]);
  const [expandedLocales, setExpandedLocales] = useState<Record<string, boolean>>({});
  const [cuotas, setCuotas] = useState<any[]>([]);
  const [pagosPendientes, setPagosPendientes] = useState<any[]>([]); // Pagos multiples en verificacion
  const [pagosAprobados, setPagosAprobados] = useState<any[]>([]);
  const [facturasAjustes, setFacturasAjustes] = useState<Record<string, any>>({});
  const [serviciosEsp, setServiciosEsp] = useState<any[]>([]);
  const [multasEliminadas, setMultasEliminadas] = useState<any[]>([]);
  const [callCenterOperador, setCallCenterOperador] = useState<{ usuario: string; fecha: string; meses?: number } | null>(null);
  const [talaPoda, setTalaPoda] = useState<any[]>([]);
  const [selectedTalaPoda, setSelectedTalaPoda] = useState<string[]>([]);
  
  // Selection State
  const [isCondoIndividualModalOpen, setIsCondoIndividualModalOpen] = useState(false);
  const [activeCondoUnidad, setActiveCondoUnidad] = useState<any>(null); // Unidad individual en proceso de pago
  const [condoSearchNotice, setCondoSearchNotice] = useState<{ nombreCondo: string; unidad: string; titular: string; rifMatriz: string } | null>(null);
  const [selectedRecibos, setSelectedRecibos] = useState<string[]>([]);
  const [selectedCuotas, setSelectedCuotas] = useState<{convId: string, cuotaId: number}[]>([]);
  const [selectedServicios, setSelectedServicios] = useState<string[]>([]);
  const [totalBs, setTotalBs] = useState(0);

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<'Debito' | 'Transferencia' | 'Saldo a Favor'>('Debito');
  const [referenciaDebito, setReferenciaDebito] = useState('');
  const [montoDebito, setMontoDebito] = useState<string>(''); // Monto manual punto de venta
  const [debitoMontoAutorizado, setDebitoMontoAutorizado] = useState<boolean>(false);
  const [showDebitoMontoModal, setShowDebitoMontoModal] = useState<boolean>(false);
  const [tempMontoDebito, setTempMontoDebito] = useState<string>('');
  const [debitoMasterPass, setDebitoMasterPass] = useState<string>('');
  const [debitoMontoNota, setDebitoMontoNota] = useState<string>('');
  const [debitoAuthError, setDebitoAuthError] = useState<string>('');
  const [banco, setBanco] = useState('Banco de Venezuela');
  const [referencia, setReferencia] = useState('');
  const [montoTransferido, setMontoTransferido] = useState<string>('');
  const [fechaTransaccion, setFechaTransaccion] = useState<string>(new Date().toISOString().split('T')[0]);
  const [dupRefWarning, setDupRefWarning] = useState<string>('');
  const [transferenciasMultiples, setTransferenciasMultiples] = useState<
    { id: string; banco: string; referencia: string; monto: string; fecha: string; comprobante?: File | null; dupWarning?: string }[]
  >([
    { id: '1', banco: 'Banesco', referencia: '', monto: '', fecha: new Date().toISOString().split('T')[0], comprobante: null }
  ]);
  
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [comprobante, setComprobante] = useState<File | null>(null);
  const [customBcvRate, setCustomBcvRate] = useState<string>('');
  const [justificacionBcv, setJustificacionBcv] = useState<string>('');
  const [selectedUcdDate, setSelectedUcdDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [useSaldoFavor, setUseSaldoFavor] = useState<boolean>(true);
  
  const [isNotaModalOpen, setIsNotaModalOpen] = useState(false);
  const [isPagoMultiple, setIsPagoMultiple] = useState(false);

  // Modal de Confirmación de Pago
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [confirmPayload, setConfirmPayload] = useState<any>(null);

  // Historial de pagos de hoy en caja (persistente desde base de datos)
  const [todayPagos, setTodayPagos] = useState<any[]>([]);
  const [isLoadingTodayPagos, setIsLoadingTodayPagos] = useState(false);

  const fetchTodayPagos = async () => {
    setIsLoadingTodayPagos(true);
    try {
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const { data, error } = await supabase
        .from('pagos_reportados')
        .select('*')
        .gte('created_at', todayStr + 'T00:00:00-04:00')
        .not('estado', 'in', '(Anulado,Reversado,Condonado,Rechazado)')
        .order('created_at', { ascending: false });

      if (data) {
        const u = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || '';
        const norm = (s: string) => (s || '').replace(/^[A-Z]-/, '').trim().toLowerCase();
        const isAdminUser = typeof window !== 'undefined' && ['administrador', 'admin', 'dzara', 'rvillegas'].includes(u.toLowerCase());

        const filtered = data.filter((p: any) => {
          let det: any = {};
          try { det = typeof p.detalles === 'object' ? p.detalles : JSON.parse(p.detalles || '{}'); } catch(e){}
          const pCajero = det.cajero || det.analista || det.usuario || det.operador || det.origen || '';
          if (isAdminUser) return true;
          return norm(pCajero) === norm(u);
        });
        setTodayPagos(filtered);
      }
    } catch(e) {
      console.error('Error fetching today pagos:', e);
    } finally {
      setIsLoadingTodayPagos(false);
    }
  };

  useEffect(() => {
    fetchTodayPagos();
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const docParam = sp.get('doc');
      if (docParam) {
        setDocNumber(docParam);
        setTimeout(() => {
          const btn = document.getElementById('btn-buscar-caja');
          if (btn) btn.click();
        }, 300);
      }
    }
  }, []);

  // Historial de pagos de la sesión actual
  const [sessionPagos, setSessionPagos] = useState<any[]>([]);

  // Recibo imprimible post-pago
  const [reciboData, setReciboData] = React.useState<any>(null);
  const [tipoReciboEmision, setTipoReciboEmision] = useState<'consolidado' | 'individual'>('consolidado');
  const [modalMesAnterior, setModalMesAnterior] = useState(false);
  const [mesAnteriorMes, setMesAnteriorMes] = useState('01');
  const [mesAnteriorAnio, setMesAnteriorAnio] = useState('2026');
  const [mesAnteriorMonto, setMesAnteriorMonto] = useState('');
  const [isAddingRetro, setIsAddingRetro] = useState(false);
  // Filtro de meses para el recibo
  const [reciboFiltro, setReciboFiltro] = React.useState<'todos' | 'rango'>('todos');
  const [reciboDesde, setReciboDesde] = React.useState<string>('');   // 'YYYY-MM' e.g. '2026-07'
  const [reciboHasta, setReciboHasta] = React.useState<string>('');

  // Notas de Crédito — carga directa desde Supabase
  const [notasCredito, setNotasCredito] = useState<any[]>([]);
  const [isLoadingNotas, setIsLoadingNotas] = useState(false);

  const fetchNotasCredito = async () => {
    setIsLoadingNotas(true);
    try {
      const { data, error } = await supabase
        .from('documentos')
        .select('*')
        .eq('tipo', 'Nota de Credito')
        .order('created_at', { ascending: false });
      if (!error && data) setNotasCredito(data);
    } catch(e) { console.error(e); }
    setIsLoadingNotas(false);
  };

  useEffect(() => {
    if (activeTab === 'NotasCredito') fetchNotasCredito();
  }, [activeTab]);

  // BCV Rate Override States
  const [showRateModal, setShowRateModal] = useState(false);
  const [tempBcvRate, setTempBcvRate] = useState<string>('');
  const [adminPassword, setAdminPassword] = useState<string>('');
  const [rateNote, setRateNote] = useState<string>('');
  const [rateAuthError, setRateAuthError] = useState<string>('');
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [notaManualMonto, setNotaManualMonto] = useState('');
  const [notaManualRef, setNotaManualRef] = useState('');
  const [notaManualPassword, setNotaManualPassword] = useState('');
  const [notaAuthError, setNotaAuthError] = useState('');
  
  const currentBcvRate = customBcvRate && !isNaN(parseFloat(customBcvRate)) ? parseFloat(customBcvRate) : tcmmv;

  const getReciboBaseBruto = (r: any): number => {
    if (!foundUser) {
      return parseFloat(String(r?.monto || '0').replace(/[^\d.]/g, '')) || 0;
    }

    const tasaActual = (customBcvRate && !isNaN(parseFloat(customBcvRate)))
      ? parseFloat(customBcvRate)
      : (tcmmv || 0);

    const userInms = inmuebles.filter((i: any) =>
      (i.identidad || '').replace(/-/g, '').toUpperCase() === (foundUser.Identidad || '').replace(/-/g, '').toUpperCase() &&
      i.estado !== 'Eliminado'
    );

    let baseMonto = parseFloat(String(r?.monto || '0').replace(/[^\d.]/g, '')) || 0;

    // Verificar si tiene ajuste mensual específico (ej. Inmueble desocupado)
    const ajuste = facturasAjustes[r?.referencia];
    if (ajuste) {
      if (ajuste.mmv_mes && ajuste.mmv_mes > 0 && tasaActual > 0) {
        baseMonto = parseFloat((ajuste.mmv_mes * tasaActual).toFixed(2));
      } else if (ajuste.monto) {
        baseMonto = parseFloat(ajuste.monto);
      }
    } else if (r?.referencia?.startsWith('CM-') && r?.estado !== 'Abonado' && tasaActual > 0) {
      const refNorm = String(r.referencia || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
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

      let monthlyMMV = 0;
      targetInms.forEach((inm: any) => {
        const cant = parseFloat(inm.cant_inmuebles || 1);
        const mmv = parseFloat(inm.mmv_mes || 0);
        if (mmv > 0) monthlyMMV += cant * mmv;
      });
      if (monthlyMMV > 0) {
        baseMonto = monthlyMMV * tasaActual;
      }
    }
    return baseMonto;
  };

  // Distribución FIFO de pagos/abonos sobre los recibos asociados (más antiguo primero, nunca 50/50)
  const getMontoAsignadoFIFO = (pagosList: any[], targetRef: string): number => {
    const capacidades: Record<string, number> = {};
    recibos.forEach((rec: any) => {
      capacidades[rec.referencia] = getReciboBaseBruto(rec);
    });

    let acumuladoTarget = 0;
    const pagosOrdenados = [...pagosList].sort((a, b) =>
      String(a.created_at || '').localeCompare(String(b.created_at || ''))
    );

    pagosOrdenados.forEach((p: any) => {
      let det: any = {};
      try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) {}
      const refs: string[] = Array.isArray(det.recibos) ? det.recibos : [];
      if (!refs.includes(targetRef) || refs.length === 0) return;

      const montoPago = parseFloat(String(p.monto || '0').replace(/[^0-9.]/g, '')) || 0;
      if (montoPago <= 0) return;

      const orderedRefs = [...refs].sort((a, b) => {
        const fa = recibos.find((x: any) => x.referencia === a);
        const fb = recibos.find((x: any) => x.referencia === b);
        return (fa?.emision || a).localeCompare(fb?.emision || b);
      });

      let disponible = montoPago;
      orderedRefs.forEach((refItem, idx) => {
        if (disponible <= 0.005) return;
        const capActual = capacidades[refItem] !== undefined ? capacidades[refItem] : 0;
        let aplicar = 0;
        if (capActual > 0) {
          aplicar = idx === orderedRefs.length - 1 ? Math.min(disponible, capActual) : Math.min(disponible, capActual);
          capacidades[refItem] = Math.max(0, capActual - aplicar);
        } else if (idx === orderedRefs.length - 1 && !recibos.some((x: any) => x.referencia === refItem)) {
          aplicar = disponible;
        }
        if (refItem === targetRef) {
          acumuladoTarget += aplicar;
        }
        disponible = Math.max(0, disponible - aplicar);
      });
    });

    return acumuladoTarget;
  };

  const getPendingMontoForRecibo = (ref: string) => {
    return getMontoAsignadoFIFO(pagosPendientes, ref);
  };

  const isItemPending = (ref: string) => {
    const f = recibos.find((r: any) => r.referencia === ref);
    if (!f) return false;
    if (f.estado === 'Por Verificar' || f.estado === 'Pagado') return true;
    const montoPendiente = parseFloat(getReciboMonto(f) || '0');
    if (montoPendiente <= 0.01) return true;
    // Bloquear solo si tiene monto efectivamente aplicado de un pago Por Verificar
    if (getPendingMontoForRecibo(ref) > 0.01) return true;
    return false;
  };

  const getReciboMonto = (r: any) => {
    let baseMonto = getReciboBaseBruto(r);

    // Los pagos Aprobados ya fueron aplicados directamente sobre la tabla facturas
    // (marcando meses anteriores como Pagado y rebajando el mes parcial a Abonado).
    // No debemos volver a descontar pagosAprobados sobre facturas Pendiente porque las pondría en 0 falsamente.
    if (r.estado === 'Abonado') {
      baseMonto = parseFloat(String(r.monto || '0').replace(/[^\d.]/g, '')) || 0;
    }

    // Descontar únicamente pagos pendientes de verificación (Por Verificar, en orden FIFO)
    const montoPendiente = getMontoAsignadoFIFO(pagosPendientes, r.referencia);

    return String(Math.max(0, baseMonto - montoPendiente).toFixed(2));
  };

  const getAbonoInfo = (r: any) => {
    const tasaActual = (customBcvRate && !isNaN(parseFloat(customBcvRate))) ? parseFloat(customBcvRate) : (tcmmv || 0);
    let originalMonto = parseFloat(String(r.monto || '0').replace(/[^\d.]/g, '')) || 0;
    const ajuste = facturasAjustes[r.referencia];
    if (ajuste?.mmv_mes && ajuste.mmv_mes > 0 && tasaActual > 0) {
      originalMonto = ajuste.mmv_mes * tasaActual;
    } else if (ajuste?.monto) {
      originalMonto = parseFloat(ajuste.monto);
    } else if (r.referencia?.startsWith('CM-') && tasaActual > 0) {
      const userInms = inmuebles.filter((i: any) => (i.identidad || '').replace(/-/g,'').toUpperCase() === (foundUser?.Identidad || '').replace(/-/g,'').toUpperCase() && i.estado !== 'Eliminado');
      const refNorm = String(r.referencia || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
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
      let monthlyMMV = 0;
      targetInms.forEach((inm: any) => {
        const cant = parseFloat(inm.cant_inmuebles || 1);
        const mmv = parseFloat(inm.mmv_mes || 0);
        if (mmv > 0) monthlyMMV += cant * mmv;
      });
      if (monthlyMMV > 0) originalMonto = monthlyMMV * tasaActual;
    }

    const esAbono = r.estado === 'Abonado';
    const montoAbonado = esAbono ? Math.max(0, originalMonto - (parseFloat(String(r.monto || '0').replace(/[^\d.]/g, '')) || 0)) : 0;
    const restante = parseFloat(getReciboMonto(r));

    return { esAbono, originalMonto, montoAbonado, restante };
  };



  const bancosVenezuela = [
    '100% Banco', 'Bancamiga', 'Bancaribe', 'Banco Activo', 'Banco Agrícola de Venezuela',
    'Banco Bicentenario', 'Banco Caroní', 'Banco de Venezuela', 'Banco del Tesoro', 
    'Banco Exterior', 'Banco Mercantil', 'Banco Nacional de Crédito (BNC)', 'Banco Plaza',
    'Banco Provincial', 'Banco Sofitasa', 'Banco del Sur', 'Banesco', 'Banplus', 'Bancrecer',
    'Mi Banco', 'R4 Banco Microfinanciero', 'Banco Internacional (BIB)', 'Banco Venezolano de Crédito (BVC)',
    'BanFanb', 'Bancovi', 'Instituto Municipal de Crédito Popular (IMCP)',
    'Fondemi', 'Microfinanzas', 'Pagomovil BDV', 'Otro'].sort();

  
  const getServicioMonto = (s: any): number => {
    const tasaActual = (customBcvRate && !isNaN(parseFloat(customBcvRate))) 
      ? parseFloat(customBcvRate) 
      : (tcmmv || 0);
    const montoBase = parseFloat(String(s?.monto || '0').replace(/[^\d.]/g, '')) || 0;
    if (!tasaActual || tasaActual <= 0 || montoBase <= 0) return montoBase;
    
    // Si es una Multa / Sanción de la Ordenanza, recalcular dinámicamente a la tasa TCMV-BCV del día
    if (s?.tipo === 'multa' || String(s?.referencia || '').toUpperCase().startsWith('MULTA-')) {
      try {
        const meta = typeof s.notas === 'string' ? JSON.parse(s.notas) : (s.notas || {});
        const mmv = parseFloat(String(meta?.monto_mmv || '0')) || 0;
        const intereses = parseFloat(String(meta?.intereses_bs || '0')) || 0;
        if (mmv > 0 && tasaActual > 0) {
          return parseFloat((mmv * tasaActual + intereses).toFixed(2));
        }
      } catch {}
    }

    // Para servicios especiales / extraordinarios / inspecciones / visto bueno:
    // respetar el monto exacto emitido en la planilla/inspección (s.monto) cuando existe,
    // evitando variaciones respecto a la planilla aprobada por cambios posteriores de tasa BCV.
    const hasCustomRate = Boolean(customBcvRate && !isNaN(parseFloat(customBcvRate)) && parseFloat(customBcvRate) > 0);
    if (montoBase > 0 && !hasCustomRate) {
      return parseFloat(montoBase.toFixed(2));
    }

    // Fallback solo si no tiene monto base registrado o el cajero ingresó una tasa manual explícita
    if (s?.tipo === 'extraordinario' && foundUser && montoBase <= 0) {
      const userInms = inmuebles.filter((i: any) =>
        (i.identidad || '').replace(/-/g,'').toUpperCase() === (foundUser.Identidad || '').replace(/-/g,'').toUpperCase() &&
        i.estado !== 'Eliminado'
      );
      let monthlyMMV = 0;
      userInms.forEach((inm: any) => {
        const cant = parseFloat(inm.cant_inmuebles || 1);
        const mmv  = parseFloat(inm.mmv_mes || 0);
        if (mmv > 0) monthlyMMV += cant * mmv;
      });
      if (monthlyMMV > 0) {
        let trips = 1;
        const text = (s.descripcion || '') + ' ' + (s.notas || '');
        const m = text.match(/(\d+)\s*viaje/i);
        if (m) trips = parseInt(m[1]) || 1;
        return parseFloat((monthlyMMV * trips * tasaActual).toFixed(2));
      }
    }

    const tasaRegistro = parseFloat(String(s.tasa_bcv || s.tasa || '0')) || 0;
    if (hasCustomRate && tasaRegistro > 0) {
      return parseFloat(((montoBase / tasaRegistro) * tasaActual).toFixed(2));
    }
    if (hasCustomRate && tcmmv > 0) {
      return parseFloat(((montoBase / tcmmv) * tasaActual).toFixed(2));
    }
    return montoBase;
  };

  const getCuotaMonto = (c: any): number => {
    const tasaActual = (customBcvRate && !isNaN(parseFloat(customBcvRate)))
      ? parseFloat(customBcvRate)
      : (tcmmv || 0);
    const montoBase = parseFloat(String(c?.monto || '0').replace(/[^\d.]/g, '')) || 0;
    if (!tasaActual || tasaActual <= 0 || montoBase <= 0) return montoBase;

    let tasaPactada = 0;
    if (c?.rawConv?.documento_url && typeof c.rawConv.documento_url === 'string' && c.rawConv.documento_url.startsWith('meta:')) {
      try {
        const meta = JSON.parse(c.rawConv.documento_url.slice(5));
        tasaPactada = parseFloat(meta.tasa_aplicada || '0');
      } catch (e) {}
    }
    if (!tasaPactada && c?.rawConv?.tasa_bcv) {
      tasaPactada = parseFloat(c.rawConv.tasa_bcv);
    }
    if (!tasaPactada && c?.rawConv?.tasa) {
      tasaPactada = parseFloat(c.rawConv.tasa);
    }

    if (tasaPactada > 0) {
      return parseFloat(((montoBase / tasaPactada) * tasaActual).toFixed(2));
    }
    return montoBase;
  };

  const handleAuthorizeRateChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setRateAuthError('');
    setIsAuthorizing(true);
    
    if (adminPassword !== 'dzara') {
      const { data, error } = await supabase
        .from('trabajadores')
        .select('*')
        .eq('clave', adminPassword)
        .in('rol', ['Administrador', 'Super Admin', 'Admin']).eq('estado', 'Activo')
        .maybeSingle();
        
      if (error || !data) {
        setRateAuthError('Contraseña incorrecta o el usuario no es Administrador');
        setIsAuthorizing(false);
        return;
      }
    }
    
    if (!rateNote.trim()) {
      setRateAuthError('Debe agregar una nota o motivo');
      setIsAuthorizing(false);
      return;
    }

    let rateVal = tempBcvRate.trim();
    if (rateVal.includes('.') && rateVal.includes(',')) {
      rateVal = rateVal.replace(/\./g, '').replace(',', '.');
    } else if (rateVal.includes(',')) {
      rateVal = rateVal.replace(',', '.');
    }
    let numRate = parseFloat(rateVal);
    if (!isNaN(numRate) && numRate > 0 && numRate < 10) {
      numRate = numRate * 1000;
    }
    setCustomBcvRate(isNaN(numRate) ? tempBcvRate : numRate.toFixed(2));
    setJustificacionBcv(rateNote);
    setShowRateModal(false);
    setAdminPassword('');
    setIsAuthorizing(false);
  };

  const handleAuthorizeDebitoMonto = (e: React.FormEvent) => {
    e.preventDefault();
    setDebitoAuthError('');
    let raw = tempMontoDebito.trim();
    if (raw.includes('.') && raw.includes(',')) {
      raw = raw.replace(/\./g, '').replace(',', '.');
    } else if (raw.includes(',')) {
      raw = raw.replace(',', '.');
    }
    const num = parseFloat(raw);
    if (isNaN(num) || num <= 0) {
      setDebitoAuthError('Ingrese un monto válido mayor a Bs. 0,00.');
      return;
    }
    if (!debitoMasterPass.trim()) {
      setDebitoAuthError('Debe ingresar la Clave Master para autorizar el cambio de monto.');
      return;
    }
    if (debitoMasterPass.trim() !== 'Omar..') {
      setDebitoAuthError('Clave Master incorrecta. No autorizado para modificar el monto.');
      return;
    }
    setMontoDebito(num.toFixed(2));
    setDebitoMontoAutorizado(true);
    setShowDebitoMontoModal(false);
    setDebitoMasterPass('');
    setDebitoAuthError('');
  };

  const handleSearch = async () => {
    setIsSearching(true);
    setFoundUser(null);
    setUserInmuebles([]);
    setExpandedLocales({});
    setSelectedRecibos([]);
    setSelectedCuotas([]);
    setSelectedServicios([]);
    setServiciosEsp([]);
    setPagosPendientes([]);
    setTotalBs(0);
    setMontoDebito('');
    setDebitoMontoAutorizado(false);
    setDebitoMontoNota('');

    const idLimpioSearch = docNumber.replace(/-/g, '').toUpperCase();
    const cleanFullDoc = (idLimpioSearch.startsWith('J') || idLimpioSearch.startsWith('V') || idLimpioSearch.startsWith('G') || idLimpioSearch.startsWith('E') || idLimpioSearch.startsWith('C'))
      ? idLimpioSearch
      : `${docType}${idLimpioSearch}`;

    let user = contribuyentes.find((c: any) => {
      if (!c.Identidad) return false;
      const idClean = String(c.Identidad).replace(/-/g, '').toUpperCase();
      const codMatch = c.CodCont && c.CodCont.toUpperCase() === docNumber.toUpperCase();
      const codContMatch = c.cod_cont && c.cod_cont.toUpperCase() === docNumber.toUpperCase();
      const nombreMatch = c.Contribuyente && c.Contribuyente.toUpperCase().includes(docNumber.toUpperCase());
      return idClean === cleanFullDoc || idClean === idLimpioSearch || codMatch || codContMatch || nombreMatch;
    });

    // Fallback: usuario nuevo aprobado recientemente que aún no está en el contexto React
    if (!user) {
      const { data: inmFallback } = await supabase
        .from('inmuebles')
        .select('*')
        .or(`identidad.eq.${cleanFullDoc},identidad.eq.${idLimpioSearch},cod_cont.ilike.${docNumber}`)
        .limit(1)
        .maybeSingle();

      if (inmFallback) {
        user = {
          Identidad: inmFallback.identidad,
          Contribuyente: inmFallback.contribuyente,
          Telefono: inmFallback.telefono || 'No registrado',
          Correo: inmFallback.correo_electronico || 'No registrado',
          CodCont: inmFallback.cod_cont,
          cod_cont: inmFallback.cod_cont,
          Direccion: inmFallback.direccion,
          Clasificacion: inmFallback.clasificacion || 'Residencial',
          SaldoFavor: parseFloat(inmFallback.saldo_favor_bs || '0'),
          Estado: inmFallback.estado || 'Activo'
        };
      }
    }
    
    if (user) {
      const identidadClean = (user.Identidad || '').replace(/-/g, '').toUpperCase();
      const idVariants = Array.from(new Set([user.Identidad, identidadClean].filter(Boolean)));

      // Obtener inmuebles y saldo_favor_bs frescos desde Supabase (el contexto puede estar desactualizado
      // si hubo conciliaciones, notas de crédito o nuevos locales posteriores a la carga inicial)
      const { data: inmFresh } = await supabase
        .from('inmuebles')
        .select('*')
        .in('identidad', idVariants);
      
      setUserInmuebles(inmFresh || []);
      setExpandedLocales({});

      const saldoFavorFresh = (inmFresh || []).reduce(
        (sum: number, i: any) => sum + (parseFloat(i.saldo_favor_bs || '0') || 0), 0
      );
      
      setFoundUser({ ...user, SaldoFavor: saldoFavorFresh });
      
      // Consulta directa a Supabase: siempre fresca, incluye todas las CM- mensuales
      // Incluye variantes de identidad (con/sin guión) + búsqueda por nombre (recibos antiguas sin identidad)
      const { data: allUserFacturas } = await supabase
        .from('facturas')
        .select('*')
        .in('estado', ['Pendiente', 'Por Verificar', 'Abonado'])
        .or(`identidad.eq.${user.Identidad},identidad.eq.${cleanFullDoc},identidad.eq.${identidadClean}`)
        .order('emision', { ascending: true });

      // Fallback: buscar por nombre del contribuyente (cubre recibos con identidad en formato
      // distinto o NULL — ej: RECIB- generadas por ajuste de deuda sin guión V-)
      let fallbackFacturas: any[] = [];
      if ((allUserFacturas || []).length === 0 && user.Contribuyente) {
        const { data: fByName } = await supabase
          .from('facturas')
          .select('*')
          .in('estado', ['Pendiente', 'Por Verificar'])
          .eq('contribuyente', user.Contribuyente)
          .order('emision', { ascending: true });
        
        if (fByName && fByName.length > 0) {
          fallbackFacturas = fByName;
          // Backfill identidad en BD para que próximas búsquedas funcionen directamente
          const idsToUpdate = fByName.map((f: any) => f.id);
          await supabase
            .from('facturas')
            .update({ identidad: user.Identidad })
            .in('id', idsToUpdate);
        }
      }

      // NO combinar con contexto React (puede estar desactualizado tras un pago)
      // Solo usar datos frescos de Supabase
      const combined = [...(allUserFacturas || []), ...fallbackFacturas];

      // Ordenar: primero recibos normales (RECIB-), luego CM- por fecha
      combined.sort((a: any, b: any) => {
        const aIsCM = a.referencia?.startsWith('CM-');
        const bIsCM = b.referencia?.startsWith('CM-');
        if (!aIsCM && bIsCM) return -1;
        if (aIsCM && !bIsCM) return 1;
        return (a.emision || '').localeCompare(b.emision || '');
      });

      setRecibos(combined);
      setSelectedRecibos((inmFresh || []).length > 1 ? [] : combined.map((r: any) => r.referencia));

      
      // Cargar convenios frescos directamente desde Supabase
      const { data: dbConvenios } = await supabase
        .from('convenios')
        .select('*')
        .or(`identidad.eq.${user.Identidad},identidad.eq.${cleanFullDoc},identidad.eq.${identidadClean}`)
        .not('estado', 'in', '(Anulado,Liquidado,Solvente,Condonado)');

      let allConvenios = dbConvenios || [];
      if (allConvenios.length === 0 && user.Contribuyente) {
        const { data: convByName } = await supabase
          .from('convenios')
          .select('*')
          .ilike('contribuyente', `%${user.Contribuyente.trim()}%`)
          .not('estado', 'in', '(Anulado,Liquidado,Solvente,Condonado)');
        if (convByName) allConvenios = convByName;
      }

      // Buscar pagos existentes de convenios para este usuario (proyección liviana sin comprobante_b64)
      const { data: pagosConvRaw } = await supabase
        .from('pagos_reportados')
        .select('id, identidad, monto, referencia, estado, tipo, banco, created_at, recibos:detalles->recibos, cuotas:detalles->cuotas, convenio_numero:detalles->>convenio_numero, cuota_pagada:detalles->>cuota_pagada, tipo_pago:detalles->>tipo_pago, concepto:detalles->>concepto, monto_conciliado:detalles->>monto_conciliado')
        .or(`identidad.eq.${user.Identidad},identidad.eq.${cleanFullDoc},identidad.eq.${identidadClean}`)
        .in('estado', ['Aprobado', 'Por Verificar', 'Conciliado']);

      const pvMissingDetIds = (pagosConvRaw || [])
        .filter((p: any) => p.estado === 'Por Verificar' && p.recibos === null && p.cuotas === null)
        .map((p: any) => p.id);
      const pvParsedMap = new Map<string, any>();
      if (pvMissingDetIds.length > 0) {
        const { data: pvExtra } = await supabase
          .from('pagos_reportados')
          .select('id, detalles')
          .in('id', pvMissingDetIds);
        (pvExtra || []).forEach((row: any) => {
          try {
            const parsed = typeof row.detalles === 'string' ? JSON.parse(row.detalles) : (row.detalles || {});
            pvParsedMap.set(row.id, parsed);
          } catch {}
        });
      }

      const pagosConv = (pagosConvRaw || []).map((p: any) => {
        const fallback = pvParsedMap.get(p.id);
        return {
          ...p,
          detalles: fallback ? {
            recibos: Array.isArray(fallback.recibos) ? fallback.recibos : [],
            cuotas: Array.isArray(fallback.cuotas) ? fallback.cuotas : [],
            convenio_numero: fallback.convenio_numero || undefined,
            cuota_pagada: fallback.cuota_pagada || undefined,
            tipo_pago: fallback.tipo_pago || undefined,
            concepto: fallback.concepto || undefined,
            monto_conciliado: fallback.monto_conciliado || undefined,
          } : {
            recibos: Array.isArray(p.recibos) ? p.recibos : [],
            cuotas: Array.isArray(p.cuotas) ? p.cuotas : [],
            convenio_numero: p.convenio_numero || undefined,
            cuota_pagada: p.cuota_pagada || undefined,
            tipo_pago: p.tipo_pago || undefined,
            concepto: p.concepto || undefined,
            monto_conciliado: p.monto_conciliado || undefined,
          },
        };
      });

      const cuotasPagadasSet = new Set<string>();
      (pagosConv || []).forEach((p: any) => {
        let det: any = {};
        try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch(e){}
        const pCuotas = det.cuotas || [];
        pCuotas.forEach((cq: any) => {
          cuotasPagadasSet.add(`${cq.convId || cq.numeroConv}_${cq.cuotaId}`);
        });

        const convRef = det.convenio_numero || (p.referencia && p.referencia.startsWith('DEC-') ? p.referencia : null);
        if (convRef) {
          const isInicial = (det.cuota_pagada && (det.cuota_pagada.includes('Inicial') || det.cuota_pagada.includes('Cuota 1'))) ||
                            (det.concepto && (det.concepto.toLowerCase().includes('inicial') || det.concepto.toLowerCase().includes('cuota 1')));
          if (isInicial) {
            cuotasPagadasSet.add(`${convRef}_0`);
            const matchedConv = allConvenios.find((c: any) => c.numero === convRef);
            if (matchedConv) cuotasPagadasSet.add(`${matchedConv.id}_0`);
          }
          if (
            det.cuota_pagada === 'Total' ||
            det.tipo_pago === 'contado' ||
            (det.concepto && det.concepto.toLowerCase().includes('contado'))
          ) {
            for (let i = 0; i < 20; i++) {
              cuotasPagadasSet.add(`${convRef}_${i}`);
              const matchedConv = allConvenios.find((c: any) => c.numero === convRef);
              if (matchedConv) cuotasPagadasSet.add(`${matchedConv.id}_${i}`);
            }
          }
          // Soporte para cuotas pagadas identificadas por texto (ej. "Cuota 2", "Cuota 3")
          if (det.cuota_pagada && /cuota\s*(\d+)/i.test(det.cuota_pagada)) {
            const m = det.cuota_pagada.match(/cuota\s*(\d+)/i);
            if (m) {
              const num = parseInt(m[1]) - 1;
              if (num >= 0) {
                cuotasPagadasSet.add(`${convRef}_${num}`);
                const matchedConv = allConvenios.find((c: any) => c.numero === convRef);
                if (matchedConv) cuotasPagadasSet.add(`${matchedConv.id}_${num}`);
              }
            }
          }
        }
      });

      const pendingCuotas: any[] = [];
      allConvenios.forEach((conv: any) => {
        // Leer metadata del decreto/convenio ANTES de decidir si es de contado o fraccionado
        let convMeta: any = null;
        let cuotaInicialPactada = 0;
        if (conv.documento_url && conv.documento_url.startsWith('meta:')) {
          try {
            convMeta = JSON.parse(conv.documento_url.slice(5));
            if (convMeta?.pago_inicial) cuotaInicialPactada = parseFloat(convMeta.pago_inicial) || 0;
          } catch(e){}
        }
        const isFraccionadoMeta =
          convMeta?.tipo_pago === 'fraccionado' ||
          (cuotaInicialPactada > 0 && conv.frecuencia !== 'Única');
        const isContado =
          !isFraccionadoMeta &&
          (conv.frecuencia === 'Única' ||
            convMeta?.tipo_pago === 'contado' ||
            conv.cuotas === '1' ||
            conv.cuotas === 1);
        const totalBs = parseFloat(String(conv.monto_total || '0').replace(/[^\d.]/g, '')) || 0;
        const nCuotas = isContado ? 1 : (conv.cuotas === 'N/A' || !conv.cuotas ? 1 : (parseInt(String(conv.cuotas)) || 1));
        const startDate = new Date(conv.inicio || conv.created_at || new Date());

        // Verificar si existe algún pago aprobado o en verificación para este convenio
        const pagoAsociado = (pagosConv || []).find((p: any) => {
          let det: any = {};
          try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch(e){}
          const numMatch = det.convenio_numero && det.convenio_numero === conv.numero;
          const refMatch = p.referencia && (p.referencia === conv.numero || p.referencia.includes(conv.numero));
          const idMatch = det.cuotas && det.cuotas.some((cq: any) => String(cq.convId) === String(conv.id));
          const conceptoContadoMatch = det.concepto && det.concepto.toLowerCase().includes('contado');
          return numMatch || refMatch || idMatch || (isContado && conceptoContadoMatch);
        });

        // Si el decreto/convenio fue de contado y ya tiene pago (aprobado o en verificación), NO debe salir en caja
        if (isContado && pagoAsociado) {
          if (pagoAsociado.estado === 'Aprobado') {
            supabase.from('convenios').update({ estado: 'Solvente' }).eq('id', conv.id).then(() => {});
          }
          return;
        }

        // Buscar si hubo pago inicial ya efectivamente cobrado/reportado
        let pagoInicialPagado = 0;
        let pagoInicialCobradoReal = false;
        (pagosConv || []).forEach((p: any) => {
          let det: any = {};
          try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch(e){}
          const isThisConv = det.convenio_numero === conv.numero || (p.referencia && p.referencia.includes(conv.numero));
          const isIni = (det.cuota_pagada && det.cuota_pagada.includes('Inicial')) || (det.concepto && det.concepto.toLowerCase().includes('inicial'));
          if (isThisConv && isIni) {
            pagoInicialPagado = parseFloat(p.monto || '0') || 0;
            pagoInicialCobradoReal = true;
          }
        });

        // Monto de la cuota inicial (lo pactado si no se ha pagado, o lo cobrado)
        const montoInicial = pagoInicialCobradoReal ? pagoInicialPagado : (cuotaInicialPactada > 0 ? cuotaInicialPactada : (nCuotas > 1 ? (totalBs * 0.25) : totalBs));
        
        // Monto de las cuotas mensuales (restando la inicial del total y dividiendo exactamente entre el número de cuotas escogidas)
        const cuotasMensualesCount = nCuotas;
        const montoCuotaRestante = (montoInicial > 0)
          ? Math.max(0, (totalBs - montoInicial) / cuotasMensualesCount).toFixed(2)
          : (totalBs / cuotasMensualesCount).toFixed(2);

        let convCuotasPendientes = 0;
        
        // 1. Cuota Inicial (si es convenio fraccionado)
        if (conv.frecuencia !== 'Única') {
          const keyIni1 = `${conv.id}_0`;
          const keyIni2 = `${conv.numero}_0`;
          if (!cuotasPagadasSet.has(keyIni1) && !cuotasPagadasSet.has(keyIni2)) {
            convCuotasPendientes++;
            pendingCuotas.push({
              convId: String(conv.id),
              numeroConv: conv.numero,
              cuotaId: 0,
              cuotaNum: 0,
              esInicial: true,
              label: 'Cuota Inicial',
              totalCuotas: cuotasMensualesCount,
              fecha: startDate.toISOString().slice(0, 10),
              monto: montoInicial.toFixed(2),
              rawConv: conv
            });
          }
        }

        // 2. Cuotas Mensuales (Cuota 1 de N, Cuota 2 de N, ... Cuota N de N)
        for (let m = 1; m <= cuotasMensualesCount; m++) {
          const cuotaIndex = m;
          const key1 = `${conv.id}_${cuotaIndex}`;
          const key2 = `${conv.numero}_${cuotaIndex}`;
          if (!cuotasPagadasSet.has(key1) && !cuotasPagadasSet.has(key2)) {
            convCuotasPendientes++;
            const dueDate = new Date(startDate);
            dueDate.setMonth(dueDate.getMonth() + m);

            const esSoloContado = (conv.frecuencia === 'Única');
            const montoEsta = esSoloContado ? totalBs.toFixed(2) : montoCuotaRestante;
            const labelCuota = esSoloContado ? 'Pago Único de Contado' : `Cuota ${m} de ${cuotasMensualesCount}`;

            pendingCuotas.push({
              convId: String(conv.id),
              numeroConv: conv.numero,
              cuotaId: cuotaIndex,
              cuotaNum: m,
              esInicial: false,
              label: labelCuota,
              totalCuotas: cuotasMensualesCount,
              fecha: dueDate.toISOString().slice(0, 10),
              monto: montoEsta,
              rawConv: conv
            });
          }
        }

        // Si ya no le quedan cuotas pendientes, actualizar a Solvente
        if (convCuotasPendientes === 0) {
          supabase.from('convenios').update({ estado: 'Solvente' }).eq('id', conv.id).then(() => {});
        }
      });
      setCuotas(pendingCuotas);

      // Si existe una Cuota Inicial de un decreto/convenio pendiente, seleccionarla por defecto
      const iniciales = pendingCuotas.filter(c => c.esInicial);
      if (iniciales.length > 0) {
        setSelectedCuotas(iniciales.map(c => ({ convId: c.convId, cuotaId: c.cuotaId })));
        // Desmarcar recibos ordinarios para priorizar el pago de la Cuota Inicial del Decreto
        setSelectedRecibos([]);
      }

      // Cargar servicios especiales y multas pendientes (EXCLUYENDO registros internos de Call Center CALL- y viajes VJ-)
      const [{ data: servEsp }, { data: multaCfgRow }] = await Promise.all([
        supabase
          .from('servicios_especiales')
          .select('*')
          .in('identidad', idVariants)
          .eq('estado', 'Pendiente'),
        supabase
          .from('sistema_config')
          .select('valor')
          .eq('id', 'aseo_multas_parametros')
          .maybeSingle(),
      ]);
      let multasCobroActivo = true;
      if (multaCfgRow?.valor) {
        try {
          const parsedM = typeof multaCfgRow.valor === 'string' ? JSON.parse(multaCfgRow.valor) : multaCfgRow.valor;
          if (parsedM && parsedM.modoActivo === false) multasCobroActivo = false;
        } catch {}
      }
      setServiciosEsp(
        (servEsp || []).filter(
          (s: any) => {
            const refU = String(s.referencia || '').toUpperCase();
            const isMulta = s.tipo === 'multa' || refU.startsWith('MULTA-');
            if (isMulta && !multasCobroActivo) return false;
            return (
              s.tipo !== 'tala_poda' &&
              !refU.startsWith('CALL-') &&
              !refU.startsWith('VJ-') &&
              !String(s.descripcion || '').toLowerCase().includes('call center')
            );
          }
        )
      );

      // Cargar multas eliminadas/anuladas con su nota de justificación para trazabilidad en Caja
      try {
        const { data: anuladasRows } = await supabase
          .from('servicios_especiales')
          .select('id, referencia, descripcion, monto, fecha, notas, estado, created_at')
          .in('identidad', idVariants)
          .ilike('referencia', 'MULTA-%')
          .eq('estado', 'Anulado')
          .order('created_at', { ascending: false })
          .limit(10);
        setMultasEliminadas(anuladasRows || []);
      } catch {
        setMultasEliminadas([]);
      }

      // Verificar si este contribuyente tiene operador asignado en Call Center (asignaciones o llamada CALL-)
      try {
        const [{ data: callRows }, { data: ccCfgRow }] = await Promise.all([
          supabase
            .from('servicios_especiales')
            .select('creado_por, fecha, notas, created_at')
            .in('identidad', idVariants)
            .ilike('referencia', 'CALL-%')
            .order('created_at', { ascending: false })
            .limit(1),
          supabase
            .from('sistema_config')
            .select('valor')
            .eq('id', 'call_center_config')
            .maybeSingle(),
        ]);

        let operadorAsignado = '';
        if (ccCfgRow?.valor) {
          try {
            const parsedCC = typeof ccCfgRow.valor === 'string' ? JSON.parse(ccCfgRow.valor) : ccCfgRow.valor;
            const asignaciones: Record<string, string> = parsedCC?.asignaciones || {};
            const normIdCC = (s: string) => String(s || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
            const targetNorm = normIdCC(user.Identidad || identidadClean);
            const hitEntry = Object.entries(asignaciones).find(([idKey]) => normIdCC(idKey) === targetNorm);
            if (hitEntry && hitEntry[1]) operadorAsignado = String(hitEntry[1]).trim();
          } catch {}
        }

        const callRow = callRows && callRows.length > 0 ? callRows[0] : null;
        let notasCall: any = {};
        if (callRow?.notas) {
          try { notasCall = typeof callRow.notas === 'string' ? JSON.parse(callRow.notas) : (callRow.notas || {}); } catch {}
        }

        const operadorFinal = operadorAsignado || callRow?.creado_por || '';
        if (operadorFinal) {
          setCallCenterOperador({
            usuario: operadorFinal,
            fecha: callRow?.fecha || '',
            meses: notasCall.meses_a_pagar || undefined,
          });
        } else {
          setCallCenterOperador(null);
        }
      } catch {
        setCallCenterOperador(null);
      }

      // Cargar servicios de tala y poda pendientes
      const { data: talaData } = await supabase
        .from('servicios_especiales')
        .select('*')
        .or(`identidad.eq.${user.Identidad},identidad.eq.${cleanFullDoc}`)
        .eq('tipo', 'tala_poda')
        .eq('estado', 'Pendiente');
      setTalaPoda(talaData || []);

      // Cargar ajustes de actividad/tarifa mensual de sistema_config
      try {
        const { data: cfgRow } = await supabase.from('sistema_config').select('valor').eq('id', 'facturas_ajustes_meses').maybeSingle();
        if (cfgRow?.valor) setFacturasAjustes(cfgRow.valor);
      } catch (_e) {}

      // Reusar pagos livianos ya cargados arriba (sin descargar ni parsear comprobantes base64)
      const pend = pagosConv.filter((p: any) => p.estado === 'Por Verificar');
      const aprob = pagosConv.filter((p: any) => p.estado === 'Aprobado' || p.estado === 'Conciliado');
      setPagosPendientes(pend);
      setPagosAprobados(aprob);

    } else {
      alert("Contribuyente no encontrado. Puede intentar buscar por Código de Usuario.");
    }
    
    setIsSearching(false);
  };

  // Recalculate Total
  useEffect(() => {
    let total = 0;
    
    selectedRecibos.forEach(ref => {
      const f = recibos.find(r => r.referencia === ref);
      if (f) total += parseFloat(getReciboMonto(f) || '0');
    });
    
    selectedCuotas.forEach(sc => {
      const c = cuotas.find(cq => cq.convId === sc.convId && cq.cuotaId === sc.cuotaId);
      if (c) total += getCuotaMonto(c);
    });

    selectedServicios.forEach(ref => {
      const s = serviciosEsp.find(ss => ss.referencia === ref);
      if (s) total += getServicioMonto(s);
    });

    selectedTalaPoda.forEach(ref => {
      const s = talaPoda.find(ss => ss.referencia === ref);
      if (s) total += getServicioMonto(s);
    });
    
    setTotalBs(total);
  }, [selectedRecibos, selectedCuotas, selectedServicios, selectedTalaPoda, recibos, cuotas, serviciosEsp, talaPoda, customBcvRate, tcmmv]);

  const cleanLocalKey = (s: any) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

  const localesData = React.useMemo(() => {
    const rawInms = userInmuebles.length > 0
      ? userInmuebles
      : (inmuebles || []).filter((i: any) => {
          if (!foundUser) return false;
          const id = (i.identidad || '').replace(/-/g, '').toUpperCase();
          const fid = (foundUser.Identidad || '').replace(/-/g, '').toUpperCase();
          return id === fid;
        });

    // Deduplicar inmuebles por id o por combinación inmueble+cod_cont
    const seen = new Set<string>();
    const uniqueInms: any[] = [];
    rawInms.forEach((i: any) => {
      const k = i.id ? `id:${i.id}` : `k:${cleanLocalKey(i.inmueble)}|${cleanLocalKey(i.cod_cont)}`;
      if (!seen.has(k)) {
        seen.add(k);
        uniqueInms.push(i);
      }
    });

    // Contar cod_cont para no cruzar inmuebles que comparten cod_cont
    const codCountMap = new Map<string, number>();
    uniqueInms.forEach((i: any) => {
      const c = cleanLocalKey(i.cod_cont);
      if (c.length > 2) codCountMap.set(c, (codCountMap.get(c) || 0) + 1);
    });

    const getInmKey = (i: any, idx: number) => `inm:${i.id || cleanLocalKey(i.inmueble || i.cod_cont) || idx}`;

    const resolveKey = (r: any): string => {
      const refStr = String(r?.referencia || '');
      const refClean = cleanLocalKey(refStr);

      // 1. Coincidencia exacta por código de inmueble (ej. I-000649, Local 01, etc.)
      for (let idx = 0; idx < uniqueInms.length; idx++) {
        const i = uniqueInms[idx];
        const inmC = cleanLocalKey(i.inmueble || i.Inmueble);
        if (inmC.length > 2 && inmC !== 'principal' && refClean.includes(inmC)) {
          return getInmKey(i, idx);
        }
      }

      // 2. Coincidencia por cod_cont único (no compartido entre varios locales)
      for (let idx = 0; idx < uniqueInms.length; idx++) {
        const i = uniqueInms[idx];
        const codC = cleanLocalKey(i.cod_cont);
        if (codC.length > 2 && (codCountMap.get(codC) || 0) === 1 && refClean.includes(codC)) {
          return getInmKey(i, idx);
        }
      }

      // 3. Extraer código de referencia CM-I-000649-05-2026 si existe
      const cmMatch = refStr.match(/^CM-([A-Z]+-\d+)-\d{2}-\d{4}/i);
      if (cmMatch && cmMatch[1]) {
        const extractedClean = cleanLocalKey(cmMatch[1]);
        for (let idx = 0; idx < uniqueInms.length; idx++) {
          const i = uniqueInms[idx];
          if (cleanLocalKey(i.inmueble || i.Inmueble) === extractedClean || cleanLocalKey(i.cod_cont) === extractedClean) {
            return getInmKey(i, idx);
          }
        }
        return `ref:${cmMatch[1].toUpperCase()}`;
      }

      return 'general';
    };

    const groupsMap = new Map<string, { key: string; title: string; subtitle: string; direccion: string; inmueble: any | null; recibos: any[]; multas: any[] }>();

    uniqueInms.forEach((i: any, idx: number) => {
      const key = getInmKey(i, idx);
      const title = i.inmueble && String(i.inmueble).trim().toLowerCase() !== 'principal'
        ? String(i.inmueble).trim()
        : (i.cod_cont ? `Local ${idx + 1} (${i.cod_cont})` : `Local ${idx + 1}`);
      const subtitle = [i.tipo, i.actividad_principal].filter(Boolean).join(' · ') || i.clasificacion || '';
      const direccion = i.direccion || '';
      groupsMap.set(key, { key, title, subtitle, direccion, inmueble: i, recibos: [], multas: [] });
    });

    recibos.forEach((r: any) => {
      const k = resolveKey(r);
      if (groupsMap.has(k)) {
        groupsMap.get(k)!.recibos.push(r);
      } else if (k === 'general' && uniqueInms.length === 1) {
        const onlyKey = getInmKey(uniqueInms[0], 0);
        groupsMap.get(onlyKey)!.recibos.push(r);
      } else {
        if (!groupsMap.has(k)) {
          const label = k.startsWith('ref:') ? k.slice(4) : 'Recibos Generales / Consolidados';
          groupsMap.set(k, { key: k, title: label, subtitle: '', direccion: '', inmueble: null, recibos: [], multas: [] });
        }
        groupsMap.get(k)!.recibos.push(r);
      }
    });

    // Asignar cada multa pendiente a su inmueble/local específico (nunca por cod_cont compartido)
    const multasPendAll = (serviciosEsp || []).filter((s: any) => s.tipo === 'multa' || String(s.referencia || '').toUpperCase().startsWith('MULTA-'));
    const generalMultas: any[] = [];
    const resolveMultaKey = (s: any): string | null => {
      let metaM: any = {};
      try { metaM = typeof s.notas === 'string' ? JSON.parse(s.notas) : (s.notas || {}); } catch {}
      const sInmClean = cleanLocalKey(metaM?.inmueble);
      const sCodClean = cleanLocalKey(metaM?.cod_cont);
      const sDescClean = cleanLocalKey(s.descripcion);

      // 1. Coincidencia exacta por código de inmueble en meta.inmueble o descripción
      for (let idx = 0; idx < uniqueInms.length; idx++) {
        const i = uniqueInms[idx];
        const inmC = cleanLocalKey(i.inmueble || i.Inmueble);
        if (inmC.length > 2 && inmC !== 'principal' && (sInmClean === inmC || sDescClean.includes(inmC))) {
          return getInmKey(i, idx);
        }
      }

      // 2. Coincidencia por cod_cont único (no compartido entre varios locales)
      for (let idx = 0; idx < uniqueInms.length; idx++) {
        const i = uniqueInms[idx];
        const codC = cleanLocalKey(i.cod_cont);
        if (codC.length > 2 && (codCountMap.get(codC) || 0) === 1 && (sCodClean === codC || sInmClean === codC)) {
          return getInmKey(i, idx);
        }
      }

      // 3. Si coincide con algún grupo creado por referencia (ej. ref:I-000649)
      for (const [gKey] of groupsMap.entries()) {
        if (gKey.startsWith('ref:')) {
          const refCode = cleanLocalKey(gKey.slice(4));
          if (refCode.length > 2 && (sInmClean === refCode || sDescClean.includes(refCode))) {
            return gKey;
          }
        }
      }

      return null;
    };

    multasPendAll.forEach((m: any) => {
      const mk = resolveMultaKey(m);
      if (mk && groupsMap.has(mk)) {
        groupsMap.get(mk)!.multas.push(m);
      } else {
        generalMultas.push(m);
      }
    });

    const groups = Array.from(groupsMap.values());
    return {
      groups,
      isMultiLocal: groups.length > 1,
      resolveKey,
      generalMultas,
    };
  }, [userInmuebles, inmuebles, foundUser, recibos, serviciosEsp]);

  const toggleRecibo = (ref: string) => {
    const sortedRecibos = [...recibos].sort((a: any, b: any) => {
      // Primero CM- luego RECIB- etc.
      const aIsCM = a.referencia?.startsWith('CM-');
      const bIsCM = b.referencia?.startsWith('CM-');
      if (!aIsCM && bIsCM) return -1;
      if (aIsCM && !bIsCM) return 1;
      return (a.emision || '').localeCompare(b.emision || '');
    });
    
    const currentIndex = sortedRecibos.findIndex(r => r.referencia === ref);
    if (currentIndex === -1) return;
    if (isItemPending(ref) && !isPagoMultiple) {
      alert('Este recibo tiene un pago por transferencia asociado que está Por Verificar. Para registrar otra transferencia adicional o complementaria (Pago Múltiple), active la casilla "Pago Múltiple".');
      return;
    }

    const currentRef = sortedRecibos[currentIndex];
    const currentGroupKey = localesData.isMultiLocal ? localesData.resolveKey(currentRef) : null;

    if (selectedRecibos.includes(ref)) {
      // Deselecting: deselect this one and all subsequent ones del MISMO local/inmueble
      const toRemove = currentGroupKey
        ? sortedRecibos.slice(currentIndex).filter(r => localesData.resolveKey(r) === currentGroupKey).map(r => r.referencia)
        : sortedRecibos.slice(currentIndex).map(r => r.referencia);
      setSelectedRecibos(selectedRecibos.filter(r => !toRemove.includes(r)));
    } else {
      // Selecting: verificar orden SOLO dentro del mismo local/inmueble
      if (currentGroupKey) {
        const previousSameInmueble = sortedRecibos
          .slice(0, currentIndex)
          .filter(r => localesData.resolveKey(r) === currentGroupKey)
          .map(r => r.referencia);
        const missingPrevious = previousSameInmueble.some(pr => !selectedRecibos.includes(pr) && !isItemPending(pr));

        if (missingPrevious) {
          alert('¡No se puede adelantar meses! Debe seleccionar y pagar las deudas más antiguas de este inmueble primero.');
          return;
        }
      } else {
        // Sin inmueble identificable: validación global (comportamiento original)
        const previousRefs = sortedRecibos.slice(0, currentIndex).map(r => r.referencia);
        const missingPrevious = previousRefs.some(pr => !selectedRecibos.includes(pr) && !isItemPending(pr));
        if (missingPrevious) {
          alert('¡No se puede adelantar meses! Debe seleccionar y pagar las deudas más antiguas primero.');
          return;
        }
      }

      setSelectedRecibos([...selectedRecibos, ref]);
    }
  };

  const toggleCuota = (convId: string, cuotaId: number) => {
    const exists = selectedCuotas.find(c => c.convId === convId && c.cuotaId === cuotaId);
    if (exists) {
      setSelectedCuotas(selectedCuotas.filter(c => !(c.convId === convId && c.cuotaId === cuotaId)));
    } else {
      setSelectedCuotas([...selectedCuotas, {convId, cuotaId}]);
    }
  };

  const toggleServicio = (ref: string) => {
    if (selectedServicios.includes(ref)) {
      setSelectedServicios(selectedServicios.filter(r => r !== ref));
    } else {
      setSelectedServicios([...selectedServicios, ref]);
    }
  };

  const toggleTalaPoda = (ref: string) => {
    if (selectedTalaPoda.includes(ref)) {
      setSelectedTalaPoda(selectedTalaPoda.filter(r => r !== ref));
    } else {
      setSelectedTalaPoda([...selectedTalaPoda, ref]);
    }
  };

  const fetchTasaHistorica = async () => {
    if (!selectedUcdDate) return;
    // Lógica para obtener tasa de días anteriores (simulada por ahora)
    alert(`Se buscará la tasa BCV del día ${selectedUcdDate}`);
  };


  const handleAgregarMesAnterior = async () => {
    if (!foundUser) return;
    setIsAddingRetro(true);
    try {
      const userInms = (inmuebles || []).filter((i: any) => i.identidad === foundUser.Identidad || (i.identidad && foundUser.Identidad && i.identidad.replace(/-/g,'').toUpperCase() === foundUser.Identidad.replace(/-/g,'').toUpperCase()));
      const userInm = userInms.length > 0 ? userInms[0] : null;
      const mmv = parseFloat(userInm?.mmv_mes || '1.0');
      const rate = currentBcvRate || tcmmv || 50;
      const montoCalc = mesAnteriorMonto && parseFloat(mesAnteriorMonto) > 0 
        ? parseFloat(mesAnteriorMonto) 
        : parseFloat((mmv * rate).toFixed(2));

      const refRetro = `RETRO-${(foundUser.Identidad || '').replace(/[^a-zA-Z0-9]/g, '')}-${mesAnteriorMes}-${mesAnteriorAnio}`;
      const emisionDate = `${mesAnteriorAnio}-${mesAnteriorMes}-01`;

      // Verificar si ya existe esa referencia en facturas
      const { data: existFac } = await supabase
        .from('facturas')
        .select('id, referencia')
        .eq('referencia', refRetro)
        .limit(1);

      if (existFac && existFac.length > 0) {
        alert("Ese período ya se encuentra registrado en el sistema para este contribuyente.");
        setIsAddingRetro(false);
        return;
      }

      const { data: newFac, error: facErr } = await supabase.from('facturas').insert([{
        identidad: foundUser.Identidad,
        contribuyente: foundUser.Contribuyente,
        referencia: refRetro,
        monto: montoCalc,
        estado: 'Pendiente',
        emision: emisionDate,
        vencimiento: `${mesAnteriorAnio}-${mesAnteriorMes}-28`
      }]).select().single();

      if (facErr) throw facErr;

      const nuevaFactura = newFac || {
        identidad: foundUser.Identidad,
        contribuyente: foundUser.Contribuyente,
        referencia: refRetro,
        monto: montoCalc,
        estado: 'Pendiente',
        emision: emisionDate
      };

      setRecibos(prev => [nuevaFactura, ...prev]);
      setSelectedRecibos(prev => [...prev, refRetro]);
      setModalMesAnterior(false);
      setMesAnteriorMonto('');
      alert(`Período retroactivo (${mesAnteriorMes}/${mesAnteriorAnio}) agregado a la cuenta con éxito.`);
    } catch (e: any) {
      alert("Error al agregar período anterior: " + e.message);
    }
    setIsAddingRetro(false);
  };

  const handlePayment = async () => {
    if (totalBs <= 0) return alert("Debe seleccionar al menos una deuda a pagar.");

    if (activeCondoUnidad && paymentMethod === 'Saldo a Favor') {
      return alert("⛔ REGLA FISCAL: No está permitido utilizar Saldo a Favor del condominio para pagos individuales de apartamentos.");
    }
    
    const maxSaldoUsable = activeCondoUnidad ? 0 : (foundUser?.SaldoFavor || 0);
    // Cuando el método de pago ES Saldo a Favor, el checkbox no aplica
    // (evita doble deducción: una por descuento + otra por el método)
    const descuentoSaldoFavor = (!activeCondoUnidad && paymentMethod !== 'Saldo a Favor' && useSaldoFavor)
      ? Math.min(totalBs, maxSaldoUsable)
      : 0;
    const finalTotal = Math.max(0, totalBs - descuentoSaldoFavor);
    
    let saldoAFavorNuevo = 0;
    let esAbono = false;
    let montoReal = finalTotal;
    
    const reqRef = ['Transferencia'].includes(paymentMethod);

    if (reqRef) {
      if (isPagoMultiple && transferenciasMultiples.length > 1) {
        // Validación de múltiples transferencias
        for (let i = 0; i < transferenciasMultiples.length; i++) {
          const t = transferenciasMultiples[i];
          if (!t.banco) return alert(`Debe seleccionar el banco emisor en la transferencia #${i + 1}.`);
          const refClean = (t.referencia || '').trim();
          if (refClean.length !== 8 || !/^\d{8}$/.test(refClean)) {
            return alert(`La referencia en la transferencia #${i + 1} debe tener exactamente 8 dígitos numéricos (máximo y mínimo 8).`);
          }
          if (!t.fecha) return alert(`La fecha de transacción es obligatoria en la transferencia #${i + 1}.`);
          const mMonto = parseFloat(t.monto);
          if (isNaN(mMonto) || mMonto <= 0) return alert(`Debe ingresar un monto válido mayor a 0 en la transferencia #${i + 1}.`);
          if (!t.comprobante) {
            return alert(`Debe adjuntar el comprobante de pago de la transferencia #${i + 1} (${refClean}).`);
          }
        }
        // Verificar duplicados entre ellas
        const refList = transferenciasMultiples.map(t => t.referencia.trim());
        const uniqueRefs = new Set(refList);
        if (uniqueRefs.size !== refList.length) {
          return alert('No puede ingresar referencias duplicadas entre las transferencias.');
        }
        // Verificar en BD
        for (const t of transferenciasMultiples) {
          const { data: dupCheck } = await supabase
            .from('pagos_reportados')
            .select('id, estado')
            .eq('referencia', t.referencia.trim())
            .not('estado', 'in', '("Rechazado","Anulado")')
            .limit(1);
          if (dupCheck && dupCheck.length > 0) {
            return alert(`⚠️ ADVERTENCIA: La referencia "${t.referencia.trim()}" ya fue registrada previamente en el sistema.`);
          }
        }
        const transferido = parseFloat(transferenciasMultiples.reduce((acc, t) => acc + (parseFloat(t.monto) || 0), 0).toFixed(2));
        const finalTotalRounded = parseFloat(finalTotal.toFixed(2));
        if (transferido < finalTotalRounded - 0.01) {
          esAbono = true;
          montoReal = transferido;
        } else if (transferido > finalTotalRounded + 0.01) {
          saldoAFavorNuevo = parseFloat((transferido - finalTotalRounded).toFixed(2));
          montoReal = transferido;
        } else {
          montoReal = transferido;
        }
      } else {
        if (!banco) return alert("Debe seleccionar el banco emisor.");
        const refClean = referencia.trim();
        if (refClean.length !== 8 || !/^\d{8}$/.test(refClean)) {
          return alert("La referencia de transferencia debe tener exactamente 8 dígitos numéricos (máximo y mínimo 8).");
        }
        if (!fechaTransaccion) return alert("La fecha de transacción es obligatoria.");
        
        // Verificar referencia duplicada (excluye pagos Rechazados o Anulados)
        const { data: dupCheck } = await supabase
          .from('pagos_reportados')
          .select('id, estado')
          .eq('referencia', referencia)
          .not('estado', 'in', '("Rechazado","Anulado")')
          .limit(1);
        if (dupCheck && dupCheck.length > 0) {
          return alert(`⚠️ ADVERTENCIA: El número de referencia "${referencia}" ya fue registrado previamente en el sistema. Verifique antes de continuar.`);
        }

        if (!isPagoMultiple && !comprobante) {
          return alert("Debe adjuntar el comprobante de pago de la transferencia.");
        }
        const transferido = parseFloat(parseFloat(montoTransferido).toFixed(2));
        if (isNaN(transferido) || transferido <= 0) return alert("Debe ingresar un monto transferido válido.");
        const finalTotalRounded = parseFloat(finalTotal.toFixed(2));
        
        if (transferido < finalTotalRounded - 0.01 || isPagoMultiple) {
          esAbono = true;
          montoReal = transferido;
        } else if (transferido > finalTotalRounded + 0.01) {
          saldoAFavorNuevo = parseFloat((transferido - finalTotalRounded).toFixed(2));
          montoReal = transferido;
        } else {
          montoReal = transferido;
        }
      }
    } else if (paymentMethod === 'Debito') {
      if (!referenciaDebito.trim()) return alert("Debe ingresar el número de comprobante o referencia del pago por punto.");
      if (referenciaDebito.trim().length > 8) return alert("El número de referencia para Punto de Venta no puede superar los 8 dígitos.");
      
      // Verificar referencia duplicada (BLOQUEO ESTRICTO excepto si fue Rechazado o Anulado)
      const refDebTrim = referenciaDebito.trim();
      const { data: dupCheck } = await supabase
        .from('pagos_reportados')
        .select('id, estado')
        .eq('referencia', refDebTrim)
        .not('estado', 'in', '("Rechazado","Anulado")')
        .limit(1);
      if (dupCheck && dupCheck.length > 0) {
        return alert(`⛔ BLOQUEO DE SEGURIDAD: El comprobante de Punto de Venta "${refDebTrim}" ya fue registrado previamente en el sistema. Verifique antes de continuar.`);
      }

      const { data: dupFacturas } = await supabase
        .from('facturas')
        .select('id, estado')
        .eq('referencia_pago', refDebTrim)
        .eq('estado', 'Pagado')
        .limit(1);
      if (dupFacturas && dupFacturas.length > 0) {
        return alert(`⛔ BLOQUEO DE SEGURIDAD: El comprobante de Punto de Venta "${refDebTrim}" ya fue liquidado en otra factura.`);
      }
      if (montoDebito && (parseFloat(montoDebito) <= 0 || isNaN(parseFloat(montoDebito)))) {
        return alert("Si ingresa un monto manual, debe ser un valor válido mayor a 0.");
      }
      if (montoDebito && parseFloat(montoDebito) > 0) {
        const finalTotalRounded = parseFloat(finalTotal.toFixed(2));
        const debRounded = parseFloat(parseFloat(montoDebito).toFixed(2));
        if (Math.abs(debRounded - finalTotalRounded) > 0.01 && !debitoMontoAutorizado) {
          return alert("⛔ Debe autorizar el cambio de monto de Punto de Venta con la Clave Master.");
        }
        montoReal = debRounded;
        if (debRounded < finalTotalRounded - 0.01) {
          esAbono = true;
        } else if (debRounded > finalTotalRounded + 0.01) {
          saldoAFavorNuevo = parseFloat((debRounded - finalTotalRounded).toFixed(2));
        }
      }
    } else if (paymentMethod === 'Saldo a Favor') {
      // El método paga con el saldo directamente (totalBs completo, sin descuento previo)
      const saldoDisponible = foundUser?.SaldoFavor || 0;
      if (saldoDisponible <= 0) return alert("El contribuyente no tiene Saldo a Favor disponible.");
      if (saldoDisponible < totalBs) {
        return alert(`Saldo a Favor insuficiente. Disponible: Bs. ${formatBs(saldoDisponible)}. Deuda total: Bs. ${formatBs(totalBs)}.\nUse otro método de pago o combínelo con el descuento de saldo parcial.`);
      }
      montoReal = totalBs; // Paga la deuda completa con el saldo
    }
    
    if (customBcvRate && !justificacionBcv.trim()) {
      return alert("Al modificar la Tasa BCV manualmente, debe ingresar una justificación obligatoria.");
    }
    
    // ── Abrir modal de confirmación en lugar de confirm() nativo ──
    setConfirmPayload({
      montoReal, finalTotal, saldoAFavorNuevo, esAbono, descuentoSaldoFavor,
      reqRef,
      recibosSeleccionados: selectedRecibos,
      cuotasSeleccionadas: selectedCuotas,
      serviciosSeleccionados: selectedServicios,
      talaPodaSeleccionada: selectedTalaPoda,
    });
    setIsConfirmModalOpen(true);
  };

  const handleConfirmAndPay = async () => {
    if (isProcessing) return; // Prevent double clicks
    if (!confirmPayload) return;
    const { montoReal, finalTotal, saldoAFavorNuevo, esAbono, descuentoSaldoFavor, reqRef } = confirmPayload;
    setIsConfirmModalOpen(false);
    setIsProcessing(true);
    
    try {
      // Si hay saldo a favor nuevo, generar Nota de Crédito
      if (saldoAFavorNuevo > 0) {
        await supabase.from('documentos').insert([{
          identidad: foundUser.Identidad,
          contribuyente: foundUser.Contribuyente,
          tipo: 'Nota de Credito',
          estado: 'Vigente',
          detalles: JSON.stringify({
            monto: formatBs(saldoAFavorNuevo),
            origen_referencia: reqRef ? referencia : 'Debito',
            fecha_emision: new Date().toISOString()
          })
        }]);
        const { data: userInmuebles } = await supabase.from('inmuebles').select('id, saldo_favor_bs').eq('identidad', foundUser.Identidad);
        if (userInmuebles && userInmuebles.length > 0) {
          const firstInmueble = userInmuebles[0];
          const currentSaldo = parseFloat(firstInmueble.saldo_favor_bs || '0');
          if (paymentMethod === 'Debito') {
             await supabase.from('inmuebles').update({ saldo_favor_bs: currentSaldo + saldoAFavorNuevo }).eq('id', firstInmueble.id);
          }
        }
      }
      
      // Deduct used Saldo a Favor (via checkbox discount on other methods)
      if (descuentoSaldoFavor > 0) {
        const { data: userInmuebles } = await supabase.from('inmuebles').select('id, saldo_favor_bs').eq('identidad', foundUser.Identidad);
        if (userInmuebles && userInmuebles.length > 0) {
          const firstInmueble = userInmuebles[0];
          const currentSaldo = parseFloat(firstInmueble.saldo_favor_bs || '0');
          const newSaldo = Math.max(0, currentSaldo - descuentoSaldoFavor);
          await supabase.from('inmuebles').update({ saldo_favor_bs: newSaldo }).eq('id', firstInmueble.id);
        }
        
        const isAutoAprobado = ['Debito', 'Saldo a Favor'].includes(paymentMethod);
        if (!isAutoAprobado) {
          let dineroDisponible = descuentoSaldoFavor;
          for (const ref of selectedRecibos) {
            const f = recibos.find(r => r.referencia === ref);
            if (!f) continue;
            const montoFac = parseFloat(getReciboMonto(f) || '0');
            if (dineroDisponible >= montoFac - 0.01) {
              dineroDisponible = Math.max(0, dineroDisponible - montoFac);
              await supabase.from('facturas').update({ estado: 'Pagado' }).eq('referencia', ref);
            } else if (dineroDisponible > 0.01) {
              const montoRestante = (montoFac - dineroDisponible).toFixed(2);
              await supabase.from('facturas').update({ monto: montoRestante, estado: 'Abonado' }).eq('referencia', ref);
              dineroDisponible = 0;
            }
          }
          const cajero = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Administrador';
          const letra = (typeof window !== 'undefined' ? localStorage.getItem('adminLetra') : null);
          const cajero_id = letra && cajero !== 'Administrador' ? `${letra}-${cajero}` : cajero;
          
          await supabase.from('pagos_reportados').insert({
            identidad: foundUser.Identidad,
            monto: descuentoSaldoFavor,
            banco: 'Saldo a Favor',
            referencia: `SF-${Date.now().toString().slice(-6)}`,
            tipo: 'Saldo a Favor',
            estado: 'Aprobado',
            detalles: { 
              recibos: selectedRecibos, 
              cuotas: selectedCuotas,
              servicios: selectedServicios,
              tala_poda: selectedTalaPoda,
              cajero: cajero_id,
              es_abono: true,
              total_seleccionado: totalBs,
              tasa_bcv: currentBcvRate,
              deuda_total_sistema: foundUser.DeudaTotal,
              fecha_transaccion: fechaTransaccion
            }
          });
        }
      }

      // Deduct when the payment METHOD itself is Saldo a Favor
      if (paymentMethod === 'Saldo a Favor') {
        const { data: userInmuebles } = await supabase.from('inmuebles').select('id, saldo_favor_bs').eq('identidad', foundUser.Identidad);
        if (userInmuebles && userInmuebles.length > 0) {
          const firstInmueble = userInmuebles[0];
          const currentSaldo = parseFloat(firstInmueble.saldo_favor_bs || '0');
          const newSaldo = Math.max(0, currentSaldo - montoReal);
          await supabase.from('inmuebles').update({ saldo_favor_bs: newSaldo }).eq('id', firstInmueble.id);
        }
      }

      const isAutoAprobado = ['Debito', 'Saldo a Favor'].includes(paymentMethod);
      const finalTotalRoundedDeb = parseFloat(finalTotal.toFixed(2));
      const esAbonoDebito = paymentMethod === 'Debito' && !!(montoDebito && parseFloat(montoDebito) > 0 && montoReal < finalTotalRoundedDeb - 0.01);

      if (isAutoAprobado) {
        if (!esAbonoDebito) {
          // === PAGO COMPLETO: marcar todas las recibos como Pagado ===
          if (selectedRecibos.length > 0) {
            const { error: fErr } = await supabase
              .from('facturas')
              .update({ estado: 'Pagado' })
              .in('referencia', selectedRecibos);
            if (fErr) throw fErr;
          }
        } else {
          // === ABONO DÉBITO PARCIAL: descontar monto de las recibos ===
          let dineroDisponible = montoReal + descuentoSaldoFavor;
          for (const ref of selectedRecibos) {
            const f = recibos.find(r => r.referencia === ref);
            if (!f) continue;
            const montoFac = parseFloat(getReciboMonto(f) || '0');
            if (dineroDisponible >= montoFac - 0.01) {
              // Recibo cubierta completamente
              dineroDisponible = Math.max(0, dineroDisponible - montoFac);
              const { error: fErr } = await supabase.from('facturas').update({ estado: 'Pagado' }).eq('referencia', ref);
              if (fErr) throw fErr;
            } else if (dineroDisponible > 0.01) {
              // Abono parcial: actualizar monto restante (mantener Pendiente)
              const montoRestante = (montoFac - dineroDisponible).toFixed(2);
              const { error: fErr } = await supabase.from('facturas').update({ monto: montoRestante, estado: 'Abonado' }).eq('referencia', ref);
              if (fErr) throw fErr;
              dineroDisponible = 0;
            }
            // Si dineroDisponible <= 0, la recibo queda Pendiente sin cambios
          }
        }
        
        if (selectedCuotas.length > 0) {
          // Group by convenio
          const convMap = new Map();
          selectedCuotas.forEach(sc => {
            const cq = cuotas.find(q => q.convId === sc.convId && q.cuotaId === sc.cuotaId);
            if (cq) {
              if (!convMap.has(sc.convId)) convMap.set(sc.convId, { raw: cq.rawConv, toUpdate: [] });
              convMap.get(sc.convId).toUpdate.push(sc.cuotaId);
            }
          });
          
          for (const [cId, data] of convMap.entries()) {
            const remaining = cuotas.filter((q: any) => q.convId === cId && !data.toUpdate.includes(q.cuotaId));
            if (remaining.length === 0) {
              await supabase.from('convenios').update({ estado: 'Solvente' }).eq('id', cId);
            }
          }
        }
        
        // Tala y Poda debito: pagar completo
        if (selectedTalaPoda.length > 0 && !esAbonoDebito) {
          await supabase.from('servicios_especiales').update({ estado: 'Pagado' }).in('referencia', selectedTalaPoda);
        }
        // Servicios especiales: solo se pagan completos (no hay abono parcial)
        if (selectedServicios.length > 0) {
          if (!esAbonoDebito) {
            // Pago completo - marcar todos como Pagado
            await supabase.from('servicios_especiales').update({ estado: 'Pagado' }).in('referencia', selectedServicios);
          } else {
            // Abono: calcular dinero restante despues de cubrir recibos
            let dineroPagado = 0;
            for (const ref of selectedRecibos) {
              const f = recibos.find(r => r.referencia === ref);
              if (f) dineroPagado += parseFloat(getReciboMonto(f) || '0');
            }
            let dineroRestanteParaServicios = Math.max(0, (montoReal + descuentoSaldoFavor) - dineroPagado);
            
            for (const ref of selectedServicios) {
              const s = serviciosEsp.find(sv => sv.referencia === ref);
              if (!s) continue;
              const montoS = getServicioMonto(s);
              if (dineroRestanteParaServicios >= montoS - 0.01) {
                // Alcanza para cubrir el servicio completo
                dineroRestanteParaServicios = Math.max(0, dineroRestanteParaServicios - montoS);
                await supabase.from('servicios_especiales').update({ estado: 'Pagado' }).eq('referencia', ref);
              }
              // Si no alcanza: el servicio queda Pendiente INTACTO (sin modificar el monto)
            }
          }
        }

        const cajero = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Administrador';
        const letra = (typeof window !== 'undefined' ? localStorage.getItem('adminLetra') : null);
        const cajero_id = letra && cajero !== 'Administrador' ? `${letra}-${cajero}` : cajero;

        if (justificacionBcv) {
          await supabase.from('audit_logs').insert({
            usuario: cajero_id,
            accion: 'CAMBIO_TASA_CAJA',
            detalles: `Se aplicó tasa manual BCV: ${customBcvRate} para contribuyente ${foundUser.Identidad}. Motivo: ${justificacionBcv}`
          });
        }

        await supabase.from('pagos_reportados').insert({
          identidad: foundUser.Identidad,
          monto: montoReal,
          banco: paymentMethod,
          referencia: reqRef ? referencia : referenciaDebito,
          tipo: paymentMethod,
          estado: 'Aprobado',
          detalles: {
            recibos: selectedRecibos,
            cuotas: selectedCuotas,
            servicios: selectedServicios,
            tala_poda: selectedTalaPoda,
            cajero: cajero_id,
            es_abono: esAbonoDebito,
            monto_abonado: esAbonoDebito ? montoReal : undefined,
            tasa_bcv: currentBcvRate,
            deuda_total_sistema: foundUser.DeudaTotal,
            fecha_transaccion: fechaTransaccion,
            tasa_bcv_aplicada: customBcvRate ? customBcvRate : undefined,
            nota_cambio_tasa: justificacionBcv ? justificacionBcv : undefined,
            monto_editado_master: (paymentMethod === 'Debito' && debitoMontoAutorizado) ? true : undefined,
            monto_automatico_original: (paymentMethod === 'Debito' && debitoMontoAutorizado) ? finalTotalRoundedDeb : undefined,
            nota_cambio_monto: (paymentMethod === 'Debito' && debitoMontoAutorizado && debitoMontoNota.trim()) ? debitoMontoNota.trim() : undefined
          }
        });

        // Si era pago individual de condominio, restar automáticamente el monto cancelado de la deuda del Condominio
        if (activeCondoUnidad) {
          try {
            const { data: condoInm } = await supabase
              .from('inmuebles')
              .select('saldo, deuda_mmv')
              .eq('id', activeCondoUnidad.condominioId)
              .maybeSingle();

            if (condoInm) {
              const saldoViejo = parseFloat(condoInm.saldo || '0') || 0;
              const nuevoSaldo = Math.max(0, saldoViejo - montoReal);
              const nuevaDeudaMmv = currentBcvRate > 0 ? (nuevoSaldo / currentBcvRate).toFixed(4) : 0;
              await supabase
                .from('inmuebles')
                .update({ saldo: nuevoSaldo.toFixed(2), deuda_mmv: nuevaDeudaMmv })
                .eq('id', activeCondoUnidad.condominioId);
            }

            // Actualizar la unidad a Solvente
            if (activeCondoUnidad.id && !String(activeCondoUnidad.id).startsWith('manual-')) {
              await supabase
                .from('unidades_condominio')
                .update({
                  propietario: activeCondoUnidad.propietario,
                  cedula_rif: activeCondoUnidad.cedula_rif,
                  estado: 'Solvente'
                })
                .eq('id', activeCondoUnidad.id);
            }
          } catch (e) {
            console.error('Error amortizando deuda del condominio matriz:', e);
          }
        }

        if (esAbonoDebito) {
          (window as any).__lastPaymentAbono = { 
            esAbono: true, 
            montoCancelado: montoReal, 
            montoPendiente: Math.max(0, (foundUser.DeudaTotal || finalTotal) - montoReal),
            tasaBcv: currentBcvRate
          };
        } else {
          (window as any).__lastPaymentAbono = { esAbono: false, tasaBcv: currentBcvRate };
        }
        setSuccessMsg(esAbonoDebito
          ? `Abono de Bs. ${formatBs(montoReal)} procesado. La deuda restante quedó actualizada.`
          : `Pago procesado exitosamente por ${paymentMethod}. La deuda ha sido conciliada automáticamente.`
        );
        // ── AUDITORÍA: Cobro completado ──
        logAudit(
          esAbonoDebito ? 'Abono Parcial en Caja' : `Cobro por ${paymentMethod} en Caja`,
          {
            contribuyente: foundUser.Contribuyente,
            identidad: foundUser.Identidad,
            monto_bs: montoReal,
            metodo: paymentMethod,
            referencias: selectedRecibos,
            servicios: selectedServicios,
            cuotas: selectedCuotas.map((c: any) => c.convId),
            tasa_bcv: currentBcvRate,
            referencia_pago: reqRef ? referencia : referenciaDebito,
            es_abono: esAbonoDebito,
          },
          'COBRO'
        );
        if (justificacionBcv) {
          logAudit('Tasa BCV Modificada en Caja', {
            contribuyente: foundUser.Identidad,
            tasa_aplicada: customBcvRate,
            justificacion: justificacionBcv,
          }, 'TASA');
        }
        if (paymentMethod === 'Debito' && debitoMontoAutorizado) {
          logAudit('Monto Débito Modificado con Clave Master', {
            contribuyente: foundUser.Contribuyente,
            identidad: foundUser.Identidad,
            monto_original_bs: finalTotalRoundedDeb,
            monto_cobrado_bs: montoReal,
            motivo: debitoMontoNota.trim() || 'Ajuste autorizado en Caja',
            referencia_pago: referenciaDebito,
            autorizado_por: 'Clave Master',
          }, 'COBRO');
        }

        // ── RECIBO AUTOMÁTICO DESPUÉS DEL PAGO DÉBITO ──
        if (!esAbonoDebito) {
          try {
            const cajeroRecibo = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Administrador';
            const letraRecibo = (typeof window !== 'undefined' ? localStorage.getItem('adminLetra') : null);
            const cajero_id_recibo = letraRecibo && cajeroRecibo !== 'Administrador' ? `${letraRecibo}-${cajeroRecibo}` : cajeroRecibo;
            const userInmsRec = (inmuebles as any[]).filter((i: any) =>
              (i.identidad || '').replace(/-/g,'').toUpperCase() === (foundUser.Identidad || '').replace(/-/g,'').toUpperCase()
            );
            const primerInm = userInmsRec[0];
            const MESES_REC = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
            const getMesRec = (emision: string) => {
              if (!emision) return '---';
              const p = emision.split('-');
              return p.length >= 2 ? `${MESES_REC[parseInt(p[1])-1]} ${p[0]}` : emision;
            };

            // Agrupar facturas seleccionadas por inmueble
            const facturasPorInmueble: Record<string, { inm: any; refs: string[] }> = {};
            const cleanStrBox = (s: any) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            selectedRecibos.forEach((ref: string) => {
              const refClean = cleanStrBox(ref);
              const matchedInm = userInmsRec.find((i: any) => {
                const inmClean = cleanStrBox(i.inmueble || i.Inmueble);
                return inmClean && inmClean.length > 2 && refClean.includes(inmClean);
              });
              let finalInm = matchedInm;
              let inmKey = matchedInm?.inmueble || '__general__';
              if (!matchedInm && userInmsRec.length > 1) {
                // Factura global consolidada
                const isCondo = foundUser?.isCondominio || userInmsRec.some((i: any) => (parseInt(i.cant_inmuebles) || 1) > 1);
                finalInm = {
                  ...primerInm,
                  inmueble: primerInm.cod_cont || foundUser.Identidad,
                  tipo: isCondo ? `Condominio Residencial (${userInmsRec.length} Apartamentos)` : `Complejo Comercial (${userInmsRec.length} Locales)`,
                  clasificacion: isCondo ? 'Condominio' : 'Comercial'
                };
                inmKey = '__consolidado__';
              } else if (!finalInm) {
                finalInm = primerInm;
              }
              if (!facturasPorInmueble[inmKey]) {
                facturasPorInmueble[inmKey] = { inm: finalInm, refs: [] };
              }
              facturasPorInmueble[inmKey].refs.push(ref);
            });

            // Si solo se pagan cuotas o servicios especiales sin facturas ordinarias, asegurar al menos 1 grupo
            if (Object.keys(facturasPorInmueble).length === 0 && (selectedCuotas.length > 0 || selectedServicios.length > 0)) {
              facturasPorInmueble['__general__'] = { inm: primerInm, refs: [] };
            }

            const grupos = Object.values(facturasPorInmueble);
            const recibosArray = grupos.map((grupo, idx) => {
              const inmGrupo = grupo.inm || primerInm;
              let conceptosGrupo: any[] = [];

              // Calcular período de las facturas seleccionadas
              const facsGrupo = grupo.refs.map((ref: string) => recibos.find((r: any) => r.referencia === ref)).filter(Boolean);
              facsGrupo.sort((a: any, b: any) => new Date(a.emision || '1900-01-01').getTime() - new Date(b.emision || '1900-01-01').getTime());
              
              let periodoGrupo = '';
              if (facsGrupo.length > 0) {
                const mesIni = getMesRec(facsGrupo[0].emision);
                const mesFin = getMesRec(facsGrupo[facsGrupo.length - 1].emision);
                periodoGrupo = mesIni === mesFin ? mesIni : `${mesIni} A ${mesFin}`;
              }

              grupo.refs.forEach((ref: string) => {
                const f = recibos.find((r: any) => r.referencia === ref);
                const montoF = f ? parseFloat(getReciboMonto(f) || '0') : 0;
                const abonoPrevio = f && f.monto_abonado ? parseFloat(String(f.monto_abonado || '0').replace(/[^\d.]/g, '')) : 0;
                const mesTxt = getMesRec(f?.emision || '');
                const descPeriodo = facsGrupo.length > 1
                  ? `Servicio Aseo Urbano - Período: ${periodoGrupo} (Mes: ${mesTxt})`
                  : `Servicio Aseo Urbano - Período: ${mesTxt}`;
                
                if (abonoPrevio > 0) {
                  conceptosGrupo.push({
                    descripcion: descPeriodo,
                    precioUnit: montoF + abonoPrevio,
                    total: montoF + abonoPrevio
                  });
                  // Si no es abono (se esta completando), no mostramos el descuento de abonos anteriores para que la factura salga por el monto completo.
                  if (esAbono) {
                    conceptosGrupo.push({
                      descripcion: `Abonos Anteriores (Mes: ${mesTxt})`,
                      precioUnit: -abonoPrevio,
                      total: -abonoPrevio
                    });
                  }
                } else {
                  conceptosGrupo.push({
                    descripcion: descPeriodo,
                    precioUnit: montoF,
                    total: montoF
                  });
                }
              });
              // Agregar cuotas de convenios si fueron seleccionadas
              if (selectedCuotas.length > 0 && idx === 0) {
                selectedCuotas.forEach((sc: any) => {
                  const cq = cuotas.find((q: any) => q.convId === sc.convId && q.cuotaId === sc.cuotaId);
                  if (cq) {
                    const montoCq = getCuotaMonto(cq);
                    let pDecreto = '';
                    if (cq.rawConv?.documento_url && cq.rawConv.documento_url.startsWith('meta:')) {
                      try { pDecreto = JSON.parse(cq.rawConv.documento_url.slice(5)).periodo_decreto || ''; } catch(e){}
                    }
                    const strPeriodo = pDecreto ? ` - Período: ${pDecreto}` : '';
                    const labelCuota = cq.label || (cq.esInicial ? 'Cuota Inicial' : `Cuota ${cq.cuotaNum || cq.cuotaId + 1} de ${cq.totalCuotas || 1}`);
                    conceptosGrupo.push({
                      descripcion: `${labelCuota}${strPeriodo} - Convenio ${cq.numeroConv || ''}`,
                      precioUnit: montoCq,
                      total: montoCq
                    });
                  }
                });
              }

              // Agregar servicios especiales si fueron seleccionados
              if (selectedServicios.length > 0 && idx === 0) {
                selectedServicios.forEach((refServ: any) => {
                  const sObj = (serviciosEsp as any[] || []).find((s: any) => s.referencia === refServ || s.id === refServ);
                  if (sObj) {
                    const montoS = getServicioMonto(sObj);
                    conceptosGrupo.push({
                      descripcion: `Servicio Especial / Extraordinario: ${sObj.descripcion || sObj.tipo || 'Servicio'} (${sObj.referencia || ''})`,
                      precioUnit: montoS,
                      total: montoS
                    });
                  }
                });
              }

              // Agregar tala y poda si fue seleccionada
              if (selectedTalaPoda.length > 0 && idx === 0) {
                selectedTalaPoda.forEach((refTala: any) => {
                  const sObj = (talaPoda as any[] || []).find((s: any) => s.referencia === refTala || s.id === refTala);
                  if (sObj) {
                    const montoS = getServicioMonto(sObj);
                    conceptosGrupo.push({
                      descripcion: `Servicio de Tala y Poda: ${sObj.descripcion || 'Tala y Poda'} (${sObj.referencia || ''})`,
                      precioUnit: montoS,
                      total: montoS
                    });
                  }
                });
              }

              const totalGrupo = conceptosGrupo.reduce((s: number, c: any) => s + c.total, 0);
              const refNum = (grupo.refs[0] || '').split('-').pop()?.padStart(7, '0') || String(idx + 1).padStart(7, '0');
              
              // Si es pago individual de condominio, reflejar los datos específicos
              const isUnidadPago = !!activeCondoUnidad;
              const razonSocialFinal = isUnidadPago
                ? `${activeCondoUnidad.propietario} (${activeCondoUnidad.numero_unidad} - ${activeCondoUnidad.condominioNombre})`
                : (inmGrupo?.contribuyente || foundUser.Contribuyente || '');
              const rifCiFinal = isUnidadPago ? activeCondoUnidad.cedula_rif : foundUser.Identidad;
              const direccionCondominioFinal = (activeCondoUnidad?.condominioDireccion || inmGrupo?.direccion || 'TUCACAS MUNICIPIO SILVA, FALCÓN').toUpperCase();

              return {
                reciboNo: refNum,
                controlWeb: `WEB-${refNum}`,
                fechaEmision: new Date().toISOString().split('T')[0],
                codContribuyente: isUnidadPago ? `${activeCondoUnidad.condominioNombre} - ${activeCondoUnidad.numero_unidad}` : (inmGrupo?.cod_cont || foundUser.Identidad),
                razonSocial: razonSocialFinal,
                domicilioFiscal: direccionCondominioFinal,
                rifCi: rifCiFinal,
                caja: cajero_id_recibo,
                conceptos: isUnidadPago ? [{
                  descripcion: `Cuota Mensual Aseo: ${activeCondoUnidad.numero_unidad} (${activeCondoUnidad.condominioNombre}) - Tarifa Oficial 3.00 MMV`,
                  precioUnit: totalGrupo,
                  total: totalGrupo
                }] : conceptosGrupo,
                subTotal: totalGrupo,
                exento: totalGrupo,
                iva: 0,
                total: totalGrupo,
                formaPago: 'PUNTO DE VENTA',
                banco: 'Debito',
                referencia: reqRef ? referencia : referenciaDebito,
                tasaBcv: currentBcvRate || tcmmv || undefined,
              };
            });

            // Unificar en 1 solo recibo consolidado si se elige 'consolidado' o si hay varios grupos
            if (tipoReciboEmision === 'consolidado' && recibosArray.length > 1) {
              const todosConceptos: any[] = [];
              let granTotal = 0;
              recibosArray.forEach(r => {
                todosConceptos.push(...r.conceptos);
                granTotal += r.total;
              });
              const primerR = recibosArray[0];
              setReciboData({
                ...primerR,
                reciboNo: primerR.reciboNo,
                controlWeb: primerR.controlWeb,
                conceptos: todosConceptos,
                subTotal: granTotal,
                exento: granTotal,
                total: granTotal
              });
            } else {
              setReciboData(recibosArray.length === 1 ? recibosArray[0] : recibosArray);
            }
          } catch(rErr) { console.warn('Error al generar recibo automático:', rErr); }
        }

        
      } else {
        const cajero = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Administrador';
        const letra = (typeof window !== 'undefined' ? localStorage.getItem('adminLetra') : null);
        const cajero_id = letra && cajero !== 'Administrador' ? `${letra}-${cajero}` : cajero;

        if (justificacionBcv) {
          await supabase.from('audit_logs').insert({
            usuario: cajero_id,
            accion: 'CAMBIO_TASA_CAJA',
            detalles: `Se aplicó tasa manual BCV: ${customBcvRate} para contribuyente ${foundUser.Identidad} (En Verificación). Motivo: ${justificacionBcv}`
          });
        }

        // Transferencia / PagoMovil -> Enviar a Verificación
        // Upload comprobante to Supabase Storage if present
        let comprobanteUrl = '';
        let comprobanteB64 = '';
        if (comprobante) {
          // Try Storage first
          try {
            const ext = comprobante.name.split('.').pop() || 'jpg';
            const filePath = `comprobantes/${(foundUser.Identidad || 'x').replace(/[^a-zA-Z0-9]/g,'_')}_${Date.now()}.${ext}`;
            const { data: upData, error: upErr } = await supabase.storage
              .from('comprobantes')
              .upload(filePath, comprobante, { upsert: true, contentType: comprobante.type });
            if (!upErr && upData) {
              const { data: pubData } = supabase.storage.from('comprobantes').getPublicUrl(filePath);
              comprobanteUrl = pubData?.publicUrl || '';
            }
          } catch(e) { /* Storage no disponible, usar base64 */ }
          // Fallback: base64 (siempre, garantiza visualizacion aunque falle Storage)
          if (!comprobanteUrl && comprobante.size < 5 * 1024 * 1024) { // max 5MB
            try {
              comprobanteB64 = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(comprobante);
              });
            } catch(e) { console.warn('No se pudo convertir comprobante a base64:', e); }
          }
        }

        if (reqRef && isPagoMultiple && transferenciasMultiples.length > 1) {
          const sumTransferido = transferenciasMultiples.reduce((acc, t) => acc + (parseFloat(t.monto) || 0), 0);
          for (let i = 0; i < transferenciasMultiples.length; i++) {
            const t = transferenciasMultiples[i];
            // Subida individual de comprobante para cada transferencia
            let tCompUrl = '';
            let tCompB64 = '';
            const tFile = t.comprobante || comprobante;
            if (tFile) {
              try {
                const ext = tFile.name.split('.').pop() || 'jpg';
                const fPath = `comprobantes/${(foundUser.Identidad || 'x').replace(/[^a-zA-Z0-9]/g,'_')}_${t.referencia.trim()}_${Date.now()}.${ext}`;
                const { data: upD, error: upE } = await supabase.storage
                  .from('comprobantes')
                  .upload(fPath, tFile, { upsert: true, contentType: tFile.type });
                if (!upE && upD) {
                  const { data: pD } = supabase.storage.from('comprobantes').getPublicUrl(fPath);
                  tCompUrl = pD?.publicUrl || '';
                }
              } catch(e) {}
              if (!tCompUrl && tFile.size < 5 * 1024 * 1024) {
                try {
                  tCompB64 = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result as string);
                    reader.onerror = reject;
                    reader.readAsDataURL(tFile);
                  });
                } catch(e) {}
              }
            }
            const { error: pErr } = await supabase.from('pagos_reportados').insert({
              identidad: foundUser.Identidad,
              monto: parseFloat(t.monto),
              banco: t.banco,
              referencia: t.referencia.trim(),
              tipo: 'Transferencia',
              estado: 'Por Verificar',
              detalles: {
                recibos: selectedRecibos,
                cuotas: selectedCuotas,
                servicios: selectedServicios,
                tala_poda: selectedTalaPoda,
                cajero: cajero_id,
                pago_multiple: true,
                transferencia_num: i + 1,
                total_transferencias: transferenciasMultiples.length,
                monto_total_grupo: sumTransferido,
                transferencias_grupo: transferenciasMultiples.map(item => ({
                  banco: item.banco,
                  referencia: item.referencia.trim(),
                  monto: item.monto,
                  fecha: item.fecha
                })),
                otras_referencias: transferenciasMultiples.filter((_, idx) => idx !== i).map(item => item.referencia.trim()),
                saldo_favor: i === 0 ? saldoAFavorNuevo : 0,
                es_abono: esAbono,
                monto_abonado: esAbono ? sumTransferido : undefined,
                total_seleccionado: totalBs,
                saldo_usado: i === 0 ? descuentoSaldoFavor : 0,
                tasa_bcv: currentBcvRate,
                deuda_total_sistema: foundUser.DeudaTotal,
                comprobante_nombre: tFile?.name || '',
                comprobante_url: tCompUrl,
                comprobante_b64: tCompB64 || undefined,
                fecha_transaccion: t.fecha,
                tasa_bcv_aplicada: customBcvRate ? customBcvRate : undefined,
                nota_cambio_tasa: justificacionBcv ? justificacionBcv : undefined
              }
            });
            if (pErr) throw pErr;
            
            logAudit(`Transferencia Múltiple #${i + 1} Registrada (Por Verificar)`, {
              contribuyente: foundUser.Contribuyente,
              identidad: foundUser.Identidad,
              monto_bs: parseFloat(t.monto),
              banco: t.banco,
              referencia: t.referencia.trim(),
              fecha_transaccion: t.fecha,
              referencias_facturas: selectedRecibos,
              es_abono: esAbono,
              pago_multiple: true,
              total_transferencias: transferenciasMultiples.length
            }, 'TRANSFERENCIA');
          }
        } else {
          const { error: pErr } = await supabase.from('pagos_reportados').insert({
            identidad: foundUser.Identidad,
            monto: montoReal,
            banco: banco,
            referencia: referencia,
            tipo: paymentMethod,
            estado: 'Por Verificar',
            detalles: { 
              recibos: selectedRecibos, 
              cuotas: selectedCuotas,
              servicios: selectedServicios,
              tala_poda: selectedTalaPoda,
              cajero: cajero_id,
              saldo_favor: saldoAFavorNuevo,
              es_abono: esAbono,
              monto_abonado: esAbono ? montoReal : undefined,
              total_seleccionado: totalBs,
              saldo_usado: descuentoSaldoFavor,
              tasa_bcv: currentBcvRate,
              deuda_total_sistema: foundUser.DeudaTotal,
              comprobante_nombre: comprobante?.name || '',
              comprobante_url: comprobanteUrl,
              comprobante_b64: comprobanteB64 || undefined,
              fecha_transaccion: fechaTransaccion,
              tasa_bcv_aplicada: customBcvRate ? customBcvRate : undefined,
              nota_cambio_tasa: justificacionBcv ? justificacionBcv : undefined
            }
          });
          if (pErr) throw pErr;
        }
        
        // Update items to 'Por Verificar'
        if (selectedRecibos.length > 0 && !esAbono) {
          await supabase.from('facturas').update({ estado: 'Por Verificar' }).in('referencia', selectedRecibos);
        }
        
        if (selectedCuotas.length > 0) {
          const convMap = new Map();
          selectedCuotas.forEach(sc => {
            const cq = cuotas.find(q => q.convId === sc.convId && q.cuotaId === sc.cuotaId);
            if (cq) {
              if (!convMap.has(sc.convId)) convMap.set(sc.convId, { raw: cq.rawConv, toUpdate: [] });
              convMap.get(sc.convId).toUpdate.push(sc.cuotaId);
            }
          });
          
          for (const [cId, data] of convMap.entries()) {
            let parsed = [];
            try { parsed = JSON.parse(data.raw.detalle_cuotas); } catch(e){}
            parsed.forEach((c: any) => {
              if (data.toUpdate.includes(c.id)) {
                c.estado = 'Por Verificar';
              }
            });
            await supabase.from('convenios').update({ detalle_cuotas: JSON.stringify(parsed) }).eq('id', cId);
          }
        }

        // Tala y Poda Transferencia -> Por Verificar
        if (selectedTalaPoda.length > 0) {
          await supabase.from('servicios_especiales').update({ estado: 'Por Verificar' }).in('referencia', selectedTalaPoda);
        }
        // Servicios especiales Transferencia â†’ Por Verificar (incluir en detalles)
        if (selectedServicios.length > 0) {
          await supabase.from('servicios_especiales').update({ estado: 'Por Verificar' }).in('referencia', selectedServicios);
        }

        setSuccessMsg(`${paymentMethod} registrado(a). Ha sido enviado(a) al módulo de Emisión de recibos para su conciliación automática o manual.`);
        // ── AUDITORÍA: Transferencia registrada ──
        logAudit(`${paymentMethod} Registrada (Por Verificar)`, {
          contribuyente: foundUser.Contribuyente,
          identidad: foundUser.Identidad,
          monto_bs: montoReal,
          banco: banco,
          referencia: referencia,
          fecha_transaccion: fechaTransaccion,
          referencias_facturas: selectedRecibos,
          es_abono: esAbono,
        }, 'TRANSFERENCIA');
      }

      fetchTodayPagos();
      // Agregar al historial de la sesión
      setSessionPagos(prev => [{
        contribuyente: foundUser?.Contribuyente || '',
        identidad: foundUser?.Identidad || '',
        inmueble: (() => {
          // Extraer inmuebles únicos de los recibos seleccionados
          const inmsSet = new Set<string>();
          selectedRecibos.forEach((ref: string) => {
            const f = recibos.find((r: any) => r.referencia === ref);
            if (f?.inmueble) inmsSet.add(f.inmueble);
          });
          if (inmsSet.size === 0) {
            // Fallback: extraer del código de referencia CM-I-000663-09-2026
            const firstRef = selectedRecibos[0] || '';
            const m = firstRef.match(/CM-(I-\d+)-/);
            if (m) inmsSet.add(m[1]);
          }
          return [...inmsSet].join(', ');
        })(),
        monto: montoReal,
        metodo: paymentMethod,
        referencia: reqRef ? referencia : referenciaDebito,
        hora: new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
        esAbono,
        saldoFavor: saldoAFavorNuevo,
      }, ...prev]);

      // Refrescar datos del contribuyente sin salir de la pantalla
      setTimeout(async () => {
        setSuccessMsg('');
        setSelectedRecibos([]);
        setSelectedCuotas([]);
        setSelectedServicios([]);
        setSelectedTalaPoda([]);
        setReferencia('');
        setReferenciaDebito('');
        setMontoDebito('');
        setDebitoMontoAutorizado(false);
        setDebitoMontoNota('');
        setMontoTransferido('');
        setComprobante(null);
        setTransferenciasMultiples([
          { id: '1', banco: 'Banesco', referencia: '', monto: '', fecha: new Date().toISOString().split('T')[0], comprobante: null }
        ]);
        setTotalBs(0);
        setConfirmPayload(null);
        await handleSearch();
      }, 2500);
      
    } catch (err: any) {
      console.error(err);
      alert('Error: ' + err.message);
    }
    setIsProcessing(false);
  };

  const handleCrearNotaManual = async () => {
    setNotaAuthError('');
    if (!notaManualMonto || parseFloat(notaManualMonto) <= 0) return alert('Ingrese un monto válido');
    if (!notaManualRef.trim()) return alert('Ingrese la referencia o motivo origen');
    if (!notaManualPassword) {
      setNotaAuthError('Debe ingresar la clave master para autorizar');
      return;
    }
    if (notaManualPassword !== 'Omar..') {
      setNotaAuthError('Clave master incorrecta. No autorizado.');
      return;
    }
    if (!foundUser) return;
    
    try {
      const cajeroUser = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Caja';
      await logAudit('Creación de Nota de Crédito Manual', {
        identidad: foundUser.Identidad,
        contribuyente: foundUser.Contribuyente,
        monto: parseFloat(notaManualMonto),
        motivo: notaManualRef.trim(),
        autorizado_por: 'Clave Master Omar..',
        cajero: cajeroUser
      });
await supabase.from('documentos').insert([{
        identidad: foundUser.Identidad,
        contribuyente: foundUser.Contribuyente,
        tipo: 'Nota de Credito',
        estado: 'Vigente',
        detalles: JSON.stringify({
          monto: formatBs(notaManualMonto),
          origen_referencia: `Manual: ${notaManualRef}`,
          fecha_emision: new Date().toISOString()
        })
      }]);
      
      const { data: userInmuebles } = await supabase.from('inmuebles').select('id, saldo_favor_bs').eq('identidad', foundUser.Identidad);
      if (userInmuebles && userInmuebles.length > 0) {
        const firstInmueble = userInmuebles[0];
        const currentSaldo = parseFloat(firstInmueble.saldo_favor_bs || '0');
        await supabase.from('inmuebles').update({ saldo_favor_bs: currentSaldo + parseFloat(notaManualMonto) }).eq('id', firstInmueble.id);
      }
      
      setSuccessMsg('Nota de crédito manual generada exitosamente.');
      setIsNotaModalOpen(false);
      setNotaManualMonto('');
      setNotaManualRef('');
      setTimeout(() => setSuccessMsg(''), 4000);
      handleSearch(); // Refresh user data
    } catch (e: any) {
      alert('Error creando nota: ' + e.message);
    }
  };

  
  const handleDeleteNotaCredito = async (nota: any) => {
    let montoNum = 0;
    try {
      const details = typeof nota.detalles === 'string' ? JSON.parse(nota.detalles) : (nota.detalles || {});
      montoNum = parseFloat(details.monto || '0') || 0;
    } catch(e){}
    if (montoNum === 0 && nota.documento) {
      const match = String(nota.documento).match(/Bs\.?\s*([\d.,]+)/i);
      if (match) {
        montoNum = parseFloat(match[1].replace(/\./g, '').replace(',', '.')) || 0;
      }
    }

    const password = window.prompt(
      `¿Estás seguro de eliminar la Nota de Crédito ${nota.documento || ('#' + nota.id)} por Bs. ${montoNum > 0 ? formatBs(montoNum) : '0,00'}?\n\nIngrese la contraseña maestra para confirmar:`
    );
    if (password !== 'Omar..') {
      if (password !== null) alert("Contraseña incorrecta. Acción cancelada.");
      return;
    }

    try {
      const { error } = await supabase.from('documentos').delete().eq('id', nota.id);
      if (error) throw error;

      // Si tiene identidad y monto, deducir de saldo_favor_bs en inmuebles
      if (nota.identidad && montoNum > 0) {
        const { data: userInms } = await supabase
          .from('inmuebles')
          .select('id, saldo_favor_bs')
          .eq('identidad', nota.identidad);
        if (userInms && userInms.length > 0) {
          const currentSaldo = parseFloat(userInms[0].saldo_favor_bs || '0') || 0;
          const newSaldo = Math.max(0, currentSaldo - montoNum);
          await supabase.from('inmuebles').update({ saldo_favor_bs: newSaldo }).eq('id', userInms[0].id);
        }
      }

      await logAudit('Eliminación de Nota de Crédito', {
        nota_id: nota.id,
        identidad: nota.identidad,
        contribuyente: nota.contribuyente,
        monto_bs: montoNum,
        documento: nota.documento
      });

      alert("Nota de crédito eliminada exitosamente.");
      fetchNotasCredito();
      if (foundUser) handleSearch();
    } catch (e: any) {
      alert("Error eliminando nota de crédito: " + e.message);
    }
  };

  const handleEliminarSaldoFavor = async (user: any) => {
    const saldoActual = parseFloat(user.SaldoFavor || '0') || 0;
    if (saldoActual <= 0) return alert("El contribuyente no posee saldo a favor.");

    const password = window.prompt(
      `¿Estás seguro de ELIMINAR/ANULAR el Saldo a Favor de Bs. ${formatBs(saldoActual)} del contribuyente ${user.Contribuyente} (${user.Identidad})?\n\nEsta acción pondrá su saldo a favor en Bs. 0,00.\n\nIngrese la contraseña maestra para confirmar:`
    );
    if (password !== 'Omar..') {
      if (password !== null) alert("Contraseña incorrecta. Acción cancelada.");
      return;
    }

    try {
      // 1. Resetear saldo_favor_bs a 0 en todos los inmuebles de este contribuyente
      const { data: userInms } = await supabase
        .from('inmuebles')
        .select('id, saldo_favor_bs')
        .eq('identidad', user.Identidad);

      if (userInms && userInms.length > 0) {
        for (const inm of userInms) {
          await supabase.from('inmuebles').update({ saldo_favor_bs: 0 }).eq('id', inm.id);
        }
      }

      // 2. Anular o marcar notas de crédito vigentes asociadas
      await supabase
        .from('documentos')
        .update({ estado: 'Anulada' })
        .eq('identidad', user.Identidad)
        .eq('tipo', 'Nota de Credito')
        .eq('estado', 'Vigente');

      await logAudit('Eliminación Total de Saldo a Favor', {
        identidad: user.Identidad,
        contribuyente: user.Contribuyente,
        monto_eliminado_bs: saldoActual
      });

      alert("Saldo a favor eliminado exitosamente.");
      handleSearch();
      fetchNotasCredito();
    } catch (e: any) {
      alert("Error eliminando saldo a favor: " + e.message);
    }
  };

  const generarExcelNotasCredito = async () => {
    try {
      const notas = (documentos || []).filter(d => d.tipo === 'Nota de Credito');
      const XLSX = await import('xlsx');
      
      const excelData = notas.map(n => {
        let details: any = {};
        try { details = JSON.parse(n.detalles); } catch(e){}
        return {
          "Fecha": n.created_at ? new Date(n.created_at).toLocaleDateString() : '',
          "Cédula/RIF": n.identidad,
          "Contribuyente": n.contribuyente,
          "Monto (Bs)": details.monto || 0,
          "Origen Ref": details.origen_referencia || '',
          "Estado": n.estado
        };
      });
      
      const worksheet = exportToExcelWithLogos(excelData, `Notas_Credito_${new Date().getTime()}.xlsx`, "Notas de Crédito");
    } catch (e) {
      alert("Error exportando Excel");
    }
  };

  const isAdmin = typeof window !== 'undefined' && localStorage.getItem('adminUser')?.toUpperCase() === 'ADMINISTRADOR';

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto p-6">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <Landmark className="w-8 h-8 text-emerald-600" />
          <h1 className="text-2xl font-bold text-slate-800 uppercase tracking-wide">Módulo de Caja</h1>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="bg-emerald-50 text-emerald-700 px-4 py-2 rounded-lg text-sm font-semibold border border-emerald-200 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-1">
              <span>Tasa BCV Aplicada:</span>
              <input 
                type="text"
                readOnly
                value={customBcvRate || tcmmv.toFixed(2)}
                onClick={() => {
                  setTempBcvRate(customBcvRate || tcmmv.toFixed(2));
                  setShowRateModal(true);
                }}
                className="w-24 px-2 py-0.5 rounded border border-emerald-300 bg-white text-emerald-900 font-bold outline-none cursor-pointer hover:bg-emerald-100 transition-colors"
                title="Tasa BCV Manual (Requiere Autorización)"
              />
            </div>
            {customBcvRate && (
              <div className="text-xs px-2 py-1 bg-emerald-100 border border-emerald-300 rounded text-emerald-800 break-words">
                <span className="font-bold block mb-0.5">Motivo del ajuste:</span>
                {justificacionBcv}
              </div>
            )}
            <div className="flex items-center gap-1 mt-1 border-t border-emerald-200 pt-1">
              <CalendarIcon size={12} />
              <input 
                type="date" 
                value={selectedUcdDate}
                onChange={e => setSelectedUcdDate(e.target.value)}
                className="bg-transparent border-none text-[10px] outline-none text-emerald-700 font-bold"
              />
              <button onClick={fetchTasaHistorica} className="text-[10px] bg-emerald-600 text-white px-1.5 py-0.5 rounded ml-auto">Fijar Día</button>
            </div>
          </div>
          <div className="flex bg-slate-100 rounded-lg p-1">
            <button
              onClick={() => setActiveTab('Pagos')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                activeTab === 'Pagos' ? 'bg-white text-emerald-700 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Procesar Pagos
            </button>
            <button
              onClick={() => setActiveTab('NotasCredito')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                activeTab === 'NotasCredito' ? 'bg-white text-emerald-700 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Notas de Crédito
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'NotasCredito' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-lg font-semibold text-slate-800">Control de Saldos a Favor (Notas de Crédito)</h2>
            <button onClick={generarExcelNotasCredito} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
              <FileText className="w-4 h-4" /> Exportar a Excel
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-600 uppercase bg-slate-50 border-b">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Cédula / RIF</th>
                  <th className="px-4 py-3">Contribuyente</th>
                  <th className="px-4 py-3 text-right">Monto (Bs)</th>
                  <th className="px-4 py-3 text-center">Ref. Origen</th>
                  <th className="px-4 py-3 text-center">Estado</th>
                </tr>
              </thead>
              <tbody>
                {isLoadingNotas ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500"><div className="flex items-center justify-center gap-2"><div className="w-4 h-4 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>Cargando notas de crédito...</div></td></tr>
                ) : notasCredito.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No hay notas de crédito registradas en el sistema.</td></tr>
                ) : notasCredito.map(n => {
                  let details: any = {};
                  try { details = JSON.parse(n.detalles); } catch(e){}
                  return (
                    <tr key={n.id} className="border-b hover:bg-slate-50">
                      <td className="px-4 py-3">{new Date(n.created_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3 font-medium">{n.identidad}</td>
                      <td className="px-4 py-3">{n.contribuyente}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600">Bs. {details.monto}</td>
                      <td className="px-4 py-3 text-center">{details.origen_referencia}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-1 rounded text-xs font-semibold">{n.estado}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <div className="space-y-6">
        {successMsg && (
        <div className="bg-emerald-50 text-emerald-800 p-4 rounded-lg border border-emerald-200 flex items-center gap-2 font-medium">
          <CheckCircle className="w-5 h-5 text-emerald-600" />
          {successMsg}
        </div>
      )}

      {/* Buscador */}
      <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200">
        <label className="block text-sm font-semibold text-slate-700 mb-2">Buscar Contribuyente</label>
        <div className="flex flex-col sm:flex-row gap-3">
          <select 
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="w-full sm:w-24 border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            <option value="V">V -</option>
            <option value="J">J -</option>
            <option value="E">E -</option>
            <option value="G">G -</option>
            <option value="P">P -</option>
          </select>

          <input 
            type="text" 
            placeholder="Número de documento o Código Usuario (Ej. N-12345)..."
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
            className="flex-1 border border-slate-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-emerald-500 outline-none"
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          />
          <button 
            id="btn-buscar-caja"
            onClick={handleSearch}
            disabled={isSearching || !docNumber}
            className="bg-emerald-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-2 transition-colors"
          >
            <Search className="w-4 h-4" /> Buscar
          </button>
        </div>
      </div>

      {foundUser && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-bold text-slate-800">{foundUser.Contribuyente}</h2>
                <button onClick={() => setIsNotaModalOpen(true)} className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-1.5 rounded-full border border-slate-300 transition-colors">
                  + Agregar Saldo a Favor / Nota Manual
                </button>
                {(() => {
                  const isCondo = (foundUser.Clasificacion || '').toUpperCase().includes('TIPO C') ||
                    (foundUser.Clasificacion || '').toUpperCase().includes('TIPO D') ||
                    (foundUser.Contribuyente || '').toUpperCase().includes('CONDOMINIO') ||
                    (foundUser.Contribuyente || '').toUpperCase().includes('RESIDENC') ||
                    (foundUser.Contribuyente || '').toUpperCase().includes('CONJUNTO') ||
                    (parseInt(foundUser.cant_inmuebles || '1', 10) > 1);

                  if (isCondo) {
                    return (
                      <button
                        type="button"
                        onClick={() => setIsCondoIndividualModalOpen(true)}
                        className="text-xs bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-bold px-3.5 py-1.5 rounded-full shadow-sm flex items-center gap-1.5 transition-all"
                      >
                        🔒 Desglosar Unidades (Pago Individual)
                      </button>
                    );
                  }
                  return null;
                })()}
              </div>
              <p className="text-sm text-slate-500">{foundUser.Identidad} | Cód: {foundUser.cod_cont}</p>
              <div className="mt-2 text-xs bg-slate-100 text-slate-600 px-3 py-2 rounded border border-slate-200 inline-block">
                <span className="font-bold">Fórmula Aplicada:</span>{' '}
                {(() => {
                  const userInms = inmuebles.filter((i: any) => i.identidad === foundUser.Identidad);
                  const totalMMV = userInms.reduce((acc: number, inm: any) => acc + (parseFloat(inm.cant_inmuebles || 1) * parseFloat(inm.mmv_mes || 0)), 0);
                  if (totalMMV > 0) {
                    return (
                      <>
                        {totalMMV.toFixed(2)} MMV (Tarifa) Ã— {currentBcvRate.toFixed(2)} Bs/MMV (Tasa BCV) = {(totalMMV * currentBcvRate).toFixed(2)} Bs Mensuales.
                        <span className="block text-[9px] text-slate-400 mt-0.5">* Las recibos previas se están recalculando con la tasa manual asignada.</span>
                      </>
                    );
                  }
                  return 'El cálculo se realizó multiplicando el Factor MMV por la Tasa BCV vigente en la emisión.';
                })()}
              </div>
            </div>
            {foundUser.SaldoFavor > 0 && !activeCondoUnidad && (
              <div className="bg-emerald-100 border-2 border-emerald-500 p-4 rounded-xl flex flex-col items-center justify-center min-w-[200px]">
                <span className="text-emerald-700 font-bold text-sm uppercase">Saldo a Favor</span>
                <span className="text-2xl font-black text-emerald-600">Bs. {formatBs(foundUser.SaldoFavor)}</span>
                <label className="text-[10px] flex items-center gap-1 mt-2 text-emerald-800 cursor-pointer">
                  <input type="checkbox" checked={useSaldoFavor} onChange={e => setUseSaldoFavor(e.target.checked)} />
                  Aplicar en este pago
                </label>
              </div>
            )}
            {activeCondoUnidad && foundUser.SaldoFavor > 0 && (
              <div className="bg-slate-100 border border-slate-300 p-3 rounded-xl flex flex-col items-center justify-center text-center max-w-[210px]">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Saldo a Favor del Condominio</span>
                <span className="text-xs font-mono font-bold text-slate-600">Bs. {formatBs(foundUser.SaldoFavor)}</span>
                <span className="text-[9px] text-amber-700 font-bold mt-1 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                  ⛔ Bloqueado para pagos individuales
                </span>
              </div>
            )}
          </div>

          {/* BANNER DE UNIDAD EN PAGO INDIVIDUAL */}
          {activeCondoUnidad && (
            <div className="bg-emerald-950/80 border-2 border-emerald-500 rounded-2xl p-4 text-white shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center border border-emerald-400/30">
                  <Building2 className="w-6 h-6 text-emerald-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500 text-emerald-950 px-2 py-0.5 rounded">
                      Pago Individual de Apartamento
                    </span>
                    <span className="text-sm font-bold text-white">
                      {activeCondoUnidad.numero_unidad}
                    </span>
                  </div>
                  <p className="text-xs text-emerald-200 mt-0.5">
                    Titular: <strong className="text-white">{activeCondoUnidad.propietario}</strong> ({activeCondoUnidad.cedula_rif}) • Condominio: <strong className="text-white">{activeCondoUnidad.condominioNombre}</strong>
                  </p>
                  <p className="text-[11px] text-emerald-300/80 mt-0.5">
                    Tarifa Oficial: <strong className="text-white font-mono">3.00 MMV</strong> (Bs. {activeCondoUnidad.cuotaMesBs.toFixed(2)}/mes) • Se amortizará de la deuda matriz al pagar.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCondoUnidad(null);
                    handleSearch();
                  }}
                  className="text-xs bg-emerald-900/80 hover:bg-emerald-900 text-emerald-200 border border-emerald-700 px-3 py-1.5 rounded-lg transition-colors"
                >
                  ✕ Cancelar Modo Individual
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Listado de Deudas */}
            <div className="lg:col-span-2 space-y-6">

            {/* Aviso informativo de meta Call Center (visible arriba de todo en Caja) */}
            {callCenterOperador && (
              <div className="bg-purple-50 border border-purple-300 rounded-xl px-4 py-3 flex items-center gap-3 text-xs text-purple-900 shadow-xs">
                <span className="text-lg shrink-0">📞</span>
                <div>
                  <span className="font-bold">
                    Este contribuyente está asignado al usuario{' '}
                    <span className="px-1.5 py-0.5 rounded bg-purple-200/80 text-purple-950 font-mono font-black">
                      {callCenterOperador.usuario}
                    </span>{' '}
                    del Call Center (el pago se abonará a su meta).
                  </span>
                  {callCenterOperador.meses ? (
                    <span className="block text-[11px] text-purple-700 mt-0.5">
                      Gestión registrada el {callCenterOperador.fecha} • Compromiso acordado: {callCenterOperador.meses} mes(es).
                    </span>
                  ) : callCenterOperador.fecha ? (
                    <span className="block text-[11px] text-purple-700 mt-0.5">
                      Llamada registrada el {callCenterOperador.fecha}.
                    </span>
                  ) : (
                    <span className="block text-[11px] text-purple-700 mt-0.5">
                      Asignado en cartera activa de Call Center.
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Multas y Sanciones Pendientes (Ordenanza) visibles primero en Caja (solo para usuario de 1 inmueble o multas generales sin inmueble) */}
            {(() => {
              const multasPend = localesData.isMultiLocal
                ? localesData.generalMultas
                : serviciosEsp.filter((s) => s.tipo === 'multa' || String(s.referencia || '').toUpperCase().startsWith('MULTA-'));
              if (multasPend.length === 0) return null;
              return (
                <div className="bg-white rounded-lg shadow-sm border-2 border-rose-300 overflow-hidden">
                  <div className="bg-rose-50 px-4 py-3 border-b border-rose-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Gavel className="w-5 h-5 text-rose-600" />
                      <h3 className="font-bold text-rose-900">Multas y Sanciones Pendientes (Ordenanza)</h3>
                      <span className="text-xs text-rose-700 font-bold">({multasPend.length})</span>
                    </div>
                  </div>
                  <div className="p-4 space-y-2">
                    {multasPend.map((s) => {
                      let metaM: any = {};
                      try { metaM = typeof s.notas === 'string' ? JSON.parse(s.notas) : (s.notas || {}); } catch {}
                      const checked = selectedServicios.includes(s.referencia);
                      return (
                        <div
                          key={s.referencia}
                          className={`flex items-center justify-between gap-3 p-3 border rounded-lg transition-colors ${
                            checked ? 'bg-rose-50 border-rose-300' : 'hover:bg-slate-50 border-slate-200'
                          }`}
                        >
                          <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleServicio(s.referencia)}
                              className="w-4 h-4 text-rose-600 rounded border-slate-300 focus:ring-rose-500 shrink-0"
                            />
                            <Gavel className="w-4 h-4 text-rose-500 shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold text-sm text-slate-800">{s.descripcion}</p>
                                {metaM?.monto_mmv > 0 && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                    {metaM.monto_mmv} TCMV-BCV
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">
                                {s.referencia} • {s.fecha}{metaM?.articulo ? ` • ${metaM.articulo}` : ''}
                              </p>
                              {(metaM?.monto_mmv > 0 || metaM?.intereses_bs > 0 || metaM?.titulo_infraccion) && (
                                <div className="mt-1.5 text-[11px] bg-rose-50/70 border border-rose-200/80 rounded px-2 py-1 space-y-0.5 text-slate-700">
                                  {metaM?.titulo_infraccion && (
                                    <div>
                                      <span className="font-bold text-rose-900">Motivo:</span> {metaM.titulo_infraccion}
                                      {metaM?.categoria ? ` (${metaM.categoria})` : ''}
                                    </div>
                                  )}
                                  {metaM?.monto_mmv > 0 && (
                                    <div>
                                      <span className="font-bold text-slate-800">Sanción base:</span> {metaM.monto_mmv} TCMV-BCV
                                      {metaM?.meses_mora ? ` (${metaM.meses_mora} mes(es) sancionados)` : ''} ={' '}
                                      <strong>Bs. {formatBs((parseFloat(String(metaM.monto_mmv)) || 0) * ((customBcvRate && !isNaN(parseFloat(customBcvRate))) ? parseFloat(customBcvRate) : (tcmmv || metaM.tasa_bcv || 0)))}</strong>
                                    </div>
                                  )}
                                  {Number(metaM?.intereses_bs || 0) > 0 && (
                                    <div>
                                      <span className="font-bold text-amber-900">Intereses moratorios (Art. 84–86, 59.5% anual BCV):</span>{' '}
                                      <strong className="text-amber-800">Bs. {formatBs(Number(metaM.intereses_bs))}</strong>
                                    </div>
                                  )}
                                  {metaM?.observaciones && (
                                    <div className="text-[10px] text-slate-600 italic">{metaM.observaciones}</div>
                                  )}
                                </div>
                              )}
                            </div>
                          </label>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-bold text-rose-700 whitespace-nowrap">
                              Bs. {formatBs(getServicioMonto(s))}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                const masterKey = window.prompt(
                                  `Para eliminar la multa ${s.referencia} (${foundUser?.Contribuyente || s.contribuyente}), ingrese la Clave Master:`
                                );
                                if (masterKey === null) return;
                                if (masterKey.trim() !== 'Omar..') {
                                  alert('Clave master incorrecta. No autorizado para eliminar multas.');
                                  return;
                                }
                                const notaMotivo = window.prompt(
                                  `Ingrese la NOTA / MOTIVO de eliminación (obligatorio).\nEjemplo: "Eliminada la multa de ${foundUser?.Contribuyente || s.contribuyente}, usuario pagó a las 10:02 antes que se implementaran las multas":`
                                );
                                if (notaMotivo === null) return;
                                const notaTrim = notaMotivo.trim();
                                if (notaTrim.length < 4) {
                                  alert('Debe escribir una nota o motivo válido para eliminar la multa.');
                                  return;
                                }
                                const cajero = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Cajero';
                                const fechaElim = new Date().toISOString();
                                const nuevasNotas = {
                                  ...metaM,
                                  motivo_eliminacion: notaTrim,
                                  eliminado_por: cajero,
                                  fecha_eliminacion: fechaElim,
                                  autorizado_por: 'Clave Master',
                                };
                                const { error } = await supabase
                                  .from('servicios_especiales')
                                  .update({
                                    estado: 'Anulado',
                                    notas: JSON.stringify(nuevasNotas),
                                  })
                                  .eq('id', s.id);
                                if (error) {
                                  alert('Error eliminando multa: ' + error.message);
                                  return;
                                }
                                setServiciosEsp((prev) => prev.filter((x) => x.id !== s.id));
                                setSelectedServicios((prev) => prev.filter((r) => r !== s.referencia));
                                setMultasEliminadas((prev) => [
                                  { ...s, estado: 'Anulado', notas: JSON.stringify(nuevasNotas) },
                                  ...prev.filter((x) => x.id !== s.id),
                                ]);
                                try {
                                  await logAudit('ELIMINAR_MULTA_CAJA', {
                                    cajero,
                                    autorizado_por: 'Clave Master',
                                    motivo_eliminacion: notaTrim,
                                    referencia: s.referencia,
                                    identidad: foundUser?.Identidad || s.identidad,
                                    contribuyente: foundUser?.Contribuyente || s.contribuyente,
                                    monto: getServicioMonto(s),
                                  });
                                } catch {}
                                alert(`Multa ${s.referencia} eliminada.\nNota guardada: "${notaTrim}"`);
                              }}
                              className="px-2 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                              title="Eliminar esta multa"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Eliminar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Historial visible de Multas Eliminadas/Anuladas con su nota de justificación */}
            {multasEliminadas.length > 0 && (
              <div className="bg-amber-50/80 rounded-lg border border-amber-200 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  Historial de Multas Eliminadas ({multasEliminadas.length})
                </div>
                {multasEliminadas.map((m: any) => {
                  let metaE: any = {};
                  try { metaE = typeof m.notas === 'string' ? JSON.parse(m.notas) : (m.notas || {}); } catch {}
                  const fechaE = metaE.fecha_eliminacion
                    ? new Date(metaE.fecha_eliminacion).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                    : (m.fecha || '');
                  return (
                    <div key={m.id || m.referencia} className="bg-white/90 border border-amber-200/80 rounded-md px-3 py-2 text-xs text-slate-700">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono font-bold text-rose-700 line-through">{m.referencia}</span>
                        <span className="text-[10px] text-slate-500">
                          Eliminada por <strong>{metaE.eliminado_por || 'Admin'}</strong>{fechaE ? ` · ${fechaE}` : ''}
                        </span>
                      </div>
                      <p className="mt-1 text-amber-950 font-medium">
                        <span className="font-bold text-amber-800">Nota:</span> {metaE.motivo_eliminacion || 'Sin nota registrada'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-slate-600" />
                  <h3 className="font-bold text-slate-800">Recibos de Aseo Mensual</h3>
                  <span className="text-xs text-slate-500 font-medium">
                    {localesData.isMultiLocal
                      ? `(${localesData.groups.length} inmuebles · ${recibos.length} pendiente${recibos.length !== 1 ? 's' : ''})`
                      : `(${recibos.length} pendiente${recibos.length !== 1 ? 's' : ''})`}
                  </span>
                </div>
                {recibos.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {localesData.isMultiLocal && (
                      <button
                        type="button"
                        onClick={() => {
                          const allExpanded = localesData.groups.every(g => !!expandedLocales[g.key]);
                          const next: Record<string, boolean> = {};
                          localesData.groups.forEach(g => { next[g.key] = !allExpanded; });
                          setExpandedLocales(next);
                        }}
                        className="text-[10px] font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-2 py-1 rounded border border-indigo-200 transition-colors"
                      >
                        {localesData.groups.every(g => !!expandedLocales[g.key]) ? 'Colapsar todos' : 'Expandir todos'}
                      </button>
                    )}
                    {recibos.length > 1 && (
                      <>
                        <label className="flex items-center gap-1 cursor-pointer text-[10px] font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 px-2 py-1 rounded border border-emerald-200 transition-colors">
                          <input 
                            type="checkbox" 
                            checked={
                              (() => {
                                const allSelectable = localesData.isMultiLocal
                                  ? localesData.groups.flatMap(g => {
                                      const fp = g.recibos.findIndex((r: any) => isItemPending(r.referencia));
                                      return (fp === -1 ? g.recibos : g.recibos.slice(0, fp)).map((r: any) => r.referencia);
                                    })
                                  : (() => {
                                      const firstPendingIdx = recibos.findIndex((r: any) => isItemPending(r.referencia));
                                      const maxSelectable = firstPendingIdx === -1 ? recibos.length : firstPendingIdx;
                                      return recibos.slice(0, maxSelectable).map((r: any) => r.referencia);
                                    })();
                                return allSelectable.length > 0 && allSelectable.every(ref => selectedRecibos.includes(ref));
                              })()
                            } 
                            onChange={(e) => {
                              const allSelectable = localesData.isMultiLocal
                                ? localesData.groups.flatMap(g => {
                                    const fp = g.recibos.findIndex((r: any) => isItemPending(r.referencia));
                                    return (fp === -1 ? g.recibos : g.recibos.slice(0, fp)).map((r: any) => r.referencia);
                                  })
                                : (() => {
                                    const firstPendingIdx = recibos.findIndex((r: any) => isItemPending(r.referencia));
                                    const maxSelectable = firstPendingIdx === -1 ? recibos.length : firstPendingIdx;
                                    return recibos.slice(0, maxSelectable).map((r: any) => r.referencia);
                                  })();
                              if (e.target.checked) setSelectedRecibos(allSelectable);
                              else setSelectedRecibos([]);
                            }} 
                            className="w-3 h-3 text-emerald-600 rounded border-emerald-300 focus:ring-emerald-500"
                          />
                          Seleccionar deuda completa
                        </label>
                        <button
                          onClick={() => setSelectedRecibos([])}
                          className="text-[10px] font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 px-2 py-1 rounded border border-slate-200 transition-colors"
                        >
                          Limpiar
                        </button>
                        {!localesData.isMultiLocal && (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-slate-500 font-semibold">Pagar</span>
                            <select
                              className="text-[10px] border border-slate-300 rounded px-1 py-0.5 focus:ring-1 focus:ring-emerald-500 outline-none"
                              onChange={(e) => {
                                const n = parseInt(e.target.value);
                                const firstPendingIdx = recibos.findIndex((r: any) => isItemPending(r.referencia));
                                const maxSelectable = firstPendingIdx === -1 ? recibos.length : firstPendingIdx;
                                if (!isNaN(n) && n > 0) setSelectedRecibos(recibos.slice(0, Math.min(n, maxSelectable)).map((r: any) => r.referencia));
                                else if (e.target.value === '') setSelectedRecibos([]);
                              }}
                              defaultValue=""
                            >
                              <option value="">N meses</option>
                              {Array.from({ length: recibos.findIndex((r: any) => isItemPending(r.referencia)) === -1 ? recibos.length : recibos.findIndex((r: any) => isItemPending(r.referencia)) }, (_, i) => i + 1).map(n => (
                                <option key={n} value={n}>{n} {n === 1 ? 'mes' : 'meses'}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="p-4">
                {recibos.length === 0 && !localesData.isMultiLocal ? (
                  <p className="text-sm text-slate-500">No hay recibos pendientes.</p>
                ) : (() => {
                  const renderReciboRow = (r: any, hideInmBadge = false) => {
                    const abonoInfo = getAbonoInfo(r);
                    const ajusteMes = facturasAjustes[r.referencia];
                    return (
                      <label key={r.referencia} className={`flex items-center justify-between p-3 border rounded-lg transition-colors ${selectedRecibos.includes(r.referencia) ? 'bg-emerald-50 border-emerald-200' : isItemPending(r.referencia) ? 'bg-slate-100 border-slate-300 opacity-75 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center gap-3">
                          <input type="checkbox" checked={selectedRecibos.includes(r.referencia)} disabled={isItemPending(r.referencia)} onChange={() => toggleRecibo(r.referencia)}
                            className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                          />
                          <div>
                            <p className="font-semibold text-sm text-slate-800">{r.referencia}</p>
                            <p className="text-xs text-slate-500">
                              {(() => {
                                const M = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
                                if (!r.emision) return 'Sin fecha';
                                const p = r.emision.split('-');
                                return p.length >= 2 ? `${M[parseInt(p[1])-1] || p[1]} ${p[0]}` : r.emision;
                              })()}
                            </p>
                            {ajusteMes?.actividad ? (
                              <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 inline-block mt-0.5">
                                {ajusteMes.actividad}
                              </span>
                            ) : !hideInmBadge && (() => {
                              const userInms = inmuebles.filter((i: any) => {
                                if (!foundUser) return false;
                                const id = (i.identidad || '').replace(/-/g,'').toUpperCase();
                                const fid = (foundUser.Identidad || '').replace(/-/g,'').toUpperCase();
                                return id === fid;
                              });
                              const cleanStr = (s: any) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                              const refClean = cleanStr(r.referencia);
                              const matchedInm = userInms.find((i: any) => {
                                const inmClean = cleanStr(i.inmueble || i.Inmueble);
                                return inmClean && inmClean.length > 2 && refClean.includes(inmClean);
                              });
                              if (!matchedInm) {
                                if (userInms.length > 1) {
                                  const isCondo = foundUser?.isCondominio || userInms.some((i: any) => (parseInt(i.cant_inmuebles) || 1) > 1);
                                  return <p className="text-[10px] text-emerald-700 font-semibold mt-0.5 truncate max-w-[220px]">Consolidado ({userInms.length} {isCondo ? 'Apartamentos' : 'Locales'})</p>;
                                }
                                return null;
                              }
                              const desc = [matchedInm.tipo, matchedInm.actividad_principal].filter(Boolean).join(' · ') || matchedInm.clasificacion || '';
                              return <p className="text-[10px] text-emerald-700 font-semibold mt-0.5 truncate max-w-[220px]">{matchedInm.inmueble}{desc ? ` · ${desc}` : ''}</p>;
                            })()}
                          </div>
                        </div>
                        <div className="flex flex-col items-end text-right">
                          {isItemPending(r.referencia) ? (
                            <>
                              <span className="text-[10px] text-orange-600 font-bold bg-orange-100 px-2 py-0.5 rounded uppercase mb-0.5">Transf. por conciliar</span>
                              <span className="font-bold text-orange-700">Bs. {formatBs(getPendingMontoForRecibo(r.referencia))}</span>
                              {parseFloat(getReciboMonto(r)) > 0.01 ? (
                                <span className="text-[10px] font-bold text-slate-600 mt-0.5">
                                  Resta: Bs. {formatBs(getReciboMonto(r))}
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-emerald-700 mt-0.5">
                                  Cubierto 100%
                                </span>
                              )}
                            </>
                          ) : abonoInfo.esAbono && abonoInfo.montoAbonado > 0 ? (
                            <>
                              <div className="flex items-center gap-1 mb-0.5">
                                <span className="text-[9px] text-amber-800 font-bold bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded">
                                  Abonado: Bs. {formatBs(abonoInfo.montoAbonado)}
                                </span>
                                <span className="text-[9px] text-emerald-800 font-bold bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  Resta: Bs. {formatBs(abonoInfo.restante)}
                                </span>
                              </div>
                              <span className="font-bold text-emerald-700 text-sm">Bs. {formatBs(abonoInfo.restante)}</span>
                            </>
                          ) : (
                            <span className="font-bold text-emerald-700">Bs. {formatBs(getReciboMonto(r))}</span>
                          )}
                        </div>
                      </label>
                    );
                  };

                  if (!localesData.isMultiLocal) {
                    return (
                      <div className="space-y-2">
                        {recibos.map(r => renderReciboRow(r, false))}
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      {localesData.groups.map((grp, grpIdx) => {
                        const isOpen = !!expandedLocales[grp.key];
                        const grpRefs = grp.recibos.map((r: any) => r.referencia);
                        const firstPendingIdx = grp.recibos.findIndex((r: any) => isItemPending(r.referencia));
                        const selectableRefs = (firstPendingIdx === -1 ? grp.recibos : grp.recibos.slice(0, firstPendingIdx)).map((r: any) => r.referencia);
                        const selectedInGrp = grpRefs.filter(ref => selectedRecibos.includes(ref));
                        const allGrpSelected = selectableRefs.length > 0 && selectableRefs.every(ref => selectedRecibos.includes(ref));
                        const totalGrpBs = grp.recibos.reduce((acc: number, r: any) => acc + (parseFloat(getReciboMonto(r)) || 0), 0);
                        const grpMultasRefs = (grp.multas || []).map((m: any) => m.referencia);
                        const totalGrpMultasBs = (grp.multas || []).reduce((acc: number, m: any) => acc + (Number(getServicioMonto(m)) || 0), 0);
                        const selectedMultasInGrp = grpMultasRefs.filter(ref => selectedServicios.includes(ref));
                        const allMultasGrpSelected = grpMultasRefs.length > 0 && grpMultasRefs.every(ref => selectedServicios.includes(ref));

                        return (
                          <div key={grp.key} className={`border rounded-xl overflow-hidden transition-all ${selectedInGrp.length > 0 || selectedMultasInGrp.length > 0 ? 'border-emerald-300 bg-emerald-50/20' : grp.multas.length > 0 ? 'border-rose-200 bg-white' : 'border-slate-200 bg-white'}`}>
                            <div
                              onClick={() => setExpandedLocales(prev => ({ ...prev, [grp.key]: !prev[grp.key] }))}
                              className="px-3.5 py-3 bg-slate-50/90 hover:bg-slate-100/80 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div className="mt-0.5 p-1.5 rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
                                  <Building2 className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-sm text-slate-900">
                                      {grp.title || `Local ${grpIdx + 1}`}
                                    </span>
                                    {grp.recibos.length === 0 ? (
                                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                                        Solvente (0 pendientes)
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                                        {grp.recibos.length} {grp.recibos.length === 1 ? 'mes pendiente' : 'meses pendientes'}
                                      </span>
                                    )}
                                    {grp.multas.length > 0 && (
                                      <span className="text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                                        <Gavel className="w-3 h-3" />
                                        Multa + Mora: Bs. {formatBs(totalGrpMultasBs)}
                                      </span>
                                    )}
                                    {selectedInGrp.length > 0 && (
                                      <span className="text-[10px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                                        {selectedInGrp.length}/{grp.recibos.length} sel.
                                      </span>
                                    )}
                                    {selectedMultasInGrp.length > 0 && (
                                      <span className="text-[10px] font-bold bg-rose-600 text-white px-2 py-0.5 rounded-full">
                                        Multa sel.
                                      </span>
                                    )}
                                  </div>
                                  {grp.subtitle && (
                                    <p className="text-[11px] font-semibold text-emerald-700 truncate mt-0.5">{grp.subtitle}</p>
                                  )}
                                  {grp.direccion && (
                                    <p className="text-[10px] text-slate-500 truncate">{grp.direccion}</p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 flex-wrap justify-end shrink-0" onClick={(e) => e.stopPropagation()}>
                                {(grp.recibos.length > 0 || grp.multas.length > 0) && (
                                  <>
                                    <span className="font-extrabold text-sm text-slate-800 mr-1">
                                      Bs. {formatBs(totalGrpBs + totalGrpMultasBs)}
                                    </span>
                                    {grpMultasRefs.length > 0 && (
                                      <label className="flex items-center gap-1 cursor-pointer text-[10px] font-bold bg-rose-100 text-rose-800 hover:bg-rose-200 px-2 py-1 rounded border border-rose-200 transition-colors" title="Incluir o excluir la multa e intereses de mora de este inmueble">
                                        <input
                                          type="checkbox"
                                          checked={allMultasGrpSelected}
                                          onChange={(e) => {
                                            const withoutGrpM = selectedServicios.filter(ref => !grpMultasRefs.includes(ref));
                                            if (e.target.checked) setSelectedServicios([...withoutGrpM, ...grpMultasRefs]);
                                            else setSelectedServicios(withoutGrpM);
                                          }}
                                          className="w-3 h-3 text-rose-600 rounded border-rose-300"
                                        />
                                        Multa
                                      </label>
                                    )}
                                    {selectableRefs.length > 0 && (
                                      <label className="flex items-center gap-1 cursor-pointer text-[10px] font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 px-2 py-1 rounded border border-emerald-200 transition-colors">
                                        <input
                                          type="checkbox"
                                          checked={allGrpSelected}
                                          onChange={(e) => {
                                            const withoutGrp = selectedRecibos.filter(ref => !grpRefs.includes(ref));
                                            if (e.target.checked) setSelectedRecibos([...withoutGrp, ...selectableRefs]);
                                            else setSelectedRecibos(withoutGrp);
                                          }}
                                          className="w-3 h-3 text-emerald-600 rounded border-emerald-300"
                                        />
                                        Todos
                                      </label>
                                    )}
                                    {selectableRefs.length > 1 && (
                                      <select
                                        className="text-[10px] border border-slate-300 rounded px-1.5 py-1 bg-white focus:ring-1 focus:ring-emerald-500 outline-none font-semibold text-slate-700"
                                        value={selectedInGrp.length > 0 && selectedInGrp.length <= selectableRefs.length ? String(selectedInGrp.length) : ''}
                                        onChange={(e) => {
                                          const n = parseInt(e.target.value);
                                          const withoutGrp = selectedRecibos.filter(ref => !grpRefs.includes(ref));
                                          if (!isNaN(n) && n > 0) {
                                            setSelectedRecibos([...withoutGrp, ...selectableRefs.slice(0, Math.min(n, selectableRefs.length))]);
                                          } else {
                                            setSelectedRecibos(withoutGrp);
                                          }
                                        }}
                                      >
                                        <option value="">Pagar N meses</option>
                                        {Array.from({ length: selectableRefs.length }, (_, i) => i + 1).map(n => (
                                          <option key={n} value={n}>{n} {n === 1 ? 'mes' : 'meses'}</option>
                                        ))}
                                      </select>
                                    )}
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setExpandedLocales(prev => ({ ...prev, [grp.key]: !prev[grp.key] }))}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 px-2.5 py-1 rounded-lg border border-slate-300 transition-colors"
                                >
                                  {isOpen ? (
                                    <>Ocultar meses <ChevronDown className="w-3.5 h-3.5" /></>
                                  ) : (
                                    <>Ver meses ({grp.recibos.length}) <ChevronRight className="w-3.5 h-3.5" /></>
                                  )}
                                </button>
                              </div>
                            </div>

                            {isOpen && (
                              <div className="p-3 border-t border-slate-200 bg-white space-y-2.5">
                                {grp.multas.length > 0 && (
                                  <div className="space-y-2 pb-2 border-b border-rose-100">
                                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-800 uppercase tracking-wide">
                                      <Gavel className="w-3.5 h-3.5 text-rose-600" />
                                      Multas e Intereses por Mora de {grp.title || `Local ${grpIdx + 1}`}
                                    </div>
                                    {grp.multas.map((s: any) => {
                                      let metaM: any = {};
                                      try { metaM = typeof s.notas === 'string' ? JSON.parse(s.notas) : (s.notas || {}); } catch {}
                                      const checkedM = selectedServicios.includes(s.referencia);
                                      return (
                                        <div
                                          key={s.referencia}
                                          className={`flex items-center justify-between gap-3 p-3 border rounded-lg transition-colors ${
                                            checkedM ? 'bg-rose-50 border-rose-300' : 'hover:bg-rose-50/40 border-rose-200'
                                          }`}
                                        >
                                          <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                                            <input
                                              type="checkbox"
                                              checked={checkedM}
                                              onChange={() => toggleServicio(s.referencia)}
                                              className="w-4 h-4 text-rose-600 rounded border-slate-300 focus:ring-rose-500 shrink-0"
                                            />
                                            <Gavel className="w-4 h-4 text-rose-500 shrink-0" />
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <p className="font-semibold text-sm text-slate-800">{s.descripcion}</p>
                                                {metaM?.monto_mmv > 0 && (
                                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                                    {metaM.monto_mmv} TCMV-BCV
                                                  </span>
                                                )}
                                              </div>
                                              <p className="text-xs text-slate-500">
                                                {s.referencia} • {s.fecha}{metaM?.articulo ? ` • ${metaM.articulo}` : ''}
                                              </p>
                                              {(metaM?.monto_mmv > 0 || metaM?.intereses_bs > 0 || metaM?.titulo_infraccion) && (
                                                <div className="mt-1.5 text-[11px] bg-rose-50/70 border border-rose-200/80 rounded px-2 py-1 space-y-0.5 text-slate-700">
                                                  {metaM?.titulo_infraccion && (
                                                    <div>
                                                      <span className="font-bold text-rose-900">Motivo:</span> {metaM.titulo_infraccion}
                                                      {metaM?.categoria ? ` (${metaM.categoria})` : ''}
                                                    </div>
                                                  )}
                                                  {metaM?.monto_mmv > 0 && (
                                                    <div>
                                                      <span className="font-bold text-slate-800">Sanción base:</span> {metaM.monto_mmv} TCMV-BCV
                                                      {metaM?.meses_mora ? ` (${metaM.meses_mora} mes(es) sancionados)` : ''} ={' '}
                                                      <strong>Bs. {formatBs((parseFloat(String(metaM.monto_mmv)) || 0) * ((customBcvRate && !isNaN(parseFloat(customBcvRate))) ? parseFloat(customBcvRate) : (tcmmv || metaM.tasa_bcv || 0)))}</strong>
                                                    </div>
                                                  )}
                                                  {Number(metaM?.intereses_bs || 0) > 0 && (
                                                    <div>
                                                      <span className="font-bold text-amber-900">Intereses moratorios (Art. 84–86, 59.5% anual BCV):</span>{' '}
                                                      <strong className="text-amber-800">Bs. {formatBs(Number(metaM.intereses_bs))}</strong>
                                                    </div>
                                                  )}
                                                  {metaM?.observaciones && (
                                                    <div className="text-[10px] text-slate-600 italic">{metaM.observaciones}</div>
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          </label>
                                          <div className="flex items-center gap-2.5 shrink-0">
                                            <span className="font-bold text-rose-700 whitespace-nowrap">
                                              Bs. {formatBs(getServicioMonto(s))}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                const masterKey = window.prompt(
                                                  `Para eliminar la multa ${s.referencia} (${foundUser?.Contribuyente || s.contribuyente} - ${grp.title}), ingrese la Clave Master:`
                                                );
                                                if (masterKey === null) return;
                                                if (masterKey.trim() !== 'Omar..') {
                                                  alert('Clave master incorrecta. No autorizado para eliminar multas.');
                                                  return;
                                                }
                                                const notaMotivo = window.prompt(
                                                  `Ingrese la NOTA / MOTIVO de eliminación (obligatorio).`
                                                );
                                                if (notaMotivo === null) return;
                                                const notaTrim = notaMotivo.trim();
                                                if (notaTrim.length < 4) {
                                                  alert('Debe escribir una nota o motivo válido para eliminar la multa.');
                                                  return;
                                                }
                                                const cajero = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Cajero';
                                                const fechaElim = new Date().toISOString();
                                                const nuevasNotas = {
                                                  ...metaM,
                                                  motivo_eliminacion: notaTrim,
                                                  eliminado_por: cajero,
                                                  fecha_eliminacion: fechaElim,
                                                  autorizado_por: 'Clave Master',
                                                };
                                                const { error } = await supabase
                                                  .from('servicios_especiales')
                                                  .update({
                                                    estado: 'Anulado',
                                                    notas: JSON.stringify(nuevasNotas),
                                                  })
                                                  .eq('id', s.id);
                                                if (error) {
                                                  alert('Error eliminando multa: ' + error.message);
                                                  return;
                                                }
                                                setServiciosEsp((prev) => prev.filter((x) => x.id !== s.id));
                                                setSelectedServicios((prev) => prev.filter((r) => r !== s.referencia));
                                                setMultasEliminadas((prev) => [
                                                  { ...s, estado: 'Anulado', notas: JSON.stringify(nuevasNotas) },
                                                  ...prev.filter((x) => x.id !== s.id),
                                                ]);
                                                try {
                                                  await logAudit('ELIMINAR_MULTA_CAJA', {
                                                    cajero,
                                                    autorizado_por: 'Clave Master',
                                                    motivo_eliminacion: notaTrim,
                                                    referencia: s.referencia,
                                                    inmueble: grp.title,
                                                    identidad: foundUser?.Identidad || s.identidad,
                                                    contribuyente: foundUser?.Contribuyente || s.contribuyente,
                                                    monto: getServicioMonto(s),
                                                  });
                                                } catch {}
                                                alert(`Multa ${s.referencia} (${grp.title}) eliminada.\nNota guardada: "${notaTrim}"`);
                                              }}
                                              className="px-2 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                                              title="Eliminar esta multa"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" /> Eliminar
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                                {grp.recibos.length === 0 ? (
                                  <p className="text-xs text-emerald-700 font-medium py-1">Este inmueble está solvente, no posee recibos pendientes.</p>
                                ) : (
                                  grp.recibos.map((r: any) => renderReciboRow(r, true))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* 1. SECCIÓN EXCLUSIVA: CUOTA INICIAL DEL DECRETO / CONVENIO */}
            {cuotas.some(c => c.esInicial) && (
              <div className="bg-white rounded-lg shadow-sm border border-emerald-300 overflow-hidden">
                <div className="bg-emerald-600 px-4 py-3 flex items-center justify-between text-white">
                  <div className="flex items-center gap-2">
                    <Handshake className="w-5 h-5" />
                    <h3 className="font-bold text-sm tracking-wide uppercase">Cuota Inicial del Convenio / Decreto</h3>
                  </div>
                  <span className="text-[11px] bg-emerald-800 px-2 py-0.5 rounded font-semibold">Requerida para activar convenio</span>
                </div>
                <div className="p-4 bg-emerald-50/40">
                  <div className="space-y-2">
                    {cuotas.filter(c => c.esInicial).map((c, i) => (
                      <label key={'ini-' + i} className={`flex items-center justify-between p-3.5 border-2 rounded-lg cursor-pointer transition-colors ${selectedCuotas.find(sc => sc.convId === c.convId && sc.cuotaId === c.cuotaId) ? 'bg-emerald-100/70 border-emerald-500' : 'bg-white hover:bg-emerald-50/50 border-emerald-200'}`}>
                        <div className="flex items-center gap-3">
                          <input 
                            type="checkbox" 
                            checked={!!selectedCuotas.find(sc => sc.convId === c.convId && sc.cuotaId === c.cuotaId)}
                            onChange={() => toggleCuota(c.convId, c.cuotaId)}
                            className="w-5 h-5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold uppercase bg-emerald-700 text-white px-2 py-0.5 rounded">CUOTA INICIAL</span>
                              <p className="font-bold text-sm text-slate-800">{c.numeroConv}</p>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">Fecha límite pactada: {c.fecha}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-extrabold text-base text-emerald-800">{formatBs(getCuotaMonto(c))} Bs</span>
                          <span className="block text-[10px] text-emerald-600 font-semibold">Monto Inicial Acordado</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 2. SECCIÓN: CUOTAS MENSUALES PENDIENTES */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-orange-50 px-4 py-3 border-b border-orange-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Handshake className="w-5 h-5 text-orange-600" />
                  <h3 className="font-bold text-orange-800">Cuotas Mensuales por Pagar</h3>
                </div>
                <span className="text-xs text-orange-600 font-medium">({cuotas.filter(c => !c.esInicial).length} cuotas restantes)</span>
              </div>
              <div className="p-4">
                {cuotas.filter(c => !c.esInicial).length === 0 ? (
                  <p className="text-sm text-slate-500">{cuotas.some(c => c.esInicial) ? 'Solo está pendiente la Cuota Inicial.' : 'No hay cuotas pendientes.'}</p>
                ) : (
                  <div className="space-y-2">
                    {cuotas.filter(c => !c.esInicial).map((c, i) => (
                      <label key={'rest-' + i} className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-colors ${selectedCuotas.find(sc => sc.convId === c.convId && sc.cuotaId === c.cuotaId) ? 'bg-orange-50 border-orange-200' : 'hover:bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center gap-3">
                          <input 
                            type="checkbox" 
                            checked={!!selectedCuotas.find(sc => sc.convId === c.convId && sc.cuotaId === c.cuotaId)}
                            onChange={() => toggleCuota(c.convId, c.cuotaId)}
                            className="w-4 h-4 text-orange-600 rounded border-slate-300 focus:ring-orange-500"
                          />
                          <div>
                            <p className="font-semibold text-sm text-slate-800">{c.numeroConv} - {c.label || `Cuota ${c.cuotaNum || (c.cuotaId + 1)} de ${c.totalCuotas || 1}`}</p>
                            <p className="text-xs text-slate-500">Fecha de Vencimiento: {c.fecha}</p>
                          </div>
                        </div>
                        <span className="font-bold text-orange-700">{formatBs(getCuotaMonto(c))} Bs</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Tala y Poda */}
            {talaPoda.length > 0 && (
              <div className={`bg-white rounded-lg shadow-sm border overflow-hidden ${selectedTalaPoda.length > 0 ? 'border-green-300' : 'border-slate-200'}`}>
                <div className="bg-green-50 px-4 py-3 border-b border-green-200 flex items-center gap-2">
                  <TreePine className="w-5 h-5 text-green-600 flex-shrink-0" />
                  <h3 className="font-bold text-green-800">Servicio de Tala y Poda</h3>
                  <span className="text-xs text-green-600 font-medium">({talaPoda.length})</span>
                </div>
                <div className="p-4 space-y-2">
                  {talaPoda.map((s: any) => (
                    <label key={s.referencia} className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-colors ${selectedTalaPoda.includes(s.referencia) ? 'bg-green-50 border-green-300' : 'hover:bg-slate-50 border-slate-200'}`}>
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selectedTalaPoda.includes(s.referencia)}
                          onChange={() => toggleTalaPoda(s.referencia)}
                          className="w-4 h-4 text-green-600 rounded border-slate-300 focus:ring-green-500"
                        />
                        <TreePine className="w-5 h-5 text-green-600 flex-shrink-0" />
                        <div>
                          <p className="font-semibold text-sm text-slate-800">{s.descripcion || 'Servicio de Tala y Poda'}</p>
                          <p className="text-xs text-slate-500">{s.referencia} • {s.fecha || 'Sin fecha'}</p>
                        </div>
                      </div>
                      <span className="font-bold text-green-700">Bs. {formatBs(getServicioMonto(s))}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Servicios Especiales Pendientes (excluyendo multas que ya tienen su tarjeta roja) */}
            {(() => {
              const soloServicios = serviciosEsp.filter((s) => s.tipo !== 'multa' && !String(s.referencia || '').toUpperCase().startsWith('MULTA-'));
              if (soloServicios.length === 0) return null;
              return (
              <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                <div className="bg-purple-50 px-4 py-3 border-b border-purple-200 flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-purple-600" />
                  <h3 className="font-bold text-purple-800">Servicios Especiales / Extraordinarios Pendientes</h3>
                  <span className="text-xs text-purple-600 font-medium">({soloServicios.length})</span>
                </div>
                <div className="p-4 space-y-2">
                  {soloServicios.map((s) => {
                    const iconMap: Record<string, any> = { especial: Wrench, extraordinario: FlaskConical, inspeccion: ClipboardCheck, visto_bueno: ShieldCheck };
                    const Icon = iconMap[s.tipo] || Wrench;
                    return (
                      <label key={s.referencia} className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-colors ${selectedServicios.includes(s.referencia) ? 'bg-purple-50 border-purple-200' : 'hover:bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center gap-3">
                          <input 
                            type="checkbox"
                            checked={selectedServicios.includes(s.referencia)}
                            onChange={() => toggleServicio(s.referencia)}
                            className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                          />
                          <Icon className="w-4 h-4 text-purple-500 flex-shrink-0" />
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-sm text-slate-800">{s.descripcion}</p>
                              {s.tipo === 'extraordinario' && (() => {
                                const text = (s.descripcion || '') + ' ' + (s.notas || '');
                                const m = text.match(/(\d+)\s*viaje/i);
                                const trips = m ? parseInt(m[1]) || 1 : 1;
                                return (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                    {trips} {trips === 1 ? 'viaje extra' : 'viajes extras'}
                                  </span>
                                );
                              })()}
                            </div>
                            <p className="text-xs text-slate-500">{s.referencia} • {s.fecha}</p>
                          </div>
                        </div>
                        <span className="font-bold text-purple-700">Bs. {formatBs(getServicioMonto(s))}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              );
            })()}

          </div>

          {/* Panel de Pago Disgregado */}
          <div className="bg-slate-50 rounded-lg shadow-sm border border-slate-200 p-6 h-fit sticky top-6">
            <h3 className="font-bold text-slate-800 text-lg mb-4 border-b border-slate-200 pb-2">Resumen de Pago</h3>
            
            <div className="space-y-2 mb-6 text-sm border-b border-slate-200 pb-4">
              <div className="flex justify-between items-center text-slate-600">
                <span>Deuda Total Seleccionada:</span>
                <span className="font-semibold">Bs. {formatBs(totalBs)}</span>
              </div>
              {useSaldoFavor && foundUser?.SaldoFavor > 0 && (
                <div className="flex justify-between items-center text-emerald-600 font-medium">
                  <span>Saldo a Favor Aplicado:</span>
                  <span>- Bs. {formatBs(Math.min(totalBs, foundUser.SaldoFavor))}</span>
                </div>
              )}
              <div className="flex justify-between items-center pt-2">
                <span className="text-slate-800 font-bold text-base">Total Neto a Pagar:</span>
                <span className="text-2xl font-black text-emerald-700">Bs. {formatBs(Math.max(0, totalBs - (useSaldoFavor ? (foundUser?.SaldoFavor || 0) : 0)))}</span>
              </div>
              {paymentMethod === 'Debito' && debitoMontoAutorizado && montoDebito && (
                <div className="flex justify-between items-center text-xs text-amber-700 font-bold pt-1">
                  <span>🔒 Monto Autorizado en Punto:</span>
                  <span>Bs. {formatBs(parseFloat(montoDebito))}</span>
                </div>
              )}
            </div>

            <div className="space-y-4 mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-semibold text-slate-700">Método de Pago</span>
                <label className="flex items-center gap-2 cursor-pointer bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-200 transition-colors">
                  <input type="checkbox" checked={isPagoMultiple} onChange={e => setIsPagoMultiple(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
                  <span className="text-xs font-bold text-slate-700 uppercase">Pago Múltiple</span>
                </label>
              </div>
              
              {isPagoMultiple && (
                <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-xs text-blue-800 font-medium">
                    <strong>Pago Múltiple activado:</strong> Registre la transferencia primero. 
                    El recibo quedará bloqueado hasta que la transferencia sea conciliada (verificada). 
                    Una vez aprobada, el contribuyente podrá cancelar el monto restante con Débito u otro método.
                  </p>
                </div>
              )}
              <label className="block">
                <select 
                  value={paymentMethod}
                  onChange={(e: any) => setPaymentMethod(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  <option value="Debito">Punto de Venta (TD/TC)</option>
                  <option value="Transferencia">Transferencia Bancaria</option>
                  {(foundUser?.SaldoFavor || 0) > 0 && (
                    <option value="Saldo a Favor">💳 Saldo a Favor (Bs. {formatBs(foundUser?.SaldoFavor || 0)})</option>
                  )}
                  </select>
                  {(!bancosVenezuela.includes(banco) && banco !== '' || banco === 'Otro') && (
                    <input 
                      type="text" 
                      placeholder="Escriba el nombre del banco" 
                      value={banco === 'Otro' ? '' : banco}
                      onChange={(e) => setBanco(e.target.value)}
                      className="mt-2 w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                      required
                    />
                  )}
              </label>

                  {['Debito'].includes(paymentMethod) && (
                    <div className="mt-4 space-y-3">
                      {(() => {
                        const netoAutoDeb = Math.max(0, totalBs - (useSaldoFavor ? Math.min(totalBs, foundUser?.SaldoFavor || 0) : 0));
                        const montoDebNum = montoDebito ? parseFloat(montoDebito) : netoAutoDeb;
                        return (
                          <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">
                                Monto a Cobrar por Punto (Bs.)
                              </span>
                              {debitoMontoAutorizado && montoDebito && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                  🔒 Autorizado (Master)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <div className={`flex-1 px-3 py-2 rounded border text-sm font-black ${debitoMontoAutorizado && montoDebito ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-100 border-slate-200 text-slate-800'}`}>
                                Bs. {formatBs(debitoMontoAutorizado && montoDebito ? montoDebNum : netoAutoDeb)}
                              </div>
                              <button
                                type="button"
                                disabled={totalBs <= 0}
                                onClick={() => {
                                  setTempMontoDebito((debitoMontoAutorizado && montoDebito) ? montoDebito : netoAutoDeb.toFixed(2));
                                  setDebitoMasterPass('');
                                  setDebitoAuthError('');
                                  setShowDebitoMontoModal(true);
                                }}
                                className="px-3 py-2 rounded bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold transition-colors whitespace-nowrap"
                              >
                                {debitoMontoAutorizado && montoDebito ? '✏️ Cambiar' : '🔒 Editar Monto'}
                              </button>
                              {debitoMontoAutorizado && montoDebito && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMontoDebito('');
                                    setDebitoMontoAutorizado(false);
                                    setDebitoMontoNota('');
                                  }}
                                  className="px-2.5 py-2 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition-colors"
                                  title="Restaurar monto automático"
                                >
                                  ↺ Restaurar
                                </button>
                              )}
                            </div>
                            {debitoMontoAutorizado && montoDebito && montoDebNum < netoAutoDeb - 0.01 && (
                              <p className="text-[11px] font-semibold text-orange-600">
                                * Es un ABONO PARCIAL. Quedará saldo pendiente de Bs. {formatBs(netoAutoDeb - montoDebNum)}.
                              </p>
                            )}
                            {debitoMontoAutorizado && montoDebito && montoDebNum > netoAutoDeb + 0.01 && (
                              <p className="text-[11px] font-semibold text-blue-600">
                                * Se generará un Saldo a Favor de Bs. {formatBs(montoDebNum - netoAutoDeb)}.
                              </p>
                            )}
                          </div>
                        );
                      })()}
                      <label className="block">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Fecha de Transacción <span className="text-red-500">*</span></span>
                        <input
                          type="date"
                          value={fechaTransaccion}
                          onChange={(e) => setFechaTransaccion(e.target.value)}
                          className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Número de Comprobante / Referencia <span className="text-red-500">*</span> (máx. 8 dígitos)</span>
                        <input 
                          type="text" 
                          value={referenciaDebito} 
                          onChange={e => {
                            const val = e.target.value.replace(/\D/g, '').slice(0, 8);
                            setReferenciaDebito(val);
                          }}
                          maxLength={8}
                          placeholder="Ej. 00012345" 
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white transition-all font-medium text-slate-700"
                        />
                        <span className="text-[10px] text-slate-400">{referenciaDebito.length}/8 dígitos</span>
                      </label>
                    </div>
                  )}

                  {['Transferencia'].includes(paymentMethod) && (
                <div className="space-y-3 bg-white p-3 rounded border border-slate-200">
                  {isPagoMultiple ? (
                    /* UI PARA PAGO MÚLTIPLE CON VARIAS TRANSFERENCIAS */
                    <div className="space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                        <span className="text-xs font-bold text-slate-700 uppercase">Transferencias del Pago Múltiple ({transferenciasMultiples.length})</span>
                        <button
                          type="button"
                          onClick={() => {
                            const currentSum = transferenciasMultiples.reduce((acc, x) => acc + (parseFloat(x.monto) || 0), 0);
                            const req = Math.max(0, totalBs - (useSaldoFavor ? (foundUser?.SaldoFavor || 0) : 0));
                            const remaining = Math.max(0, req - currentSum);
                            setTransferenciasMultiples(prev => [
                              ...prev,
                              {
                                id: String(Date.now()),
                                banco: 'Banesco',
                                referencia: '',
                                monto: remaining > 0 ? remaining.toFixed(2) : '',
                                fecha: new Date().toISOString().split('T')[0],
                                comprobante: null
                              }
                            ]);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-1 rounded transition-colors shadow-sm"
                        >
                          + Agregar otra transferencia
                        </button>
                      </div>

                      {transferenciasMultiples.map((t, idx) => (
                        <div key={t.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 relative">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-800">Transferencia #{idx + 1}</span>
                            {transferenciasMultiples.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTransferenciasMultiples(prev => prev.filter(x => x.id !== t.id));
                                }}
                                className="text-red-500 hover:text-red-700 text-xs font-bold px-2 py-0.5 rounded hover:bg-red-50"
                              >
                                ✕ Eliminar
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Fecha</span>
                              <input
                                type="date"
                                value={t.fecha}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setTransferenciasMultiples(prev => prev.map(x => x.id === t.id ? { ...x, fecha: val } : x));
                                }}
                                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white focus:ring-1 focus:ring-emerald-500 outline-none"
                              />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Banco</span>
                              <select
                                value={t.banco}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setTransferenciasMultiples(prev => prev.map(x => x.id === t.id ? { ...x, banco: val } : x));
                                }}
                                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white focus:ring-1 focus:ring-emerald-500 outline-none"
                              >
                                <option value="" disabled>Seleccione...</option>
                                {bancosVenezuela.map(b => (
                                  <option key={b} value={b}>{b}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <div className="flex justify-between items-center mb-1">
                                <span className="text-[10px] font-bold text-slate-500 uppercase">Referencia (8 dígitos)</span>
                                <span className={`text-[9px] font-bold ${(t.referencia || '').length === 8 ? 'text-emerald-600' : 'text-slate-400'}`}>{(t.referencia || '').length}/8 dígitos</span>
                              </div>
                              <input
                                type="text"
                                placeholder="Ej: 12345678"
                                value={t.referencia}
                                onChange={async (e) => {
                                  const val = e.target.value.replace(/\D/g, '').slice(0, 8);
                                  setTransferenciasMultiples(prev => prev.map(x => x.id === t.id ? { ...x, referencia: val, dupWarning: '' } : x));
                                  if (val.length === 8) {
                                    const { data } = await supabase.from('pagos_reportados').select('id, estado').eq('referencia', val).not('estado', 'in', '("Rechazado","Anulado")').limit(1);
                                    if (data && data.length > 0) {
                                      setTransferenciasMultiples(prev => prev.map(x => x.id === t.id ? { ...x, dupWarning: '⚠️ Referencia ya registrada en el sistema' } : x));
                                    }
                                  }
                                }}
                                maxLength={8}
                                className={`w-full border rounded px-2.5 py-1.5 text-xs bg-white focus:ring-1 outline-none font-mono tracking-wider ${t.dupWarning ? 'border-red-400 bg-red-50' : 'border-slate-300 focus:ring-emerald-500'}`}
                              />
                              {t.dupWarning && <p className="text-[9px] text-red-600 font-bold mt-0.5">{t.dupWarning}</p>}
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Monto Pagado (Bs)</span>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Ej: 261339.15"
                                value={t.monto}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setTransferenciasMultiples(prev => prev.map(x => x.id === t.id ? { ...x, monto: val } : x));
                                }}
                                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 outline-none"
                              />
                            </div>
                          </div>

                            {/* Comprobante Individual por Transferencia */}
                            <div className="pt-2 border-t border-slate-200">
                              <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                                Comprobante de Pago #{idx + 1} <span className="text-red-500">*</span>
                              </span>
                              <div className="border border-dashed border-slate-300 bg-white rounded-lg p-2.5 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-50 transition-colors relative">
                                <input
                                  type="file"
                                  accept="image/*,.pdf"
                                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                  onChange={(e) => {
                                    if (e.target.files && e.target.files[0]) {
                                      const file = e.target.files[0];
                                      setTransferenciasMultiples(prev => prev.map(x => x.id === t.id ? { ...x, comprobante: file } : x));
                                    }
                                  }}
                                />
                                {t.comprobante ? (
                                  <div className="flex items-center gap-2 text-emerald-700">
                                    <span className="text-xs font-bold truncate max-w-[220px]">📎 {t.comprobante.name}</span>
                                    <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded">Adjuntado</span>
                                  </div>
                                ) : (
                                  <div className="text-center">
                                    <span className="text-xs font-semibold text-slate-600 block">📁 Adjuntar comprobante para Transf. #{idx + 1}</span>
                                    <span className="text-[9px] text-slate-400">JPG, PNG o PDF</span>
                                  </div>
                                )}
                              </div>
                            </div>
                        </div>
                      ))}

                      {/* Resumen de totales de múltiples transferencias con cálculo dinámico */}
                      {(() => {
                        const sumT = transferenciasMultiples.reduce((acc, t) => acc + (parseFloat(t.monto) || 0), 0);
                        const reqT = Math.max(0, totalBs - (useSaldoFavor ? foundUser?.SaldoFavor || 0 : 0));
                        const diff = sumT - reqT;
                        const restante = Math.max(0, reqT - sumT);

                        return (
                          <div className="p-3.5 bg-gradient-to-br from-indigo-50 to-slate-50 border-2 border-indigo-200 rounded-xl text-xs space-y-2 shadow-sm">
                            <div className="flex justify-between items-center text-slate-700 font-medium">
                              <span>Total Requerido a Pagar:</span>
                              <span className="font-extrabold text-sm text-slate-900">Bs. {formatBs(reqT)}</span>
                            </div>
                            <div className="flex justify-between items-center font-bold text-indigo-900">
                              <span>Total Transferencias Abonado ({transferenciasMultiples.length}):</span>
                              <span className="text-sm text-indigo-700">Bs. {formatBs(sumT)}</span>
                            </div>

                            {/* Alerta de Monto Restante por Cubrir */}
                            {restante > 0.01 && (
                              <div className="flex items-center justify-between p-2 bg-amber-50 border border-amber-300 rounded-lg text-amber-900 font-bold">
                                <span>⚠️ Resta por Pagar:</span>
                                <span className="text-sm font-black text-amber-700">Bs. {formatBs(restante)}</span>
                              </div>
                            )}

                            {/* Saldo a Favor o Pago Completo */}
                            {diff > 0.01 && (
                              <div className="flex items-center justify-between p-2 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 font-bold">
                                <span>✅ Excedente (Saldo a Favor):</span>
                                <span className="text-sm font-black text-emerald-700">+ Bs. {formatBs(diff)}</span>
                              </div>
                            )}

                            {Math.abs(diff) <= 0.01 && sumT > 0 && (
                              <div className="p-2 bg-emerald-100/70 border border-emerald-400 rounded-lg text-center text-emerald-800 font-bold">
                                ✅ Monto cubierto exactamente al 100% (Bs. 0,00 de diferencia)
                              </div>
                            )}

                            <div className="flex justify-between font-bold pt-2 border-t border-indigo-200 text-slate-700">
                              <span>Diferencia Neta:</span>
                              <span className={diff > 0.01 ? 'text-emerald-700 font-black' : diff < -0.01 ? 'text-orange-700 font-black' : 'text-slate-700'}>
                                {diff > 0.01 ? `+ Bs. ${formatBs(diff)} (A Favor)` : diff < -0.01 ? `- Bs. ${formatBs(Math.abs(diff))} (Faltante)` : 'Bs. 0,00 (Exacto)'}
                              </span>
                            </div>

                            {/* Botón rápido para auto-completar el monto restante en la última transferencia si está vacía */}
                            {restante > 0.01 && transferenciasMultiples.some(t => !t.monto || parseFloat(t.monto) <= 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const emptyIdx = transferenciasMultiples.findIndex(t => !t.monto || parseFloat(t.monto) <= 0);
                                  if (emptyIdx !== -1) {
                                    setTransferenciasMultiples(prev => prev.map((x, idx) => idx === emptyIdx ? { ...x, monto: restante.toFixed(2) } : x));
                                  }
                                }}
                                className="w-full mt-1 bg-amber-500 hover:bg-amber-600 text-white font-bold py-1.5 px-3 rounded-lg text-[11px] transition-colors shadow-sm"
                              >
                                ⚡ Colocar Bs. {formatBs(restante)} en la transferencia pendiente
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    /* UI PARA TRANSFERENCIA INDIVIDUAL */
                    <>
                      <label className="block">
                        <span className="text-xs font-semibold text-slate-600 mb-1 block">Fecha de Transacción</span>
                        <input
                          type="date"
                          value={fechaTransaccion}
                          onChange={(e) => setFechaTransaccion(e.target.value)}
                          className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-semibold text-slate-600 mb-1 block">Banco Emisor</span>
                        <select
                          value={bancosVenezuela.includes(banco) ? banco : (banco ? 'Otro' : '')}
                          onChange={(e) => setBanco(e.target.value === 'Otro' ? 'Otro' : e.target.value)}
                          className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                        >
                          <option value="" disabled>Seleccione un Banco...</option>
                          {bancosVenezuela.map(b => (
                            <option key={b} value={b}>{b}</option>
                          ))}
                        </select>
                      {(!bancosVenezuela.includes(banco) && banco !== '' || banco === 'Otro') && (
                        <input 
                          type="text" 
                          placeholder="Escriba el nombre del banco" 
                          value={banco === 'Otro' ? '' : banco}
                          onChange={(e) => setBanco(e.target.value)}
                          className="mt-2 w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                          required
                        />
                      )}
                      </label>
                      <label className="block">
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-xs font-semibold text-slate-600">Referencia de Transferencia (8 dígitos)</span>
                          <span className={`text-[10px] font-bold ${referencia.length === 8 ? 'text-emerald-600' : 'text-slate-400'}`}>{referencia.length}/8 dígitos</span>
                        </div>
                        <input 
                          type="text" 
                          placeholder="Ej: 12345678"
                          value={referencia}
                          onChange={async (e) => {
                            const val = e.target.value.replace(/\D/g, '').slice(0, 8);
                            setReferencia(val);
                            setDupRefWarning('');
                            if (val.length === 8) {
                              const { data } = await supabase.from('pagos_reportados').select('id, estado').eq('referencia', val).not('estado', 'in', '("Rechazado","Anulado")').limit(1);
                              if (data && data.length > 0) setDupRefWarning(`⚠️ Esta referencia "${val}" ya fue registrada antes.`);
                            }
                          }}
                          maxLength={8}
                          className={`w-full border rounded px-3 py-2 text-sm focus:ring-2 outline-none font-mono tracking-wider ${dupRefWarning ? 'border-red-400 focus:ring-red-400 bg-red-50' : 'border-slate-300 focus:ring-emerald-500'}`}
                        />
                        {dupRefWarning && <p className="text-[10px] text-red-600 font-bold mt-1">{dupRefWarning}</p>}
                      </label>
                      <label className="block">
                        <span className="text-xs font-semibold text-slate-600 mb-1 block">Monto Total Pagado (Bs)</span>
                        <input 
                          type="number" 
                          step="0.01"
                          placeholder="Ej: 500.00"
                          value={montoTransferido}
                          onChange={(e) => setMontoTransferido(e.target.value)}
                          className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                        {parseFloat(montoTransferido) > Math.max(0, totalBs - (useSaldoFavor ? foundUser?.SaldoFavor || 0 : 0)) && (
                          <p className="text-[10px] text-emerald-600 mt-1 font-bold">
                            * Se generará un saldo a favor de Bs. {formatBs(parseFloat(montoTransferido) - Math.max(0, totalBs - (useSaldoFavor ? foundUser?.SaldoFavor || 0 : 0)))}
                          </p>
                        )}
                        {(parseFloat(montoTransferido) > 0 && parseFloat(montoTransferido) < Math.max(0, totalBs - (useSaldoFavor ? foundUser?.SaldoFavor || 0 : 0))) && (
                          <p className="text-[10px] text-orange-600 mt-1 font-bold">
                            * Es un ABONO. Quedará un saldo pendiente de Bs. {formatBs(Math.max(0, totalBs - (useSaldoFavor ? foundUser?.SaldoFavor || 0 : 0)) - parseFloat(montoTransferido))}
                          </p>
                        )}
                      </label>
                    </>
                  )}

                  {/* Comprobante de Pago (solo si es transferencia individual) */}
                  {!isPagoMultiple && (
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-600 mb-1 block">Comprobante de Pago <span className="text-red-500">*</span></span>
                    <div className="border-2 border-dashed border-slate-300 bg-slate-50 rounded-lg p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-100 transition-colors relative">
                      <input 
                        type="file" 
                        accept="image/*,.pdf"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            setComprobante(e.target.files[0]);
                          }
                        }}
                      />
                      {comprobante ? (
                        <div className="text-center">
                          <span className="text-sm font-semibold text-emerald-600 truncate max-w-full block px-2">{comprobante.name}</span>
                          <span className="text-[10px] text-slate-500 mt-1 block">Haz clic para cambiar el archivo</span>
                        </div>
                      ) : (
                        <div className="text-center">
                          <span className="text-sm font-medium text-slate-700 block">Haz clic para adjuntar comprobante</span>
                          <span className="text-[10px] text-slate-500 mt-1 block">Formatos: JPG, PNG, PDF</span>
                        </div>
                      )}
                    </div>
                  </label>
                  )}
                </div>
              )}
            </div>

            <button 
              onClick={handlePayment}
              disabled={isProcessing || totalBs <= 0}
              className="w-full bg-slate-800 text-white py-3 rounded-lg font-bold hover:bg-slate-900 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              <CreditCard className="w-5 h-5" /> 
              {isProcessing ? 'Procesando...' : 'Verificar y Pagar'}
            </button>

            {/* Historial de pagos de la sesión */}
            {sessionPagos.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-200">
                <p className="text-xs font-bold text-slate-600 uppercase tracking-wide mb-2">Pagos de esta sesión ({sessionPagos.length})</p>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {sessionPagos.map((p, i) => (
                    <div key={i} className="flex justify-between items-start text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      <div>
                        <div className="font-bold text-slate-700 truncate max-w-[180px]">{p.contribuyente}</div>
                        {p.inmueble && <div className="text-slate-500 font-medium">{p.inmueble}</div>}
                        <div className="text-slate-500">{p.metodo} · {p.hora}</div>
                        {p.referencia && <div className="text-slate-400">Ref: {p.referencia}</div>}
                        {p.esAbono && <span className="text-orange-600 font-semibold">Abono</span>}
                        {p.saldoFavor > 0 && <div className="text-blue-600">+Saldo favor: Bs. {formatBs(p.saldoFavor)}</div>}
                      </div>
                      <div className="font-black text-emerald-700 text-sm">Bs. {formatBs(p.monto)}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-right text-xs font-bold text-slate-700">
                  Total sesión: <span className="text-emerald-700">Bs. {formatBs(sessionPagos.reduce((s, p) => s + p.monto, 0))}</span>
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      )}
      </div>
      )}

      {/* ── Modal de Confirmación de Pago ── */}
      {isConfirmModalOpen && confirmPayload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-slate-800 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-white font-black text-lg">Confirmar Pago</h3>
                <p className="text-slate-400 text-xs mt-0.5">Verifique los datos antes de procesar</p>
              </div>
              <button onClick={() => { setIsConfirmModalOpen(false); setConfirmPayload(null); }} className="text-slate-400 hover:text-white text-2xl font-bold leading-none">&times;</button>
            </div>

            <div className="p-6 space-y-3">
              {/* Contribuyente */}
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Contribuyente</p>
                <p className="font-black text-slate-800 text-sm">{foundUser?.Contribuyente}</p>
                <p className="text-slate-500 text-xs">{foundUser?.Identidad}</p>
              </div>

              {/* Recibos seleccionados */}
              {confirmPayload.recibosSeleccionados?.length > 0 && (
                <div>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Recibos a saldar</p>
                  <div className="space-y-1">
                    {confirmPayload.recibosSeleccionados.map((ref: string) => {
                      const f = recibos.find((r: any) => r.referencia === ref);
                      return (
                        <div key={ref} className="flex justify-between text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5">
                          <span className="text-slate-600 font-medium">{ref}</span>
                          <span className="font-bold text-slate-800">Bs. {formatBs(getReciboMonto(f))}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Método y referencia */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-blue-50 rounded-xl p-3">
                  <p className="text-[10px] font-bold text-blue-400 uppercase">Método</p>
                  <p className="font-bold text-blue-800 text-sm mt-0.5">{paymentMethod}</p>
                </div>
                <div className="bg-blue-50 rounded-xl p-3">
                  <p className="text-[10px] font-bold text-blue-400 uppercase">Fecha</p>
                  <p className="font-bold text-blue-800 text-sm mt-0.5">{fechaTransaccion}</p>
                </div>
              </div>

              {(referenciaDebito || referencia) && (
                <div className="bg-amber-50 rounded-xl p-3">
                  <p className="text-[10px] font-bold text-amber-500 uppercase">N° Referencia / Comprobante</p>
                  <p className="font-black text-amber-800 text-base tracking-widest">{referenciaDebito || referencia}</p>
                </div>
              )}

              {confirmPayload.descuentoSaldoFavor > 0 && (
                <div className="flex justify-between text-xs text-slate-600 px-1">
                  <span>Descuento saldo a favor:</span>
                  <span className="font-bold text-green-600">- Bs. {formatBs(confirmPayload.descuentoSaldoFavor)}</span>
                </div>
              )}

              {confirmPayload.esAbono && (
                <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 text-xs text-orange-700 font-semibold">
                  ⚠️ Pago parcial (abono). Quedará saldo pendiente de Bs. {formatBs(Math.max(0, confirmPayload.finalTotal - confirmPayload.montoReal))}
                </div>
              )}

              {confirmPayload.saldoAFavorNuevo > 0 && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-700 font-semibold">
                  💳 Se generará Saldo a Favor de Bs. {formatBs(confirmPayload.saldoAFavorNuevo)}
                </div>
              )}

              {/* Total */}
              <div className="bg-emerald-600 rounded-xl p-4 flex justify-between items-center">
                <span className="text-white font-bold text-sm">TOTAL A PAGAR</span>
                <span className="text-white font-black text-2xl">Bs. {formatBs(confirmPayload.montoReal)}</span>
              </div>
            </div>

            <div className="px-6 pb-6 flex gap-3">
              <button
                onClick={() => { setIsConfirmModalOpen(false); setConfirmPayload(null); }}
                className="flex-1 py-3 border-2 border-slate-200 text-slate-600 font-bold rounded-xl hover:bg-slate-50 transition-colors"
              >Cancelar</button>
              <button
                onClick={handleConfirmAndPay}
                disabled={isProcessing}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                {isProcessing ? 'Procesando...' : 'Procesar Pago'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nota Manual */}
      {isNotaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 rounded-t-lg">
              <h3 className="font-bold text-slate-800">Generar Nota de Crédito Manual</h3>
              <button onClick={() => setIsNotaModalOpen(false)} className="text-slate-500 hover:text-slate-700 font-bold">&times;</button>
            </div>
            <div className="p-6 space-y-4">
              {notaAuthError && (
                <div className="p-2.5 bg-red-50 text-red-700 text-xs font-bold rounded border border-red-200 text-center">
                  ⚠️ {notaAuthError}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Monto (Bs) *</label>
                <input 
                  type="number" step="0.01" 
                  value={notaManualMonto} onChange={e => setNotaManualMonto(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-800"
                  placeholder="Ej. 1000.00"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Motivo / Referencia Origen *</label>
                <input 
                  type="text" 
                  value={notaManualRef} onChange={e => setNotaManualRef(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  placeholder="Ej. Transferencia no facturada #12345678"
                />
              </div>
              <div className="bg-amber-50 p-3 rounded-lg border border-amber-200">
                <label className="block text-xs font-bold text-amber-900 mb-1">🔒 Clave Master de Autorización (Omar..) *</label>
                <input 
                  type="password" 
                  value={notaManualPassword} onChange={e => { setNotaManualPassword(e.target.value); setNotaAuthError(''); }}
                  className="w-full border border-amber-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-amber-500 outline-none bg-white font-mono"
                  placeholder="Ingrese la clave master"
                />
                <p className="text-[10px] text-amber-700 mt-1">Se requiere la clave master para asentar cualquier nota de crédito o saldo a favor manual.</p>
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-lg flex justify-end gap-3">
              <button onClick={() => setIsNotaModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200 rounded">Cancelar</button>
              <button onClick={handleCrearNotaManual} className="px-4 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded shadow-sm">Generar Nota</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cambio Tasa BCV */}
      {showRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-slate-800">Modificar Tasa BCV (Autorización)</h3>
              <button onClick={() => setShowRateModal(false)} className="text-slate-500 hover:text-slate-700 font-bold">&times;</button>
            </div>
            <form onSubmit={handleAuthorizeRateChange} className="p-6 space-y-4">
              <p className="text-sm text-slate-600 mb-2">Por favor ingresa tu contraseña de administrador, agrega una nota. Si no posees contraseña comunícate con el administrador.</p>
              {rateAuthError && (
                <div className="p-2 bg-red-50 text-red-600 text-xs font-semibold rounded border border-red-200 text-center">
                  {rateAuthError}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nueva Tasa BCV</label>
                <input 
                  type="number" step="0.01" 
                  value={tempBcvRate} 
                  onChange={e => setTempBcvRate(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none font-bold"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Contraseña de Administrador</label>
                <input 
                  type="password" 
                  value={adminPassword} 
                  onChange={e => setAdminPassword(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  placeholder="********"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nota / Motivo del Cambio</label>
                <textarea 
                  value={rateNote} 
                  onChange={e => setRateNote(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none resize-none"
                  rows={2}
                  placeholder="Justifique el cambio de tasa..."
                  required
                />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button type="button" onClick={() => setShowRateModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200 rounded">Cancelar</button>
                <button type="submit" disabled={isAuthorizing} className="px-4 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded shadow-sm disabled:opacity-70">
                  {isAuthorizing ? 'Validando...' : 'Autorizar y Aplicar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL RECIBO AUTOMÁTICO POST-PAGO ── */}

      {/* MODAL COBRAR MES ANTERIOR / RETROACTIVO */}
      {modalMesAnterior && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <span>📅</span>
                Cobrar Mes Anterior / Período Retroactivo
              </h3>
              <button onClick={() => setModalMesAnterior(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={18} />
              </button>
            </div>

            <div className="py-4 space-y-4">
              <p className="text-xs text-slate-600">
                Seleccione el año y mes anterior que desea cobrar para el contribuyente <strong>{foundUser?.Contribuyente}</strong>:
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Año</label>
                  <select
                    value={mesAnteriorAnio}
                    onChange={e => setMesAnteriorAnio(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white font-medium"
                  >
                    <option value="2026">2026</option>
                    <option value="2025">2025</option>
                    <option value="2024">2024</option>
                    <option value="2023">2023</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Mes</label>
                  <select
                    value={mesAnteriorMes}
                    onChange={e => setMesAnteriorMes(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white font-medium"
                  >
                    <option value="01">Enero</option>
                    <option value="02">Febrero</option>
                    <option value="03">Marzo</option>
                    <option value="04">Abril</option>
                    <option value="05">Mayo</option>
                    <option value="06">Junio</option>
                    <option value="07">Julio</option>
                    <option value="08">Agosto</option>
                    <option value="09">Septiembre</option>
                    <option value="10">Octubre</option>
                    <option value="11">Noviembre</option>
                    <option value="12">Diciembre</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Monto a Cobrar (Bs) — Opcional
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Dejar en blanco para cálculo automático"
                  value={mesAnteriorMonto}
                  onChange={e => setMesAnteriorMonto(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-sm font-mono"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">Si no ingresa monto, el sistema calculará según la ordenanza y tasa BCV actual.</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalMesAnterior(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isAddingRetro}
                onClick={handleAgregarMesAnterior}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm disabled:opacity-50"
              >
                {isAddingRetro ? 'Agregando...' : 'Agregar Período a Cobrar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {reciboData && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center overflow-y-auto py-6 px-2 print:bg-white print:items-start print:py-0">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full print:shadow-none print:rounded-none">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 rounded-t-xl print:hidden">
              <div className="flex items-center gap-3">
                <CheckCircle className="w-6 h-6 text-emerald-600" />
                <span className="text-slate-800 font-bold text-lg">¡Pago Procesado! — Recibo</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 rounded-lg text-sm transition-colors"
                >
                  <Printer className="w-4 h-4" /> Imprimir
                </button>
                <button
                  onClick={() => setReciboData(null)}
                  className="flex items-center gap-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold px-4 py-2 rounded-lg text-sm transition-colors"
                >
                  <X className="w-4 h-4" /> Cerrar
                </button>
              </div>
            </div>
            <div className="p-4">
              {Array.isArray(reciboData)
                ? reciboData.map((rd: any, idx: number) => (
                    <div key={idx} className={idx > 0 ? 'mt-6 pt-6 border-t border-slate-200' : ''}>
                      {reciboData.length > 1 && (
                        <div className="text-xs font-bold text-slate-500 uppercase mb-2">Recibo {idx + 1} de {reciboData.length} — Inmueble: {rd.codContribuyente}</div>
                      )}
                      <ReciboImprimible data={rd} />
                    </div>
                  ))
                : <ReciboImprimible data={reciboData} />
              }
            </div>
          </div>
        </div>
      )}

      {/* Modal de Autorización con Clave Master para Editar Monto en Punto de Venta */}
      {showDebitoMontoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-slate-800 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-white font-black text-base">🔒 Editar Monto por Punto de Venta</h3>
                <p className="text-slate-400 text-xs mt-0.5">Requiere autorización con Clave Master</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowDebitoMontoModal(false);
                  setDebitoMasterPass('');
                  setDebitoAuthError('');
                }}
                className="text-slate-400 hover:text-white text-2xl font-bold leading-none"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleAuthorizeDebitoMonto} className="p-6 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex justify-between items-center text-xs">
                <span className="text-slate-600 font-semibold">Monto Automático Calculado:</span>
                <span className="font-black text-slate-800">
                  Bs. {formatBs(Math.max(0, totalBs - (useSaldoFavor ? Math.min(totalBs, foundUser?.SaldoFavor || 0) : 0)))}
                </span>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Nuevo Monto por Punto (Bs.) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={tempMontoDebito}
                  onChange={(e) => setTempMontoDebito(e.target.value.replace(/[^0-9.,]/g, ''))}
                  placeholder="Ej. 1500.00"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Motivo / Observación (opcional)
                </label>
                <input
                  type="text"
                  value={debitoMontoNota}
                  onChange={(e) => setDebitoMontoNota(e.target.value)}
                  placeholder="Ej. Abono parcial autorizado por gerencia"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-700 focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-amber-900 uppercase mb-1">
                  🔒 Clave Master <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  value={debitoMasterPass}
                  onChange={(e) => setDebitoMasterPass(e.target.value)}
                  placeholder="Ingrese la Clave Master"
                  className="w-full border border-amber-300 bg-amber-50/40 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-500 outline-none"
                  required
                />
              </div>
              {debitoAuthError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-semibold">
                  {debitoAuthError}
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDebitoMontoModal(false);
                    setDebitoMasterPass('');
                    setDebitoAuthError('');
                  }}
                  className="flex-1 py-2.5 border border-slate-300 text-slate-700 font-bold rounded-lg text-sm hover:bg-slate-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-sm transition-colors"
                >
                  Autorizar Monto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Selección y Desglose de Unidades de Condominio con Clave Master */}
      {isCondoIndividualModalOpen && foundUser && (
        <CondoSelectorModal
          isOpen={isCondoIndividualModalOpen}
          onClose={() => setIsCondoIndividualModalOpen(false)}
          condominio={(() => {
            const matched = inmuebles.find((i: any) => i.identidad === foundUser.Identidad) || {
              id: foundUser.id || 0,
              contribuyente: foundUser.Contribuyente,
              identidad: foundUser.Identidad,
              cod_cont: foundUser.cod_cont,
              cant_inmuebles: foundUser.cant_inmuebles || 1,
              saldo: foundUser.Saldo || 0,
              mmv_mes: foundUser.mmv_mes || 0,
              direccion: foundUser.Direccion || ''
            };
            return matched;
          })()}
          currentBcvRate={currentBcvRate}
          onSelectUnidad={(unidad) => {
            // Configurar la caja para cobrar directamente la cuota individual
            setActiveCondoUnidad(unidad);
            setUseSaldoFavor(false); // Bloquear saldo a favor en pagos individuales
            
            // Generar recibo virtual de caja por el monto exacto de la cuota oficial (3.00 MMV * BCV)
            const cuotaBs = unidad.cuotaMesBs;
            const refVirtual = `APTO-${unidad.numero_unidad.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now().toString().slice(-4)}`;
            
            const reciboUnidad = {
              referencia: refVirtual,
              monto: cuotaBs,
              emision: new Date().toISOString().split('T')[0],
              vencimiento: new Date().toISOString().split('T')[0],
              estado: 'Pendiente',
              descripcion: `Cuota Mensual Aseo: ${unidad.numero_unidad} (${unidad.condominioNombre})`,
              concepto: `Pago Individual: ${unidad.numero_unidad} - Propietario: ${unidad.propietario} (${unidad.cedula_rif})`,
              isUnidadCondo: true,
              unidadData: unidad
            };

            setRecibos([reciboUnidad]);
            setSelectedRecibos([refVirtual]);
            setTotalBs(cuotaBs);
            setMontoDebito(cuotaBs.toFixed(2));
            setDebitoMontoAutorizado(true);
            setMontoTransferido(cuotaBs.toFixed(2));
          }}
        />
      )}
    </div>
  );
}
