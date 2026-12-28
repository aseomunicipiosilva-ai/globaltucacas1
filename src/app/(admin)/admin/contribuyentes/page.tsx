'use client';
import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { DataTable } from '@/components/DataTable';
import { useAppContext } from '@/store/AppContext';
import { Users, Save, ArrowLeft, Plus, Building, Home as HomeIcon, MapPin, Edit, Edit2, DollarSign, Handshake, Eye, X, CheckCircle, Calculator, AlertCircle, Download, FileText, Trash2, Power, Calendar, Filter, QrCode, Gavel } from 'lucide-react';
import { generarSolvenciaPDF } from '@/lib/pdfGenerator';
import { ordenanzaData } from '@/data/ordenanza';
import { formatDireccionPrecisa } from '@/lib/geoUtils';
import Select from 'react-select';
import dynamic from 'next/dynamic';
import { UnidadesModal } from '@/components/UnidadesModal';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import * as XLSX from 'xlsx';

const todasLasActividades = [...ordenanzaData.actividadesComerciales, ...ordenanzaData.actividadesIndustriales];

const MapPicker = dynamic(() => import('@/components/MapPicker'), { ssr: false });
import { DebtAdjustmentModal } from '@/components/DebtAdjustmentModal';

import { logos } from '@/lib/logosBase64';
import { exportToExcelWithLogos } from '@/lib/excelExport';
import { createClient } from '@supabase/supabase-js';
import { logAudit } from '@/lib/audit';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseAnonKey);


const MESES_LISTA = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

const getFacturaYearMonth = (f: any): { year: number; month: number } => {
  if (f.emision) {
    const parts = f.emision.split('-');
    if (parts.length >= 2) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12) {
        return { year: y, month: m };
      }
    }
  }
  if (f.referencia) {
    const parts = f.referencia.split('-');
    if (parts.length >= 5) {
      const m = parseInt(parts[parts.length - 2], 10);
      const y = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12) {
        return { year: y, month: m };
      }
    }
  }
  return { year: new Date().getFullYear(), month: 1 };
};

const formatPeriodoLabel = (desdeM: number, hastaM: number, anio: number, modo: 'todos' | 'rango') => {
  if (modo === 'todos') return 'HISTÓRICO ACUMULADO (TODOS LOS PERÍODOS)';
  if (desdeM === hastaM) return `${MESES_LISTA[desdeM - 1]} ${anio}`;
  return `${MESES_LISTA[desdeM - 1]} A ${MESES_LISTA[hastaM - 1]} ${anio}`;
};


const calcularPeriodoDeudas = (facturas: any[]): string => {
  if (!facturas || facturas.length === 0) return 'AL DÍA (SIN DEUDA)';
  const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

  const parsed = facturas.map((f: any) => getFacturaYearMonth(f)).filter(ym => ym.month >= 1 && ym.month <= 12);
  if (parsed.length === 0) return 'PERÍODO ACTUAL';

  parsed.sort((a, b) => (a.year * 100 + a.month) - (b.year * 100 + b.month));
  const min = parsed[0];
  const max = parsed[parsed.length - 1];

  if (min.year === max.year && min.month === max.month) {
    return `${MESES[min.month - 1]} ${min.year}`;
  }
  if (min.year === max.year) {
    return `${MESES[min.month - 1]} A ${MESES[max.month - 1]} ${min.year}`;
  }
  return `${MESES[min.month - 1]} ${min.year} A ${MESES[max.month - 1]} ${max.year}`;
};

function ContribuyentesPageContent() {
  const { inmuebles, contribuyentes, recibos, setFacturas, convenios, updateContribuyente, addContribuyente, addAuditLog, tcmmv, addCertificado, auditLogs } = useAppContext();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [formData, setFormData] = useState<any>(null);
  const [originalData, setOriginalData] = useState<any>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [viewData, setViewData] = useState<any>(null);
  const [viewQrDataUrl, setViewQrDataUrl] = useState<string>('');
  const [selectedSolvenciaInmueble, setSelectedSolvenciaInmueble] = useState<string>('');
  const [viewCalculo, setViewCalculo] = useState<any>(null);
  const [viewFacturasCM, setViewFacturasCM] = useState<any[]>([]);
  const [viewFacturasDb, setViewFacturasDb] = useState<any[]>([]); // recibos frescas desde Supabase
  const [viewConvenios, setViewConvenios] = useState<any[]>([]);
  const [selectedCondominioModal, setSelectedCondominioModal] = useState<{ id: number, nombre: string, identidad: string } | null>(null);
  const [viewServiciosEsp, setViewServiciosEsp] = useState<any[]>([]);
  const [viewPagos, setViewPagos] = useState<any[]>([]);
  const [viewAuditLogs, setViewAuditLogs] = useState<any[]>([]);
  const [modalPeriodoOpen, setModalPeriodoOpen] = useState(false);
  const [tipoVistaDeuda, setTipoVistaDeuda] = useState<'agrupado' | 'detallada'>('detallada');
  const [ocultarSaldoFavorPdf, setOcultarSaldoFavorPdf] = useState(false);
  useEffect(() => { setOcultarSaldoFavorPdf(false); }, [viewData?.Identidad]);
  const [modificandoMes, setModificandoMes] = useState<any>(null);
  const [facturasAjustes, setFacturasAjustes] = useState<Record<string, any>>({});

  // Cargar ajustes mensuales guardados (ej. Inmueble desocupado / tarifa especial por mes)
  useEffect(() => {
    (async () => {
      try {
        const { data: cfgRow } = await supabase
          .from('sistema_config')
          .select('valor')
          .eq('id', 'facturas_ajustes_meses')
          .maybeSingle();
        if (cfgRow?.valor) {
          const parsed = typeof cfgRow.valor === 'string' ? JSON.parse(cfgRow.valor) : cfgRow.valor;
          if (parsed && typeof parsed === 'object') setFacturasAjustes(parsed);
        }
      } catch (e) {
        console.warn('Error cargando facturas_ajustes_meses:', e);
      }
    })();
  }, []);
  const [nuevaActividadMes, setNuevaActividadMes] = useState('');
  const [nuevoNivelMes, setNuevoNivelMes] = useState('0 - 50 m²');
  const [nuevoMontoMes, setNuevoMontoMes] = useState('');
  const [aplicarATodosLosMeses, setAplicarATodosLosMeses] = useState(false);
  const [isSavingMes, setIsSavingMes] = useState(false);
  const [periodoModo, setPeriodoModo] = useState<'rango' | 'todos'>('rango');
  const [periodoAnio, setPeriodoAnio] = useState<number>(new Date().getFullYear());
  const [periodoDesdeMes, setPeriodoDesdeMes] = useState<number>(1); // Enero
  const [periodoHastaMes, setPeriodoHastaMes] = useState<number>(new Date().getMonth() + 1); // Mes actual (Octubre)

  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [selectedDebtRow, setSelectedDebtRow] = useState<any>(null);

  // Calculadora state
  const [bcvRate, setBcvRate] = useState<string | null>(null);
  const [bcvDate, setBcvDate] = useState<string>('');
  const [showCalculation, setShowCalculation] = useState(false);
  const [calculoDetalle, setCalculoDetalle] = useState<any>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  // Action Modal State
  const [actionModal, setActionModal] = useState<{ type: 'Anular' | 'Reversar', recibo: any } | null>(null);
  const [actionNota, setActionNota] = useState('');
  const [isProcessingAction, setIsProcessingAction] = useState(false);

  // Modal Ajuste Deuda
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);
  const [debtMonths, setDebtMonths] = useState(1);
  const [isProcessingDebt, setIsProcessingDebt] = useState(false);
  const [customDebtBcvRate, setCustomDebtBcvRate] = useState<string>('');

  // Status Modal (Eliminar/Desactivar)
  const [statusModal, setStatusModal] = useState<{ type: 'Eliminar' | 'Desactivar', row: any } | null>(null);
  const [statusNota, setStatusNota] = useState('');
  const [isProcessingStatus, setIsProcessingStatus] = useState(false);
  const [activeTab, setActiveTab] = useState<'Activos' | 'Inactivos'>('Activos');
  const [tipoFiltroClasificacion, setTipoFiltroClasificacion] = useState<'todos' | 'residencial' | 'comercial'>('todos');
  const [filteredContribuyentes, setFilteredContribuyentes] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Documentos / Expediente digitalizado
  const [uploadDocs, setUploadDocs] = useState<{
    cedula: { url: string; uploading: boolean; name: string };
    ficha: { url: string; uploading: boolean; name: string };
    registro: { url: string; uploading: boolean; name: string };
  }>({
    cedula: { url: '', uploading: false, name: '' },
    ficha: { url: '', uploading: false, name: '' },
    registro: { url: '', uploading: false, name: '' },
  });

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>, tipo: 'cedula' | 'ficha' | 'registro') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const maxMB = 10;
    if (file.size > maxMB * 1024 * 1024) {
      alert(`El archivo supera los ${maxMB} MB permitidos.`);
      return;
    }
    setUploadDocs(prev => ({ ...prev, [tipo]: { ...prev[tipo], uploading: true, name: file.name } }));
    try {
      const identidad = formData?.Identidad || 'sin_id';
      const ext = file.name.split('.').pop();
      const path = `expedientes/${identidad.replace(/[^a-zA-Z0-9]/g, '_')}/${tipo}_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('documentos').upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('documentos').getPublicUrl(path);
      const publicUrl = urlData?.publicUrl || '';
      setUploadDocs(prev => ({ ...prev, [tipo]: { url: publicUrl, uploading: false, name: file.name } }));
      // Guardar URL en inmuebles
      const campo = tipo === 'cedula' ? 'doc_cedula_url' : tipo === 'ficha' ? 'doc_ficha_url' : 'doc_registro_url';
      if (identidad && identidad !== 'sin_id') {
        await supabase.from('inmuebles').update({ [campo]: publicUrl }).eq('identidad', identidad);
      }
    } catch (err: any) {
      alert('Error al subir archivo: ' + (err.message || err));
      setUploadDocs(prev => ({ ...prev, [tipo]: { ...prev[tipo], uploading: false } }));
    }
    e.target.value = '';
  };

  const searchParams = useSearchParams();

  const esResidencialContribuyente = (c: any): boolean => {
    const clase = (c.Clasificacion || '').toUpperCase();
    const act = (c.ActividadComercial || c.TipoResidencia || c.Actividad || '').toUpperCase();
    const nombre = (c.Contribuyente || '').toUpperCase();

    // Si explícitamente es Comercial o Industrial
    if (clase.includes('COMERCIAL') || clase.includes('INDUSTRIAL')) return false;
    if (act.includes('COMERCIO') || act.includes('LOCAL') || act.includes('HOTEL') || act.includes('POSADA') || act.includes('SUPERMERCADO') || act.includes('BODEGON') || act.includes('EMBARCADERO')) {
      return false;
    }
    if (nombre.includes(' C.A') || nombre.includes(' C.A.') || nombre.includes(' S.A') || nombre.includes(' S.R.L') || nombre.includes('POSADA') || nombre.includes('HOTEL') || nombre.includes('INVERSIONES') || nombre.includes('HIPERMERCADO')) {
      return false;
    }
    // Es residencial
    return true;
  };

  useEffect(() => {
    let baseList = activeTab === 'Activos'
      ? contribuyentes.filter(c => c.Estado !== 'Eliminado' && c.Estado !== 'Inactivo')
      : contribuyentes.filter(c => c.Estado === 'Eliminado' || c.Estado === 'Inactivo');

    if (tipoFiltroClasificacion === 'residencial') {
      baseList = baseList.filter(c => esResidencialContribuyente(c));
    } else if (tipoFiltroClasificacion === 'comercial') {
      baseList = baseList.filter(c => !esResidencialContribuyente(c));
    }

    setFilteredContribuyentes(baseList);
  }, [activeTab, contribuyentes, tipoFiltroClasificacion]);

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      handleAdd();
    }
  }, [searchParams]);

  const handleActionSubmit = async () => {
    if (!actionModal) return;
    if (!actionNota.trim()) return alert("Debe ingresar el motivo obligatoriamente.");

    setIsProcessingAction(true);
    try {
      const nuevoEstado = actionModal.type === 'Anular' ? 'Anulado' : 'Reversado';

      const cajeroUser = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Administrador';
      // Solo actualizar estado - recibos no tiene columna detalles ni nota
      const { error } = await supabase
        .from('facturas')
        .update({ estado: nuevoEstado })
        .eq('referencia', actionModal.recibo.referencia);
      // Guardar motivo en audit_logs
      try { await supabase.from('audit_logs').insert({ usuario: cajeroUser, accion: 'FACTURA_' + actionModal.type.toUpperCase(), detalles: 'Recibo ' + actionModal.recibo.referencia + ' - ' + nuevoEstado + '. Motivo: ' + actionNota.trim() }); } catch (_ae) { }
      if (actionModal.type === 'Reversar') {
        const montoPagado = parseFloat((actionModal.recibo.monto || '0').toString().replace(/[^\d.]/g, ''));
        if (montoPagado > 0) {
          const { data: inmuebleData } = await supabase
            .from('inmuebles')
            .select('id, saldo_favor_bs')
            .eq('identidad', actionModal.recibo.contribuyente)
            .limit(1)
            .single();
          if (inmuebleData) {
            const nuevoSaldo = parseFloat(inmuebleData.saldo_favor_bs || '0') + montoPagado;
            await supabase.from('inmuebles').update({ saldo_favor_bs: nuevoSaldo }).eq('id', inmuebleData.id);
          }
        }
      }

      // Update local state
      setFacturas(prev => prev.map(f => f.referencia === actionModal.recibo.referencia ? { ...f, estado: nuevoEstado } : f));

      setActionModal(null);
      setActionNota('');
      alert(`Recibo ${actionModal.recibo.referencia} ha sido ${nuevoEstado.toLowerCase()} exitosamente.${actionModal.type === 'Reversar' ? ' El monto fue acreditado como Saldo a Favor.' : ''}`);
    } catch (e: any) {
      alert("Error procesando acción: " + e.message);
    }
    setIsProcessingAction(false);
  };

  const handleDelete = (row: any) => {
    setStatusModal({ type: 'Eliminar', row });
  };

  const handleDeactivate = (row: any) => {
    setStatusModal({ type: 'Desactivar', row });
  };

  const handleStatusSubmit = async () => {
    if (!statusModal || !statusNota.trim()) {
      alert("Debe ingresar el motivo obligatoriamente.");
      return;
    }
    if (statusModal.type === 'Eliminar') {
      const password = window.prompt("Ingrese la contraseña maestra para confirmar la eliminación del contribuyente:");
      if (password !== 'Omar..') {
        if (password !== null) alert("Contraseña incorrecta. Acción cancelada.");
        return;
      }
    }
    setIsProcessingStatus(true);
    try {
      const { type, row } = statusModal;
      const nuevoEstado = type === 'Eliminar' ? 'Eliminado' : 'Inactivo';

      const { error } = await supabase.from('inmuebles').update({ estado: nuevoEstado }).eq('identidad', row.Identidad);
      if (error) throw error;

      await addAuditLog(
        type === 'Eliminar' ? 'ELIMINAR_CONTRIBUYENTE' : 'DESACTIVAR_CONTRIBUYENTE',
        JSON.stringify({
          identidad: row.Identidad,
          contribuyente: row.Contribuyente,
          motivo: statusNota.trim()
        })
      );

      alert(`Contribuyente ${type === 'Eliminar' ? 'eliminado' : 'desactivado'} exitosamente.`);
      window.location.reload();
    } catch (err: any) {
      alert(`Error procesando acción: ${err.message}`);
    } finally {
      setIsProcessingStatus(false);
    }
  };

  const calculateFactorForRow = async (row: any) => {
    try {
      const res = await fetch(`/api/bcv?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();

      let factorTotal = 0;
      let leyenda = '';
      const desgloseLocales: any[] = [];

      const misInmuebles = inmuebles.filter(i => i.identidad === row.Identidad);

      if (misInmuebles.length > 0) {
        const isCondominio = misInmuebles.some(i => (parseInt(i.cant_inmuebles) || 1) > 1);
        leyenda = isCondominio ? `Condominio / Complejo Residencial` : misInmuebles.map(i => i.actividad_principal || 'Residencial').join(', ');

        misInmuebles.forEach(inm => {
          const localFactor = parseFloat(inm.mmv_mes) || 0;
          const cant = parseInt(inm.cant_inmuebles) || 1;
          const metraje = inm.area || inm.area_operativa || 'N/A';
          const actividad = inm.actividad_principal || 'No especificada';
          const tipoVivienda = inm.tipo || 'Inmueble';

          const conceptoTexto = `${actividad} | Nivel: ${metraje} m² | ${tipoVivienda}`;

          factorTotal += (localFactor * cant);

          if (localFactor > 0) {
            if (cant > 1) {
              for (let i = 1; i <= cant; i++) {
                desgloseLocales.push({
                  numeracion: `${inm.inmueble || inm.cod_cont} - Unidad ${i}`,
                  leyenda: conceptoTexto,
                  factor: localFactor,
                  montoBs: (Math.trunc((localFactor * data.tcmmv) * 100) / 100).toFixed(2)
                });
              }
            } else {
              desgloseLocales.push({
                numeracion: inm.inmueble || inm.cod_cont,
                leyenda: conceptoTexto,
                factor: localFactor,
                montoBs: (Math.trunc((localFactor * data.tcmmv) * 100) / 100).toFixed(2)
              });
            }
          }
        });
      }

      if (factorTotal === 0) {
        const rowClasificacion = row.Clasificacion || row.tipo || 'Residencial';
        const rowTipoResidencia = row.TipoResidencia || row.Actividad || row.actividad || '';
        const rowActividadComercial = row.ActividadComercial || row.Actividad || row.actividad || '';
        const rowNivelMetraje = row.NivelMetraje || row.codigo || '';

        if (rowClasificacion === 'Residencial') {
          const tipo = ordenanzaData.tiposResidenciales.find(t => t.label === rowTipoResidencia);
          if (tipo) {
            factorTotal = tipo.factor;
            leyenda = `Clasificador de Tasa Residencial: ${tipo.label}`;
          }
        } else {
          const act = todasLasActividades.find(a => a.label === rowActividadComercial);
          const nivelIndex = Math.max(0, ordenanzaData.nivelesMetraje.indexOf(rowNivelMetraje));
          if (act) {
            factorTotal = act.factores[nivelIndex];
            leyenda = `Tasa Com/Ind: ${act.label} (Nivel: ${rowNivelMetraje || '1 (0-50m2)'})`;
          }
        }
      }

      const rawTotal = factorTotal * data.tcmmv;
      const totalTruncado = (Math.trunc(rawTotal * 100) / 100).toFixed(2);

      return {
        factor: factorTotal,
        leyenda,
        totalBs: totalTruncado,
        fuente: data.source,
        tasaBcv: data.tcmmv,
        desglose: desgloseLocales
      };
    } catch (e) {
      console.error(e);
      return null;
    }
  };

  useEffect(() => {
    if (isViewModalOpen && viewData) {
      calculateFactorForRow(viewData).then(detalle => {
        if (detalle) setViewCalculo(detalle);
      });
      // Load ALL servicios especiales for this contributor (pending AND paid)
      const idLimpio = (viewData.Identidad || '').replace(/-/g, '').toUpperCase();
      const idFmt = idLimpio.charAt(0) + '-' + idLimpio.slice(1);
      // Cargar convenios del contribuyente
      supabase
        .from('convenios')
        .select('*')
        .or(`identidad.eq.${viewData.Identidad},identidad.eq.${(viewData.Identidad || '').replace(/-/g, '')}`)
        .then(({ data: convData }) => setViewConvenios(convData || []));

      supabase
        .from('servicios_especiales')
        .select('*')
        .or(`identidad.eq.${viewData.Identidad},identidad.eq.${idLimpio},identidad.eq.${idFmt}`)
        .order('fecha', { ascending: false })
        .then(({ data }) => setViewServiciosEsp((data || []).filter((s: any) => !String(s.referencia || '').startsWith('CALL-') && !String(s.referencia || '').startsWith('VJ-'))));
      // Load pagos_reportados para historial de pagos
      supabase
        .from('pagos_reportados')
        .select('*')
        .or(`identidad.eq.${viewData.Identidad},identidad.eq.${(viewData.Identidad || '').replace(/-/g, '')}`)
        .order('created_at', { ascending: false })
        .then(({ data }) => setViewPagos(data || []));
      // Cargar recibos frescas desde Supabase (evitar discrepancias con el contexto React)
      const identidadClean = (viewData.Identidad || '').replace(/-/g, '').toUpperCase();
      supabase
        .from('facturas')
        .select('*')
        .in('estado', ['Pendiente', 'Por Verificar', 'Abonado'])
        .or(`identidad.eq.${viewData.Identidad},identidad.eq.${identidadClean}`)
        .order('emision', { ascending: true })
        .then(({ data: facData }) => {
          // fallback por nombre si no hay resultados por identidad (cubre RECIB- con identidad en otro formato)
          if (!facData || facData.length === 0) {
            supabase
              .from('facturas')
              .select('*')
              .in('estado', ['Pendiente', 'Por Verificar', 'Abonado'])
              .eq('contribuyente', viewData.Contribuyente)
              .order('emision', { ascending: true })
              .then(({ data: facByName }) => setViewFacturasDb(facByName || []));
          } else {
            setViewFacturasDb(facData || []);
          }
        });

      // Generar código QR funcional para el contribuyente
      const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://aseosilva.globalrecca.com';
      const targetParam = viewData.Codigo || viewData.Identidad;
      const qrUrl = `${baseUrl}/validar?codigo=${encodeURIComponent(targetParam)}`;
      QRCode.toDataURL(qrUrl, { margin: 1, width: 220 })
        .then(url => setViewQrDataUrl(url))
        .catch(err => console.error('Error generando QR del contribuyente:', err));
    } else {
      setViewCalculo(null);
      setViewServiciosEsp([]);
      setViewPagos([]);
      setViewFacturasDb([]);
      setViewConvenios([]);
      setViewQrDataUrl('');
    }
  }, [isViewModalOpen, viewData, inmuebles]);

  const handleEliminarActividadInmueble = async (inm: any) => {
    const desc = inm.actividad_principal || inm.clasificacion || inm.inmueble || 'esta actividad';
    if (!window.confirm(`¿Está seguro de eliminar la actividad "${desc}" del contribuyente?\n\nEsta acción removerá el inmueble/actividad de la ficha catastral.`)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('inmuebles')
        .delete()
        .eq('id', inm.id);

      if (error) throw error;

      alert(`Actividad "${desc}" eliminada exitosamente.`);

      // Actualizar inmuebles locales
      if (typeof window !== 'undefined') window.location.reload();
    } catch (e: any) {
      alert('Error eliminando actividad: ' + e.message);
    }
  };

  const handleGuardarModificarMes = async () => {
    if (!modificandoMes) return;
    setIsSavingMes(true);
    try {
      const nuevoMonto = parseFloat(nuevoMontoMes) || 0;
      if (nuevoMonto <= 0) {
        alert('Por favor ingrese un monto válido para el mes.');
        setIsSavingMes(false);
        return;
      }

      const facturasObjetivo = aplicarATodosLosMeses
        ? viewFacturasDb.filter((f: any) => f.estado === 'Pendiente' || f.estado === 'Abonado')
        : [modificandoMes];
      const listaFinal = facturasObjetivo.length > 0 ? facturasObjetivo : [modificandoMes];
      const targetIds = listaFinal.map((f: any) => f.id);
      const targetRefs = listaFinal.map((f: any) => f.referencia).filter(Boolean);

      // Actualizar monto de la(s) factura(s) en Supabase
      const { error: fErr } = await supabase
        .from('facturas')
        .update({ monto: nuevoMonto.toFixed(2) })
        .in('id', targetIds);

      if (fErr) throw fErr;

      // Calcular factor MMV según la actividad y nivel seleccionados
      let factorMes = 0;
      const actCom = todasLasActividades.find(a => a.label === nuevaActividadMes);
      if (actCom) {
        const nivelIdx = Math.max(0, ordenanzaData.nivelesMetraje.indexOf(nuevoNivelMes));
        factorMes = actCom.factores[nivelIdx] || actCom.factores[0] || 0;
      } else {
        const tipoRes = ordenanzaData.tiposResidenciales.find(t => t.label === nuevaActividadMes);
        if (tipoRes) factorMes = tipoRes.factor || 0;
      }

      // Guardar el ajuste específico del/los mes(es) en sistema_config
      const mesAjuste = {
        actividad: nuevaActividadMes,
        nivel: nuevoNivelMes,
        mmv_mes: factorMes,
        monto: nuevoMonto.toFixed(2)
      };

      try {
        const { data: cfgRow } = await supabase.from('sistema_config').select('valor').eq('id', 'facturas_ajustes_meses').maybeSingle();
        const ajustes = (cfgRow && cfgRow.valor) ? (typeof cfgRow.valor === 'string' ? JSON.parse(cfgRow.valor) : { ...cfgRow.valor }) : {};
        const nuevosAjustesLocal: Record<string, any> = {};
        targetRefs.forEach((ref: string) => {
          ajustes[ref] = mesAjuste;
          nuevosAjustesLocal[ref] = mesAjuste;
        });
        await supabase.from('sistema_config').upsert({ id: 'facturas_ajustes_meses', valor: ajustes });
        setFacturasAjustes(prev => ({ ...prev, ...nuevosAjustesLocal }));
      } catch (err) {
        console.error('Error guardando ajuste mensual:', err);
      }

      // Actualizar estado local de facturas
      const targetIdSet = new Set(targetIds);
      setViewFacturasDb(prev => prev.map(f => targetIdSet.has(f.id) ? { ...f, monto: nuevoMonto.toFixed(2) } : f));
      setFacturas(prev => prev.map(f => targetIdSet.has(f.id) ? { ...f, monto: nuevoMonto.toFixed(2) } : f));

      alert(
        aplicarATodosLosMeses
          ? `Actividad y monto actualizados en los ${listaFinal.length} mes(es) pendientes correctamente.`
          : `Actividad y monto del mes ${modificandoMes.referencia} actualizados correctamente.`
      );
      setAplicarATodosLosMeses(false);
      setModificandoMes(null);
    } catch (e: any) {
      alert('Error modificando actividad del mes: ' + e.message);
    } finally {
      setIsSavingMes(false);
    }
  };


  const handleEliminarSaldoFavorContribuyente = async (row: any) => {
    const saldoActual = parseFloat(row.SaldoFavor || '0') || 0;
    if (saldoActual <= 0) return alert("El contribuyente no posee saldo a favor.");

    const password = window.prompt(
      `¿Estás seguro de ELIMINAR/ANULAR el Saldo a Favor de Bs. ${saldoActual.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} del contribuyente ${row.Contribuyente} (${row.Identidad})?\n\nEsta acción pondrá su saldo a favor en Bs. 0,00.\n\nIngrese la contraseña maestra para confirmar:`
    );
    if (password !== 'Omar..') {
      if (password !== null) alert("Contraseña incorrecta. Acción cancelada.");
      return;
    }

    try {
      // 1. Resetear saldo_favor_bs a 0 en la base de datos para los inmuebles de este contribuyente
      const { data: userInms } = await supabase
        .from('inmuebles')
        .select('id, saldo_favor_bs')
        .eq('identidad', row.Identidad);

      if (userInms && userInms.length > 0) {
        for (const inm of userInms) {
          await supabase.from('inmuebles').update({ saldo_favor_bs: 0 }).eq('id', inm.id);
        }
      }

      // 2. Anular notas de crédito vigentes
      await supabase
        .from('documentos')
        .update({ estado: 'Anulada' })
        .eq('identidad', row.Identidad)
        .eq('tipo', 'Nota de Credito')
        .eq('estado', 'Vigente');

      await addAuditLog('ELIMINAR_SALDO_FAVOR', `Eliminó saldo a favor de Bs. ${saldoActual} para ${row.Identidad}`);

      // 3. Actualizar estado local
      setViewData((prev: any) => prev ? { ...prev, SaldoFavor: 0 } : null);
      alert("Saldo a favor / Nota de crédito eliminado exitosamente.");
      if (typeof window !== 'undefined') window.location.reload();
    } catch (e: any) {
      alert("Error eliminando saldo a favor: " + e.message);
    }
  };

  const handleDeleteFactura = async (recibo: any) => {
    const password = window.prompt(`¿Estás seguro de eliminar la deuda ${recibo.referencia}?\n\nIngrese la contraseña maestra para confirmar:`);
    if (password !== 'Omar..') {
      if (password !== null) alert("Contraseña incorrecta. Acción cancelada.");
      return;
    }

    const notaMotivo = window.prompt(
      `Ingrese la NOTA / MOTIVO de eliminación de la deuda ${recibo.referencia} (OBLIGATORIO):\nEjemplo: "Local cerrado desde mayo / error de facturación / exonerado por ordenanza":`
    );
    if (notaMotivo === null) return;
    const notaTrim = notaMotivo.trim();
    if (notaTrim.length < 4) {
      alert("Debe escribir una nota o motivo válido (mínimo 4 caracteres) para eliminar la deuda. Acción cancelada.");
      return;
    }

    // Validation: cannot delete if subsequent months are paid
    const facturasContribuyente = recibos.filter((f: any) => f.contribuyente === recibo.contribuyente);
    const facturasPagadasPosteriores = facturasContribuyente.filter((f: any) => {
      return f.estado === 'Pagado' && new Date(f.emision) > new Date(recibo.emision);
    });

    if (facturasPagadasPosteriores.length > 0) {
      alert("No se puede eliminar esta deuda porque existen meses posteriores que ya fueron pagados.");
      return;
    }

    try {
      const { error } = await supabase.from('facturas').delete().eq('id', recibo.id);
      if (error) throw error;

      const montoEliminado = parseFloat(String(recibo.monto || '0').replace(/[^\d.]/g, '')) || 0;
      await logAudit(
        'ELIMINAR_DEUDA',
        {
          referencia: recibo.referencia,
          emision: recibo.emision || '',
          identidad: recibo.identidad || viewData?.Identidad || '',
          contribuyente: recibo.contribuyente || viewData?.Contribuyente || '',
          monto_bs: montoEliminado,
          motivo_eliminacion: notaTrim,
          autorizado_por: 'Clave Master',
          texto: `Eliminó deuda ${recibo.referencia} (${recibo.emision || ''}) — Motivo: ${notaTrim}`,
        },
        'RECIBO'
      );

      setFacturas(recibos.filter((f: any) => f.id !== recibo.id));
      alert(`Deuda ${recibo.referencia} eliminada exitosamente.\nMotivo registrado en auditoría: "${notaTrim}"`);
    } catch (e: any) {
      alert("Error eliminando deuda: " + e.message);
    }
  };

  const loadImage = async (src: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } else {
          reject('No 2d context');
        }
      };
      img.onerror = reject;
      img.src = src;
    });
  };

  const imprimirEstadoDeCuenta = async (formato: 'agrupado' | 'detallada' = tipoVistaDeuda) => {
    if (!viewData) return;
    const cleanStr = (s: any) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

    const idLimpio = (viewData.Identidad || '').replace(/-/g, '').toUpperCase();
    const inmueblesContribuyente = (inmuebles || []).filter((i: any) => {
      const iid = (i.identidad || '').replace(/-/g, '').toUpperCase();
      return iid === idLimpio || iid === (viewData.Identidad || '').toUpperCase();
    });

    // Ordenar deudas cronológicamente
    const deudas = [...viewFacturasDb].sort((a: any, b: any) => {
      const dA = new Date(a.emision || '1900-01-01').getTime();
      const dB = new Date(b.emision || '1900-01-01').getTime();
      return dA - dB;
    });

    const getMesTexto = (fecha: string) => {
      if (!fecha) return 'N/A';
      const parts = fecha.split('-');
      if (parts.length >= 2) {
        const meses = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
        return `${meses[parseInt(parts[1]) - 1]}-${parts[0]}`;
      }
      return fecha;
    };

    const inmsActivos = (inmueblesContribuyente.length > 0
      ? inmueblesContribuyente
      : [{ inmueble: 'Principal', tipo: 'Residencial', cant_inmuebles: 1, area: '' }]
    ).filter((i: any) => i.estado !== 'Eliminado');

    const totalInmsContribuyente = inmsActivos.length > 0 ? inmsActivos : [{ inmueble: 'Principal', tipo: 'Residencial', cant_inmuebles: 1, area: '' }];

    // Determinar si una factura está asociada a un inmueble específico
    const getInmueblesForFactura = (f: any): any[] => {
      if (!f.referencia || totalInmsContribuyente.length <= 1) return totalInmsContribuyente;
      const refClean = cleanStr(f.referencia);
      const specific = totalInmsContribuyente.filter((inm: any) => {
        const inmClean = cleanStr(inm.inmueble || (inm as any).Inmueble);
        return inmClean && inmClean.length > 2 && refClean.includes(inmClean);
      });
      if (specific.length > 0) return specific;
      return totalInmsContribuyente;
    };

    // Verificar si las deudas pendientes son consolidadas para todo el complejo/condominio
    const isGlobalConsolidado = totalInmsContribuyente.length > 1 && deudas.every((f: any) => {
      const matched = getInmueblesForFactura(f);
      return matched.length === totalInmsContribuyente.length;
    });

    // Si es global consolidado (ej. Caracola 17 aptos o Severino complejo), emitimos 1 estado de cuenta consolidado
    let inmsToProcess: any[] = [];
    if (isGlobalConsolidado) {
      let sumMMV = 0;
      totalInmsContribuyente.forEach((i: any) => {
        sumMMV += parseFloat(i.cant_inmuebles || 1) * parseFloat(i.mmv_mes || 0);
      });
      const primerInm = totalInmsContribuyente[0];
      const tipoRes = viewData.isCondominio ? 'Condominio Residencial' : (primerInm.clasificacion || primerInm.tipo || 'Complejo Comercial');
      inmsToProcess = [{
        inmueble: primerInm.cod_cont || viewData.CodCont || 'CONSOLIDADO',
        tipo: `${tipoRes} (${totalInmsContribuyente.length} ${viewData.isCondominio ? 'Apartamentos' : 'Locales'})`,
        clasificacion: tipoRes,
        cant_inmuebles: 1,
        mmv_mes: sumMMV,
        area: primerInm.area || '',
        direccion: viewData.Direccion || primerInm.direccion || '',
        isConsolidadoGroup: true,
        inmueblesSub: totalInmsContribuyente
      }];
    } else {
      inmsToProcess = totalInmsContribuyente;
    }

    const today = new Date();
    const tasaVigente = today.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const cajero = typeof window !== 'undefined' ? (localStorage.getItem('adminUser') || 'Administrador') : 'Administrador';
    const periodoTexto = calcularPeriodoDeudas(deudas);

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    let pageAdded = false;

    for (let idx = 0; idx < inmsToProcess.length; idx++) {
      const inm = inmsToProcess[idx];
      let inmDeudas: any[] = [];

      if (inm.isConsolidadoGroup) {
        inmDeudas = [...deudas];
      } else {
        inmDeudas = deudas.filter((f: any) => {
          const matched = getInmueblesForFactura(f);
          return matched.some((m: any) => m.inmueble === inm.inmueble || m.id === inm.id);
        });
        if (inmDeudas.length === 0 && idx === 0) {
          const anyMatched = inmsToProcess.some((otherInm: any) => {
            return deudas.some((f: any) => {
              const matched = getInmueblesForFactura(f);
              return matched.some((m: any) => m.inmueble === otherInm.inmueble || m.id === otherInm.id);
            });
          });
          if (!anyMatched) inmDeudas = [...deudas];
        }
      }

      if (inmsToProcess.length > 1 && inmDeudas.length === 0) {
        continue;
      }

      if (pageAdded) doc.addPage();
      pageAdded = true;

      const docNro = Math.floor(10000 + Math.random() * 90000);

      // ── LOGO ISMA (solo ISMA, lado izquierdo) ──
      try { doc.addImage(logos.isma, 'JPEG', 14, 8, 42, 22); } catch (e) { }

      // ── TÍTULO ──
      doc.setFontSize(20);
      doc.setFont('helvetica', 'bold');
      doc.text('ESTADO DE CUENTA', 105, 16, { align: 'center' });
      doc.setFontSize(9);
      doc.setTextColor(220, 38, 38);
      doc.text(`TASA VIGENTE HASTA: ${tasaVigente}`, 105, 23, { align: 'center' });
      doc.setTextColor(0, 0, 0);

      // ── LÍNEA ──
      doc.setLineWidth(0.3);
      doc.line(14, 36, 196, 36);

      // ── GENERADO POR / NRO ──
      doc.setFontSize(9);
      doc.setFont('helvetica', 'italic');
      doc.text(`Generado por: ${cajero}`, 14, 38);
      doc.setFont('helvetica', 'normal');
      doc.text(`Nro.: ${docNro}`, 196, 38, { align: 'right' });

      // ── LÍNEA ──
      doc.line(14, 41, 196, 41);

      // ── DATOS DEL INMUEBLE ──
      const uso = inm.clasificacion || inm.tipo || 'Residencial';
      const area = inm.area ? `${inm.area} Mt2` : '—';
      const codInm = inm.inmueble || 'Principal';

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text('Código:', 14, 47);
      doc.setFont('helvetica', 'bold');
      doc.text(codInm, 30, 47);
      doc.setFont('helvetica', 'normal');
      doc.text('Uso:', 65, 47);
      doc.setFont('helvetica', 'bold');
      doc.text(uso, 76, 47);
      doc.setFont('helvetica', 'normal');
      doc.text('Área Operativa:', 115, 47);
      doc.setFont('helvetica', 'bold');
      doc.text(area, 142, 47);
      doc.setFont('helvetica', 'normal');
      doc.text('Identidad:', 162, 47);
      doc.setFont('helvetica', 'bold');
      doc.text(viewData.Identidad, 180, 47);

      // ── NOMBRE / RAZÓN SOCIAL ──
      doc.setFont('helvetica', 'normal');
      doc.text('Nombre o Razón Social:', 14, 54);
      doc.setFont('helvetica', 'bold');
      doc.text(viewData.Contribuyente || '', 62, 54);

      // ── DIRECCIÓN ──
      doc.setFont('helvetica', 'normal');
      const dirInm = inm.direccion || viewData.Direccion || '';
      const splitDir = doc.splitTextToSize(`Dirección Inmueble: ${dirInm}`, 182);
      doc.text(splitDir, 14, 60);

      let y = 60 + splitDir.length * 5 + 4;

      // ── LÍNEA ──
      doc.line(14, y, 196, y);
      y += 6;

      // ── ESTADO DE CUENTA RESUMIDO ──
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('ESTADO DE CUENTA RESUMIDO', 105, y, { align: 'center' });
      y += 2;
      doc.line(14, y, 196, y);
      y += 6;

      const inmRecibos = inmDeudas;

      // Monto base usando tcmmv para recibos CM-
      const calcBaseMonto = (f: any): number => {
        if (f.estado === 'Abonado') return parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
        let baseMonto = parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
        const ajuste = facturasAjustes[f.referencia];
        if (ajuste) {
          if (ajuste.mmv_mes && ajuste.mmv_mes > 0 && tcmmv > 0) {
            baseMonto = parseFloat((ajuste.mmv_mes * tcmmv).toFixed(2));
          } else if (ajuste.monto) {
            baseMonto = parseFloat(ajuste.monto);
          }
        } else if (f.referencia?.startsWith('CM-') && tcmmv && tcmmv > 0) {
          if (inm.isConsolidadoGroup) {
            const mmv = parseFloat(inm.mmv_mes || 0);
            if (mmv > 0) baseMonto = parseFloat((mmv * tcmmv).toFixed(2));
          } else {
            const matched = getInmueblesForFactura(f);
            let sumMMV = 0;
            matched.forEach((mInm: any) => {
              const cant = parseFloat(mInm.cant_inmuebles || 1);
              const mmv = parseFloat(mInm.mmv_mes || 0);
              if (mmv > 0) sumMMV += cant * mmv;
            });
            if (sumMMV > 0) baseMonto = parseFloat((sumMMV * tcmmv).toFixed(2));
          }
        }
        return baseMonto;
      };

      // Distribución FIFO de pagos Por Verificar (mes más antiguo primero, nunca 50/50)
      const porVerificarPorRef: Record<string, number> = {};
      const capacidadesFifo: Record<string, number> = {};
      inmRecibos.forEach((rec: any) => {
        capacidadesFifo[rec.referencia] = calcBaseMonto(rec);
      });
      const pagosPVOrdenados = [...viewPagos]
        .filter((p: any) => p.estado === 'Por Verificar')
        .sort((a: any, b: any) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
      pagosPVOrdenados.forEach((p: any) => {
        let det: any = {};
        try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) { }
        const refs: string[] = Array.isArray(det.recibos) ? det.recibos : [];
        if (refs.length === 0) return;
        const montoPago = parseFloat(String(p.monto || '0').replace(/[^\d.]/g, '')) || 0;
        if (montoPago <= 0) return;
        const orderedRefs = [...refs].sort((a, b) => {
          const fa = inmRecibos.find((x: any) => x.referencia === a);
          const fb = inmRecibos.find((x: any) => x.referencia === b);
          return String(fa?.emision || a).localeCompare(String(fb?.emision || b));
        });
        let disponible = montoPago;
        orderedRefs.forEach((refItem) => {
          if (disponible <= 0.005) return;
          const cap = capacidadesFifo[refItem] !== undefined ? capacidadesFifo[refItem] : 0;
          if (cap <= 0) return;
          const aplicar = Math.min(disponible, cap);
          capacidadesFifo[refItem] = Math.max(0, cap - aplicar);
          porVerificarPorRef[refItem] = (porVerificarPorRef[refItem] || 0) + aplicar;
          disponible = Math.max(0, disponible - aplicar);
        });
      });

      const calcMonto = (f: any): number => {
        return Math.max(0, calcBaseMonto(f) - (porVerificarPorRef[f.referencia] || 0));
      };

      let totalInm = inmRecibos.reduce((s: number, f: any) => s + calcMonto(f), 0);

      const serviciosPendientesAll = viewServiciosEsp.filter((s: any) => !['Pagado', 'Aprobado', 'Solvente', 'Anulado', 'Rechazado', 'Condonado'].includes(s.estado) && (parseFloat(s.monto) || 0) > 0);
      const inmCleanSelf = cleanStr(inm.inmueble || (inm as any).Inmueble);
      const codCleanSelf = cleanStr(inm.cod_cont);
      const codCountMap = new Map<string, number>();
      inmsToProcess.forEach((other: any) => {
        const oc = cleanStr(other.cod_cont);
        if (oc.length > 2) codCountMap.set(oc, (codCountMap.get(oc) || 0) + 1);
      });
      const isCodUniqueSelf = codCleanSelf.length > 2 && (codCountMap.get(codCleanSelf) || 0) === 1;

      const serviciosPendientes = (inm.isConsolidadoGroup || inmsToProcess.length <= 1)
        ? serviciosPendientesAll
        : serviciosPendientesAll.filter((s: any) => {
            let metaS: any = {};
            try { metaS = typeof s.notas === 'string' ? JSON.parse(s.notas) : (s.notas || {}); } catch {}
            const sInmClean = cleanStr(metaS?.inmueble);
            const sCodClean = cleanStr(metaS?.cod_cont);
            const sDescClean = cleanStr(s.descripcion);

            // 1. Si el servicio/multa señala un inmueble específico (por meta.inmueble o en descripción),
            //    asignarlo ÚNICAMENTE a ese inmueble (nunca por cod_cont compartido entre varios inmuebles).
            const matchedSpecificInm = inmsToProcess.some((other: any) => {
              const oInm = cleanStr(other.inmueble || other.Inmueble);
              return oInm.length > 2 && oInm !== 'principal' && (sInmClean === oInm || sDescClean.includes(oInm));
            });
            if (matchedSpecificInm) {
              return inmCleanSelf.length > 2 && inmCleanSelf !== 'principal' && (sInmClean === inmCleanSelf || sDescClean.includes(inmCleanSelf));
            }

            // 2. Si no tiene inmueble específico, verificar si coincide con un cod_cont ÚNICO (no compartido)
            const matchedUniqueCod = inmsToProcess.some((other: any) => {
              const oCod = cleanStr(other.cod_cont);
              return oCod.length > 2 && (codCountMap.get(oCod) || 0) === 1 && (sCodClean === oCod || sInmClean === oCod);
            });
            if (matchedUniqueCod) {
              return isCodUniqueSelf && (sCodClean === codCleanSelf || sInmClean === codCleanSelf);
            }

            // 3. Si es general (sin inmueble específico ni cod_cont único), mostrarlo solo en la primera página
            return idx === 0;
          });

      const calcServicioMontoPdf = (s: any): number => {
        const refU = String(s.referencia || '').toUpperCase();
        if (s.tipo === 'multa' || refU.startsWith('MULTA-')) {
          try {
            const meta = typeof s.notas === 'string' ? JSON.parse(s.notas) : (s.notas || {});
            const mmv = parseFloat(String(meta?.monto_mmv || '0')) || 0;
            const intereses = parseFloat(String(meta?.intereses_bs || '0')) || 0;
            if (mmv > 0 && tcmmv > 0) return parseFloat((mmv * tcmmv + intereses).toFixed(2));
          } catch {}
        }
        return parseFloat(s.monto) || 0;
      };

      const multasDelInm = serviciosPendientes.filter((s: any) => s.tipo === 'multa' || String(s.referencia || '').toUpperCase().startsWith('MULTA-'));
      const otrosServiciosDelInm = serviciosPendientes.filter((s: any) => s.tipo !== 'multa' && !String(s.referencia || '').toUpperCase().startsWith('MULTA-'));
      const totalMultasBs = multasDelInm.reduce((a: number, s: any) => a + calcServicioMontoPdf(s), 0);
      const totalServiciosBs = otrosServiciosDelInm.reduce((a: number, s: any) => a + calcServicioMontoPdf(s), 0);

      // Calcular cuotas de convenios pendientes
      const cuotasConvenioPendientes: any[] = [];
      let totalCuotasConvenioBs = 0;
      if (idx === 0 && viewConvenios && viewConvenios.length > 0) {
        const pagosConv = viewPagos || [];
        const cuotasPagadasSet = new Set<string>();

        pagosConv.forEach((p: any) => {
          let det: any = {};
          try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) { }
          if (p.estado === 'Aprobado' || p.estado === 'Conciliado') {
            if (det.cuotas && Array.isArray(det.cuotas)) {
              det.cuotas.forEach((cq: any) => {
                cuotasPagadasSet.add(`${cq.convId}_${cq.cuotaId}`);
              });
            }
            if (det.convenio_numero && (det.tipo_pago === 'contado' || det.cuota_pagada === 'Total' || det.concepto?.toLowerCase()?.includes('contado'))) {
              cuotasPagadasSet.add(`${det.convenio_numero}_1`);
              cuotasPagadasSet.add(`${det.convenio_id}_1`);
            }
          }
        });

        viewConvenios.forEach((conv: any) => {
          if (['Solvente', 'Pagado', 'Anulado', 'Liquidado', 'Condonado', 'Rechazado', 'Cancelado', 'Reversado'].includes(conv.estado)) return;
          let convMetaPdf: any = {};
          if (conv.documento_url && conv.documento_url.startsWith('meta:')) {
            try { convMetaPdf = JSON.parse(conv.documento_url.slice(5)); } catch (e) { }
          }
          const cuotaInicialPactada = parseFloat(convMetaPdf.pago_inicial || '0') || 0;
          const tasaPactadaConv = parseFloat(String(convMetaPdf.tasa_aplicada || conv.tasa_bcv || conv.tasa || '0')) || 0;
          const isFraccionadoPdf = convMetaPdf.tipo_pago === 'fraccionado' || (cuotaInicialPactada > 0 && conv.frecuencia !== 'Única');
          const isContado = !isFraccionadoPdf && (conv.frecuencia === 'Única' || conv.cuotas === '1' || conv.cuotas === 1);
          const totalBs = parseFloat(String(conv.monto_total || '0').replace(/[^\d.]/g, '')) || 0;
          const nCuotas = isContado ? 1 : (conv.cuotas === 'N/A' || !conv.cuotas ? 1 : (parseInt(String(conv.cuotas)) || 1));
          const startDate = new Date(conv.inicio || conv.created_at || new Date());
          const indexarCuotaConv = (base: number) =>
            (tasaPactadaConv > 0 && tcmmv > 0)
              ? parseFloat(((base / tasaPactadaConv) * tcmmv).toFixed(2))
              : parseFloat(base.toFixed(2));

          let pagoInicialCobradoReal = false;
          let pagoInicialPagado = 0;
          pagosConv.forEach((p: any) => {
            let det: any = {};
            try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) { }
            const isThisConv = det.convenio_numero === conv.numero || (p.referencia && p.referencia.includes(conv.numero));
            const isIni = (det.cuota_pagada && det.cuota_pagada.includes('Inicial')) || (det.concepto && det.concepto.toLowerCase().includes('inicial'));
            if (isThisConv && isIni) {
              pagoInicialPagado = parseFloat(p.monto || '0') || 0;
              pagoInicialCobradoReal = true;
            }
          });

          const montoInicial = pagoInicialCobradoReal ? pagoInicialPagado : (cuotaInicialPactada > 0 ? cuotaInicialPactada : (nCuotas > 1 ? (totalBs * 0.25) : totalBs));
          const cuotasMensualesCount = nCuotas;
          const montoCuotaRestante = (montoInicial > 0)
            ? Math.max(0, (totalBs - montoInicial) / cuotasMensualesCount)
            : (totalBs / cuotasMensualesCount);

          if (conv.frecuencia !== 'Única') {
            const keyIni1 = `${conv.id}_0`;
            const keyIni2 = `${conv.numero}_0`;
            if (!cuotasPagadasSet.has(keyIni1) && !cuotasPagadasSet.has(keyIni2)) {
              const mIniIdx = indexarCuotaConv(montoInicial);
              cuotasConvenioPendientes.push({
                convNum: conv.numero,
                cuotaLabel: 'Cuota Inicial',
                fecha: startDate.toISOString().slice(0, 10),
                monto: mIniIdx
              });
              totalCuotasConvenioBs += mIniIdx;
            }
          }

          for (let m = 1; m <= cuotasMensualesCount; m++) {
            const key1 = `${conv.id}_${m}`;
            const key2 = `${conv.numero}_${m}`;
            if (!cuotasPagadasSet.has(key1) && !cuotasPagadasSet.has(key2)) {
              const dueDate = new Date(startDate);
              dueDate.setMonth(dueDate.getMonth() + m);
              const mEstaBase = (conv.frecuencia === 'Única') ? totalBs : montoCuotaRestante;
              const mEsta = indexarCuotaConv(mEstaBase);
              const lbl = (conv.frecuencia === 'Única') ? 'Pago Único de Contado' : `Cuota ${m} de ${cuotasMensualesCount}`;
              cuotasConvenioPendientes.push({
                convNum: conv.numero,
                cuotaLabel: lbl,
                fecha: dueDate.toISOString().slice(0, 10),
                monto: mEsta
              });
              totalCuotasConvenioBs += mEsta;
            }
          }
        });
      }

      totalInm += totalMultasBs + totalServiciosBs;
      if (idx === 0) {
        totalInm += totalCuotasConvenioBs;
      }

      const sortedRecibosPeriodo = [...inmRecibos].sort((a: any, b: any) => String(a.emision || '').localeCompare(String(b.emision || '')));
      const mesesArr = [...new Set(sortedRecibosPeriodo.map((f: any) => getMesTexto(f.emision)).filter(Boolean))];
      const periodosLabel = mesesArr.length === 0
        ? '—'
        : mesesArr.length === 1
          ? mesesArr[0]
          : `${mesesArr[0]} AL ${mesesArr[mesesArr.length - 1]}`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);

      const baseAseoBs = inmRecibos.reduce((s: number, f: any) => s + calcMonto(f), 0);
      const totalExentoBs = baseAseoBs + totalServiciosBs + (idx === 0 ? totalCuotasConvenioBs : 0);

      const resumenRows = [
        [`Períodos Calculados (${inmRecibos.length}):`, periodosLabel],
        ['Monto Recolección Aseo Urbano Bs.', `Bs. ${baseAseoBs.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`],
      ];

      if (totalServiciosBs > 0) {
        resumenRows.push(['Monto Servicios Especiales Bs.', `Bs. ${totalServiciosBs.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`]);
      }
      if (idx === 0 && totalCuotasConvenioBs > 0) {
        resumenRows.push([`Cuotas Convenio de Pago (${cuotasConvenioPendientes.length}) Bs.`, `Bs. ${totalCuotasConvenioBs.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`]);
      }

      resumenRows.push(
        ['Subtotal Servicios (Exento de IVA) Bs.', `Bs. ${totalExentoBs.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`],
      );

      if (totalMultasBs > 0) {
        resumenRows.push(['Monto Multas / Sanciones (Art. 14 / 84–86) Bs.', `Bs. ${totalMultasBs.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`]);
      }

      const saldoFavorPdf = ocultarSaldoFavorPdf ? 0 : (parseFloat(inm.saldo_favor_bs || viewData.SaldoFavor || 0) || 0);

      resumenRows.push(
        ['Base Imponible Bs.', 'Bs. 0,00'],
        ['IVA (16.00%) Bs.', 'Bs. 0,00'],
      );
      if (!ocultarSaldoFavorPdf) {
        resumenRows.push(
          ['Saldo a Favor Bs.', `Bs. -${saldoFavorPdf.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`],
        );
      }
      resumenRows.push(
        ['Total estado de cuenta Bs.', `Bs. ${Math.max(0, totalInm - saldoFavorPdf).toLocaleString('es-VE', { minimumFractionDigits: 2 })}`]
      );

      resumenRows.forEach(([label, value]) => {
        doc.setFont('helvetica', 'normal');
        const labelW = doc.getTextWidth(label) + 6;
        const maxValW = Math.max(70, 182 - labelW);
        doc.text(label, 14, y);
        doc.setFont('helvetica', 'bold');
        const valLines = doc.splitTextToSize(String(value || '—'), maxValW);
        valLines.forEach((line: string, li: number) => {
          doc.text(line, 196, y + li * 4.5, { align: 'right' });
        });
        y += Math.max(6, valLines.length * 4.5 + 1.5);
      });

      // ── LÍNEA ──
      doc.line(14, y, 196, y);
      y += 6;

      // ── TOTAL A PAGAR ──
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('TOTAL A PAGAR', 14, y);
      doc.text(`Bs. ${Math.max(0, totalInm - saldoFavorPdf).toLocaleString('es-VE', { minimumFractionDigits: 2 })}`, 196, y, { align: 'right' });
      y += 4;
      doc.line(14, y, 196, y);
      y += 8;

      // ── ESTADO DE CUENTA DETALLADO ──
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(formato === 'agrupado' ? 'ESTADO DE CUENTA (CONSOLIDADO POR PERÍODO)' : 'ESTADO DE CUENTA DETALLADO', 105, y, { align: 'center' });
      y += 4;

      let detalleRows: any[] = [];
      if (formato === 'agrupado') {
        const baseAseoMonto = inmRecibos.reduce((s: number, f: any) => s + calcMonto(f), 0);
        const detAgrupado = inm.isConsolidadoGroup
          ? `Aseo ${inm.tipo} - Período Consolidado: ${periodoTexto} (${inmRecibos.length} meses agrupados)`
          : (inm.actividad_principal
            ? `Aseo ${inm.actividad_principal} - Período Consolidado: ${periodoTexto} (${inmRecibos.length} meses agrupados)`
            : `Aseo residencial - Período Consolidado: ${periodoTexto} (${inmRecibos.length} meses agrupados)`);
        detalleRows.push([
          periodoTexto,
          detAgrupado,
          baseAseoMonto.toLocaleString('es-VE', { minimumFractionDigits: 2 }),
          '0,00', '0,00', '0,00',
          baseAseoMonto.toLocaleString('es-VE', { minimumFractionDigits: 2 })
        ]);
      } else {
        detalleRows = inmRecibos.map((f: any) => {
          const monto = calcMonto(f);
          const ajuste = facturasAjustes[f.referencia];
          const actName = ajuste?.actividad || (inm.isConsolidadoGroup ? inm.tipo : inm.actividad_principal);
          const det = actName
            ? `Aseo ${actName}`
            : 'Aseo residencial';
          return [
            f.emision || '—',
            det,
            monto.toLocaleString('es-VE', { minimumFractionDigits: 2 }),
            '0,00', '0,00', '0,00',
            monto.toLocaleString('es-VE', { minimumFractionDigits: 2 })
          ];
        });
      }

      if (idx === 0 && cuotasConvenioPendientes.length > 0) {
        cuotasConvenioPendientes.forEach((cq: any) => {
          detalleRows.push([
            cq.fecha || '—',
            `Convenio ${cq.convNum} - ${cq.cuotaLabel}`,
            cq.monto.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            '0,00', '0,00', '0,00',
            cq.monto.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          ]);
        });
      }

      if (serviciosPendientes.length > 0) {
        const TIPO_LABEL: any = { 'tala_poda': 'Tala y Poda', 'especial': 'Serv. Especial', 'visto_bueno': 'Visto Bueno', 'inspeccion': 'Inspección', 'extraordinario': 'Serv. Extraordinario', 'multa': 'Multa / Sanción' };
        serviciosPendientes.forEach((s: any) => {
          const refU = String(s.referencia || '').toUpperCase();
          const esMulta = s.tipo === 'multa' || refU.startsWith('MULTA-');
          const montoServicio = calcServicioMontoPdf(s);
          let tripsDesc = '';
          if (!esMulta && s.tipo === 'extraordinario' && typeof tcmmv !== 'undefined' && tcmmv > 0) {
            const userInms = inmuebles.filter((i: any) => i.identidad === s.identidad);
            let totalMmv = 0;
            userInms.forEach((i: any) => { totalMmv += parseFloat(i.mmv_mes || 0); });
            if (totalMmv > 0) {
              const trips = Math.round((montoServicio / tcmmv) / totalMmv);
              if (trips > 0) tripsDesc = ` (${trips} viaje${trips > 1 ? 's' : ''})`;
            }
          }
          detalleRows.push([
            s.fecha ? s.fecha.replace(/-/g, '-') : '—',
            (esMulta ? 'Multa / Sanción' : (TIPO_LABEL[s.tipo] || 'Serv. Especial')) + ': ' + (s.descripcion || '') + tripsDesc,
            montoServicio.toLocaleString('es-VE', { minimumFractionDigits: 2 }),
            '0,00', '0,00', '0,00',
            montoServicio.toLocaleString('es-VE', { minimumFractionDigits: 2 })
          ]);
        });
      }

      try {
        autoTable(doc, {
          startY: y,
          head: [['PERIODO', 'DETALLE', 'RECOLECCIÓN', 'INT REC', 'MULTA', 'IVA', 'TOTAL BS']],
          body: detalleRows,
          theme: 'grid',
          headStyles: {
            fillColor: [255, 255, 255], textColor: [0, 0, 0],
            fontStyle: 'bold', lineColor: [0, 0, 0], lineWidth: 0.3, halign: 'center'
          },
          styles: { fontSize: 8, cellPadding: 2 },
          columnStyles: {
            0: { cellWidth: 25 },
            1: { cellWidth: 48 },
            2: { halign: 'right' },
            3: { halign: 'right' },
            4: { halign: 'right' },
            5: { halign: 'right' },
            6: { halign: 'right', fontStyle: 'bold' }
          }
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      } catch (e) { }

      // ── INFORMACIÓN DE PAGO ──
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('INFORMACIÓN PARA PAGOS Y TRANSFERENCIAS', 105, y, { align: 'center' });
      y += 4;
      doc.line(14, y, 196, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
      doc.text('Banco:  BANESCO (0134)', 14, y);
      y += 5;
      doc.text('Cta:    01340415144151031715', 14, y);
      y += 6;
      doc.setFont('helvetica', 'italic');
      doc.text('Pagos a nombre de: INST SOC MUN PARA EL AMBIENTE R.I.F.: G-200076739', 14, y);
      // ── NOTA DE VIGENCIA DE TASA (PIE DE PÁGINA) ──
      y += 10;
      doc.setLineWidth(0.3);
      doc.setDrawColor(220, 38, 38);
      doc.line(14, y, 196, y);
      y += 5;
      doc.setDrawColor(0, 0, 0);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bolditalic');
      doc.setTextColor(220, 38, 38);
      doc.text('IMPORTANTE: Los montos indicados en este estado de cuenta son validos UNICAMENTE para la fecha de emision del presente documento.', 105, y, { align: 'center' });
      y += 5;
      doc.text('La tasa de cambio BCV varia diariamente. Para cancelar en una fecha posterior, solicite un nuevo estado de cuenta actualizado.', 105, y, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0, 0, 0);
    } // end for

    if (!pageAdded && deudas.length > 0) {
      doc.save(`Estado_Cuenta_${viewData.Identidad}_${Date.now()}.pdf`);
      pageAdded = true;
    } else if (pageAdded) {
      doc.save(`Estado_Cuenta_${viewData.Identidad}_${Date.now()}.pdf`);
    } else {
      alert("No hay facturas o períodos pendientes para generar el Estado de Cuenta.");
    }
  };

  const exportarExcelContribuyentes = (filtroTipo: 'todos' | 'residencial' | 'comercial' = tipoFiltroClasificacion) => {
    let listParaExportar = activeTab === 'Activos'
      ? contribuyentes.filter(c => c.Estado !== 'Eliminado' && c.Estado !== 'Inactivo')
      : contribuyentes.filter(c => c.Estado === 'Eliminado' || c.Estado === 'Inactivo');

    if (filtroTipo === 'residencial') {
      listParaExportar = listParaExportar.filter(c => esResidencialContribuyente(c));
    } else if (filtroTipo === 'comercial') {
      listParaExportar = listParaExportar.filter(c => !esResidencialContribuyente(c));
    }

    const dataToExport = listParaExportar.map((c: any) => {
      const deudas = (recibos || [])
        .filter((f: any) => f.contribuyente === c.Contribuyente || f.contribuyente === c.Identidad)
        .filter((f: any) => f.estado === 'Pendiente' || f.estado === 'Abonado');
      const totalBs = deudas.reduce((acc: number, f: any) => acc + parseFloat(f.monto || '0'), 0);

      const tipoReal = esResidencialContribuyente(c) ? 'Residencial' : 'Comercial / Jurídico';

      return {
        "CÓDIGO": c.CodCont || c.cod_cont || 'N/A',
        "R.I.F / C.I": c.Identidad,
        "RAZÓN SOCIAL / NOMBRE": c.Contribuyente,
        "TIPO USUARIO": tipoReal,
        "CLASIFICACIÓN": c.Clasificacion || tipoReal,
        "ACTIVIDAD / CONCEPTO": c.ActividadComercial || c.TipoResidencia || c.Actividad || 'N/A',
        "TELÉFONO": c.Telefono || 'N/A',
        "CORREO ELECTRÓNICO": c.Correo || 'N/A',
        "DIRECCIÓN FISCAL": c.Direccion || 'N/A',
        "DEUDA TOTAL (Bs)": totalBs.toFixed(2),
        "MESES PENDIENTES": deudas.length,
        "ESTADO DE CUENTA": totalBs > 0.01 ? 'CON MOROSIDAD' : 'SOLVENTE'
      };
    });

    const tipoLabel = filtroTipo === 'residencial' ? 'Residenciales' : filtroTipo === 'comercial' ? 'Comerciales' : 'General_Todos';
    const tituloReporte = `Reporte Oficial de Contribuyentes ${tipoLabel} (${activeTab})`;
    exportToExcelWithLogos(dataToExport, `Reporte_Contribuyentes_${tipoLabel}_${new Date().toISOString().split('T')[0]}.xlsx`, `Contribuyentes_${tipoLabel}`, tituloReporte);
  };

  const generarSolvenciaIndividual = async (contribuyente: any, inmuebleSpec: string) => {
    await generarSolvenciaPDF(contribuyente, inmuebleSpec, addCertificado);
  };

  const handleEdit = (row: any) => {
    let telefonoPrefijo = '0414';
    let telefonoNumero = '';
    if (row.Telefono) {
      if (row.Telefono.length >= 11) {
        telefonoPrefijo = row.Telefono.substring(0, 4);
        telefonoNumero = row.Telefono.substring(4);
      } else {
        telefonoNumero = row.Telefono;
      }
    }

    let correoNombre = '';
    let correoDominio = '@gmail.com';
    let correoDominioOtro = '';
    if (row.Correo && row.Correo.includes('@')) {
      const parts = row.Correo.split('@');
      correoNombre = parts[0];
      const dom = '@' + parts[1];
      if (['@gmail.com', '@yahoo.com', '@hotmail.com', '@outlook.com'].includes(dom)) {
        correoDominio = dom;
      } else {
        correoDominio = 'Otro';
        correoDominioOtro = dom;
      }
    } else if (row.Correo) {
      correoNombre = row.Correo;
    }

    const tipoMatch = (row.Identidad || '').match(/^([VEJG])-?/i);
    const tipoIdentidad = tipoMatch ? tipoMatch[1].toUpperCase() : 'V';
    const identidadNumero = (row.Identidad || '').replace(/^[VEJG]-?/i, '');

    let autoClasificacion = row.Clasificacion || 'Residencial';
    if (autoClasificacion.startsWith('TIPO') || autoClasificacion === 'A') {
      autoClasificacion = 'Residencial';
    }

    // Auto-detectar condominio si viene de una importación con clasificación 'A'
    if (autoClasificacion !== 'Condominio') {
      const nombreLC = (row.Contribuyente || '').toLowerCase();
      const cant = parseInt(row.Cant_Inmuebles) || 1;
      if (nombreLC.includes('condominio') || nombreLC.includes('residencias') || nombreLC.includes('conjunto') || cant > 1) {
        autoClasificacion = 'Condominio';
      }
    }

    const parseAreaToLevel = (areaNum: number) => {
      if (!areaNum || areaNum <= 50) return '0 - 50 m²';
      if (areaNum <= 100) return '51 - 100 m²';
      if (areaNum <= 200) return '101 - 200 m²';
      return 'Mayor a 201 m²';
    };

    let isCondominio = false;
    let locales: { id: string; numeracion: string; uso: string; estatus: string; actividad: string; nivel: string }[] = [];
    let cantidadInmuebles = 1;
    let TipoResidencia = ordenanzaData.tiposResidenciales[0].label;
    let ActividadComercial = '';
    let NivelMetraje = ordenanzaData.nivelesMetraje[0];

    const misInmuebles = inmuebles.filter((i: any) => i.identidad === row.Identidad);

    if (misInmuebles.length > 0) {
      if (misInmuebles.length > 1 || (parseInt(misInmuebles[0].cant_inmuebles) || 1) > 1 || autoClasificacion === 'Condominio') {
        isCondominio = true;
        autoClasificacion = 'Condominio';
        cantidadInmuebles = misInmuebles.length > 1 ? misInmuebles.length : (parseInt(misInmuebles[0].cant_inmuebles) || 1);

        locales = misInmuebles.map((inm, idx) => ({
          id: `local-${idx}-${Date.now()}`,
          numeracion: inm.inmueble || `Inmueble ${idx + 1}`,
          uso: inm.clasificacion === 'Comercial' || inm.clasificacion === 'Industrial' ? 'Comercial' : 'Residencial',
          estatus: 'Ocupado',
          actividad: inm.clasificacion === 'Residencial' ? '' : (inm.actividad_principal || ''),
          nivel: parseAreaToLevel(parseFloat(inm.area) || 0)
        }));
      } else {
        const principal = misInmuebles[0];
        if (principal.clasificacion === 'Residencial') {
          TipoResidencia = principal.actividad_principal || TipoResidencia;
        } else {
          ActividadComercial = principal.actividad_principal || '';
          NivelMetraje = parseAreaToLevel(parseFloat(principal.area) || 0);
        }
      }
    }

    setFormData({
      ...row,
      Clasificacion: autoClasificacion,
      tipoIdentidad,
      identidadNumero,
      telefonoPrefijo,
      telefonoNumero,
      correoNombre,
      correoDominio,
      correoDominioOtro,
      TipoResidencia,
      ActividadComercial,
      NivelMetraje,
      isCondominio,
      cantidadInmuebles,
      locales,
      clave: (row.clave_portal || misInmuebles[0]?.clave_portal || ''),
      confirmarClave: (row.clave_portal || misInmuebles[0]?.clave_portal || ''),
      Nota: ''
    });
    setOriginalData({ ...row, Clasificacion: autoClasificacion, ActividadComercial, TipoResidencia });
    setEditingId(row.Identidad);
    setIsNew(false);
    setShowSuccess(false);
    setShowCalculation(false);
  };

  const handleAdd = () => {
    const defaultData = {
      Identidad: '',
      tipoIdentidad: 'V',
      identidadNumero: '',
      Contribuyente: '',
      Telefono: '',
      telefonoPrefijo: '0414',
      telefonoNumero: '',
      Correo: '',
      correoNombre: '',
      correoDominio: '@gmail.com',
      correoDominioOtro: '',
      Direccion: '',
      Clasificacion: 'Residencial',
      TipoResidencia: ordenanzaData.tiposResidenciales[0].label,
      ActividadComercial: '',
      NivelMetraje: ordenanzaData.nivelesMetraje[0],
      isCondominio: false,
      cantidadInmuebles: 0,
      locales: [],
      coordenadas: null,
      clave: '',
      confirmarClave: '',
      Nota: ''
    };
    setFormData(defaultData);
    setOriginalData(defaultData);
    setEditingId('new');
    setIsNew(true);
    setShowSuccess(false);
    setShowCalculation(false);
  };

  const handleCantidadChange = (e: any) => {
    const val = parseInt(e.target.value) || 0;
    const currentLocales = formData.locales || [];
    let newLocales = [...currentLocales];

    if (val > currentLocales.length) {
      for (let i = currentLocales.length; i < val; i++) {
        newLocales.push({
          id: `local-${i}-${Date.now()}`,
          numeracion: `Inmueble ${i + 1}`,
          uso: (formData.Clasificacion === 'Comercial' || formData.Clasificacion === 'Industrial') ? 'Comercial' : 'Residencial',
          estatus: 'Desocupado',
          actividad: '',
          nivel: ordenanzaData.nivelesMetraje[0],
          tipoResidencia: ordenanzaData.tiposResidenciales[0].label
        });
      }
    } else {
      newLocales = newLocales.slice(0, val);
    }
    setFormData({ ...formData, cantidadInmuebles: val, locales: newLocales });
  };

  const calcularTarifa = async () => {
    setIsCalculating(true);
    try {
      // Fetch BCV
      const res = await fetch(`/api/bcv?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();

      const tasaTruncada = (Math.trunc(data.tcmmv * 100) / 100).toFixed(2);
      setBcvRate(tasaTruncada);
      setBcvDate(new Date(data.timestamp).toLocaleString());

      // Find factor
      let factorTotal = 0;
      let leyenda = '';
      const desgloseLocales: any[] = [];

      if (formData.isCondominio && formData.locales?.length > 0) {
        leyenda = `Condominio (${formData.cantidadInmuebles} Inmuebles)`;
        formData.locales.forEach((local: any) => {
          let localFactor = 0;
          let localLeyenda = '';

          if (local.uso === 'Residencial') {
            const tipo = ordenanzaData.tiposResidenciales.find(t => t.label === (local.tipoResidencia || formData.TipoResidencia));
            if (tipo) {
              localFactor = tipo.factor;
              localLeyenda = `Tasa Residencial (${tipo.label.substring(0, 25)}...)`;
            }
          } else if (local.uso === 'Comercial') {
            const nivelIndex = ordenanzaData.nivelesMetraje.indexOf(local.nivel || ordenanzaData.nivelesMetraje[0]);

            if (local.estatus === 'Desocupado') {
              const actVacio = todasLasActividades.find(a => a.label === 'Inmueble desocupado (vacío)');
              if (actVacio && nivelIndex !== -1) {
                localFactor = actVacio.factores[nivelIndex];
                localLeyenda = `Comercial Desocupado (${local.nivel})`;
              }
            } else {
              const act = todasLasActividades.find(a => a.label === local.actividad);
              if (act && nivelIndex !== -1) {
                localFactor = act.factores[nivelIndex];
                localLeyenda = `Comercial/Ind. Ocupado - ${local.actividad}`;
              }
            }
          }

          factorTotal += localFactor;

          if (localFactor > 0) {
            desgloseLocales.push({
              numeracion: local.numeracion,
              leyenda: localLeyenda,
              factor: localFactor,
              montoBs: (Math.trunc((localFactor * data.tcmmv) * 100) / 100).toFixed(2)
            });
          }
        });
      } else {
        if (formData.Clasificacion === 'Residencial') {
          const tipo = ordenanzaData.tiposResidenciales.find(t => t.label === formData.TipoResidencia);
          if (tipo) {
            factorTotal = tipo.factor;
            leyenda = `Clasificador de Tasa Residencial: ${tipo.label}`;
          }
        } else {
          const act = todasLasActividades.find(a => a.label === formData.ActividadComercial);
          const nivelIndex = ordenanzaData.nivelesMetraje.indexOf(formData.NivelMetraje);
          if (act && nivelIndex !== -1) {
            factorTotal = act.factores[nivelIndex];
            leyenda = `Tasa Com/Ind: ${act.label} (Nivel: ${formData.NivelMetraje})`;
          }
        }
      }

      // Truncar a 2 decimales sin redondear
      const rawTotal = factorTotal * data.tcmmv;
      const totalTruncado = (Math.trunc(rawTotal * 100) / 100).toFixed(2);

      setCalculoDetalle({
        factor: factorTotal,
        leyenda,
        totalBs: totalTruncado,
        fuente: data.source,
        desglose: desgloseLocales
      });
      setShowCalculation(true);
    } catch (e) {
      console.error(e);
    }
    setIsCalculating(false);
  };

  const handleAjustarDeuda = async () => {
    if (!formData || !calculoDetalle) return;
    setIsProcessingDebt(true);
    try {
      const deudaMMV = calculoDetalle.factor * debtMonths;

      const parseLevelToArea = (nivel: string | null) => {
        if (!nivel) return null;
        if (nivel.includes('0 - 50')) return 50;
        if (nivel.includes('51 - 100')) return 100;
        if (nivel.includes('101 - 200')) return 200;
        if (nivel.includes('201')) return 201;
        return null;
      };
      const isComercial = formData.Clasificacion === 'Comercial' || formData.Clasificacion === 'Industrial';
      const areaVal = isComercial ? parseLevelToArea(formData.NivelMetraje) : null;

      // Update deuda_mmv and related form data in inmuebles where identidad matches formData.Identidad
      const { error: err1 } = await supabase
        .from('inmuebles')
        .update({
          deuda_mmv: deudaMMV,
          area: areaVal,
          area_m2: areaVal,
          mmv_mes: calculoDetalle.factor,
          clasificacion: formData.Clasificacion || 'Residencial',
          actividad_principal: formData.Clasificacion === 'Residencial' ? formData.TipoResidencia : formData.ActividadComercial
        })
        .eq('identidad', formData.Identidad);

      if (err1) throw err1;

      // Delete all pending recibos for this taxpayer
      const { error: errDelete } = await supabase
        .from('facturas')
        .delete()
        .eq('contribuyente', formData.Contribuyente)
        .eq('estado', 'Pendiente');

      if (errDelete) throw errDelete;

      // Insert new recibo for the new balance if > 0
      if (deudaMMV > 0) {
        const tasaOficial = bcvRate ? parseFloat(bcvRate.replace(',', '.')) : 1;
        const montoBs = (deudaMMV * tasaOficial).toFixed(2);

        const facturaData = {
          referencia: `RECIB-${Math.floor(Math.random() * 1000000)}`,
          contribuyente: formData.Contribuyente,
          identidad: formData.Identidad,
          monto: montoBs,
          emision: new Date().toISOString().split('T')[0],
          vencimiento: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          estado: 'Pendiente'
        };
        const { error: errInsert } = await supabase.from('facturas').insert([facturaData]);
        if (errInsert) throw errInsert;
      }

      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 4000);
      setIsDebtModalOpen(false);
      window.location.reload(); // Refresh to reflect context changes
    } catch (e: any) {
      console.error(e);
      alert('Error ajustando la deuda: ' + e.message);
    } finally {
      setIsProcessingDebt(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isNew && !uploadDocs.cedula.url) {
      alert("Es OBLIGATORIO adjuntar la Copia de Cédula / RIF en el Expediente Digitalizado.");
      return;
    }

    // Validar Notas si cambió tarifa/actividad
    if (!isNew && originalData) {
      const changedActividad = formData.ActividadComercial !== originalData.ActividadComercial;
      const changedResidencia = formData.TipoResidencia !== originalData.TipoResidencia;
      const changedClasificacion = formData.Clasificacion !== originalData.Clasificacion;

      if ((changedActividad || changedResidencia || changedClasificacion) && !formData.Notas_Adicionales?.trim()) {
        alert("Es OBLIGATORIO ingresar una Nota Adicional explicando el cambio de Actividad Comercial, Tipo de Residencia o Clasificación.");
        return;
      }
    }

    setIsSaving(true);
    try {
      const finalTelefono = `${formData.telefonoPrefijo}${formData.telefonoNumero}`;
      const finalCorreo = `${formData.correoNombre}${formData.correoDominio === 'Otro' ? formData.correoDominioOtro : formData.correoDominio}`;

      // Asegurar que la Identidad siempre tenga el prefijo (V-, J-, E-, G-)
      const tipoId = formData.tipoIdentidad || (formData.Identidad || '').match(/^([VEJG])/i)?.[1]?.toUpperCase() || 'V';
      const numId = (formData.identidadNumero || (formData.Identidad || '').replace(/^[VEJG]-?/i, '')).replace(/[^0-9]/g, '');
      const finalIdentidad = numId ? `${tipoId}-${numId}` : formData.Identidad;

      const dataToSave = {
        ...formData,
        tipoIdentidad: tipoId,
        identidadNumero: numId,
        Identidad: finalIdentidad,
        Telefono: finalTelefono,
        Correo: finalCorreo
      };

      if (formData.clave && formData.clave !== formData.confirmarClave) {
        alert("Las contraseñas ingresadas en 'Datos de Seguridad' no coinciden.");
        setIsSaving(false);
        return;
      }

      if (isNew) {
        await addContribuyente(dataToSave);
        setIsNew(false);
        setEditingId(dataToSave.Identidad);
      } else if (editingId) {
        await updateContribuyente(editingId, dataToSave);
      }

      if (formData.clave && formData.clave.trim()) {
        const idClean = (dataToSave.Identidad || '').replace(/-/g, '').toUpperCase();
        await supabase
          .from('inmuebles')
          .update({ clave_portal: formData.clave.trim() })
          .or(`identidad.eq.${dataToSave.Identidad},identidad.eq.${idClean}`);
      }

      setShowSuccess(true);
      setTimeout(() => { setShowSuccess(false); setEditingId(null); }, 1500);
    } catch (err) {
      console.error(err);
      alert('Ocurrió un error guardando en Supabase. Verifique la conexión.');
    } finally {
      setIsSaving(false);
    }
  };

  if (editingId && formData) {
    return (
      <div className="space-y-6 max-w-[1200px] mx-auto p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <button onClick={() => setEditingId(null)} className="p-2 hover:bg-slate-200 rounded-full transition-colors mr-2">
              <ArrowLeft className="w-5 h-5 text-slate-600" />
            </button>
            <Users className="w-5 h-5 text-slate-700" />
            <h1 className="text-sm font-bold text-slate-700 uppercase tracking-wide">
              {isNew ? 'Ingresar Contribuyente' : 'Datos del Contribuyente'}
            </h1>
          </div>
        </div>

        {showSuccess && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded relative" role="alert">
            <span className="block sm:inline">Los datos han sido guardados correctamente en la sesión actual.</span>
          </div>
        )}

        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded shadow-sm">
          {/* Section: Datos del Contribuyente */}
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3">
            <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-500" /> Datos del Contribuyente
            </h2>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-[10px] font-semibold text-blue-600 mb-1">Código</label>
                <input type="text" value={formData.CodCont || 'Generación Automática'} disabled className="w-full border border-slate-300 bg-slate-100 rounded px-3 py-2 text-sm text-slate-500 cursor-not-allowed" />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Tipo Identidad</label>
                <select
                  value={formData.tipoIdentidad || 'V'}
                  onChange={e => {
                    const newTipo = e.target.value;
                    const num = formData.identidadNumero || (formData.Identidad || '').replace(/^[VEJG]-?/i, '');
                    setFormData({
                      ...formData,
                      tipoIdentidad: newTipo,
                      identidadNumero: num,
                      Identidad: `${newTipo}-${num}`
                    });
                  }}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 font-semibold"
                >
                  <option value="V">Venezolano (V)</option>
                  <option value="E">Extranjero (E)</option>
                  <option value="J">Jurídico (J)</option>
                  <option value="G">Gubernamental (G)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Nro Identidad (RIF / Cédula)</label>
                <input
                  type="text"
                  maxLength={10}
                  value={formData.identidadNumero ?? (formData.Identidad || '').replace(/^[VEJG]-?/i, '')}
                  onChange={e => {
                    const num = e.target.value.replace(/[^0-9]/g, '');
                    const tipo = formData.tipoIdentidad || 'V';
                    setFormData({
                      ...formData,
                      identidadNumero: num,
                      Identidad: `${tipo}-${num}`
                    });
                  }}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 font-mono"
                  placeholder="Ej: 507338592"
                  required
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Nombre o Razón Social</label>
                <input type="text" value={formData.Contribuyente} onChange={e => setFormData({ ...formData, Contribuyente: e.target.value })} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" required />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Número de Patente (Si aplica)</label>
                <input type="text" value={formData.Patente || ''} onChange={e => setFormData({ ...formData, Patente: e.target.value })} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" placeholder="Ej: P-12345" />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Ficha Catastral</label>
                <input type="text" value={formData.FichaCatastral || ''} onChange={e => setFormData({ ...formData, FichaCatastral: e.target.value })} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" placeholder="Ej: 01-23-456-789" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Teléfono Móvil <span className="text-red-500">*</span></label>
                <div className="flex gap-2">
                  <select
                    value={formData.telefonoPrefijo}
                    onChange={e => setFormData({ ...formData, telefonoPrefijo: e.target.value })}
                    className="w-1/3 border border-slate-300 rounded px-2 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                  >
                    <option value="0412">0412</option>
                    <option value="0414">0414</option>
                    <option value="0424">0424</option>
                    <option value="0416">0416</option>
                    <option value="0426">0426</option>
                    <option value="0422">0422</option>
                  </select>
                  <input
                    type="tel"
                    pattern="[0-9]*"
                    value={formData.telefonoNumero}
                    onChange={e => setFormData({ ...formData, telefonoNumero: e.target.value.replace(/\D/g, '') })}
                    onKeyPress={(e) => {
                      if (!/[0-9]/.test(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    maxLength={7}
                    placeholder="1234567"
                    className="w-2/3 border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div className="bg-slate-50 border-b border-t border-slate-200 px-4 py-3 mt-6">
                  <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-500" /> Expediente Digitalizado (Adjuntar Documentos)
                  </h2>
                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Cédula / RIF */}
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">Copia de Cédula / RIF <span className="text-red-500">*</span></label>
                    <label className="block border-2 border-dashed border-slate-300 rounded p-4 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-400 transition-colors">
                      {uploadDocs.cedula.uploading ? (
                        <span className="text-xs text-blue-500 animate-pulse">â ³ Subiendo...</span>
                      ) : uploadDocs.cedula.url ? (
                        <div className="space-y-1">
                          <span className="text-[10px] text-green-600 font-bold block">âœ… {uploadDocs.cedula.name}</span>
                          <a href={uploadDocs.cedula.url} target="_blank" rel="noreferrer" className="text-[10px] text-blue-500 underline" onClick={e => e.stopPropagation()}>Ver documento</a>
                          <span className="block text-[10px] text-slate-400">Click para cambiar</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">ðŸ“Ž Click para subir archivo<br /><span className="text-[10px] text-slate-400">PDF o imagen, máx. 10 MB</span></span>
                      )}
                      <input type="file" className="hidden" accept=".pdf,image/*" onChange={e => handleUploadDoc(e, 'cedula')} disabled={uploadDocs.cedula.uploading} />
                    </label>
                  </div>
                  {/* Ficha Catastral */}
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">Ficha Catastral Digitalizada</label>
                    <label className="block border-2 border-dashed border-slate-300 rounded p-4 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-400 transition-colors">
                      {uploadDocs.ficha.uploading ? (
                        <span className="text-xs text-blue-500 animate-pulse">â ³ Subiendo...</span>
                      ) : uploadDocs.ficha.url ? (
                        <div className="space-y-1">
                          <span className="text-[10px] text-green-600 font-bold block">âœ… {uploadDocs.ficha.name}</span>
                          <a href={uploadDocs.ficha.url} target="_blank" rel="noreferrer" className="text-[10px] text-blue-500 underline" onClick={e => e.stopPropagation()}>Ver documento</a>
                          <span className="block text-[10px] text-slate-400">Click para cambiar</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">ðŸ“Ž Click para subir archivo<br /><span className="text-[10px] text-slate-400">PDF o imagen, máx. 10 MB</span></span>
                      )}
                      <input type="file" className="hidden" accept=".pdf,image/*" onChange={e => handleUploadDoc(e, 'ficha')} disabled={uploadDocs.ficha.uploading} />
                    </label>
                  </div>
                  {/* Registro Mercantil */}
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">Registro Mercantil / Otros</label>
                    <label className="block border-2 border-dashed border-slate-300 rounded p-4 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-400 transition-colors">
                      {uploadDocs.registro.uploading ? (
                        <span className="text-xs text-blue-500 animate-pulse">â ³ Subiendo...</span>
                      ) : uploadDocs.registro.url ? (
                        <div className="space-y-1">
                          <span className="text-[10px] text-green-600 font-bold block">âœ… {uploadDocs.registro.name}</span>
                          <a href={uploadDocs.registro.url} target="_blank" rel="noreferrer" className="text-[10px] text-blue-500 underline" onClick={e => e.stopPropagation()}>Ver documento</a>
                          <span className="block text-[10px] text-slate-400">Click para cambiar</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">ðŸ“Ž Click para subir archivo<br /><span className="text-[10px] text-slate-400">PDF o imagen, máx. 10 MB</span></span>
                      )}
                      <input type="file" className="hidden" accept=".pdf,image/*" onChange={e => handleUploadDoc(e, 'registro')} disabled={uploadDocs.registro.uploading} />
                    </label>
                  </div>
                </div>

              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Teléfono Fijo</label>
                <input type="text" className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Email <span className="text-red-500">*</span></label>
                <div className="flex gap-1 mb-1">
                  <input
                    type="text"
                    value={formData.correoNombre}
                    onChange={e => setFormData({ ...formData, correoNombre: e.target.value.replace(/\s/g, '') })}
                    placeholder="usuario"
                    className="w-1/2 border border-slate-300 rounded px-2 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                    required
                  />
                  <select
                    value={formData.correoDominio}
                    onChange={e => setFormData({ ...formData, correoDominio: e.target.value })}
                    className="w-1/2 border border-slate-300 rounded px-1 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                  >
                    <option value="@gmail.com">@gmail.com</option>
                    <option value="@yahoo.com">@yahoo.com</option>
                    <option value="@hotmail.com">@hotmail.com</option>
                    <option value="@outlook.com">@outlook.com</option>
                    <option value="Otro">Otro...</option>
                  </select>
                </div>
                {formData.correoDominio === 'Otro' && (
                  <input
                    type="text"
                    value={formData.correoDominioOtro}
                    onChange={e => setFormData({ ...formData, correoDominioOtro: e.target.value.replace(/\s/g, '') })}
                    placeholder="@prueba.com"
                    className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 mt-1"
                    required
                  />
                )}
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-medium text-slate-500 mb-1">Dirección Exacta <span className="text-red-500">*</span></label>
              <textarea
                value={formData.Direccion}
                onChange={e => setFormData({ ...formData, Direccion: e.target.value })}
                rows={2}
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                required
              />
            </div>

            <div className="md:col-span-2">
              <div className="flex justify-between items-center mb-1">
                <label className="block text-[10px] font-medium text-slate-500">Ubicación en el Mapa</label>
                {formData.coordenadas && (
                  <span className="text-[10px] font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded border border-green-200 flex items-center gap-1">
                    <MapPin size={10} />
                    Ubicación fijada
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 mb-2">Haz clic en el mapa para marcar la ubicación exacta del inmueble. (Auto-completará la dirección)</p>
              <MapPicker
                position={formData.coordenadas}
                onLocationSelect={async (loc) => {
                  setFormData((prev: any) => ({ ...prev, coordenadas: loc }));
                  // Geocodificación inversa detallada
                  try {
                    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${loc.lat}&lon=${loc.lng}&addressdetails=1`);
                    const data = await res.json();
                    const direccionFormateada = formatDireccionPrecisa(data, loc);
                    setFormData((prev: any) => ({ 
                      ...prev, 
                      coordenadas: loc, 
                      DireccionExacta: direccionFormateada,
                      Direccion: prev.Direccion && prev.Direccion.trim() ? prev.Direccion : direccionFormateada
                    }));
                  } catch (err) {
                    console.error('Error in reverse geocoding:', err);
                    const fallback = `Punto GPS: [${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}], Municipio Silva`;
                    setFormData((prev: any) => ({ ...prev, coordenadas: loc, DireccionExacta: fallback }));
                  }
                }}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Domicilio fiscal (como aparece en el RIF)</label>
                <input type="text" value={formData.Direccion || ''} onChange={e => setFormData({ ...formData, Direccion: e.target.value })} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Dirección Exacta (Punto en el Mapa)</label>
                <input type="text" value={formData.DireccionExacta || ''} onChange={e => setFormData({ ...formData, DireccionExacta: e.target.value })} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Nombre Comercial</label>
                <input type="text" className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" />
              </div>
              <div className="md:col-span-2 mt-2">
                <label className="block text-[10px] font-bold text-blue-800 mb-1">Nota Simple (Opcional)</label>
                <textarea
                  value={formData.Nota || ''}
                  onChange={e => setFormData({ ...formData, Nota: e.target.value })}
                  placeholder="Ingrese una nota sencilla, ej: Trajo documentación completa..."
                  className="w-full border border-blue-200 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-blue-50/30"
                  rows={2}
                />
              </div>
            </div>

            {/* Clasificación de Ordenanza */}
            <div className="mt-6 border-t border-slate-200 pt-6">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-4">Clasificación (Según Ordenanza)</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-semibold text-blue-600 mb-1">Clasificación Principal</label>
                  <select
                    value={formData.Clasificacion}
                    onChange={e => {
                      const val = e.target.value;
                      const updatedLocales = (formData.locales || []).map((loc: any) => ({
                        ...loc,
                        uso: val === 'Residencial' ? 'Residencial' : (val.includes('Comercial') || val === 'Industrial') ? 'Comercial' : loc.uso
                      }));
                      setFormData({
                        ...formData,
                        Clasificacion: val,
                        TipoResidencia: (val === 'Residencial' || val === 'Mixto') ? (formData.TipoResidencia || ordenanzaData.tiposResidenciales[0].label) : '',
                        ActividadComercial: (val.includes('Comercial') || val === 'Industrial' || val === 'Mixto') ? (formData.ActividadComercial || todasLasActividades[0].label) : '',
                        NivelMetraje: (val.includes('Comercial') || val === 'Industrial' || val === 'Mixto') ? (formData.NivelMetraje || ordenanzaData.nivelesMetraje[0]) : '',
                        locales: updatedLocales
                      });
                    }}
                    className="w-full border border-blue-300 bg-blue-50 rounded px-3 py-2 text-sm text-blue-800 outline-none focus:border-blue-500 font-medium"
                  >
                    {ordenanzaData.clasificaciones.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>

                {(formData.Clasificacion === 'Residencial') && !formData.isCondominio && (
                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-1">Tipo de Residencia (Clasificador)</label>
                    <select
                      value={formData.TipoResidencia || ordenanzaData.tiposResidenciales[0].label}
                      onChange={e => setFormData({ ...formData, TipoResidencia: e.target.value })}
                      className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                    >
                      {ordenanzaData.tiposResidenciales.map(t => <option key={t.label} value={t.label}>{t.label}</option>)}
                    </select>
                  </div>
                )}

                {(formData.Clasificacion?.includes('Comercial') || formData.Clasificacion === 'Industrial' || formData.Clasificacion === 'Mixto') && !formData.isCondominio && (
                  <>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">Actividad Económica (Buscador y Lista)</label>
                      <Select
                        options={todasLasActividades.map(a => ({ value: a.label, label: a.label }))}
                        value={{ value: formData.ActividadComercial, label: formData.ActividadComercial }}
                        onChange={(selected: any) => setFormData({ ...formData, ActividadComercial: selected?.value || '' })}
                        placeholder="Buscar o seleccionar..."
                        className="text-sm text-slate-700"
                        styles={{
                          control: (base) => ({
                            ...base,
                            minHeight: '38px',
                            borderColor: '#cbd5e1',
                            boxShadow: 'none',
                            '&:hover': { borderColor: '#3b82f6' }
                          })
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">Nivel (Rango de Metraje)</label>
                      <select
                        value={formData.NivelMetraje || ordenanzaData.nivelesMetraje[0]}
                        onChange={e => setFormData({ ...formData, NivelMetraje: e.target.value })}
                        className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                      >
                        {ordenanzaData.nivelesMetraje.map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 mt-4 mb-2">
              <input
                type="checkbox"
                id="isCondominio"
                checked={formData.isCondominio || false}
                onChange={e => setFormData({
                  ...formData,
                  isCondominio: e.target.checked,
                  cantidadInmuebles: e.target.checked ? (formData.cantidadInmuebles || 0) : 0,
                  locales: e.target.checked ? (formData.locales || []) : []
                })}
                className="w-4 h-4 text-blue-600 rounded border-slate-300"
              />
              <label htmlFor="isCondominio" className="text-xs font-medium text-slate-700">Tiene múltiples locales / actividades comerciales o es un Condominio</label>
            </div>

            {formData.isCondominio && (
              <div className="mb-4">
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Cantidad de Locales / Apartamentos</label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={formData.cantidadInmuebles || 0}
                  onChange={handleCantidadChange}
                  className="w-32 border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                />
              </div>
            )}

            {formData.isCondominio && formData.cantidadInmuebles > 0 && (
              <div className="mt-4 border border-slate-200 rounded overflow-hidden">
                <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex justify-between items-center">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">Desglose de Inmuebles ({formData.cantidadInmuebles})</h4>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      id="uniformConfig"
                      checked={formData.uniformConfig || false}
                      onChange={e => setFormData({ ...formData, uniformConfig: e.target.checked })}
                      className="w-3.5 h-3.5 text-blue-600 rounded border-slate-300 cursor-pointer"
                    />
                    <label htmlFor="uniformConfig" className="text-[10px] font-medium text-slate-600 cursor-pointer uppercase tracking-wide">
                      Asignación Masiva
                    </label>
                  </div>
                </div>

                {formData.uniformConfig && (
                  <div className="bg-blue-50 px-4 py-3 border-b border-blue-100 flex flex-wrap gap-4 items-end shadow-inner">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-[10px] font-bold text-blue-800 mb-1">Unificar Tipo de Residencia</label>
                      <select
                        onChange={e => {
                          const val = e.target.value;
                          if (!val) return;
                          const newLocales = formData.locales.map((l: any) => ({
                            ...l,
                            tipoResidencia: l.uso === 'Residencial' ? val : l.tipoResidencia
                          }));
                          setFormData({ ...formData, locales: newLocales });
                        }}
                        className="w-full border border-blue-200 rounded px-2 py-1.5 text-xs outline-none text-blue-800 bg-white"
                      >
                        <option value="">-- Selecciona para aplicar a todos --</option>
                        {ordenanzaData.tiposResidenciales.map(t => <option key={t.label} value={t.label}>{t.label}</option>)}
                      </select>
                    </div>
                    {formData.Clasificacion !== 'Residencial' && (
                      <div className="flex-1 min-w-[200px]">
                        <label className="block text-[10px] font-bold text-blue-800 mb-1">Unificar Tamaño (Metraje Comercial)</label>
                        <select
                          onChange={e => {
                            const val = e.target.value;
                            if (!val) return;
                            const newLocales = formData.locales.map((l: any) => ({
                              ...l,
                              nivel: l.uso === 'Comercial' ? val : l.nivel
                            }));
                            setFormData({ ...formData, locales: newLocales });
                          }}
                          className="w-full border border-blue-200 rounded px-2 py-1.5 text-xs outline-none text-blue-800 bg-white"
                        >
                          <option value="">-- Selecciona para aplicar a todos --</option>
                          {ordenanzaData.nivelesMetraje.map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                <div className="max-h-[400px] overflow-y-auto p-4 space-y-4 bg-white">
                  {formData.locales?.map((local: any, index: number) => (
                    <div key={local.id || index} className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 border border-slate-100 bg-slate-50 rounded items-end">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-[10px] font-medium text-slate-500">Numeración / Identificador</label>
                          {formData.locales.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`¿Eliminar la unidad/actividad "${local.numeracion || `Unidad ${index + 1}`}"?`)) {
                                  const newLocales = formData.locales.filter((_: any, idx: number) => idx !== index);
                                  setFormData({ ...formData, locales: newLocales, cantidadInmuebles: newLocales.length });
                                }
                              }}
                              className="text-red-500 hover:text-red-700 text-[10px] font-bold flex items-center gap-0.5"
                              title="Eliminar esta actividad"
                            >
                              <Trash2 className="w-3 h-3" /> Quitar
                            </button>
                          )}
                        </div>
                        <input type="text" value={local.numeracion} onChange={e => {
                          const newLocales = [...formData.locales];
                          newLocales[index].numeracion = e.target.value;
                          setFormData({ ...formData, locales: newLocales });
                        }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">Uso</label>
                        <select
                          value={local.uso}
                          onChange={e => {
                            const newLocales = [...formData.locales];
                            newLocales[index].uso = e.target.value;
                            if (e.target.value === 'Residencial') newLocales[index].actividad = '';
                            setFormData({ ...formData, locales: newLocales });
                          }}
                          className={`w-full border rounded px-2 py-1.5 text-xs outline-none ${formData.Clasificacion !== 'Mixto' ? 'bg-slate-100 text-slate-500 border-slate-200' : 'border-slate-300 text-slate-700'}`}
                          disabled={formData.Clasificacion !== 'Mixto'}
                        >
                          {(formData.Clasificacion === 'Residencial' || formData.Clasificacion === 'Mixto') && <option value="Residencial">Residencial</option>}
                          {(formData.Clasificacion === 'Comercial' || formData.Clasificacion === 'Industrial' || formData.Clasificacion === 'Mixto') && <option value="Comercial">Comercial</option>}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">Estatus</label>
                        <select value={local.estatus} onChange={e => {
                          const newLocales = [...formData.locales];
                          newLocales[index].estatus = e.target.value;
                          if (e.target.value === 'Desocupado') newLocales[index].actividad = '';
                          setFormData({ ...formData, locales: newLocales });
                        }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none">
                          <option value="Desocupado">Desocupado</option>
                          <option value="Ocupado">Ocupado</option>
                        </select>
                      </div>
                      <div className="min-w-[150px]">
                        {local.uso === 'Comercial' ? (
                          <>
                            {local.estatus === 'Ocupado' ? (
                              <div className="mb-2">
                                <label className="block text-[10px] font-medium text-slate-500 mb-1">Actividad Comercial</label>
                                <Select
                                  options={todasLasActividades.map(a => ({ value: a.label, label: a.label }))}
                                  value={local.actividad ? { value: local.actividad, label: local.actividad } : null}
                                  onChange={(selected: any) => {
                                    const newLocales = [...formData.locales];
                                    newLocales[index].actividad = selected?.value || '';
                                    setFormData({ ...formData, locales: newLocales });
                                  }}
                                  placeholder="Actividad..."
                                  className="text-xs"
                                  styles={{
                                    control: (base) => ({ ...base, minHeight: '30px', fontSize: '0.75rem' }),
                                    menuList: (base) => ({ ...base, maxHeight: '150px' })
                                  }}
                                  menuPosition="fixed"
                                />
                              </div>
                            ) : (
                              <div className="mb-2">
                                <label className="block text-[10px] font-medium text-slate-500 mb-1">Actividad Comercial</label>
                                <div className="h-[30px] flex items-center px-2 text-[10px] bg-slate-100 text-slate-500 rounded border border-slate-200">
                                  Inmueble desocupado (vacío)
                                </div>
                              </div>
                            )}
                            <div>
                              <label className="block text-[10px] font-medium text-slate-500 mb-1">Nivel (Metraje)</label>
                              <select
                                value={local.nivel || ordenanzaData.nivelesMetraje[0]}
                                onChange={e => {
                                  const newLocales = [...formData.locales];
                                  newLocales[index].nivel = e.target.value;
                                  setFormData({ ...formData, locales: newLocales });
                                }}
                                className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none"
                              >
                                {ordenanzaData.nivelesMetraje.map(n => <option key={n} value={n}>{n}</option>)}
                              </select>
                            </div>
                          </>
                        ) : (
                          <div className="h-full flex flex-col items-start justify-center pt-2">
                            <label className="block text-[10px] font-medium text-slate-500 mb-1">Tipo de Residencia</label>
                            <select
                              value={local.tipoResidencia || ordenanzaData.tiposResidenciales[0].label}
                              onChange={e => {
                                const newLocales = [...formData.locales];
                                newLocales[index].tipoResidencia = e.target.value;
                                setFormData({ ...formData, locales: newLocales });
                              }}
                              className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none"
                            >
                              {ordenanzaData.tiposResidenciales.map(t => <option key={t.label} value={t.label}>{t.label}</option>)}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Section: Notas (Solo Edición) */}
          {!isNew && (
            <>
              <div className="bg-yellow-50 border-y border-yellow-200 px-4 py-2 mt-4">
                <h2 className="text-[10px] font-bold text-yellow-800 uppercase tracking-wide">
                  Notas Adicionales
                </h2>
              </div>
              <div className="p-6">
                <p className="text-[10px] text-slate-500 mb-2">
                  (Requerido obligatoriamente si se cambia la Actividad Comercial o Tipo de Residencia)
                </p>
                <textarea
                  value={formData.Notas_Adicionales || ''}
                  onChange={e => setFormData({ ...formData, Notas_Adicionales: e.target.value })}
                  rows={3}
                  placeholder="Ingrese cualquier observación o motivo de modificación..."
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-yellow-500"
                />
              </div>
            </>
          )}

          {/* Section: Datos de Seguridad */}
          <div className="bg-purple-100 border-y border-purple-200 px-4 py-2 mt-4">
            <h2 className="text-[10px] font-bold text-slate-800 uppercase tracking-wide">
              Datos de Seguridad
            </h2>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl mb-8">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Clave</label>
                <input type="password" placeholder="Clave" value={formData.clave || ''} onChange={e => setFormData({ ...formData, clave: e.target.value })} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-1">Confirmar Clave</label>
                <input type="password" placeholder="Confirmar Clave" value={formData.confirmarClave || ''} onChange={e => setFormData({ ...formData, confirmarClave: e.target.value })} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" />
              </div>
            </div>

            {!isNew && (
              <div className="flex gap-4 mb-8 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('¿Está seguro que desea DESACTIVAR este usuario? No podrá ingresar al portal.')) {
                      alert('Usuario desactivado exitosamente (Simulación).');
                    }
                  }}
                  className="bg-amber-100 text-amber-700 hover:bg-amber-200 px-4 py-2 rounded text-xs font-bold transition-colors"
                >
                  Desactivar Acceso
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('ALERTA CRÍTICA: ¿Está absolutamente seguro de ELIMINAR este usuario y todo su historial de forma permanente?')) {
                      alert('Función de eliminación bloqueada por seguridad. Requiere permisos de Super Administrador.');
                    }
                  }}
                  className="bg-red-100 text-red-700 hover:bg-red-200 px-4 py-2 rounded text-xs font-bold transition-colors"
                >
                  Eliminar Usuario Definitivamente
                </button>
              </div>
            )}

            {/* INLINE CONDOMINIO UNITS */}
            {!isNew && formData.Clasificacion === 'Condominio' && formData.id && (
              <div className="mb-6">
                <UnidadesModal
                  isInline={true}
                  condominioId={formData.id}
                  condominioNombre={formData.Contribuyente}
                  condominioIdentidad={formData.Identidad}
                />
              </div>
            )}

            <div className="flex justify-between items-center pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={calcularTarifa}
                disabled={isCalculating}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-2 rounded text-xs font-semibold transition-colors flex items-center gap-2 border border-slate-300"
              >
                {isCalculating ? 'Calculando...' : 'Calcular Tarifa Mensual'}
              </button>

              <button type="submit" disabled={isSaving} className="border border-orange-500 text-orange-500 hover:bg-orange-50 disabled:opacity-50 px-6 py-2 rounded text-xs font-medium transition-colors flex items-center gap-2">
                <Plus className="w-3 h-3" /> {isSaving ? 'Guardando...' : (isNew ? 'Agregar Contribuyente' : 'Actualizar Contribuyente')}
              </button>
            </div>

            {showCalculation && calculoDetalle && (
              <div className="mt-6 bg-slate-50 border border-slate-200 rounded p-4 animate-in fade-in slide-in-from-bottom-2">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <Building className="w-4 h-4 text-slate-500" /> Detalle de Cálculo de Aseo Urbano
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-600 bg-white p-3 border border-slate-100 rounded">
                  <div>
                    <p className="mb-1"><span className="font-semibold text-slate-700">Clasificación:</span> {calculoDetalle.leyenda}</p>
                    <p className="mb-1"><span className="font-semibold text-slate-700">Factor Multiplicador (Ordenanza):</span> {calculoDetalle.factor} TCMMV-BCV</p>
                  </div>
                  <div>
                    <p className="mb-1"><span className="font-semibold text-slate-700">Tasa de Cambio Oficial:</span> {bcvRate} Bs/EUR</p>
                    <p className="text-[10px] text-slate-400 italic mb-1">Fuente: {calculoDetalle.fuente} al {new Date().toLocaleDateString()}</p>
                  </div>
                  <div className="md:col-span-2 pt-2 border-t border-slate-100 flex justify-between items-center">
                    <p className="text-xs font-medium">Fórmula: {calculoDetalle.factor} × {bcvRate} Bs</p>
                    <div className="flex items-center gap-4">
                      <p className="text-lg font-bold text-green-700">Total Mensual: Bs. {calculoDetalle.totalBs}</p>
                      {!isNew && (
                        <button
                          type="button"
                          onClick={() => setIsDebtModalOpen(true)}
                          className="bg-orange-100 text-orange-700 hover:bg-orange-200 px-3 py-1.5 rounded text-xs font-bold transition-colors flex items-center gap-1 shadow-sm"
                        >
                          <Edit className="w-3.5 h-3.5" /> Ajustar Deuda (Ordenanza)
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {calculoDetalle.desglose && calculoDetalle.desglose.length > 0 && (
                  <div className="mt-4 border border-slate-200 rounded overflow-hidden shadow-sm">
                    <div className="bg-slate-100 px-3 py-2 border-b border-slate-200 flex justify-between items-center">
                      <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">Desglose Detallado por Inmueble</span>
                      <span className="text-[10px] font-medium text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">{calculoDetalle.desglose.length} registros</span>
                    </div>
                    <div className="max-h-[250px] overflow-y-auto bg-white">
                      <table className="w-full text-left text-[10px] text-slate-600">
                        <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10 shadow-sm">
                          <tr>
                            <th className="px-3 py-2 font-semibold border-r border-slate-100">Identificador</th>
                            <th className="px-3 py-2 font-semibold border-r border-slate-100">Concepto / Clasificación</th>
                            <th className="px-3 py-2 font-semibold text-right border-r border-slate-100 w-24">Factor (EUR)</th>
                            <th className="px-3 py-2 font-semibold text-right text-green-700 w-24">Monto (Bs)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {calculoDetalle.desglose.map((item: any, i: number) => (
                            <tr key={i} className="border-b border-slate-100 hover:bg-blue-50 transition-colors">
                              <td className="px-3 py-2 font-medium border-r border-slate-100">{item.numeracion}</td>
                              <td className="px-3 py-2 truncate max-w-[200px] border-r border-slate-100">{item.leyenda}</td>
                              <td className="px-3 py-2 text-right border-r border-slate-100">{Number(item.factor || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                              <td className="px-3 py-2 text-right font-bold text-green-700 bg-green-50/30">{Number(item.montoBs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </form>

        {/* MODAL DE AJUSTE DE DEUDA */}
        {isDebtModalOpen && calculoDetalle && formData && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
              <div className="bg-slate-800 p-4 flex items-center justify-between">
                <h2 className="text-white font-bold flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-orange-400" />
                  Ajustar Deuda del Contribuyente
                </h2>
                <button onClick={() => setIsDebtModalOpen(false)} className="text-slate-400 hover:text-white transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6">
                <div className="bg-slate-50 rounded-lg p-4 border border-slate-200 space-y-2">
                  <p className="text-sm"><span className="font-semibold text-slate-700">Contribuyente:</span> {formData.Contribuyente} ({formData.Identidad})</p>
                  <p className="text-sm"><span className="font-semibold text-slate-700">Clasificación:</span> {calculoDetalle.leyenda}</p>
                </div>

                <div className="space-y-4">
                  <div className="flex justify-between items-center bg-blue-50 p-3 rounded border border-blue-100">
                    <span className="text-sm font-semibold text-blue-800">Tarifa Mensual (MMV):</span>
                    <span className="font-bold text-blue-900 text-lg">{calculoDetalle.factor.toFixed(2)}</span>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Meses a adeudar (Morosidad Ajustada)</label>
                    <input
                      type="number"
                      min="0"
                      value={debtMonths}
                      onChange={(e) => setDebtMonths(Number(e.target.value))}
                      className="w-full border-2 border-slate-200 rounded-lg px-4 py-2 font-semibold text-slate-700 focus:border-orange-500 outline-none"
                    />
                  </div>



                  <div className="flex justify-between items-center bg-orange-50 p-4 rounded-lg border border-orange-200 shadow-inner">
                    <span className="font-bold text-orange-800">Nueva Deuda Total:</span>
                    <div className="text-right">
                      <span className="block font-black text-orange-600 text-2xl">{(calculoDetalle.factor * debtMonths).toFixed(2)} MMV</span>
                      <span className="block text-xs font-semibold text-orange-700 mt-1">â‰ˆ Bs. {(calculoDetalle.factor * debtMonths * (bcvRate ? parseFloat(bcvRate.replace(',', '.')) : 1)).toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 bg-amber-50 p-3 rounded border border-amber-200">
                  <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-700 leading-relaxed font-medium">
                    Al confirmar, se **borrarán todos los recibos (recibos) pendientes** actuales de este usuario y se generará un **único recibo nuevo** con el monto total ajustado.
                  </p>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setIsDebtModalOpen(false)}
                    className="flex-1 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold py-2.5 rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleAjustarDeuda}
                    disabled={isProcessingDebt}
                    className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold py-2.5 rounded-lg transition-colors shadow-sm disabled:opacity-70 flex justify-center"
                  >
                    {isProcessingDebt ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : 'Confirmar Ajuste'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const columns = [
    {
      key: 'cod_cont',
      header: 'Código',
      render: (row: any) => <span className="font-bold text-slate-700">{row.cod_cont || row.CodCont || 'N/A'}</span>
    },
    { key: 'Identidad', header: 'R.I.F. / Cédula' },
    { key: 'Contribuyente', header: 'Nombre / Razón Social' },
    {
      key: 'FechaRegistro',
      header: 'Registro',
      render: (row: any) => {
        const fecha = row.FechaRegistro || row.created_at;
        if (!fecha) return <span className="text-[10px] text-slate-400">N/D</span>;
        const d = new Date(fecha);
        const now = new Date();
        const isNew = (now.getTime() - d.getTime()) < 30 * 24 * 60 * 60 * 1000;
        return (
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-600">{d.toLocaleDateString('es-VE')}</span>
            {isNew && <span className="text-[9px] bg-emerald-100 text-emerald-700 font-bold px-1 rounded mt-0.5">NUEVO</span>}
          </div>
        );
      }
    },
    {
      key: 'Clasificacion',
      header: 'Clasificación',
      render: (row: any) => {
        const clase = row.Clasificacion || 'Residencial';
        const detalle = clase.includes('Comercial') ? row.ActividadComercial : (row.TipoResidencia || 'No asignado');
        return (
          <div className="flex flex-col">
            <span className={`text-xs font-semibold ${clase === 'Residencial' ? 'text-emerald-600' : 'text-blue-600'}`}>{clase}</span>
            <span className="text-[10px] text-slate-500 truncate max-w-[150px]">{detalle}</span>
          </div>
        );
      }
    },
    {
      key: 'Direccion',
      header: 'Dirección',
      render: (row: any) => (
        <div>
          <p className="text-[10px] text-slate-600 line-clamp-2 max-w-[200px]">{row.Direccion}</p>
          {row.coordenadas && (
            <a href={`https://www.google.com/maps?q=${row.coordenadas.lat},${row.coordenadas.lng}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:underline mt-1 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
              <MapPin size={10} />
              Ver Mapa
            </a>
          )}
        </div>
      )
    },
    { key: 'Telefono', header: 'Teléfono' },
    { key: 'Correo', header: 'Correo Electrónico' },
    {
      key: 'actions',
      header: 'Acciones / Estatus',
      render: (row: any) => {
        // Calculo real de deuda y convenios
        const idRow = row.Identidad || row.identidad || '';
        const idLimpio = idRow.replace(/-/g, '');
        const rowRecibos = recibos.filter((r: any) =>
          (r.identidad === idRow || r.identidad?.replace(/-/g, '') === idLimpio) &&
          r.estado !== 'Pagado' && r.estado !== 'Anulado'
        );
        const debtAmountNum = rowRecibos.reduce((sum: number, r: any) => {
          const m = parseFloat(String(r.monto || '0').replace(/[^0-9.]/g, ''));
          return sum + (isNaN(m) ? 0 : m);
        }, 0);
        const hasPendingOrVerif = rowRecibos.some((r: any) => r.estado === 'Pendiente' || r.estado === 'Por Verificar' || r.estado === 'Abonado');
        const hasDebt = debtAmountNum > 0.01 || hasPendingOrVerif;
        const debtAmount = hasDebt ? debtAmountNum.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00';

        const hasAgreement = convenios.some((c: any) =>
          (c.identidad === idRow || c.identidad?.replace(/-/g, '') === idLimpio) &&
          c.estado === 'Activo'
        );

        return (
          <div className="flex gap-2 items-center">
            <button
              onClick={() => { setViewData(row); setIsViewModalOpen(true); }}
              className="bg-blue-50 text-blue-600 hover:bg-blue-100 p-1.5 rounded transition-colors"
              title="Ver Detalles"
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleEdit(row)}
              className="bg-slate-100 text-slate-600 hover:bg-slate-200 p-1.5 rounded transition-colors"
              title="Editar"
            >
              <Edit className="w-4 h-4" />
            </button>
            <button
              onClick={() => { setSelectedDebtRow(row); setDebtModalOpen(true); }}
              className="bg-orange-50 text-orange-600 hover:bg-orange-100 p-1.5 rounded transition-colors"
              title="Ajustar Deuda"
            >
              <Calculator className="w-4 h-4" />
            </button>
            {hasDebt ? (
              <button
                className="bg-red-50 text-red-600 p-1.5 rounded cursor-default"
                title={debtAmountNum > 0.01 ? `Deuda pendiente: Bs. ${debtAmount}` : 'Pagos en verificación o recibos pendientes de conciliación'}
              >
                <DollarSign className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const isCondominio = (row.CantidadInmuebles && parseInt(row.CantidadInmuebles) > 1) ||
                    (row.Contribuyente && row.Contribuyente.toUpperCase().includes('CONDOMINIO'));

                  if (isCondominio) {
                    // Open view modal to let them select specific unit
                    setViewData(row);
                    setIsViewModalOpen(true);
                  } else {
                    generarSolvenciaIndividual(row, 'general');
                  }
                }}
                className="bg-emerald-50 text-emerald-600 hover:bg-emerald-100 p-1.5 rounded transition-colors flex items-center gap-1"
                title="Descargar Solvencia"
              >
                <Download className="w-4 h-4" />
              </button>
            )}
            <button
              className={`${hasAgreement ? 'bg-blue-50 text-blue-600 hover:bg-blue-100' : 'bg-slate-50 text-slate-400 cursor-default'} p-1.5 rounded transition-colors`}
              title={hasAgreement ? 'Tiene convenio activo' : 'Sin convenios'}
            >
              <Handshake className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleDeactivate(row)}
              className="bg-amber-50 text-amber-600 hover:bg-amber-100 p-1.5 rounded transition-colors"
              title="Desactivar Contribuyente"
            >
              <Power className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleDelete(row)}
              className="bg-red-50 text-red-600 hover:bg-red-100 p-1.5 rounded transition-colors"
              title="Eliminar Contribuyente"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      }
    }
  ];

  const inactiveColumns = [
    {
      key: 'cod_cont',
      header: 'Código',
      render: (row: any) => <span className="font-bold text-slate-700">{row.cod_cont || row.CodCont || 'N/A'}</span>
    },
    { key: 'Identidad', header: 'R.I.F. / Cédula' },
    { key: 'Contribuyente', header: 'Nombre / Razón Social' },
    {
      key: 'Estado',
      header: 'Estatus',
      render: (row: any) => (
        <span className={`px-2 py-1 rounded text-[10px] font-bold ${row.Estado === 'Eliminado' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
          {row.Estado}
        </span>
      )
    },
    {
      key: 'Motivo',
      header: 'Motivo de Baja',
      render: (row: any) => {
        const auditLog = auditLogs?.find((log: any) =>
          (log.action === 'ELIMINAR_CONTRIBUYENTE' || log.action === 'DESACTIVAR_CONTRIBUYENTE') &&
          log.details.includes(row.Identidad)
        );
        let motivo = 'No registrado';
        if (auditLog) {
          try {
            const parsed = JSON.parse(auditLog.details);
            motivo = parsed.motivo || motivo;
          } catch (e) { }
        }
        return <p className="text-[10px] text-slate-600 italic max-w-[250px] line-clamp-3">{motivo}</p>;
      }
    }
  ];

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto p-6">
      <div className="flex items-center justify-between pb-4 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-slate-700" />
          <h1 className="text-lg font-semibold text-slate-800 uppercase tracking-wide">
            Listado de Contribuyentes
          </h1>
          {(() => {
            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            const newThisMonth = contribuyentes.filter((c: any) => {
              const fecha = c.FechaRegistro || c.created_at;
              if (!fecha) return false;
              return new Date(fecha) >= startOfMonth;
            }).length;
            if (newThisMonth > 0) return (
              <span className="bg-emerald-100 text-emerald-700 border border-emerald-300 text-xs font-bold px-2 py-0.5 rounded-full">
                +{newThisMonth} este mes
              </span>
            );
            return null;
          })()}
        </div>
        <div className="flex items-center gap-3">
          <div className="relative inline-block text-left">
            <div className="inline-flex shadow-sm rounded-md overflow-hidden">
              <button
                onClick={() => exportarExcelContribuyentes(tipoFiltroClasificacion)}
                className="bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-2 text-xs font-bold transition-colors flex items-center gap-1.5"
                title={`Descargar Excel con Logos (${tipoFiltroClasificacion.toUpperCase()})`}
              >
                <Download className="w-4 h-4" /> Exportar a Excel
              </button>
              <button
                type="button"
                onClick={() => exportarExcelContribuyentes('todos')}
                className="bg-emerald-700 hover:bg-emerald-800 text-white px-2 py-2 text-[10px] font-bold border-l border-emerald-600 transition-colors"
                title="Exportar Todos"
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => exportarExcelContribuyentes('residencial')}
                className="bg-emerald-700 hover:bg-emerald-800 text-white px-2 py-2 text-[10px] font-bold border-l border-emerald-600 transition-colors"
                title="Exportar Solo Residenciales"
              >
                Resid.
              </button>
              <button
                type="button"
                onClick={() => exportarExcelContribuyentes('comercial')}
                className="bg-emerald-700 hover:bg-emerald-800 text-white px-2 py-2 text-[10px] font-bold border-l border-emerald-600 transition-colors"
                title="Exportar Solo Comerciales"
              >
                Comerc.
              </button>
            </div>
          </div>
          <button onClick={handleAdd} className="bg-slate-800 text-white hover:bg-slate-700 px-4 py-2 rounded text-sm font-medium transition-colors flex items-center gap-2 shadow-sm">
            <Plus className="w-4 h-4" /> Nuevo Registro
          </button>
        </div>
      </div>

      {/* Tabs Principales y Filtro por Tipo de Usuario */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 mt-4 pb-2">
        <div className="flex gap-4">
          <button
            onClick={() => setActiveTab('Activos')}
            className={`pb-2 px-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'Activos' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
          >
            Activos
          </button>
          <button
            onClick={() => setActiveTab('Inactivos')}
            className={`pb-2 px-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'Inactivos' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
          >
            Usuarios Inactivos / Eliminados
          </button>
        </div>

        {/* Selector de Tipo de Usuario (Todos / Residencial / Comercial) */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
          <span className="text-[11px] font-bold text-slate-500 uppercase px-2 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400" /> Ver:
          </span>
          <button
            onClick={() => setTipoFiltroClasificacion('todos')}
            className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${tipoFiltroClasificacion === 'todos'
              ? 'bg-white text-slate-800 shadow-xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Todos ({contribuyentes.length})
          </button>
          <button
            onClick={() => setTipoFiltroClasificacion('residencial')}
            className={`px-3 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1 ${tipoFiltroClasificacion === 'residencial'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-emerald-700'
              }`}
          >
            <HomeIcon className="w-3 h-3" /> Residenciales
          </button>
          <button
            onClick={() => setTipoFiltroClasificacion('comercial')}
            className={`px-3 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1 ${tipoFiltroClasificacion === 'comercial'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-blue-700'
              }`}
          >
            <Building className="w-3 h-3" /> Comerciales
          </button>
        </div>
      </div>

      <div className="bg-white rounded border border-slate-200 shadow-sm mt-4 overflow-hidden">
        <DataTable data={filteredContribuyentes} columns={activeTab === 'Activos' ? columns : inactiveColumns} itemsPerPage={15} />
      </div>

      {isViewModalOpen && viewData && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-600" />
                Detalles del Contribuyente
              </h3>
              <button onClick={() => setIsViewModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Bloque Superior: QR Oficial del Contribuyente y Estatus de Solvencia */}
              {(() => {
                const totalDeudaActual = viewFacturasDb.reduce((acc: number, f: any) => {
                  const m = parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
                  return acc + m;
                }, 0);
                const hasFacturasNoPagadas = viewFacturasDb.some((f: any) => f.estado === 'Pendiente' || f.estado === 'Por Verificar' || f.estado === 'Abonado');
                const isSolventeLive = !hasFacturasNoPagadas && totalDeudaActual <= 0;
                const qrTargetUrl = typeof window !== 'undefined'
                  ? `${window.location.origin}/validar?codigo=${encodeURIComponent(viewData.Codigo || viewData.Identidad)}`
                  : `https://aseosilva.globalrecca.com/validar?codigo=${encodeURIComponent(viewData.Codigo || viewData.Identidad)}`;

                return (
                  <div className={`p-4 rounded-xl border flex flex-col md:flex-row items-center gap-5 shadow-sm transition-all ${isSolventeLive
                    ? 'bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-emerald-200'
                    : 'bg-gradient-to-r from-rose-50 via-red-50 to-orange-50 border-rose-200'
                    }`}>
                    {/* Código QR Interactivo */}
                    <div className="flex flex-col items-center bg-white p-2.5 rounded-xl border border-slate-200/90 shadow-sm shrink-0">
                      {viewQrDataUrl ? (
                        <a href={qrTargetUrl} target="_blank" rel="noopener noreferrer" title="Clic para probar enlace de validación pública">
                          <img
                            src={viewQrDataUrl}
                            alt={`QR ${viewData.Identidad}`}
                            className="w-32 h-32 object-contain hover:scale-105 transition-transform cursor-pointer"
                          />
                        </a>
                      ) : (
                        <div className="w-32 h-32 bg-slate-100 flex items-center justify-center text-slate-400">
                          <QrCode className="w-8 h-8 animate-pulse" />
                        </div>
                      )}
                      <span className="text-[10px] font-mono font-bold text-slate-500 mt-1">
                        {viewData.Codigo || viewData.Identidad}
                      </span>
                    </div>

                    {/* Resumen de Solvencia y Datos de Verificación */}
                    <div className="flex-1 space-y-2 text-center md:text-left">
                      <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                        <span className="text-[10px] font-extrabold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-slate-800 text-white flex items-center gap-1">
                          <QrCode className="w-3 h-3 text-cyan-300" /> CÓDIGO QR OFICIAL
                        </span>
                        {isSolventeLive ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-600 text-white px-3 py-0.5 rounded-full text-xs font-black shadow-sm">
                            <CheckCircle className="w-3.5 h-3.5" /> SOLVENTE
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-rose-600 text-white px-3 py-0.5 rounded-full text-xs font-black shadow-sm">
                            <AlertCircle className="w-3.5 h-3.5" /> CON DEUDA PENDIENTE
                          </span>
                        )}
                      </div>

                      <h4 className="text-base font-black text-slate-800">
                        {viewData.Contribuyente}
                      </h4>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {isSolventeLive ? (
                          <span className="text-emerald-800 font-medium">
                            Este contribuyente se encuentra <strong>100% al día</strong> con el servicio de Aseo Urbano. Al escanear este código QR se muestra su solvencia municipal oficial e información predial.
                          </span>
                        ) : (
                          <span className="text-rose-800 font-medium">
                            Posee <strong>{viewFacturasDb.length} recibo(s)</strong> pendientes o en verificación por un total de <strong>Bs. {totalDeudaActual.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>. Al escanear el QR se detalla el estado de deuda en vivo.
                          </span>
                        )}
                      </p>

                      <div className="pt-1 flex flex-wrap items-center justify-center md:justify-start gap-2">
                        <a
                          href={qrTargetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 px-3 py-1 rounded-lg transition-colors shadow-xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" /> Probar Escaneo / Abrir Página
                        </a>
                        {viewQrDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                const canvas = document.createElement('canvas');
                                const W = 560;
                                const H = 680;
                                canvas.width = W;
                                canvas.height = H;
                                const ctx = canvas.getContext('2d');
                                if (!ctx) return;

                                // Fondo blanco
                                ctx.fillStyle = '#FFFFFF';
                                ctx.fillRect(0, 0, W, H);

                                // Borde institucional
                                ctx.strokeStyle = '#0F4C3A';
                                ctx.lineWidth = 8;
                                ctx.strokeRect(10, 10, W - 20, H - 20);

                                // Cabecera verde institucional
                                ctx.fillStyle = '#0F4C3A';
                                ctx.fillRect(10, 10, W - 20, 118);

                                // Título principal: ALCALDÍA DEL MUNICIPIO SILVA
                                ctx.fillStyle = '#FFFFFF';
                                ctx.textAlign = 'center';
                                ctx.font = 'bold 26px Arial, sans-serif';
                                ctx.fillText('ALCALDÍA DEL MUNICIPIO SILVA', W / 2, 56);

                                // Subtítulo ISMA
                                ctx.fillStyle = '#D1FAE5';
                                ctx.font = 'bold 16px Arial, sans-serif';
                                ctx.fillText('ISMA • SERVICIO DE ASEO URBANO', W / 2, 86);
                                ctx.font = '13px Arial, sans-serif';
                                ctx.fillText('Tucacas, Estado Falcón — Verificación Oficial QR', W / 2, 110);

                                // Dibujar imagen QR centrada
                                const img = new Image();
                                img.onload = () => {
                                  const qrSize = 350;
                                  const qrX = (W - qrSize) / 2;
                                  const qrY = 150;
                                  ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

                                  // Marco suave alrededor del QR
                                  ctx.strokeStyle = '#CBD5E1';
                                  ctx.lineWidth = 2;
                                  ctx.strokeRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);

                                  // Datos del contribuyente
                                  ctx.fillStyle = '#0F172A';
                                  ctx.font = 'bold 18px Arial, sans-serif';
                                  const nombre = String(viewData.Contribuyente || 'CONTRIBUYENTE').slice(0, 38);
                                  ctx.fillText(nombre, W / 2, 545);

                                  ctx.fillStyle = '#334155';
                                  ctx.font = 'bold 16px monospace';
                                  ctx.fillText(`RIF / C.I.: ${viewData.Identidad || 'N/A'}   |   CÓD: ${viewData.Codigo || 'N/A'}`, W / 2, 578);

                                  // Franja inferior
                                  ctx.fillStyle = '#F1F5F9';
                                  ctx.fillRect(14, 608, W - 28, 58);
                                  ctx.fillStyle = '#0F4C3A';
                                  ctx.font = 'bold 13px Arial, sans-serif';
                                  ctx.fillText('Escanea este código QR para validar solvencia y estado de cuenta', W / 2, 642);

                                  const pngUrl = canvas.toDataURL('image/png');
                                  const a = document.createElement('a');
                                  a.href = pngUrl;
                                  a.download = `QR_Alcaldia_Silva_${(viewData.Identidad || 'contribuyente').replace(/[^a-zA-Z0-9]/g, '_')}.png`;
                                  document.body.appendChild(a);
                                  a.click();
                                  document.body.removeChild(a);
                                };
                                img.src = viewQrDataUrl;
                              } catch (err) {
                                console.error('Error descargando QR con encabezado:', err);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1 rounded-lg transition-colors shadow-xs cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-slate-500" /> Descargar Imagen QR
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">R.I.F. / Cédula</span>
                  <p className="text-sm font-semibold text-slate-700">{viewData.Identidad}</p>
                </div>
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">Razón Social</span>
                  <p className="text-sm font-semibold text-slate-700">{viewData.Contribuyente}</p>
                </div>
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">Teléfono</span>
                  <p className="text-sm font-semibold text-slate-700">{viewData.Telefono || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">Correo Electrónico</span>
                  <p className="text-sm font-semibold text-slate-700">{viewData.Correo || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 col-span-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">Dirección</span>
                  <p className="text-sm font-medium text-slate-700">{viewData.Direccion || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 col-span-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">Actividad Económica / Clasificación</span>
                  <p className="text-sm font-semibold text-slate-700">{viewData.Actividad || 'N/A'}</p>
                </div>
                <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-100 col-span-1">
                  <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mb-1 block">Saldo a Favor</span>
                  <p className="text-lg font-black text-emerald-700">Bs. {viewData.SaldoFavor ? Number(viewData.SaldoFavor).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0,00'}</p>
                </div>
              </div>

              {/* Ficha de Censo Inmobiliario */}
              {(() => {
                const userInms = inmuebles.filter((i: any) =>
                  (i.identidad || '').replace(/-/g, '').toUpperCase() === (viewData?.Identidad || '').replace(/-/g, '').toUpperCase()
                );

                if (userInms.length === 0) return null;

                return (
                  <div className="mt-6 bg-slate-50 border border-slate-200 rounded p-4">
                    <h4 className="font-bold text-slate-700 uppercase tracking-wide mb-3 flex items-center gap-2 text-xs">
                      <FileText className="w-4 h-4 text-slate-500" /> Ficha del Censo Inmobiliario
                    </h4>
                    <div className="space-y-3">
                      {userInms.map((inm: any, idx: number) => (
                        <div key={idx} className="bg-white p-3 rounded border border-slate-200 shadow-sm grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                          <div className="col-span-2 md:col-span-4 border-b border-slate-100 pb-2 mb-1 flex items-center justify-between">
                            <span className="font-bold text-blue-700">{inm.inmueble || inm.cod_cont || `Inmueble ${idx + 1}`}</span>
                            <div className="flex items-center gap-2">
                              <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-medium">{inm.tipo || 'N/A'}</span>
                              <button
                                type="button"
                                onClick={() => handleEliminarActividadInmueble(inm)}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 px-2 py-0.5 rounded transition-colors"
                                title="Eliminar actividad directamente"
                              >
                                <Trash2 className="w-3 h-3" />
                                Eliminar Actividad
                              </button>
                            </div>
                          </div>

                          <div>
                            <span className="block text-[10px] text-slate-400 font-bold uppercase">Clasificación</span>
                            <span className="font-medium text-slate-700">{inm.clasificacion || 'Residencial'}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] text-slate-400 font-bold uppercase">Act. Económica</span>
                            <span className="font-medium text-slate-700 truncate block" title={inm.actividad_principal}>{inm.actividad_principal || 'N/A'}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] text-slate-400 font-bold uppercase">Metraje (m²)</span>
                            <span className="font-medium text-slate-700">{inm.area || inm.area_operativa || 'N/A'} m²</span>
                          </div>
                          <div>
                            <span className="block text-[10px] text-slate-400 font-bold uppercase">Estatus</span>
                            <span className="font-medium text-slate-700">{inm.estado || 'Vigente'}</span>
                          </div>
                          <div className="col-span-2 md:col-span-4 pt-1">
                            <span className="block text-[10px] text-slate-400 font-bold uppercase">Dirección</span>
                            <span className="font-medium text-slate-700">{inm.direccion || 'No especificada'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {viewCalculo && (
                <div className="mt-6 bg-slate-50 border border-slate-200 rounded p-4">
                  <h4 className="font-bold text-slate-700 uppercase tracking-wide mb-3 flex items-center gap-2 text-xs">
                    <Building className="w-4 h-4 text-slate-500" /> Cálculo Mensual de Aseo Urbano
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-600 bg-white p-3 border border-slate-100 rounded">
                    <div>
                      <p className="mb-1"><span className="font-semibold text-slate-700">Clasificación:</span> {viewCalculo.leyenda}</p>
                      <p className="mb-1"><span className="font-semibold text-slate-700">Factor Multiplicador:</span> {viewCalculo.factor} TCMMV</p>
                    </div>
                    <div>
                      <p className="mb-1"><span className="font-semibold text-slate-700">Tasa de Cambio Oficial:</span> {Number(viewCalculo.tasaBcv || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} Bs</p>
                    </div>
                    <div className="md:col-span-2 pt-2 border-t border-slate-100 flex justify-between items-center">
                      <p className="text-xs font-medium">Fórmula: {viewCalculo.factor} × {Number(viewCalculo.tasaBcv || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} Bs</p>
                      <p className="text-lg font-bold text-green-700">Total Mensual: Bs. {Number(viewCalculo.totalBs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    </div>
                  </div>

                  {viewCalculo.desglose && viewCalculo.desglose.length > 0 && (
                    <div className="mt-4 border border-slate-200 rounded overflow-hidden shadow-sm">
                      <div className="bg-slate-100 px-3 py-2 border-b border-slate-200">
                        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">Desglose por Inmueble</span>
                      </div>
                      <div className="max-h-[150px] overflow-y-auto bg-white">
                        <table className="w-full text-left text-[10px] text-slate-600">
                          <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Identificador</th>
                              <th className="px-3 py-2 font-semibold">Concepto</th>
                              <th className="px-3 py-2 font-semibold text-right">Factor (EUR)</th>
                              <th className="px-3 py-2 font-semibold text-right text-green-700">Monto (Bs)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {viewCalculo.desglose.map((item: any, i: number) => (
                              <tr key={i} className="border-b border-slate-100 last:border-0">
                                <td className="px-3 py-2 font-medium">{item.numeracion}</td>
                                <td className="px-3 py-2">{item.leyenda}</td>
                                <td className="px-3 py-2 text-right">{Number(item.factor || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                <td className="px-3 py-2 text-right font-bold text-green-700">{Number(item.montoBs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-6 border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                {/* CABECERA ROJA CON LOS DOS BOTONES DE EXPORTACIÓN */}
                <div className="bg-red-50 px-4 py-3 border-b border-red-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-5 h-5 text-red-600" />
                    <h4 className="font-bold text-red-800 text-base">Estado de Cuenta (Deuda Actual)</h4>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <label
                      className={`flex items-center gap-1.5 cursor-pointer px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        ocultarSaldoFavorPdf
                          ? 'bg-amber-100 border-amber-400 text-amber-900'
                          : 'bg-white hover:bg-amber-50 border-slate-300 text-slate-700'
                      }`}
                      title="Si se marca, el PDF del Estado de Cuenta se genera sin mostrar ni descontar el Saldo a Favor / Notas de Crédito"
                    >
                      <input
                        type="checkbox"
                        checked={ocultarSaldoFavorPdf}
                        onChange={(e) => setOcultarSaldoFavorPdf(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded border-slate-300 focus:ring-amber-500"
                      />
                      Ocultar Saldo a Favor / NC
                    </label>
                    <button
                      type="button"
                      onClick={() => imprimirEstadoDeCuenta('agrupado')}
                      className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-900 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all hover:scale-[1.02] active:scale-95"
                      title="Exportar PDF consolidando todos los meses en un solo período"
                    >
                      <FileText className="w-4 h-4 text-amber-400" /> 📦 Exportar Agrupado (Período)
                    </button>
                    <button
                      type="button"
                      onClick={() => imprimirEstadoDeCuenta('detallada')}
                      className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all hover:scale-[1.02] active:scale-95"
                      title="Exportar PDF con desglose detallado mes a mes"
                    >
                      <FileText className="w-4 h-4" /> 📋 Exportar Detallado
                    </button>
                  </div>
                </div>

                {/* SELECTOR DE VISTA: DOS BOTONES DIRECTOS (AGRUPADO VS DETALLADA) */}
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">Modo de visualización:</span>
                    <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-200 shadow-inner">
                      <button
                        type="button"
                        onClick={() => setTipoVistaDeuda('agrupado')}
                        className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-all ${tipoVistaDeuda === 'agrupado'
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-300/60'
                          }`}
                      >
                        📦 Agrupado por Período
                      </button>
                      <button
                        type="button"
                        onClick={() => setTipoVistaDeuda('detallada')}
                        className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-all ${tipoVistaDeuda === 'detallada'
                          ? 'bg-red-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-300/60'
                          }`}
                      >
                        📋 Detallada (Mes a Mes)
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 font-semibold bg-white px-3 py-1 rounded-md border border-slate-200 shadow-sm">
                    Período Detectado: <strong className="text-slate-900">{calcularPeriodoDeudas(viewFacturasDb)}</strong>
                  </div>
                </div>

                <div className="p-0">
                  {(() => {
                    const deudas = [...viewFacturasDb].sort((a: any, b: any) => {
                      const dA = new Date(a.emision || '1900-01-01').getTime();
                      const dB = new Date(b.emision || '1900-01-01').getTime();
                      return dA - dB;
                    });

                    const periodoTexto = calcularPeriodoDeudas(deudas);

                    const userInms = inmuebles.filter((i: any) =>
                      (i.identidad || '').replace(/-/g, '').toUpperCase() === (viewData?.Identidad || '').replace(/-/g, '').toUpperCase()
                    );
                    const cleanCode = (s: any) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

                    const getMontoActual = (f: any): number => {
                      if (f.estado === 'Abonado') return parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
                      let base = parseFloat(String(f.monto || '0').replace(/[^\d.]/g, '')) || 0;
                      const ajuste = facturasAjustes[f.referencia];
                      if (ajuste) {
                        if (ajuste.mmv_mes && ajuste.mmv_mes > 0 && tcmmv > 0) {
                          base = parseFloat((ajuste.mmv_mes * tcmmv).toFixed(2));
                        } else if (ajuste.monto) {
                          base = parseFloat(ajuste.monto);
                        }
                      } else if (f.referencia?.startsWith('CM-')) {
                        const refClean = cleanCode(f.referencia);
                        const activeInms = userInms.filter((i: any) => i.estado !== 'Eliminado');
                        let specificInms = activeInms.filter((inm: any) => {
                          const inmClean = cleanCode(inm.inmueble || inm.Inmueble);
                          return inmClean && inmClean.length > 2 && inmClean !== 'principal' && refClean.includes(inmClean);
                        });
                        if (specificInms.length === 0) {
                          specificInms = activeInms.filter((inm: any) => {
                            const codClean = cleanCode(inm.cod_cont);
                            return codClean && codClean.length > 2 && refClean.includes(codClean);
                          });
                        }
                        const targetInms = specificInms.length > 0 ? specificInms : (activeInms.length > 0 ? activeInms : userInms);

                        if (targetInms.length > 0 && tcmmv > 0) {
                          let sumMMV = 0;
                          targetInms.forEach((inm: any) => {
                            const cant = parseFloat(inm.cant_inmuebles || 1);
                            const mmv = parseFloat(inm.mmv_mes || 0);
                            if (mmv > 0) sumMMV += cant * mmv;
                          });
                          if (sumMMV > 0) base = parseFloat((sumMMV * tcmmv).toFixed(2));
                        }
                      }

                      // Si la factura está en estatus 'Por Verificar', está amparada por un pago reportado
                      if (f.estado === 'Por Verificar') return 0;

                      let tienePagoPorVerificar = false;
                      let montoPendiente = 0;
                      let tasaPago = null;
                      viewPagos.filter((p: any) => p.estado === 'Por Verificar').forEach((p: any) => {
                        let det: any = {};
                        try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) { }
                        const refs: string[] = det.recibos || [];
                        if (refs.includes(f.referencia)) {
                          tienePagoPorVerificar = true;
                          const montoPago = parseFloat(String(p.monto || '0').replace(/[^\d.]/g, '')) || 0;
                          if (refs.length > 0) montoPendiente += (montoPago / refs.length);
                          if (det.tasa_bcv) tasaPago = parseFloat(det.tasa_bcv);
                        }
                      });

                      if (tienePagoPorVerificar) return 0;

                      if (tasaPago && tasaPago > 0 && f.referencia?.startsWith('CM-')) {
                        const refClean = cleanCode(f.referencia);
                        const activeInms = userInms.filter((i: any) => i.estado !== 'Eliminado');
                        let specificInms = activeInms.filter((inm: any) => {
                          const inmClean = cleanCode(inm.inmueble || inm.Inmueble);
                          return inmClean && inmClean.length > 2 && inmClean !== 'principal' && refClean.includes(inmClean);
                        });
                        if (specificInms.length === 0) {
                          specificInms = activeInms.filter((inm: any) => {
                            const codClean = cleanCode(inm.cod_cont);
                            return codClean && codClean.length > 2 && refClean.includes(codClean);
                          });
                        }
                        const targetInms = specificInms.length > 0 ? specificInms : (activeInms.length > 0 ? activeInms : userInms);

                        if (targetInms.length > 0) {
                          let sumMMV = 0;
                          targetInms.forEach((inm: any) => {
                            const cant = parseFloat(inm.cant_inmuebles || 1);
                            const mmv = parseFloat(inm.mmv_mes || 0);
                            if (mmv > 0) sumMMV += cant * mmv;
                          });
                          if (sumMMV > 0) base = parseFloat((sumMMV * tasaPago).toFixed(2));
                        }
                      }

                      return Math.max(0, base - montoPendiente);
                    };

                    const totalBs = deudas.reduce((acc: number, f: any) => acc + getMontoActual(f), 0);

                    const deudasNoLiquidadas = deudas.filter((f: any) => f.estado === 'Pendiente' || f.estado === 'Por Verificar' || f.estado === 'Abonado');
                    if (deudasNoLiquidadas.length === 0 && totalBs <= 0) {
                      return (
                        <div className="p-6 text-center">
                          <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto mb-2" />
                          <p className="text-slate-600 font-medium mb-4">El contribuyente está solvente.</p>

                          <div className="max-w-xs mx-auto bg-green-50 p-4 rounded-lg border border-green-100">
                            {viewData.isCondominio ? (
                              <div className="space-y-3">
                                <label className="text-xs font-bold text-green-800 block text-left">Seleccione el Inmueble:</label>
                                <select
                                  className="w-full text-sm p-2 border border-green-200 rounded text-slate-700 bg-white"
                                  value={selectedSolvenciaInmueble}
                                  onChange={(e) => setSelectedSolvenciaInmueble(e.target.value)}
                                >
                                  <option value="">-- Condominio General --</option>
                                  {viewCalculo?.misInmuebles?.map((inm: any, idx: number) => (
                                    <option key={idx} value={inm.inmueble || `Local ${idx + 1}`}>
                                      {inm.inmueble || `Local ${idx + 1}`} - {inm.actividad_principal || 'Residencial'}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  onClick={() => generarSolvenciaIndividual(viewData, selectedSolvenciaInmueble)}
                                  className="w-full bg-green-600 hover:bg-green-700 text-white py-2 rounded shadow-sm text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                                >
                                  <Download className="w-4 h-4" />
                                  Descargar Solvencia
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => generarSolvenciaIndividual(viewData, 'general')}
                                className="w-full bg-green-600 hover:bg-green-700 text-white py-2 rounded shadow-sm text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                              >
                                <Download className="w-4 h-4" />
                                Descargar Solvencia
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div>
                        {/* BARRA DE MONTO TOTAL Y PERÍODO */}
                        <div className="p-4 bg-white border-b border-slate-100 flex flex-wrap justify-between items-center gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-600">Monto Total Adeudado:</span>
                            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-900 border border-amber-200">
                              PERÍODO: {periodoTexto}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">({deudas.length} mes{deudas.length === 1 ? '' : 'es'})</span>
                          </div>
                          <span className="text-xl font-black text-red-600">Bs. {totalBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>

                        {/* OPCIÓN 1: VISTA AGRUPADA POR PERÍODO */}
                        {tipoVistaDeuda === 'agrupado' ? (
                          <div className="p-4 bg-slate-50/50">
                            <div className="bg-white border-2 border-indigo-100 rounded-xl p-4 shadow-sm">
                              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-lg">
                                    📦
                                  </div>
                                  <div>
                                    <div className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">Período Consolidado / Agrupado</div>
                                    <div className="text-base font-black text-slate-900">{periodoTexto}</div>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div className="text-[10px] font-bold text-slate-400 uppercase">Monto Total Consolidado</div>
                                  <div className="text-xl font-black text-indigo-700">Bs. {totalBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                                </div>
                              </div>

                              <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                  <span className="text-slate-400 font-medium block text-[10px]">Meses Agrupados</span>
                                  <span className="font-bold text-slate-800 text-sm">{deudas.length} meses</span>
                                </div>
                                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                  <span className="text-slate-400 font-medium block text-[10px]">Estado de Deuda</span>
                                  <span className="font-bold text-amber-600 text-sm">Pendiente</span>
                                </div>
                                <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 flex items-center justify-center">
                                  <button
                                    type="button"
                                    onClick={() => imprimirEstadoDeCuenta('agrupado')}
                                    className="w-full bg-slate-900 hover:bg-black text-white py-2 px-3 rounded-lg font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-amber-400" /> Exportar Recibo Agrupado
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* OPCIÓN 2: VISTA DETALLADA MES A MES (LA ORIGINAL DE LA CAPTURA) */
                          <div className="bg-slate-50">
                            <table className="w-full text-sm text-left">
                              <thead className="bg-slate-100 text-slate-500 font-medium text-[10px] uppercase">
                                <tr>
                                  <th className="px-4 py-2">Referencia</th>
                                  <th className="px-4 py-2">Mes</th>
                                  <th className="px-4 py-2">Estado</th>
                                  <th className="px-4 py-2 text-right">Monto (Bs)</th>
                                  <th className="px-4 py-2 text-center w-10">Acción</th>
                                </tr>
                              </thead>
                              <tbody>
                                {deudas.map((d: any, idx: number) => {
                                  const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
                                  let mesLabel = d.emision || 'N/A';
                                  if (d.emision) {
                                    const parts = d.emision.split('-');
                                    if (parts.length >= 2) mesLabel = `${MESES[parseInt(parts[1]) - 1] || parts[1]} ${parts[0]}`;
                                  }
                                  return (
                                    <tr key={idx} className="border-b border-slate-100 last:border-0 bg-white group">
                                      <td className="px-4 py-2 font-medium text-slate-700 text-xs">{d.referencia}</td>
                                      <td className="px-4 py-2 text-slate-700 font-semibold text-xs whitespace-nowrap">
                                        <div>{mesLabel}</div>
                                        {facturasAjustes[d.referencia]?.actividad && (
                                          <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 inline-block mt-0.5">
                                            {facturasAjustes[d.referencia].actividad}
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-4 py-2">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${d.estado === 'Por Verificar' ? 'bg-blue-100 text-blue-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                          {d.estado || 'Pendiente'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-2 text-right font-bold text-slate-800">
                                        {getMontoActual(d) <= 0 && d.estado !== 'Abonado' && d.estado !== 'Pagado' ? (
                                          <span className="text-emerald-600">En Verificación</span>
                                        ) : (
                                          getMontoActual(d).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                        )}
                                      </td>
                                      <td className="px-4 py-2 text-center">
                                        <div className="flex items-center justify-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setModificandoMes(d);
                                              setNuevaActividadMes(viewData?.Actividad || '');
                                              setNuevoMontoMes(d.monto || '');
                                            }}
                                            className="text-blue-500 hover:text-blue-700 p-1 rounded-full hover:bg-blue-50 transition-colors"
                                            title="Modificar Actividad / Monto de este mes"
                                          >
                                            <Edit2 className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            onClick={() => handleDeleteFactura(d)}
                                            className="text-red-400 hover:text-red-600 p-1 rounded-full hover:bg-red-50 transition-colors"
                                            title="Eliminar Deuda"
                                          >
                                            <X className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Convenios de Pago y Cuotas Pendientes */}
              {(() => {
                if (!viewConvenios || viewConvenios.length === 0) return null;

                const pagosConv = viewPagos || [];
                const cuotasPagadasSet = new Set<string>();

                pagosConv.forEach((p: any) => {
                  let det: any = {};
                  try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) { }
                  if (p.estado === 'Aprobado' || p.estado === 'Conciliado') {
                    if (det.cuotas && Array.isArray(det.cuotas)) {
                      det.cuotas.forEach((cq: any) => {
                        cuotasPagadasSet.add(`${cq.convId}_${cq.cuotaId}`);
                      });
                    }
                    if (det.convenio_numero && (det.tipo_pago === 'contado' || det.cuota_pagada === 'Total' || det.concepto?.toLowerCase()?.includes('contado'))) {
                      cuotasPagadasSet.add(`${det.convenio_numero}_1`);
                      cuotasPagadasSet.add(`${det.convenio_id}_1`);
                    }
                  }
                });

                const conveniosConCuotas = viewConvenios
                  .filter((conv: any) => !['Anulado', 'Rechazado', 'Cancelado', 'Reversado', 'Condonado'].includes(conv.estado))
                  .map((conv: any) => {
                  const isSolvente = conv.estado === 'Solvente' || conv.estado === 'Pagado' || conv.estado === 'Liquidado';
                  let convMetaModal: any = {};
                  if (conv.documento_url && conv.documento_url.startsWith('meta:')) {
                    try { convMetaModal = JSON.parse(conv.documento_url.slice(5)); } catch (e) { }
                  }
                  const cuotaInicialPactada = parseFloat(convMetaModal.pago_inicial || '0') || 0;
                  const tasaPactadaModal = parseFloat(String(convMetaModal.tasa_aplicada || conv.tasa_bcv || conv.tasa || '0')) || 0;
                  const isFraccionadoModal = convMetaModal.tipo_pago === 'fraccionado' || (cuotaInicialPactada > 0 && conv.frecuencia !== 'Única');
                  const isContado = !isFraccionadoModal && (conv.frecuencia === 'Única' || conv.cuotas === '1' || conv.cuotas === 1);
                  const totalBs = parseFloat(String(conv.monto_total || '0').replace(/[^\d.]/g, '')) || 0;
                  const nCuotas = isContado ? 1 : (conv.cuotas === 'N/A' || !conv.cuotas ? 1 : (parseInt(String(conv.cuotas)) || 1));
                  const startDate = new Date(conv.inicio || conv.created_at || new Date());
                  const indexarCuotaModal = (base: number, pagada: boolean) =>
                    (!pagada && tasaPactadaModal > 0 && tcmmv > 0)
                      ? parseFloat(((base / tasaPactadaModal) * tcmmv).toFixed(2))
                      : parseFloat(base.toFixed(2));

                  let pagoInicialCobradoReal = false;
                  let pagoInicialPagado = 0;
                  pagosConv.forEach((p: any) => {
                    let det: any = {};
                    try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) { }
                    const isThisConv = det.convenio_numero === conv.numero || (p.referencia && p.referencia.includes(conv.numero));
                    const isIni = (det.cuota_pagada && det.cuota_pagada.includes('Inicial')) || (det.concepto && det.concepto.toLowerCase().includes('inicial'));
                    if (isThisConv && isIni) {
                      pagoInicialPagado = parseFloat(p.monto || '0') || 0;
                      pagoInicialCobradoReal = true;
                    }
                  });

                  const montoInicial = pagoInicialCobradoReal ? pagoInicialPagado : (cuotaInicialPactada > 0 ? cuotaInicialPactada : (nCuotas > 1 ? (totalBs * 0.25) : totalBs));
                  const cuotasMensualesCount = nCuotas;
                  const montoCuotaRestante = (montoInicial > 0)
                    ? Math.max(0, (totalBs - montoInicial) / cuotasMensualesCount)
                    : (totalBs / cuotasMensualesCount);

                  const cuotasList: any[] = [];
                  if (conv.frecuencia !== 'Única') {
                    const keyIni1 = `${conv.id}_0`;
                    const keyIni2 = `${conv.numero}_0`;
                    const iniPagado = isSolvente || cuotasPagadasSet.has(keyIni1) || cuotasPagadasSet.has(keyIni2);
                    cuotasList.push({
                      id: 0,
                      label: 'Cuota Inicial',
                      fecha: startDate.toISOString().slice(0, 10),
                      monto: indexarCuotaModal(montoInicial, iniPagado),
                      pagado: iniPagado
                    });
                  }

                  for (let m = 1; m <= cuotasMensualesCount; m++) {
                    const key1 = `${conv.id}_${m}`;
                    const key2 = `${conv.numero}_${m}`;
                    const dueDate = new Date(startDate);
                    dueDate.setMonth(dueDate.getMonth() + m);
                    const mEstaBase = (conv.frecuencia === 'Única') ? totalBs : montoCuotaRestante;
                    const lbl = (conv.frecuencia === 'Única') ? 'Pago Único de Contado' : `Cuota ${m} de ${cuotasMensualesCount}`;
                    const cuotaPagada = isSolvente || cuotasPagadasSet.has(key1) || cuotasPagadasSet.has(key2);
                    cuotasList.push({
                      id: m,
                      label: lbl,
                      fecha: dueDate.toISOString().slice(0, 10),
                      monto: indexarCuotaModal(mEstaBase, cuotaPagada),
                      pagado: cuotaPagada
                    });
                  }

                  const pendientes = cuotasList.filter(c => !c.pagado);
                  const totalPendienteBs = pendientes.reduce((acc, c) => acc + c.monto, 0);

                  return {
                    conv,
                    cuotasList,
                    pendientes,
                    totalPendienteBs
                  };
                });

                if (conveniosConCuotas.length === 0) return null;

                return (
                  <div className="mt-4 border border-blue-200 rounded-lg overflow-hidden shadow-sm">
                    <div className="bg-blue-50 px-4 py-3 border-b border-blue-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Handshake className="w-5 h-5 text-blue-700" />
                        <div>
                          <h4 className="font-bold text-blue-900 text-sm">Convenios de Pago (Refinanciamiento)</h4>
                          <p className="text-[11px] text-blue-700">Estado de cuotas acordadas e importes pendientes</p>
                        </div>
                      </div>
                      <span className="text-xs font-bold bg-blue-100 text-blue-800 px-2.5 py-1 rounded-full border border-blue-200">
                        {conveniosConCuotas.length} convenio(s)
                      </span>
                    </div>

                    <div className="p-4 space-y-4 bg-white">
                      {conveniosConCuotas.map(({ conv, cuotasList, pendientes, totalPendienteBs }, cIdx) => (
                        <div key={conv.id || cIdx} className="border border-slate-200 rounded-xl overflow-hidden">
                          <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-3">
                              <span className="font-mono font-bold text-slate-800 text-sm">{conv.numero}</span>
                              <span className="text-slate-500">• Fecha: {conv.inicio || conv.created_at?.slice(0, 10)}</span>
                              <span className="text-slate-500">• Frecuencia: {conv.frecuencia || 'Mensual'}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-slate-500">Deuda Financiada: <strong>{conv.monto_total}</strong></span>
                              <span className="text-blue-800 font-bold bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                                Pendiente: Bs. {totalPendienteBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>

                          <table className="w-full text-xs text-left">
                            <thead className="bg-slate-100/70 text-slate-600 font-bold uppercase text-[10px]">
                              <tr>
                                <th className="px-4 py-2">Cuota / Concepto</th>
                                <th className="px-4 py-2">Vencimiento</th>
                                <th className="px-4 py-2 text-center">Estatus</th>
                                <th className="px-4 py-2 text-right">Monto (Bs)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {cuotasList.map((cq: any, qIdx: number) => (
                                <tr key={qIdx} className={cq.pagado ? 'bg-slate-50/50 text-slate-400' : 'hover:bg-blue-50/30'}>
                                  <td className="px-4 py-2 font-medium">{cq.label}</td>
                                  <td className="px-4 py-2 font-mono text-[11px]">{cq.fecha}</td>
                                  <td className="px-4 py-2 text-center">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${cq.pagado
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-rose-100 text-rose-700'
                                      }`}>
                                      {cq.pagado ? '✓ Pagada' : 'Pendiente'}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2 text-right font-mono font-bold">
                                    Bs. {cq.monto.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Multas y Sanciones Pendientes (Ordenanza) con opción de eliminar */}
              {(() => {
                const isMultaItem = (s: any) => s.tipo === 'multa' || String(s.referencia || '').toUpperCase().startsWith('MULTA-');
                const multasPendientes = viewServiciosEsp.filter(
                  (s: any) => isMultaItem(s) && !['Pagado', 'Aprobado', 'Solvente', 'Anulado', 'Rechazado', 'Condonado'].includes(s.estado)
                );
                const multasAnuladas = viewServiciosEsp.filter(
                  (s: any) => isMultaItem(s) && s.estado === 'Anulado'
                );
                if (multasPendientes.length === 0 && multasAnuladas.length === 0) return null;
                return (
                  <div className="mt-4 space-y-3">
                    {multasPendientes.length > 0 && (
                      <div className="border-2 border-rose-200 rounded-lg overflow-hidden">
                        <div className="bg-rose-50 px-4 py-3 border-b border-rose-200 flex items-center gap-2">
                          <Gavel className="w-4 h-4 text-rose-600" />
                          <h4 className="font-bold text-rose-900 text-sm">Multas y Sanciones Pendientes (Ordenanza)</h4>
                          <span className="ml-auto text-xs font-bold text-rose-700">({multasPendientes.length}) pendiente{multasPendientes.length !== 1 ? 's' : ''}</span>
                        </div>
                        <div className="bg-white divide-y divide-rose-100">
                          {multasPendientes.map((s: any) => {
                            let metaM: any = {};
                            try { metaM = typeof s.notas === 'string' ? JSON.parse(s.notas) : (s.notas || {}); } catch {}
                            const mmv = parseFloat(String(metaM?.monto_mmv || '0')) || 0;
                            const interesesBs = parseFloat(String(metaM?.intereses_bs || '0')) || 0;
                            const montoActualBs = (mmv > 0 && tcmmv > 0)
                              ? parseFloat((mmv * tcmmv + interesesBs).toFixed(2))
                              : (Number(s.monto) || 0);
                            return (
                              <div key={s.id || s.referencia} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-rose-50/30">
                                <div className="min-w-0 space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-sm text-slate-800">{s.descripcion}</span>
                                    {metaM?.inmueble && String(metaM.inmueble).toLowerCase() !== 'principal' && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                        Inmueble: {metaM.inmueble}
                                      </span>
                                    )}
                                    {mmv > 0 && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                        {mmv} TCMV-BCV
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-500">
                                    {s.referencia} • {s.fecha}{metaM?.articulo ? ` • ${metaM.articulo}` : ''}
                                  </p>
                                  {(metaM?.titulo_infraccion || mmv > 0 || interesesBs > 0) && (
                                    <div className="text-[11px] bg-rose-50/70 border border-rose-200/80 rounded px-2.5 py-1.5 space-y-0.5 text-slate-700">
                                      {metaM?.titulo_infraccion && (
                                        <div><span className="font-bold text-rose-900">Motivo:</span> {metaM.titulo_infraccion}</div>
                                      )}
                                      {mmv > 0 && (
                                        <div>
                                          <span className="font-bold text-slate-800">Sanción base:</span> {mmv} TCMV-BCV
                                          {metaM?.meses_mora ? ` (${metaM.meses_mora} mes(es) sancionados)` : ''} ={' '}
                                          <strong>Bs. {(mmv * (tcmmv || metaM.tasa_bcv || 0)).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                                        </div>
                                      )}
                                      {interesesBs > 0 && (
                                        <div>
                                          <span className="font-bold text-amber-900">Intereses moratorios (Art. 84–86):</span>{' '}
                                          <strong className="text-amber-800">Bs. {interesesBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                                  <span className="font-extrabold text-sm text-rose-700 whitespace-nowrap">
                                    Bs. {montoActualBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const masterKey = window.prompt(
                                        `Para eliminar la multa ${s.referencia} (${viewData?.Contribuyente || s.contribuyente}), ingrese la Clave Master:`
                                      );
                                      if (masterKey === null) return;
                                      if (masterKey.trim() !== 'Omar..') {
                                        alert('Clave master incorrecta. No autorizado para eliminar multas.');
                                        return;
                                      }
                                      const notaMotivo = window.prompt(
                                        `Ingrese la NOTA / MOTIVO de eliminación (obligatorio).\nEjemplo: "Eliminada la multa de ${viewData?.Contribuyente || s.contribuyente}, usuario pagó antes de la aplicación de multas":`
                                      );
                                      if (notaMotivo === null) return;
                                      const notaTrim = notaMotivo.trim();
                                      if (notaTrim.length < 4) {
                                        alert('Debe escribir una nota o motivo válido para eliminar la multa.');
                                        return;
                                      }
                                      const operador = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Admin';
                                      const fechaElim = new Date().toISOString();
                                      const nuevasNotas = {
                                        ...metaM,
                                        motivo_eliminacion: notaTrim,
                                        eliminado_por: operador,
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
                                      setViewServiciosEsp((prev: any[]) =>
                                        prev.map((x: any) =>
                                          x.id === s.id
                                            ? { ...x, estado: 'Anulado', notas: JSON.stringify(nuevasNotas) }
                                            : x
                                        )
                                      );
                                      try {
                                        await logAudit('ELIMINAR_MULTA_CONTRIBUYENTE', {
                                          operador,
                                          autorizado_por: 'Clave Master',
                                          motivo_eliminacion: notaTrim,
                                          referencia: s.referencia,
                                          inmueble: metaM?.inmueble || null,
                                          identidad: viewData?.Identidad || s.identidad,
                                          contribuyente: viewData?.Contribuyente || s.contribuyente,
                                          monto: montoActualBs,
                                        });
                                      } catch {}
                                      alert(`Multa ${s.referencia} eliminada.\nNota guardada: "${notaTrim}"`);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                                    title="Eliminar esta multa"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> Eliminar Multa
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {multasAnuladas.length > 0 && (
                      <div className="bg-amber-50/80 border border-amber-200 rounded-lg p-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          Historial de Multas Eliminadas ({multasAnuladas.length})
                        </div>
                        {multasAnuladas.map((m: any) => {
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
                  </div>
                );
              })()}

              {/* Servicios Especiales Pendientes (no pagados ni aprobados, excluyendo multas ya mostradas arriba) */}
              {viewServiciosEsp.filter((s: any) => s.tipo !== 'multa' && !String(s.referencia || '').toUpperCase().startsWith('MULTA-') && !['Pagado', 'Aprobado', 'Solvente', 'Anulado', 'Rechazado', 'Condonado'].includes(s.estado)).length > 0 && (
                <div className="mt-4 border border-purple-200 rounded-lg overflow-hidden">
                  <div className="bg-purple-50 px-4 py-3 border-b border-purple-100 flex items-center gap-2">
                    <span className="text-lg">📄</span>
                    <h4 className="font-bold text-purple-800 text-sm">Servicios Especiales / Inspecciones Asignados</h4>
                    <span className="ml-auto text-xs font-bold text-purple-600">({viewServiciosEsp.filter((s: any) => s.tipo !== 'multa' && !String(s.referencia || '').toUpperCase().startsWith('MULTA-') && !['Pagado', 'Aprobado', 'Solvente', 'Anulado', 'Rechazado', 'Condonado'].includes(s.estado)).length}) pendientes</span>
                  </div>
                  <div className="bg-white">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-purple-50 text-purple-700 font-medium text-[10px] uppercase">
                        <tr>
                          <th className="px-4 py-2">Tipo</th>
                          <th className="px-4 py-2">Descripción</th>
                          <th className="px-4 py-2">Fecha</th>
                          <th className="px-4 py-2 text-center">Estado</th>
                          <th className="px-4 py-2 text-right">Monto (Bs)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewServiciosEsp.filter((s: any) => s.tipo !== 'multa' && !String(s.referencia || '').toUpperCase().startsWith('MULTA-') && !['Pagado', 'Aprobado', 'Solvente', 'Anulado', 'Rechazado', 'Condonado'].includes(s.estado)).map((s: any, idx: number) => (
                          <tr key={idx} className="border-b border-slate-100 last:border-0 hover:bg-purple-50/30">
                            <td className="px-4 py-2 text-xs text-purple-600 font-semibold capitalize">{s.tipo?.replace('_', ' ')}</td>
                            <td className="px-4 py-2 font-medium text-slate-700 text-xs">{s.descripcion}</td>
                            <td className="px-4 py-2 text-slate-500 text-xs">{s.fecha}</td>
                            <td className="px-4 py-2 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.estado === 'Pendiente' ? 'bg-red-100 text-red-700' :
                                s.estado === 'Por Verificar' ? 'bg-yellow-100 text-yellow-700' :
                                  'bg-slate-100 text-slate-600'
                                }`}>{s.estado}</span>
                            </td>
                            <td className="px-4 py-2 text-right font-bold text-purple-700">Bs. {Number(s.monto || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <div className="mt-4 border border-emerald-200 rounded-lg overflow-hidden">
                <div className="bg-emerald-50 px-4 py-3 border-b border-emerald-100 flex items-center gap-2">
                  <span className="text-lg">🔧</span>
                  <h4 className="font-bold text-emerald-800 text-sm">Historial de Servicios Especiales / Inspecciones</h4>
                  <span className="ml-auto text-xs text-emerald-600">({viewServiciosEsp.filter((s: any) => s.estado === 'Pagado' || s.estado === 'Aprobado' || s.estado === 'Por Verificar').length}) procesados</span>
                </div>
                {viewServiciosEsp.filter((s: any) => s.estado === 'Pagado' || s.estado === 'Aprobado' || s.estado === 'Por Verificar').length === 0 ? (
                  <p className="p-4 text-sm text-slate-500 text-center">No hay servicios especiales pagados o en verificación.</p>
                ) : (
                  <div className="bg-white">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-emerald-50 text-emerald-700 font-medium text-[10px] uppercase">
                        <tr>
                          <th className="px-4 py-2">Tipo</th>
                          <th className="px-4 py-2">Descripción</th>
                          <th className="px-4 py-2">Estado</th>
                          <th className="px-4 py-2 text-right">Monto (Bs)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewServiciosEsp.filter((s: any) => s.estado === 'Pagado' || s.estado === 'Aprobado' || s.estado === 'Por Verificar').map((s: any, idx: number) => (
                          <tr key={idx} className="border-b border-slate-100 last:border-0 hover:bg-emerald-50/20">
                            <td className="px-4 py-2 text-xs text-emerald-700 font-semibold capitalize">{s.tipo?.replace('_', ' ')}</td>
                            <td className="px-4 py-2 text-slate-700 text-xs">{s.descripcion}</td>
                            <td className="px-4 py-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${(s.estado === 'Pagado' || s.estado === 'Aprobado') ? 'bg-emerald-100 text-emerald-800' : 'bg-yellow-100 text-yellow-800'
                                }`}>{s.estado}</span>
                            </td>
                            <td className="px-4 py-2 text-right font-bold text-emerald-600">Bs. {Number(s.monto || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Historial de Recibos Procesados */}
              <div className="mt-6 border border-slate-200 rounded-lg overflow-hidden mb-6">
                <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-slate-600" />
                  <h4 className="font-bold text-slate-800">Historial de Recibos Procesados</h4>
                </div>
                <div className="p-0 bg-white overflow-x-auto">
                  {(() => {
                    const procesadas = (recibos || [])
                      .filter((f: any) => f.identidad === viewData.Identidad || f.contribuyente === viewData.Contribuyente || f.contribuyente === viewData.Identidad)
                      .filter((f: any) => f.estado !== 'Pendiente' && f.estado !== 'Abonado');

                    if (procesadas.length === 0) {
                      return <p className="p-4 text-sm text-slate-500 text-center">No hay recibos procesados (pagados, anulados o reversados).</p>;
                    }

                    return (
                      <table className="w-full text-sm text-left" style={{ minWidth: '850px' }}>
                        <thead className="bg-slate-100 text-slate-500 font-medium text-[10px] uppercase">
                          <tr>
                            <th className="px-4 py-2">Referencia</th>
                            <th className="px-4 py-2">Período</th>
                            <th className="px-4 py-2">Fecha Pago</th>
                            <th className="px-4 py-2">Cajero / Operador</th>
                            <th className="px-4 py-2">Estado</th>
                            <th className="px-4 py-2">Monto (Bs)</th>
                            <th className="px-4 py-2 text-center">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {procesadas.map((d: any, idx: number) => {
                            // Buscar pago relacionado para obtener cajero y fecha
                            const pagoRel = viewPagos.find((p: any) => {
                              const pDet = typeof p.detalles === 'string' ? (() => { try { return JSON.parse(p.detalles); } catch (e) { return {}; } })() : (p.detalles || {});
                              return JSON.stringify(pDet).includes(d.referencia);
                            });
                            let cajeroNombre = '—';
                            let fechaPago = '—';
                            if (pagoRel) {
                              try {
                                const pDet = typeof pagoRel.detalles === 'string' ? JSON.parse(pagoRel.detalles) : (pagoRel.detalles || {});
                                cajeroNombre = pDet.cajero || pDet.usuario || pDet.operador || pagoRel.cajero || '—';
                              } catch (e) { }
                              fechaPago = pagoRel.created_at ? new Date(pagoRel.created_at).toLocaleDateString('es-VE') : '—';
                            }
                            // Período desde la emisión de la recibo
                            const MESES_NOM = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
                            const getMesFull = (fecha: string) => {
                              if (!fecha) return '—';
                              const p = fecha.split('-');
                              return p.length >= 2 ? `${MESES_NOM[parseInt(p[1]) - 1]} ${p[0]}` : fecha;
                            };
                            const periodoLabel = getMesFull(d.emision);
                            let finalMonto = Number(parseFloat(String(d.monto || '0').replace(/[^\d.]/g, '')));
                            const ajusteHist = facturasAjustes[d.referencia];
                            if (ajusteHist && d.estado !== 'Pagado' && d.estado !== 'Abonado') {
                              if (ajusteHist.mmv_mes && ajusteHist.mmv_mes > 0 && typeof tcmmv !== 'undefined' && tcmmv > 0) {
                                finalMonto = parseFloat((ajusteHist.mmv_mes * tcmmv).toFixed(2));
                              } else if (ajusteHist.monto) {
                                finalMonto = parseFloat(String(ajusteHist.monto)) || finalMonto;
                              }
                            } else if (d.estado !== 'Abonado' && d.referencia?.startsWith('CM-') && typeof tcmmv !== 'undefined' && tcmmv && tcmmv > 0) {
                              const cleanStr = (s: any) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                              const refClean = cleanStr(d.referencia);
                              const userInmsHist = inmuebles.filter((i: any) =>
                                (i.identidad || '').replace(/-/g, '').toUpperCase() === (viewData?.Identidad || '').replace(/-/g, '').toUpperCase() &&
                                i.estado !== 'Eliminado'
                              );
                              let specificInms = userInmsHist.filter((inm: any) => {
                                const inmClean = cleanStr(inm.inmueble || (inm as any).Inmueble);
                                return inmClean && inmClean.length > 2 && inmClean !== 'principal' && refClean.includes(inmClean);
                              });
                              if (specificInms.length === 0) {
                                specificInms = userInmsHist.filter((inm: any) => {
                                  const codClean = cleanStr(inm.cod_cont);
                                  return codClean && codClean.length > 2 && refClean.includes(codClean);
                                });
                              }
                              const targetInms = specificInms.length > 0 ? specificInms : userInmsHist;
                              if (targetInms.length > 0) {
                                let sumMMV = 0;
                                targetInms.forEach((inm: any) => {
                                  const cant = parseFloat(inm.cant_inmuebles || 1);
                                  const mmv = parseFloat(inm.mmv_mes || 0);
                                  if (mmv > 0) sumMMV += cant * mmv;
                                });
                                if (sumMMV > 0) finalMonto = parseFloat((sumMMV * tcmmv).toFixed(2));
                              }
                            }
                            if (d.estado === 'Pagado') {
                              const pRel = viewPagos.filter((p: any) => {
                                const pDet = typeof p.detalles === 'string' ? (() => { try { return JSON.parse(p.detalles); } catch (e) { return {}; } })() : p.detalles;
                                return JSON.stringify(pDet || {}).includes(d.referencia);
                              });
                              if (pRel.length > 1) finalMonto = pRel.reduce((s: number, p: any) => s + (parseFloat(String(p.monto || '0').replace(/[^\d.]/g, '')) || 0), 0);
                            }
                            return (
                              <tr key={idx} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                                <td className="px-4 py-2 font-medium text-slate-700 text-xs">{d.referencia}</td>
                                <td className="px-4 py-2 font-semibold text-slate-800">{periodoLabel}</td>
                                <td className="px-4 py-2 text-slate-500 text-xs">{fechaPago}</td>
                                <td className="px-4 py-2">
                                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-semibold">{cajeroNombre}</span>
                                </td>
                                <td className="px-4 py-2">
                                  <span className={`px-2 py-1 rounded text-xs font-semibold ${d.estado === 'Pagado' ? 'bg-emerald-100 text-emerald-800' :
                                    d.estado === 'Por Verificar' ? 'bg-orange-100 text-orange-800' :
                                      'bg-red-100 text-red-800'
                                    }`}>{d.estado}</span>
                                </td>
                                <td className="px-4 py-2 font-bold text-slate-800">
                                  {finalMonto.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td className="px-4 py-2 flex justify-center gap-2">
                                  {(d.estado === 'Pagado' || d.estado === 'Por Verificar') && (
                                    <>
                                      <button
                                        onClick={() => setActionModal({ type: 'Reversar', recibo: d })}
                                        className="text-orange-600 bg-orange-50 hover:bg-orange-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                                      >
                                        Reversar
                                      </button>
                                      <button
                                        onClick={() => setActionModal({ type: 'Anular', recibo: d })}
                                        className="text-red-600 bg-red-50 hover:bg-red-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                                      >
                                        Anular
                                      </button>
                                    </>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    );
                  })()}
                </div>
              </div>

              {/* Historial de Pagos Realizados */}
              <div className="mt-4 border border-indigo-200 rounded-lg overflow-hidden">
                <div className="bg-indigo-50 px-4 py-3 border-b border-indigo-100 flex items-center gap-2">
                  <span className="text-lg">💳</span>
                  <h4 className="font-bold text-indigo-800 text-sm">Historial de Pagos Realizados</h4>
                  <span className="ml-auto text-xs text-indigo-600">({viewPagos.length}) registros</span>
                </div>
                {viewPagos.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500 text-center">No hay pagos registrados para este contribuyente.</p>
                ) : (
                  <div className="bg-white overflow-x-auto">
                    <table className="w-full text-sm text-left" style={{ minWidth: '700px' }}>
                      <thead className="bg-indigo-50 text-indigo-700 font-medium text-[10px] uppercase">
                        <tr>
                          <th className="px-3 py-2">Fecha</th>
                          <th className="px-3 py-2">Monto (Bs)</th>
                          <th className="px-3 py-2">Método</th>
                          <th className="px-3 py-2">Tipo</th>
                          <th className="px-3 py-2">Cajero / Operador</th>
                          <th className="px-3 py-2">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewPagos.map((p: any, idx: number) => {
                          let det: any = {};
                          try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch (e) { }
                          const esAbono = det.es_abono === true;
                          const metodo = p.tipo === 'Debito' ? 'Punto de Venta' : p.tipo || '---';
                          let cajeroNombre = det.cajero || det.usuario || det.operador || det.analista || p.cajero;
                          if (!cajeroNombre && p.tipo?.includes('Transferencia')) {
                            cajeroNombre = 'Transferencia Web';
                          } else if (!cajeroNombre) {
                            cajeroNombre = '—';
                          }
                          return (
                            <tr key={idx} className={`border-b border-slate-100 last:border-0 hover:bg-indigo-50/20 ${esAbono ? 'bg-amber-50/20' : ''}`}>
                              <td className="px-3 py-2 text-slate-500 text-xs">{p.created_at ? new Date(p.created_at).toLocaleDateString('es-VE') : '---'}</td>
                              <td className="px-3 py-2 font-bold text-slate-800">Bs. {Number(p.monto || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                              <td className="px-3 py-2">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${metodo === 'Punto de Venta' ? 'bg-blue-100 text-blue-700' :
                                  metodo === 'Transferencia' ? 'bg-purple-100 text-purple-700' :
                                    'bg-slate-100 text-slate-600'
                                  }`}>{metodo}</span>
                              </td>
                              <td className="px-3 py-2">
                                {esAbono ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700">ABONO</span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-700">COMPLETO</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-semibold">{cajeroNombre}</span>
                              </td>
                              <td className="px-3 py-2">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.estado === 'Aprobado' ? 'bg-emerald-100 text-emerald-800' :
                                  p.estado === 'Por Verificar' ? 'bg-yellow-100 text-yellow-800' :
                                    'bg-red-100 text-red-800'
                                  }`}>{p.estado}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Convenios de Pago */}
              <div className="border border-orange-200 rounded-lg overflow-hidden bg-orange-50/30">
                <div className="bg-orange-50 px-4 py-3 border-b border-orange-100 flex items-center gap-2">
                  <Handshake className="w-5 h-5 text-orange-600" />
                  <h4 className="font-bold text-orange-800">Convenios de Pago Activos</h4>
                </div>
                <div className="p-0">
                  {(() => {
                    const userConvenios = (convenios || []).filter((c: any) => c.identidad === viewData.Identidad && c.estado === 'Al Día');
                    if (userConvenios.length === 0) {
                      return (
                        <div className="p-6 text-center">
                          <p className="text-slate-600 font-medium">No tiene convenios de pago activos.</p>
                        </div>
                      );
                    }

                    const hoy = new Date().toISOString().split('T')[0];
                    let totalVencido = 0;
                    const cuotasMostradas: any[] = [];

                    userConvenios.forEach((conv: any) => {
                      let cuotasParsed = [];
                      try { cuotasParsed = JSON.parse(conv.detalle_cuotas || '[]'); } catch (e) { }

                      cuotasParsed.forEach((c: any) => {
                        if (c.estado === 'Pendiente') {
                          const isVencida = c.fecha <= hoy;
                          if (isVencida) totalVencido += parseFloat(c.monto || '0');

                          cuotasMostradas.push({
                            numeroConv: conv.numero,
                            cuotaId: c.id + 1,
                            fecha: c.fecha,
                            monto: c.monto,
                            isVencida
                          });
                        }
                      });
                    });

                    if (cuotasMostradas.length === 0) {
                      return (
                        <div className="p-6 text-center">
                          <p className="text-slate-600 font-medium">No tiene cuotas pendientes en sus convenios activos.</p>
                        </div>
                      );
                    }

                    return (
                      <div>
                        {totalVencido > 0 && (
                          <div className="p-4 bg-orange-100/50 border-b border-orange-100 flex justify-between items-center">
                            <span className="font-semibold text-orange-800">Total Cuotas Vencidas:</span>
                            <span className="text-xl font-black text-red-600">Bs. {totalVencido.toFixed(2)}</span>
                          </div>
                        )}
                        <div className="bg-slate-50">
                          <table className="w-full text-sm text-left">
                            <thead className="bg-orange-50 text-orange-800 font-medium text-[10px] uppercase">
                              <tr>
                                <th className="px-4 py-2">Convenio</th>
                                <th className="px-4 py-2">Fecha Pago</th>
                                <th className="px-4 py-2 text-center">Estado</th>
                                <th className="px-4 py-2 text-right">Monto (Bs)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {cuotasMostradas.map((c: any, idx: number) => (
                                <tr key={idx} className={`border-b border-slate-100 last:border-0 ${c.isVencida ? 'bg-red-50/30' : 'bg-white'}`}>
                                  <td className="px-4 py-2 font-medium text-slate-700">{c.numeroConv} - Cuota {c.cuotaId}</td>
                                  <td className="px-4 py-2 text-slate-600">{c.fecha}</td>
                                  <td className="px-4 py-2 text-center">
                                    {c.isVencida ? (
                                      <span className="text-red-600 font-bold text-xs">VENCIDA</span>
                                    ) : (
                                      <span className="text-blue-600 font-medium text-xs">Próxima</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-right font-bold text-orange-700">{c.monto}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal Ajuste Deuda */}
      {debtModalOpen && selectedDebtRow && (
        <DebtAdjustmentModal
          row={selectedDebtRow}
          inmuebles={inmuebles}
          tcmmv={tcmmv || viewCalculo?.tasaBcv || 1}
          recibos={recibos}
          setFacturas={setFacturas}
          onClose={() => setDebtModalOpen(false)}
        />
      )}

      {/* Action Modal (Anular/Reversar) */}
      {actionModal && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className={`px-6 py-4 border-b flex items-center justify-between ${actionModal.type === 'Anular' ? 'bg-red-50 border-red-100' : 'bg-orange-50 border-orange-100'}`}>
              <h2 className={`text-lg font-bold ${actionModal.type === 'Anular' ? 'text-red-800' : 'text-orange-800'}`}>
                {actionModal.type} Recibo
              </h2>
              <button onClick={() => setActionModal(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <p className="text-sm text-slate-600 mb-4">
                Está a punto de <strong>{actionModal.type.toLowerCase()}</strong> la recibo <span className="font-bold">{actionModal.recibo.referencia}</span>.
                Por favor, indique el motivo. <span className="text-red-600 font-bold">* Obligatorio</span>
              </p>

              <textarea
                value={actionNota}
                onChange={e => setActionNota(e.target.value)}
                placeholder="Ej. Error en la emisión, pago duplicado..."
                className="w-full border border-slate-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-slate-500 min-h-[100px] outline-none"
              ></textarea>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium text-sm transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleActionSubmit}
                  disabled={isProcessingAction || !actionNota.trim()}
                  className={`px-6 py-2 text-white rounded-lg font-medium text-sm transition-colors disabled:opacity-50 ${actionModal.type === 'Anular' ? 'bg-red-600 hover:bg-red-700' : 'bg-orange-600 hover:bg-orange-700'}`}
                >
                  {isProcessingAction ? 'Procesando...' : `Confirmar ${actionModal.type}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Status Modal (Eliminar/Desactivar) */}
      {statusModal && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className={`px-6 py-4 border-b flex items-center justify-between ${statusModal.type === 'Eliminar' ? 'bg-red-50 border-red-100' : 'bg-amber-50 border-amber-100'}`}>
              <h2 className={`text-lg font-bold ${statusModal.type === 'Eliminar' ? 'text-red-800' : 'text-amber-800'}`}>
                {statusModal.type} Contribuyente
              </h2>
              <button onClick={() => setStatusModal(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <p className="text-sm text-slate-600 mb-4">
                Está a punto de <strong>{statusModal.type.toLowerCase()}</strong> al contribuyente <span className="font-bold">{statusModal.row.Contribuyente}</span>.
                Por favor, indique el motivo detallado de esta acción. <span className="text-red-600 font-bold">* Obligatorio</span>
              </p>

              <textarea
                value={statusNota}
                onChange={e => setStatusNota(e.target.value)}
                placeholder="Ej. Cese de actividades, orden de Alcaldía..."
                className="w-full border border-slate-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-slate-500 min-h-[100px] outline-none"
              ></textarea>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  onClick={() => setStatusModal(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium text-sm transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleStatusSubmit}
                  disabled={isProcessingStatus || statusNota.trim().length < 10}
                  className={`px-6 py-2 text-white rounded-lg font-medium text-sm transition-colors disabled:opacity-50 ${statusModal.type === 'Eliminar' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'}`}
                >
                  {isProcessingStatus ? 'Procesando...' : `Confirmar`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedCondominioModal && (
        <UnidadesModal
          onClose={() => setSelectedCondominioModal(null)}
          condominioId={selectedCondominioModal.id}
          condominioNombre={selectedCondominioModal.nombre}
          condominioIdentidad={selectedCondominioModal.identidad}
        />
      )}

      {/* MODAL MODIFICAR ACTIVIDAD DE MES YA GENERADO */}
      {modificandoMes && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="bg-slate-900 p-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-sm">Modificar Actividad de Mes Generado</h3>
              </div>
              <button onClick={() => setModificandoMes(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                <p><span className="font-bold text-slate-700">Factura / Referencia:</span> <span className="font-mono font-bold text-blue-700">{modificandoMes.referencia}</span></p>
                <p><span className="font-bold text-slate-700">Período:</span> {modificandoMes.emision || 'N/A'}</p>
                <p><span className="font-bold text-slate-700">Monto Actual:</span> Bs. {parseFloat(modificandoMes.monto || '0').toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nueva Actividad Económica</label>
                <select
                  value={nuevaActividadMes}
                  onChange={(e) => {
                    const actName = e.target.value;
                    setNuevaActividadMes(actName);
                    // Buscar tarifa de la actividad
                    const actCom = todasLasActividades.find(a => a.label === actName);
                    if (actCom && tcmmv > 0) {
                      const nivelIdx = Math.max(0, ordenanzaData.nivelesMetraje.indexOf(nuevoNivelMes));
                      const factor = actCom.factores[nivelIdx] || actCom.factores[0] || 1;
                      setNuevoMontoMes((factor * tcmmv).toFixed(2));
                    } else {
                      const tipoRes = ordenanzaData.tiposResidenciales.find(t => t.label === actName);
                      if (tipoRes && tcmmv > 0) {
                        setNuevoMontoMes((tipoRes.factor * tcmmv).toFixed(2));
                      }
                    }
                  }}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none font-medium"
                >
                  <option value="">-- Seleccionar Actividad --</option>
                  <optgroup label="Actividades Comerciales / Industriales">
                    {todasLasActividades.map(a => <option key={a.label} value={a.label}>{a.label}</option>)}
                  </optgroup>
                  <optgroup label="Residencial">
                    {ordenanzaData.tiposResidenciales.map(t => <option key={t.label} value={t.label}>{t.label}</option>)}
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nivel (Metraje)</label>
                <select
                  value={nuevoNivelMes}
                  onChange={(e) => {
                    const niv = e.target.value;
                    setNuevoNivelMes(niv);
                    const actCom = todasLasActividades.find(a => a.label === nuevaActividadMes);
                    if (actCom && tcmmv > 0) {
                      const nivelIdx = Math.max(0, ordenanzaData.nivelesMetraje.indexOf(niv));
                      const factor = actCom.factores[nivelIdx] || actCom.factores[0] || 1;
                      setNuevoMontoMes((factor * tcmmv).toFixed(2));
                    }
                  }}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  {ordenanzaData.nivelesMetraje.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Monto Recalculado (Bs)</label>
                <input
                  type="number"
                  step="0.01"
                  value={nuevoMontoMes}
                  onChange={(e) => setNuevoMontoMes(e.target.value)}
                  className="w-full border-2 border-slate-300 rounded-lg p-2 text-sm font-bold text-slate-800 focus:border-blue-500 outline-none"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">Puede editar manualmente el monto si requiere un ajuste específico.</span>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={aplicarATodosLosMeses}
                    onChange={(e) => setAplicarATodosLosMeses(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-blue-900 block">
                      Aplicar a TODOS los meses pendientes ({viewFacturasDb.filter((f: any) => f.estado === 'Pendiente' || f.estado === 'Abonado').length} mes(es))
                    </span>
                    <span className="text-[10px] text-blue-700">
                      Si está marcado, aplica esta misma actividad y tarifa a todos los meses pendientes de este contribuyente en un solo paso.
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => { setAplicarATodosLosMeses(false); setModificandoMes(null); }}
                  className="flex-1 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleGuardarModificarMes}
                  disabled={isSavingMes}
                  className="flex-1 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                >
                  {isSavingMes ? 'Guardando...' : 'Guardar Cambio'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default function ContribuyentesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Cargando...</div>}>
      <ContribuyentesPageContent />
    </Suspense>
  );
}




