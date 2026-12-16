'use client';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search, FileCheck, CheckCircle2, XCircle, Calculator, X, RotateCcw, CreditCard, UserCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAppContext } from '@/store/AppContext';
import { generarPlanillaConvenioPDF } from '@/lib/pdfPlanillaConvenio';
import { ReciboImprimible } from '@/components/ReciboImprimible';
import { Printer } from 'lucide-react';
import { Download, FileText, Trash2 } from 'lucide-react';
import { generarReporteDetalladoConveniosExcel, eliminarConvenioConReasignacion } from '@/lib/conveniosTools';

const bancosVenezuela = [
  '100% Banco', 'Bancamiga', 'Bancaribe', 'Banco Activo', 'Banco Agrícola de Venezuela',
  'Banco Bicentenario', 'Banco Caroní', 'Banco de Venezuela', 'Banco del Tesoro', 
  'Banco Exterior', 'Banco Mercantil', 'Banco Nacional de Crédito (BNC)', 'Banco Plaza',
  'Banco Provincial', 'Banco Sofitasa', 'Banco del Sur', 'Banesco', 'Banplus', 'Bancrecer',
  'Mi Banco', 'R4 Banco Microfinanciero', 'Banco Internacional (BIB)', 'Banco Venezolano de Crédito (BVC)',
  'BanFanb', 'Bancovi', 'Otro'
].sort();

export default function DecretosPage() {
  const router = useRouter();
  const { tcmmv } = useAppContext();
  const [searchTerm, setSearchTerm] = useState('');
  const [decretosActivos, setDecretosActivos] = useState<any[]>([]);
  const [loadingDecretos, setLoadingDecretos] = useState(false);
  const [filterDecretos, setFilterDecretos] = useState('');
  const [ultimoConvenioProcesado, setUltimoConvenioProcesado] = useState<any>(null);
  const [reciboModalData, setReciboModalData] = useState<any>(null);
  const [exportandoReporte, setExportandoReporte] = useState(false);

  const fetchDecretosActivos = async () => {
    setLoadingDecretos(true);
    try {
      const { data: convs, error } = await supabase
        .from('convenios')
        .select('*')
        .not('estado', 'in', '(Anulado,Eliminado)')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Join with inmuebles for extra info (soportando múltiples inmuebles por RIF)
      const { data: inms } = await supabase
        .from('inmuebles')
        .select('id, identidad, contribuyente, direccion, telefono, correo_electronico, clasificacion, inmueble, cod_cont');

      // Indexar tanto por id como por código de inmueble y por RIF
      const inmsById = new Map();
      const inmsByCod = new Map();
      const inmsByRif = new Map();

      (inms || []).forEach((i: any) => {
        if (i.id) inmsById.set(String(i.id), i);
        const cod = (i.inmueble || i.cod_cont || '').trim().toUpperCase();
        if (cod) inmsByCod.set(cod, i);
        const clean = (i.identidad || '').replace(/[-.\s]/g, '').toUpperCase();
        if (clean && !inmsByRif.has(clean)) inmsByRif.set(clean, i);
      });

      const enriched = (convs || []).map((c: any) => {
        let meta: any = {};
        if (c.documento_url && c.documento_url.startsWith('meta:')) {
          try { meta = JSON.parse(c.documento_url.replace('meta:', '')); } catch(e){}
        }

        // Buscar el inmueble específico: primero por inmueble_id, luego por codigo_inmueble, luego por RIF
        let inm: any = null;
        if (meta.inmueble_id && inmsById.has(String(meta.inmueble_id))) {
          inm = inmsById.get(String(meta.inmueble_id));
        } else if (meta.codigo_inmueble && inmsByCod.has(String(meta.codigo_inmueble).toUpperCase())) {
          inm = inmsByCod.get(String(meta.codigo_inmueble).toUpperCase());
        } else {
          const clean = (c.identidad || '').replace(/[-.\s]/g, '').toUpperCase();
          inm = inmsByRif.get(clean) || {};
        }

        // Si en meta tenemos datos guardados del inmueble, combinarlos
        const inmFinal = {
          ...inm,
          cod_cont: meta.codigo_inmueble || inm?.cod_cont || inm?.inmueble,
          direccion: meta.direccion_inmueble || inm?.direccion,
          clasificacion: meta.clasificacion_inmueble || inm?.clasificacion
        };

        return {
          ...c,
          convenioMeta: meta,
          inmuebleInfo: inmFinal
        };
      });

      setDecretosActivos(enriched);
    } catch (e: any) {
      console.error('Error cargando decretos activos:', e);
    } finally {
      setLoadingDecretos(false);
    }
  };

  useEffect(() => {
    fetchDecretosActivos();
  }, []);

  const [inmuebles, setInmuebles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedInmueble, setSelectedInmueble] = useState<any>(null);
  const [evaluacionLoading, setEvaluacionLoading] = useState(false);
  const [evaluacionResult, setEvaluacionResult] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Condonación State (50% o 100%)
  const [porcentajeCondonacion, setPorcentajeCondonacion] = useState<50 | 100>(50);

  // Fecha y Tasa personalizada para el decreto
  const [fechaDecreto, setFechaDecreto] = useState<string>(new Date().toISOString().split('T')[0]);
  const [tasaPersonalizada, setTasaPersonalizada] = useState<string>('');

  // Simulador State
  const [cuotas, setCuotas] = useState(1);
  const [pagoInicial, setPagoInicial] = useState(0);
  const [tipoPago, setTipoPago] = useState<'contado' | 'fraccionado'>('fraccionado');
  const [procesando, setProcesando] = useState(false);
  const [procesadoExito, setProcesadoExito] = useState<string | null>(null);

  // Registro de Pago del Convenio
  const [registrarPago, setRegistrarPago] = useState(true);
  const [montoPago, setMontoPago] = useState<number | string>('');
  const [metodoPago, setMetodoPago] = useState('Punto de Venta / Débito');
  const [bancoPago, setBancoPago] = useState('Banesco');
  const [referenciaPago, setReferenciaPago] = useState('');
  const [fechaPago, setFechaPago] = useState(new Date().toISOString().split('T')[0]);

  const getLoggedUser = () => {
    if (typeof window === 'undefined') return 'Administrador';
    const u = localStorage.getItem('adminUser');
    const l = localStorage.getItem('adminLetra');
    if (u) return l && u !== 'Administrador' ? `${l}-${u}` : u;
    try {
      const d = JSON.parse(localStorage.getItem('admin_user_data') || '{}');
      if (d.nombre) return d.nombre;
      if (d.usuario) return d.usuario;
    } catch(e){}
    return 'Administrador';
  };

  const searchInmuebles = async () => {
    if (!searchTerm) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('inmuebles')
        .select('*')
        .or(`identidad.ilike.%${searchTerm}%,contribuyente.ilike.%${searchTerm}%`)
        .limit(20);
        
      if (error) throw error;
      setInmuebles(data || []);
    } catch (e: any) {
      alert("Error buscando usuarios: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const openEvaluador = async (
    inmueble: any, 
    porcentaje: 50 | 100 = 50,
    customFecha?: string,
    customTasa?: string
  ) => {
    setSelectedInmueble(inmueble);
    setPorcentajeCondonacion(porcentaje);
    const fDec = customFecha !== undefined ? customFecha : fechaDecreto;
    const tDec = customTasa !== undefined ? customTasa : tasaPersonalizada;
    if (customFecha !== undefined) setFechaDecreto(customFecha);
    if (customTasa !== undefined) setTasaPersonalizada(customTasa);

    setModalOpen(true);
    setEvaluacionLoading(true);
    setEvaluacionResult(null);
    setErrorMsg('');
    setProcesadoExito(null);

    try {
      const res = await fetch('/api/decretos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          inmueble_id: inmueble.id, 
          identidad: inmueble.identidad,
          porcentaje_condonacion: porcentaje,
          fecha_decreto: fDec || null,
          tasa_personalizada: tDec ? parseFloat(tDec) : null,
          sector: (() => {
            const name = (inmueble.contribuyente || '').toUpperCase();
            const cls = (inmueble.clasificacion || '').toUpperCase();
            if (name.includes('CONDOMINIO') || name.includes('RESIDENCIAS') || name.includes('CONJUNTO') || cls.includes('TIPO C')) return 'CONDOMINIO';
            if (cls.includes('RESIDENCIAL')) return 'RESIDENCIAL';
            if (cls.includes('INFORMAL') || cls.includes('AMBULANTE')) return 'INFORMAL';
            return 'COMERCIAL';
          })()
        })
      });

      const result = await res.json();
      
      if (!res.ok) {
        throw new Error(result.error || 'Error desconocido del servidor');
      }

      setEvaluacionResult(result);

      // Si no se habia ingresado tasa manual, sincronizar con la tasa aplicada devuelta
      if (!tDec && result?.detalles?.tasaAplicada) {
        setTasaPersonalizada(String(result.detalles.tasaAplicada));
      }

      if (result.eligible && result.detalles) {
        const montoFinal = result.detalles.montoTotalPagarBs || 0;
        if (porcentaje === 100 || montoFinal === 0) {
          setPagoInicial(0);
          setCuotas(1);
          setTipoPago('contado');
          setMontoPago('0');
          setRegistrarPago(false);
        } else {
          const minPorcentaje = result.detalles.porcentaje_inicial_minimo / 100;
          const inicialMin = montoFinal * minPorcentaje;
          setPagoInicial(inicialMin);
          setCuotas(1);
          setTipoPago('fraccionado');
          setMontoPago(inicialMin.toFixed(2));
          setRegistrarPago(true);
        }
      }
      
    } catch (e: any) {
      setErrorMsg(e.message);
    } finally {
      setEvaluacionLoading(false);
    }
  };

  

  const handleVerReciboConvenio = async (conv: any) => {
    try {
      const cleanId = (conv.identidad || '').replace(/[-.\s]/g, '').toUpperCase();
      const { data: pagos } = await supabase
        .from('pagos_reportados')
        .select('*')
        .or(`identidad.eq.${conv.identidad},identidad.eq.${cleanId}`)
        .order('created_at', { ascending: false });

      const matchingPagos = (pagos || []).filter((p: any) => {
        let d: any = {};
        try { d = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch(e){}
        return (
          d.convenio_numero === conv.numero ||
          (p.referencia && (p.referencia === conv.numero || p.referencia.includes(conv.numero))) ||
          (d.cuotas && d.cuotas.some((cq: any) => cq.numeroConv === conv.numero || String(cq.convId) === String(conv.id))) ||
          (d.concepto && d.concepto.toLowerCase().includes('convenio') && d.concepto.includes(conv.numero))
        );
      });

      if (!matchingPagos || matchingPagos.length === 0) {
        alert(`No se encontró un pago registrado para el convenio ${conv.numero}. Si es fraccionado, las cuotas pendientes pueden cancelarse en el módulo de Caja.`);
        return;
      }

      const pagoPrincipal = matchingPagos[matchingPagos.length - 1];
      let det = typeof pagoPrincipal.detalles === 'string' ? JSON.parse(pagoPrincipal.detalles) : (pagoPrincipal.detalles || {});
      const inm = conv.inmuebleInfo || {};
      const refNum = (pagoPrincipal.referencia || String(pagoPrincipal.id || '1')).replace(/\D/g, '').slice(-7).padStart(7, '0') || '0000001';

      const montoTotal = matchingPagos.reduce((sum: number, p: any) => sum + (Number(p.monto) || 0), 0);

      const historialPagos = matchingPagos.map((p: any) => {
        let pDet: any = {};
        try { pDet = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch(e){}
        const fRaw = pDet.fecha_transaccion || (p.created_at ? p.created_at.split('T')[0] : '');
        return {
          fecha: fRaw,
          formaPago: p.tipo === 'Debito' ? 'PUNTO DE VENTA' : (p.tipo || 'TRANSFERENCIA').toUpperCase(),
          banco: p.banco || 'BANCO',
          referencia: p.referencia || 'S/R',
          monto: Number(p.monto) || 0
        };
      });

      const MESES_ES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
      const fmtM = (str: string) => {
        if (!str) return '';
        const p = str.split('-');
        return p.length >= 2 ? `${MESES_ES[parseInt(p[1]) - 1]} ${p[0]}` : str;
      };

      let convMeta: any = {};
      if (conv?.documento_url && conv.documento_url.startsWith('meta:')) {
        try { convMeta = JSON.parse(conv.documento_url.slice(5)); } catch(e){}
      }

      let periodoDecreto = det.periodo_decreto || (convMeta ? convMeta.periodo_decreto : '') || '';
      if (!periodoDecreto) {
        try {
          const { data: facs } = await supabase.from('facturas').select('emision, estado').eq('identidad', conv.identidad);
          const refFacs = (facs || []).filter((f: any) => f.estado === 'Refinanciado' || (f.emision && f.emision >= '2024-01-01' && f.emision <= '2026-09-30'));
          const fechas = refFacs.map((f: any) => f.emision).filter(Boolean).sort();
          if (fechas.length > 0) {
            const fIni = fmtM(fechas[0]);
            const fFin = fmtM(fechas[fechas.length - 1]);
            periodoDecreto = fIni === fFin ? fIni : `${fIni} A ${fFin}`;
          }
        } catch (_e) {}
      }

      const strPeriodo = periodoDecreto ? ` - Período: ${periodoDecreto}` : '';
      const isInicial = det.cuota_pagada === 'Inicial' || (det.concepto && det.concepto.toLowerCase().includes('inicial'));
      const isContado = det.cuota_pagada === 'Total' || det.tipo_pago === 'contado' || (det.concepto && det.concepto.toLowerCase().includes('contado'));
      
      const conceptoTitulo = isInicial 
        ? `Pago Inicial de Convenio (Decreto N° ${det.decreto || '010-DA-09-2026'})${strPeriodo} - Convenio ${conv.numero}`
        : isContado 
        ? `Pago Único de Contado (Decreto N° ${det.decreto || '010-DA-09-2026'})${strPeriodo} - Convenio ${conv.numero}`
        : (det.concepto ? `${det.concepto}${strPeriodo}` : `Pago de Convenio ${conv.numero}${strPeriodo}`);

      const conceptos = [
        {
          descripcion: conceptoTitulo,
          precioUnit: montoTotal,
          total: montoTotal
        }
      ];

      // Información complementaria de liquidación de decreto
      if (conv.identidad?.includes('303717071') || (conv.contribuyente && conv.contribuyente.toLowerCase().includes('cayo esmeralda'))) {
        conceptos.push({
          descripcion: 'Ampara 20 meses refinanciados (Feb 2025 - Sep 2026) con Exoneración del 50% de Capital y 100% de Accesorios. Cuota Inicial (25%) Cancelada.',
          precioUnit: 0,
          total: 0
        });
      } else if (conv.cuotas && parseInt(String(conv.cuotas)) > 1) {
        conceptos.push({
          descripcion: `Modalidad Fraccionada en ${conv.cuotas} Cuotas (${conv.frecuencia || 'Mensual'}). Cuota Inicial cancelada conforme a Decreto.`,
          precioUnit: 0,
          total: 0
        });
      }

      const todasReferencias = matchingPagos.map((p: any) => p.referencia).filter(Boolean).join(', ');
      const todosBancos = Array.from(new Set(matchingPagos.map((p: any) => p.banco).filter(Boolean))).join(' / ');

      setReciboModalData({
        reciboNo: refNum,
        controlWeb: `WEB-${refNum}`,
        fechaEmision: pagoPrincipal.created_at ? pagoPrincipal.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
        codContribuyente: inm.cod_cont || inm.inmueble || conv.identidad,
        razonSocial: conv.contribuyente,
        domicilioFiscal: (inm.direccion || 'TUCACAS, MUNICIPIO SILVA, FALCÓN').toUpperCase(),
        rifCi: conv.identidad,
        caja: det.cajero || pagoPrincipal.cajero || 'ADMINISTRADOR',
        conceptos,
        subTotal: montoTotal,
        exento: montoTotal,
        iva: 0,
        total: montoTotal,
        formaPago: matchingPagos.some((p: any) => p.tipo === 'Debito') ? 'MIXTO / TRANSFERENCIA' : (pagoPrincipal.tipo || 'TRANSFERENCIA').toUpperCase(),
        banco: todosBancos || 'BANCO',
        referencia: todasReferencias || 'S/R',
        tasaBcv: det.tasa_bcv || undefined,
        historialPagos: historialPagos.length > 0 ? historialPagos : undefined
      });
    } catch (err: any) {
      alert('Error al cargar recibo del convenio: ' + err.message);
    }
  };

  const handleDescargarPlanilla = async (conv: any) => {
    const rawMonto = parseFloat(String(conv.monto_total || '0').replace(/[^\d.]/g, '')) || 0;
    const inm = conv.inmuebleInfo || {};
    const meta = conv.convenioMeta || {};

    const codInmuebleFinal = meta.codigo_inmueble || inm.cod_cont || inm.inmueble || 'N/A';
    const direccionFinal = meta.direccion_inmueble || inm.direccion || 'Tucacas Municipio Silva, Falcón';
    const sectorFinal = meta.clasificacion_inmueble || inm.clasificacion || (conv.numero?.startsWith('DEC-') ? 'CONDOMINIO / COMERCIAL' : 'GENERAL');

    const isFraccionadoMeta = meta.tipo_pago === 'fraccionado' || (parseFloat(String(meta.pago_inicial || '0')) > 0 && conv.frecuencia !== 'Única');
    const isContado = !isFraccionadoMeta && (conv.frecuencia === 'Única' || conv.cuotas === '1' || conv.cuotas === 1 || meta.tipo_pago === 'contado');
    const nCuotas = isContado ? 1 : (conv.cuotas === 'N/A' || !conv.cuotas ? 1 : (parseInt(String(conv.cuotas)) || 1));
    const isSolvente = ['Solvente', 'Pagado', 'Liquidado', 'Condonado'].includes(String(conv.estado || ''));
    const tasaPactada = parseFloat(String(meta.tasa_aplicada || conv.tasa_bcv || '0')) || 0;
    const indexar = (base: number, pagada: boolean) =>
      (!pagada && tasaPactada > 0 && tcmmv > 0)
        ? parseFloat(((base / tasaPactada) * tcmmv).toFixed(2))
        : parseFloat(base.toFixed(2));

    // Consultar cuotas realmente pagadas en pagos_reportados para reflejar estatus real
    const cuotasPagadasSet = new Set<string>();
    try {
      const idClean = String(conv.identidad || '').replace(/-/g, '').toUpperCase();
      const idVariants = Array.from(new Set([conv.identidad, idClean].filter(Boolean)));
      if (idVariants.length > 0) {
        const { data: pagosC } = await supabase
          .from('pagos_reportados')
          .select('id, estado, monto, referencia, cuotas:detalles->cuotas, convenio_numero:detalles->>convenio_numero, tipo_pago:detalles->>tipo_pago, cuota_pagada:detalles->>cuota_pagada, concepto:detalles->>concepto')
          .in('identidad', idVariants)
          .in('estado', ['Aprobado', 'Conciliado']);
        for (const p of pagosC || []) {
          const cList = Array.isArray((p as any).cuotas) ? (p as any).cuotas : [];
          for (const cq of cList) {
            cuotasPagadasSet.add(`${cq.convId}_${cq.cuotaId}`);
          }
          if ((p as any).convenio_numero === conv.numero && ((p as any).tipo_pago === 'contado' || (p as any).cuota_pagada === 'Total' || String((p as any).concepto || '').toLowerCase().includes('contado'))) {
            cuotasPagadasSet.add(`${conv.id}_1`);
            cuotasPagadasSet.add(`${conv.numero}_1`);
          }
        }
      }
    } catch {}

    const startDate = new Date(conv.inicio || meta.inicio || new Date());
    const pagoIniBase = parseFloat(String(meta.pago_inicial || '0')) || (nCuotas > 1 ? rawMonto * 0.25 : rawMonto);
    const cuotaRestBase = nCuotas > 1 ? Math.max(0, (rawMonto - pagoIniBase) / nCuotas) : rawMonto;

    const cronogramaCuotas: Array<{ numero: number; label: string; fecha: string; monto: number; estado: string }> = [];
    if (isContado) {
      const pag = isSolvente || cuotasPagadasSet.has(`${conv.id}_1`) || cuotasPagadasSet.has(`${conv.numero}_1`);
      cronogramaCuotas.push({
        numero: 1,
        label: 'Pago Único de Contado',
        fecha: startDate.toISOString().slice(0, 10),
        monto: indexar(rawMonto, pag),
        estado: pag ? 'Pagado' : 'Pendiente'
      });
    } else {
      const iniPag = isSolvente || cuotasPagadasSet.has(`${conv.id}_0`) || cuotasPagadasSet.has(`${conv.numero}_0`);
      cronogramaCuotas.push({
        numero: 0,
        label: 'Cuota Inicial',
        fecha: startDate.toISOString().slice(0, 10),
        monto: indexar(pagoIniBase, iniPag),
        estado: iniPag ? 'Pagado' : 'Pendiente'
      });
      for (let m = 1; m <= nCuotas; m++) {
        const dueDate = new Date(startDate);
        dueDate.setMonth(dueDate.getMonth() + m);
        const pag = isSolvente || cuotasPagadasSet.has(`${conv.id}_${m}`) || cuotasPagadasSet.has(`${conv.numero}_${m}`);
        cronogramaCuotas.push({
          numero: m,
          label: `Cuota ${m} de ${nCuotas}`,
          fecha: dueDate.toISOString().slice(0, 10),
          monto: indexar(cuotaRestBase, pag),
          estado: pag ? 'Pagado' : 'Pendiente'
        });
      }
    }

    const totalActualizado = parseFloat(cronogramaCuotas.reduce((s, c) => s + c.monto, 0).toFixed(2));
    const capOrigBase = parseFloat(String(meta.capital_original || (rawMonto * 2))) || (rawMonto * 2);
    const rebajaBase = parseFloat(String(meta.rebaja_capital || rawMonto)) || rawMonto;

    generarPlanillaConvenioPDF({
      numero: conv.numero,
      decreto: conv.numero?.startsWith('DEC-') ? (meta.decreto ? `Plan Especial "Borra tu Deuda" 2026 (Decreto N° ${meta.decreto})` : 'Plan Especial "Borra tu Deuda" 2026') : 'Convenio de Pago Ordinario',
      contribuyente: conv.contribuyente,
      identidad: conv.identidad,
      direccion: direccionFinal,
      telefono: inm.telefono || 'N/A',
      correo: inm.correo_electronico || 'N/A',
      sector: sectorFinal,
      codigoInmueble: codInmuebleFinal,
      capitalOriginal: indexar(capOrigBase, isSolvente),
      rebajaCapital: indexar(rebajaBase, isSolvente),
      montoTotalBs: totalActualizado,
      pagoInicial: pagoIniBase,
      tasaBcv: tcmmv || tasaPactada || undefined,
      cuotas: nCuotas,
      frecuencia: conv.frecuencia || (isContado ? 'Única' : 'Mensual'),
      inicio: conv.inicio || meta.inicio || new Date().toISOString().slice(0, 10),
      estado: conv.estado || 'Al Día',
      tipoPago: isContado ? 'contado' : 'fraccionado',
      operador: getLoggedUser(),
      cronogramaCuotas
    });
  };

  const handleProcesarConvenio = async () => {
    if (!selectedInmueble || !evaluacionResult || !evaluacionResult.eligible) return;

    const sectorCalculado = (() => {
      const name = (selectedInmueble.contribuyente || '').toUpperCase();
      const cls = (selectedInmueble.clasificacion || '').toUpperCase();
      if (name.includes('CONDOMINIO') || name.includes('RESIDENCIAS') || name.includes('CONJUNTO') || cls.includes('TIPO C')) return 'CONDOMINIO';
      if (cls.includes('RESIDENCIAL')) return 'RESIDENCIAL';
      if (cls.includes('INFORMAL') || cls.includes('AMBULANTE')) return 'INFORMAL';
      return 'COMERCIAL';
    })();

    const montoTotal = evaluacionResult.detalles.montoTotalPagarBs;
    const currentUser = getLoggedUser();

    setProcesando(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/decretos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'procesar',
          inmueble_id: selectedInmueble.id,
          identidad: selectedInmueble.identidad,
          sector: sectorCalculado,
          porcentaje_condonacion: porcentajeCondonacion,
          fecha_decreto: fechaDecreto || null,
          tasa_personalizada: tasaPersonalizada ? parseFloat(tasaPersonalizada) : null,
          tipoPago: porcentajeCondonacion === 100 ? 'contado' : tipoPago,
          pagoInicial,
          pago_inicial: pagoInicial,
          cuotas: tipoPago === 'contado' ? 1 : cuotas,
          usuario: currentUser,
          registrarPago: porcentajeCondonacion === 100 ? false : registrarPago,
          datosPago: (porcentajeCondonacion !== 100 && registrarPago) ? {
            monto: montoPago || (tipoPago === 'contado' ? montoTotal : pagoInicial),
            metodo: metodoPago,
            banco: bancoPago,
            referencia: referenciaPago,
            fecha: fechaPago
          } : null
        })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Error al procesar el convenio');
      }

      let mensaje = `• Nro. de Convenio: ${data.convenio?.numero || 'Generado'}\n` +
        `• Contribuyente: ${selectedInmueble.contribuyente}\n` +
        `• Decreto: ${evaluacionResult.decreto}\n` +
        `• Monto Total Reliquidado: ${montoTotal.toLocaleString("es-VE", {minimumFractionDigits:2, maximumFractionDigits:2})} Bs\n` +
        `• Modalidad: ${tipoPago === 'contado' ? 'Pago de Contado' : `${cuotas} Cuota(s) Fraccionada(s)`}\n` +
        `• Aplicado por: ${currentUser}\n`;

      if (registrarPago) {
        mensaje += `\n💳 PAGO REGISTRADO:\n` +
          `• Monto: ${parseFloat(String(montoPago || (tipoPago === 'contado' ? montoTotal : pagoInicial))).toLocaleString("es-VE", {minimumFractionDigits:2, maximumFractionDigits:2})} Bs\n` +
          `• Método: ${metodoPago}\n` +
          `• Referencia: ${referenciaPago || 'Generada'}\n` +
          `• Estado del Pago: ${['Debito', 'Punto de Venta / Débito', 'Efectivo'].includes(metodoPago) ? 'Aprobado en Caja' : 'Por Verificar'}\n`;
      }

      mensaje += `\nLas facturas del período han sido refinanciadas exitosamente.`;

      setProcesadoExito(mensaje);
      setUltimoConvenioProcesado({
        numero: data.convenio?.numero || ('DEC-' + Date.now().toString().slice(-6)),
        contribuyente: selectedInmueble.contribuyente,
        identidad: selectedInmueble.identidad,
        direccion: selectedInmueble.direccion,
        telefono: selectedInmueble.telefono,
        correo: selectedInmueble.correo_electronico,
        sector: selectedInmueble.clasificacion,
        codigoInmueble: selectedInmueble.cod_cont || selectedInmueble.inmueble,
        porcentajeCondonacion: porcentajeCondonacion,
        capitalOriginal: evaluacionResult?.detalles?.capitalOriginal || (montoTotal * 2),
        rebajaCapital: evaluacionResult?.detalles?.rebajaCapital || montoTotal,
        montoTotalBs: montoTotal,
        tasaBcv: evaluacionResult?.detalles?.tasaAplicada || (tasaPersonalizada ? parseFloat(tasaPersonalizada) : undefined),
        cuotas: tipoPago === 'contado' ? 1 : cuotas,
        frecuencia: tipoPago === 'contado' ? 'Única' : 'Mensual',
        inicio: fechaDecreto || new Date().toISOString().slice(0, 10),
        estado: 'Al Día',
        tipoPago,
        operador: currentUser
      });
      fetchDecretosActivos();

      // Actualizar estado local
      setInmuebles(prev => prev.map(item => 
        (item.id === selectedInmueble.id || item.identidad === selectedInmueble.identidad)
          ? { ...item, convenio_activo: true, decreto_activo: true }
          : item
      ));

      if (searchTerm) {
        searchInmuebles();
      }
      await fetchDecretosActivos();
      fetchDecretosActivos();
    } catch (e: any) {
      setErrorMsg(e.message || 'Error desconocido al procesar el convenio');
    } finally {
      setProcesando(false);
    }
  };

  const handleAnularConvenio = async (inmueble: any) => {
    const confirmMsg = `¿Está seguro de ANULAR el convenio/decreto para "${inmueble.contribuyente}"?\n\n` +
      `• Las facturas refinanciadas volverán a estado "Pendiente".\n` +
      `• El decreto se eliminará para permitir una nueva reliquidación.`;

    if (!window.confirm(confirmMsg)) return;

    setLoading(true);
    try {
      const res = await fetch('/api/decretos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'anular',
          inmueble_id: inmueble.id,
          identidad: inmueble.identidad,
          usuario: getLoggedUser()
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al anular el convenio');
      }

      alert('✅ ' + data.mensaje);

      setInmuebles(prev => prev.map(item => 
        (item.id === inmueble.id || item.identidad === inmueble.identidad)
          ? { ...item, convenio_activo: false, decreto_activo: false }
          : item
      ));

      if (searchTerm) {
        searchInmuebles();
      }
    } catch (e: any) {
      alert('Error anulando convenio: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => {
    setModalOpen(false);
    setSelectedInmueble(null);
    setEvaluacionResult(null);
    setErrorMsg('');
    setProcesadoExito(null);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3 border-b pb-4">
        <div className="bg-emerald-100 p-3 rounded-lg">
          <FileCheck className="w-6 h-6 text-emerald-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Decretos y Convenios</h1>
          <p className="text-sm text-slate-500">Activación de beneficios, reliquidación y gestión de acuerdos 2026</p>
        </div>
      </div>

      {/* Buscador */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-4">
          <div className="flex-1 min-w-[280px] relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input 
              type="text" 
              placeholder="Buscar por Nombre o RIF/Cédula..." 
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchInmuebles()}
            />
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">Fecha del Convenio:</span>
            <input
              type="date"
              value={fechaDecreto}
              onChange={(e) => setFechaDecreto(e.target.value)}
              className="px-2 py-1 bg-slate-50 border border-slate-300 rounded text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              title="Fecha con la que se evaluarán y crearán los convenios"
            />
          </div>

          <button 
            onClick={searchInmuebles}
            disabled={loading}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50 text-sm shadow-xs"
          >
            {loading ? 'Buscando...' : 'Buscar'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-medium">
              <tr>
                <th className="px-4 py-3 border-b">Inmueble / Cód.</th>
                <th className="px-4 py-3 border-b">RIF / Cédula</th>
                <th className="px-4 py-3 border-b">Contribuyente / Dirección</th>
                <th className="px-4 py-3 border-b">Clasificación / Estado</th>
                <th className="px-4 py-3 border-b text-center">Acciones por Inmueble</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {inmuebles.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No se encontraron resultados. Ingrese un RIF o nombre para buscar.
                  </td>
                </tr>
              ) : (
                inmuebles.map(c => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs">
                        {c.inmueble || c.cod_cont || `ID #${c.id}`}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">{c.identidad}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-800 text-xs">{c.contribuyente}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs" title={c.direccion}>{c.direccion || 'Sin dirección fiscal registrada'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs text-slate-600 font-medium">{c.clasificacion || 'COMERCIAL'}</span>
                        {c.decreto_activo && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full">
                            Decreto Activo
                          </span>
                        )}
                        {!c.decreto_activo && c.convenio_activo && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300 rounded-full">
                            Convenio Activo
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => openEvaluador(c)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors border border-indigo-200"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          Evaluar Inmueble
                        </button>
                        {(c.decreto_activo || c.convenio_activo) && (
                          <button
                            onClick={() => {
                              const codBuscado = (c.inmueble || c.cod_cont || '').trim().toUpperCase();
                              // Buscar convenio que corresponda específicamente a este inmueble
                              const match = decretosActivos.find((d: any) => {
                                const dClean = (d.identidad || '').replace(/[-.\s]/g, '').toUpperCase();
                                const cClean = (c.identidad || '').replace(/[-.\s]/g, '').toUpperCase();
                                if (dClean !== cClean) return false;
                                
                                const meta = d.convenioMeta || {};
                                if (meta.inmueble_id && String(meta.inmueble_id) === String(c.id)) return true;
                                if (meta.codigo_inmueble && codBuscado && meta.codigo_inmueble.toUpperCase() === codBuscado) return true;
                                if (d.inmuebleInfo && (d.inmuebleInfo.id === c.id || d.inmuebleInfo.cod_cont === codBuscado || d.inmuebleInfo.inmueble === codBuscado)) return true;
                                return false;
                              }) || decretosActivos.find((d: any) => 
                                (d.identidad || '').replace(/[-.\s]/g, '').toUpperCase() === (c.identidad || '').replace(/[-.\s]/g, '').toUpperCase()
                              );

                              if (match) {
                                handleDescargarPlanilla({
                                  ...match,
                                  inmuebleInfo: c,
                                  convenioMeta: {
                                    ...(match.convenioMeta || {}),
                                    codigo_inmueble: c.inmueble || c.cod_cont,
                                    direccion_inmueble: c.direccion,
                                    clasificacion_inmueble: c.clasificacion
                                  }
                                });
                              } else {
                                handleDescargarPlanilla({
                                  numero: 'DEC-ACTIVO',
                                  contribuyente: c.contribuyente,
                                  identidad: c.identidad,
                                  inmuebleInfo: c,
                                  monto_total: c.deuda_congelada_bs || '0',
                                  cuotas: 1
                                });
                              }
                            }}
                            title="Descargar Planilla Oficial de este Inmueble en PDF"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors border border-blue-200 shadow-xs"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Planilla Inmueble
                          </button>
                        )}
                        {(c.decreto_activo || c.convenio_activo) && (
                          <button
                            onClick={() => handleAnularConvenio(c)}
                            title="Anular decreto de este inmueble y restaurar sus facturas a estado Pendiente"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 transition-colors border border-red-200"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Anular
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Evaluación */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-emerald-600" />
                <h2 className="text-lg font-bold text-slate-800">Evaluación de Convenio</h2>
              </div>
              <button onClick={closeModal} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-6">
              {procesadoExito ? (
                <div className="py-8 px-4 text-center space-y-4">
                  <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-800">¡Convenio Procesado con Éxito!</h3>
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 rounded-lg text-left text-sm whitespace-pre-line max-w-lg mx-auto font-mono">
                    {procesadoExito}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
                    <button
                      onClick={() => {
                        const targetId = selectedInmueble?.cod_cont || selectedInmueble?.identidad || '';
                        closeModal();
                        if (targetId) {
                          router.push('/admin/caja?doc=' + encodeURIComponent(targetId));
                        } else {
                          router.push('/admin/caja');
                        }
                      }}
                      className="px-6 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-colors shadow-sm flex items-center gap-2"
                    >
                      <CreditCard className="w-4 h-4" />
                      Ir a Caja a Pagar / Pago Múltiple
                    </button>
                    <button
                      onClick={closeModal}
                      className="px-6 py-2.5 bg-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-300 transition-colors shadow-sm"
                    >
                      Aceptar y Cerrar
                    </button>
                  </div>
                </div>
              ) : evaluacionLoading ? (
                <div className="text-center py-10">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600 mx-auto mb-4"></div>
                  <p className="text-slate-500">Consultando facturas y calculando reliquidación...</p>
                </div>
              ) : errorMsg ? (
                <div className="bg-red-50 text-red-600 p-4 rounded-lg flex items-start gap-3">
                  <XCircle className="w-5 h-5 mt-0.5" />
                  <div>
                    <h3 className="font-semibold">Error al evaluar</h3>
                    <p className="text-sm">{errorMsg}</p>
                  </div>
                </div>
              ) : evaluacionResult && !evaluacionResult.eligible ? (
                <div className="bg-amber-50 text-amber-700 p-4 rounded-lg">
                  <h3 className="font-semibold mb-2">Contribuyente NO Elegible</h3>
                  <p className="text-sm">{evaluacionResult.mensaje}</p>
                  {evaluacionResult.mesesMorosidad !== undefined && (
                    <p className="text-sm font-medium mt-2">Meses de morosidad detectados: {evaluacionResult.mesesMorosidad}</p>
                  )}
                </div>
              ) : evaluacionResult && evaluacionResult.detalles ? (
                <div className="space-y-6">
                  {/* Info Inmueble Evaluado */}
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                    <div className="flex items-center justify-between font-bold text-slate-800 pb-1 border-b border-slate-200">
                      <span>Inmueble: {selectedInmueble?.inmueble || selectedInmueble?.cod_cont || 'N/A'}</span>
                      <span className="text-indigo-600 uppercase">{selectedInmueble?.clasificacion || 'Comercial'}</span>
                    </div>
                    <div className="text-slate-600 mt-1">
                      <strong>Dirección:</strong> {selectedInmueble?.direccion || 'Tucacas, Municipio Silva'}
                    </div>
                  </div>

                  {/* Info Aprobada */}
                  <div className="bg-emerald-50 text-emerald-800 p-4 rounded-lg border border-emerald-200">
                    <div className="flex items-center gap-2 font-semibold mb-1">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      Elegible para {evaluacionResult.decreto}
                    </div>
                    <p className="text-sm text-emerald-600">{evaluacionResult.mensaje}</p>
                  </div>

                  {/* Selector de Porcentaje de Condonación */}
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-slate-800 uppercase block tracking-wider">
                          Porcentaje de Condonación:
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Seleccione si aplica el descuento regular (50%) o exoneración total (100%)
                        </span>
                      </div>
                      <div className="flex items-center gap-2 bg-white p-1 rounded-lg border border-slate-200 shadow-sm">
                        <button
                          type="button"
                          onClick={() => openEvaluador(selectedInmueble, 50, fechaDecreto, tasaPersonalizada)}
                          disabled={evaluacionLoading}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                            porcentajeCondonacion === 50
                              ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-600'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <span>50% Descuento</span>
                          <span className="text-[10px] opacity-80 font-normal">(Estándar)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEvaluador(selectedInmueble, 100, fechaDecreto, tasaPersonalizada)}
                          disabled={evaluacionLoading}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                            porcentajeCondonacion === 100
                              ? 'bg-purple-600 text-white shadow-sm ring-1 ring-purple-600'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <span>100% Condonación Total</span>
                          <span className="text-[10px] opacity-80 font-normal">(Exoneración)</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Configuración Avanzada: Fecha del Decreto y Tasa Personalizada */}
                  <div className="bg-amber-50/60 border border-amber-200 rounded-lg p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                        <Calculator className="w-4 h-4 text-amber-700" />
                        Ajuste de Fecha y Tasa de Cálculo
                      </span>
                      <span className="text-[11px] text-amber-700 font-medium">
                        (Permite fijar tasa de un día previo y excluir meses posteriores)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Fecha de Creación del Decreto:
                        </label>
                        <input
                          type="date"
                          value={fechaDecreto}
                          onChange={(e) => {
                            const nuevaFecha = e.target.value;
                            setFechaDecreto(nuevaFecha);
                            if (selectedInmueble) {
                              openEvaluador(selectedInmueble, porcentajeCondonacion, nuevaFecha, tasaPersonalizada);
                            }
                          }}
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                        <p className="text-[10px] text-slate-500 mt-1">
                          Solo ampara meses anteriores al mes de la fecha elegida (ej: si elige Octubre, NO se incluye Octubre, ampara hasta Septiembre; si elige Noviembre, ampara hasta Octubre).
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Tasa BCV / MMV Personalizada (Bs.):
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Ej: 989.38"
                            value={tasaPersonalizada}
                            onChange={(e) => setTasaPersonalizada(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && selectedInmueble) {
                                openEvaluador(selectedInmueble, porcentajeCondonacion, fechaDecreto, tasaPersonalizada);
                              }
                            }}
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-bold text-slate-800 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedInmueble) {
                                openEvaluador(selectedInmueble, porcentajeCondonacion, fechaDecreto, tasaPersonalizada);
                              }
                            }}
                            className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-bold whitespace-nowrap transition-colors"
                            title="Recalcular con esta tasa"
                          >
                            Recalcular
                          </button>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">
                          Tasa activa en el cálculo: <strong>{evaluacionResult.detalles.tasaAplicada ? Number(evaluacionResult.detalles.tasaAplicada).toFixed(2) : '992.80'} Bs</strong>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Resumen Deuda Original vs Reliquidada */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="border rounded-lg p-4 bg-slate-50">
                      <h4 className="text-xs font-semibold text-slate-400 uppercase mb-3">Deuda Original Acumulada</h4>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Capital:</span>
                          <span className="font-medium text-slate-700">{evaluacionResult.detalles.capitalOriginal.toFixed(2)} Bs</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Mora/Multas:</span>
                          <span className="font-medium text-slate-700">{evaluacionResult.detalles.accesoriosOriginal.toFixed(2)} Bs</span>
                        </div>
                        <div className="pt-2 mt-2 border-t flex justify-between font-bold">
                          <span className="text-slate-700">Total Original:</span>
                          <span className="text-slate-900">{(evaluacionResult.detalles.capitalOriginal + evaluacionResult.detalles.accesoriosOriginal).toFixed(2)} Bs</span>
                        </div>
                      </div>
                    </div>

                    <div className="border rounded-lg p-4 bg-indigo-50 border-indigo-100">
                      <h4 className="text-xs font-semibold text-indigo-400 uppercase mb-3">Saldo Reliquidado (Decreto)</h4>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span className="text-indigo-600">Nuevo Capital:</span>
                          <span className="font-medium text-indigo-900">{evaluacionResult.detalles.nuevoCapitalPagar.toFixed(2)} Bs</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-indigo-600">Nuevos Accesorios:</span>
                          <span className="font-medium text-indigo-900">{evaluacionResult.detalles.nuevosAccesoriosPagar.toFixed(2)} Bs</span>
                        </div>
                        <div className="pt-2 mt-2 border-t border-indigo-200 flex justify-between font-bold text-lg">
                          <span className="text-indigo-700 font-bold">Nuevo Saldo a Financiar (Expresado en Bs.):</span>
                          <span className="text-indigo-900 font-bold text-xl">{evaluacionResult.detalles.montoTotalPagarBs.toLocaleString("es-VE", {minimumFractionDigits:2, maximumFractionDigits:2})}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mensaje especial si es Condonación Total 100% */}
                  {porcentajeCondonacion === 100 ? (
                    <div className="border border-purple-200 bg-purple-50/70 rounded-xl p-5 text-center space-y-3">
                      <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-purple-100 text-purple-700 mx-auto">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-bold text-purple-900">
                        Condonación Total del 100% de la Deuda
                      </h4>
                      <p className="text-xs text-purple-700 max-w-md mx-auto leading-relaxed">
                        Se exonera el 100% del capital y el 100% de multas y recargos. Al procesar, todas las facturas del período pasarán a estado Refinanciado y el inmueble quedará <strong>Solvente por Decreto</strong> sin requerir pagos ni cuotas.
                      </p>
                      <div className="inline-block px-4 py-1.5 bg-purple-100 text-purple-800 font-extrabold text-sm rounded-full border border-purple-300">
                        Total a Cobrar: 0,00 Bs
                      </div>
                    </div>
                  ) : (
                    <>
                  {/* Simulador de Convenio */}
                  <div className="border rounded-lg p-4">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="font-bold text-slate-700">Opciones de Pago del Convenio</h3>
                      <div className="flex bg-slate-100 rounded-lg p-1">
                        <button
                          type="button"
                          onClick={() => {
                            setTipoPago('fraccionado');
                            const minPorcentaje = evaluacionResult.detalles.porcentaje_inicial_minimo / 100;
                            const initAmount = evaluacionResult.detalles.montoTotalPagarBs * minPorcentaje;
                            setPagoInicial(initAmount);
                            setMontoPago(initAmount.toFixed(2));
                          }}
                          className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${tipoPago === 'fraccionado' ? 'bg-white shadow-sm text-emerald-700' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                          Fraccionado
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTipoPago('contado');
                            setPagoInicial(evaluacionResult.detalles.montoTotalPagarBs);
                            setMontoPago(evaluacionResult.detalles.montoTotalPagarBs.toFixed(2));
                          }}
                          className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${tipoPago === 'contado' ? 'bg-white shadow-sm text-emerald-700' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                          Pago de Contado
                        </button>
                      </div>
                    </div>
                    
                    {tipoPago === 'fraccionado' ? (
                      <>
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <label className="block text-sm font-medium text-slate-600 mb-1">
                              Pago Inicial (Bs)
                            </label>
                            <input 
                              type="number"
                              className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-emerald-500"
                              value={pagoInicial}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setPagoInicial(val);
                                setMontoPago(val.toFixed(2));
                              }}
                              min={evaluacionResult.detalles.montoTotalPagarBs * (evaluacionResult.detalles.porcentaje_inicial_minimo / 100)}
                              max={evaluacionResult.detalles.montoTotalPagarBs}
                              step="0.01"
                            />
                            <p className="text-xs text-slate-400 mt-1">Mínimo requerido: {evaluacionResult.detalles.porcentaje_inicial_minimo}%</p>
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-slate-600 mb-1">
                              Número de Cuotas
                            </label>
                            <select 
                              className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-emerald-500"
                              value={cuotas}
                              onChange={(e) => setCuotas(Number(e.target.value))}
                            >
                              {Array.from({length: evaluacionResult.detalles.max_cuotas}, (_, i) => i + 1).map(num => (
                                <option key={num} value={num}>{num} {num === 1 ? 'Cuota' : 'Cuotas'}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Resumen Final de Cuota */}
                        <div className="mt-4 p-3 bg-slate-100 rounded text-center">
                          <p className="text-sm text-slate-500">Monto de cada cuota fraccionada restante</p>
                          <p className="text-2xl font-bold text-slate-800 mt-1">
                            {((evaluacionResult.detalles.montoTotalPagarBs - pagoInicial) / cuotas).toLocaleString("es-VE", {minimumFractionDigits:2, maximumFractionDigits:2})} Bs
                          </p>
                          <p className="text-xs text-slate-400 mt-1">Vencimiento: 1ros 5 días de cada mes</p>
                        </div>
                      </>
                    ) : (
                      <div className="mt-2 p-4 bg-emerald-50 border border-emerald-100 rounded-lg text-center">
                        <p className="text-sm text-emerald-600 mb-1">Monto Único a Pagar Hoy</p>
                        <p className="text-3xl font-black text-emerald-800">
                          {evaluacionResult.detalles.montoTotalPagarBs.toLocaleString("es-VE", {minimumFractionDigits:2, maximumFractionDigits:2})} Bs
                        </p>
                        <p className="text-xs text-emerald-600 mt-2">No se generarán cuotas futuras. El convenio se liquida de inmediato.</p>
                      </div>
                    )}
                  </div>

                  {/* SECCION: REPORTAR PAGO DEL CONVENIO */}
                  <div className="border border-emerald-200 bg-emerald-50/40 rounded-lg p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-5 h-5 text-emerald-600" />
                        <h4 className="font-bold text-slate-800">Reportar Pago del Convenio</h4>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-slate-700">
                        <input 
                          type="checkbox"
                          checked={registrarPago}
                          onChange={(e) => setRegistrarPago(e.target.checked)}
                          className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                        />
                        Registrar pago ahora
                      </label>
                    </div>

                    {registrarPago && (
                      <div className="space-y-3 pt-2 border-t border-emerald-100">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Monto a Pagar (Bs)
                            </label>
                            <input 
                              type="number"
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500"
                              value={montoPago}
                              onChange={(e) => setMontoPago(e.target.value)}
                              step="0.01"
                            />
                            <p className="text-[11px] text-slate-500 mt-1">
                              {tipoPago === 'contado' ? 'Monto total de contado' : 'Monto del pago inicial'}
                            </p>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Forma / Método de Pago
                            </label>
                            <select 
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm focus:ring-2 focus:ring-emerald-500"
                              value={metodoPago}
                              onChange={(e) => setMetodoPago(e.target.value)}
                            >
                              <option value="Punto de Venta / Débito">Punto de Venta / Débito (Aprobación inmediata)</option>
                              <option value="Transferencia Bancaria">Transferencia Bancaria (Por Verificar)</option>
                              <option value="Pago Móvil">Pago Móvil (Por Verificar)</option>
                              <option value="Efectivo">Efectivo (Caja)</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Banco
                            </label>
                            <select 
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs focus:ring-2 focus:ring-emerald-500"
                              value={bancoPago}
                              onChange={(e) => setBancoPago(e.target.value)}
                            >
                              {bancosVenezuela.map(b => (
                                <option key={b} value={b}>{b}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Nro. de Referencia
                            </label>
                            <input 
                              type="text"
                              placeholder="Ej: 123456"
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs focus:ring-2 focus:ring-emerald-500"
                              value={referenciaPago}
                              onChange={(e) => setReferenciaPago(e.target.value)}
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Fecha de Pago
                            </label>
                            <input 
                              type="date"
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs focus:ring-2 focus:ring-emerald-500"
                              value={fechaPago}
                              onChange={(e) => setFechaPago(e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  </>
                  )}

                  {/* Operador responsable */}
                  <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-md border border-slate-200">
                    <UserCheck className="w-4 h-4 text-emerald-600" />
                    <span>Operador que aplicará este convenio: <b>{getLoggedUser()}</b></span>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Acciones */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
              <button 
                onClick={closeModal}
                className="px-4 py-2 rounded-lg font-medium text-slate-600 hover:bg-slate-200 transition-colors"
              >
                Cancelar
              </button>
              {evaluacionResult && evaluacionResult.eligible && !procesadoExito && (
                <button 
                  onClick={handleProcesarConvenio}
                  disabled={procesando}
                  className="px-6 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50 flex items-center gap-2"
                >
                  {procesando ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Procesando...
                    </>
                  ) : registrarPago ? (
                    'Procesar Convenio y Registrar Pago'
                  ) : (
                    'Procesar Convenio'
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    
      {/* SECCION: LISTADO DE DECRETOS Y CONVENIOS ACTIVOS */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-slate-800 text-lg">Listado de Decretos y Convenios Activos</h3>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
              {decretosActivos.length} Registrados
            </span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={async () => {
                setExportandoReporte(true);
                try {
                  const total = await generarReporteDetalladoConveniosExcel(tcmmv || 0);
                  alert(`Reporte detallado generado con ${total} convenio(s).`);
                } catch (err: any) {
                  alert('Error generando reporte de convenios: ' + (err?.message || err));
                } finally {
                  setExportandoReporte(false);
                }
              }}
              disabled={exportandoReporte}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              {exportandoReporte ? 'Generando...' : 'Reporte Detallado (Excel)'}
            </button>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Filtrar convenios activos..."
                value={filterDecretos}
                onChange={(e) => setFilterDecretos(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-64"
              />
            </div>
            <button
              onClick={fetchDecretosActivos}
              disabled={loadingDecretos}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
              title="Recargar lista"
            >
              <RotateCcw className={`w-4 h-4 ${loadingDecretos ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold text-xs border-b">
              <tr>
                <th className="px-3 py-3">N° Convenio</th>
                <th className="px-3 py-3">Inmueble</th>
                <th className="px-3 py-3">RIF / Cédula</th>
                <th className="px-3 py-3">Contribuyente</th>
                <th className="px-3 py-3">Monto Total</th>
                <th className="px-3 py-3">Cuotas / Mod.</th>
                <th className="px-3 py-3">Fecha Inicio</th>
                <th className="px-3 py-3">Estado</th>
                <th className="px-3 py-3 text-center">Planilla & Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loadingDecretos ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Cargando listado de convenios y decretos activos...
                  </td>
                </tr>
              ) : decretosActivos.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No se han registrado convenios o decretos todavía.
                  </td>
                </tr>
              ) : (
                decretosActivos
                  .filter((conv: any) => {
                    if (!filterDecretos) return true;
                    const q = filterDecretos.toLowerCase();
                    return (
                      (conv.numero || '').toLowerCase().includes(q) ||
                      (conv.contribuyente || '').toLowerCase().includes(q) ||
                      (conv.identidad || '').toLowerCase().includes(q)
                    );
                  })
                  .map((conv: any) => (
                    <tr key={conv.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-3 py-3 font-bold text-slate-900">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[11px]">
                          {conv.numero}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-indigo-700 text-[11px]">
                        {conv.convenioMeta?.codigo_inmueble || conv.inmuebleInfo?.cod_cont || conv.inmuebleInfo?.inmueble || 'General'}
                      </td>
                      <td className="px-3 py-3 font-semibold text-slate-700">{conv.identidad}</td>
                      <td className="px-4 py-3 font-medium text-slate-800">{conv.contribuyente}</td>
                      <td className="px-4 py-3 font-black text-emerald-700">
                        {(() => {
                          const rawTotal = parseFloat(String(conv.monto_total || '0').replace(/[^\d.]/g, '')) || 0;
                          const tasaPact = parseFloat(String(conv.convenioMeta?.tasa_aplicada || conv.tasa_bcv || '0')) || 0;
                          const esSolvente = ['Solvente', 'Pagado', 'Liquidado', 'Condonado'].includes(String(conv.estado || ''));
                          if (!esSolvente && rawTotal > 0 && tasaPact > 0 && tcmmv > 0 && Math.abs(tcmmv - tasaPact) > 0.01) {
                            const actualizado = parseFloat(((rawTotal / tasaPact) * tcmmv).toFixed(2));
                            return (
                              <div>
                                <div>Bs. {actualizado.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                                <div className="text-[10px] font-medium text-slate-500">
                                  Pactado: Bs. {rawTotal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Tasa {tasaPact.toFixed(2)})
                                </div>
                              </div>
                            );
                          }
                          return conv.monto_total;
                        })()}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {conv.cuotas === '1' || conv.cuotas === 1 ? 'Contado (1)' : `${conv.cuotas} (${conv.frecuencia || 'Mensual'})`}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{conv.inicio}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          {conv.estado || 'Al Día'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDescargarPlanilla(conv)}
                            title="Descargar Planilla Oficial de Convenio en PDF"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Planilla
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerReciboConvenio(conv)}
                            title="Ver o Imprimir Recibo Oficial de Pago"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-xs"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Recibo
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await eliminarConvenioConReasignacion(conv);
                                if (res.cancelled || !res.ok) return;
                                alert(
                                  `Convenio ${conv.numero} eliminado exitosamente.\n` +
                                  `• Pagos aprobados verificados: Bs. ${res.totalPagadoBs.toLocaleString('es-VE', { minimumFractionDigits: 2 })}\n` +
                                  `• Meses cubiertos (Pagado): ${res.mesesPagados}\n` +
                                  `• Meses reasignados (Pendiente): ${res.mesesPendientes}\n` +
                                  `• Motivo registrado en Auditoría: "${res.motivo}"`
                                );
                                fetchDecretosActivos();
                              } catch (err: any) {
                                alert('Error eliminando convenio: ' + (err?.message || err));
                              }
                            }}
                            title="Eliminar Convenio (Clave Master + Nota) y reasignar meses no pagados"
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 transition-colors border border-red-200"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Anular
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>


      {/* MODAL RECIBO OFICIAL DE CONVENIO */}
      {reciboModalData && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50 rounded-t-xl print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-800 text-base">Comprobante Oficial de Pago — Convenio N° {reciboModalData.reciboNo}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bg-emerald-600 text-white hover:bg-emerald-700 px-4 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  <Printer className="w-4 h-4" /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => setReciboModalData(null)}
                  className="bg-slate-200 text-slate-700 hover:bg-slate-300 px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
                >
                  Cerrar
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto print:p-0 print:overflow-visible" style={{ maxHeight: 'calc(100vh - 140px)' }}>
              <div id="recibo-decreto-print-area">
                <style dangerouslySetInnerHTML={{__html: `
                  @media print {
                    body * { visibility: hidden !important; }
                    .recibo-print-area, .recibo-print-area * { visibility: visible !important; }
                    .recibo-preview-wrapper { display: none !important; }
                  }
                `}} />
                <ReciboImprimible data={reciboModalData} />
              </div>
            </div>
          </div>
        </div>
      )}

</div>
  );
}
