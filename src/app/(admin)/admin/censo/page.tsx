'use client';
import React, { useState } from 'react';
import { useAppContext } from '@/store/AppContext';
import { Save, AlertCircle, FileText, Download, Eye, CheckCircle, Calendar, MapPin, Calculator, BarChart3, Users, Building2, Landmark, Shield, RefreshCw, Search, Filter, FileSpreadsheet, UserX, ChevronLeft, ChevronRight } from 'lucide-react';
import Select from 'react-select';
import { createClient } from '@supabase/supabase-js';
import dynamic from 'next/dynamic';

import { procesarEstadisticasCenso, generarReporteCensoEstadisticoPDF } from '@/lib/pdfCensoReport';
import { generarExcelCensoComparativo, NoRegistradoRow, ComparativoResumen } from '@/lib/excelCensoComparativo';
import { formatDireccionPrecisa } from '@/lib/geoUtils';
const MapPicker = dynamic(() => import('@/components/MapPicker'), { ssr: false });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

export default function CensoPage() {
  const { addAuditLog, ordenanzasConfig: ordenanzaData, preRegistros, setPreRegistros } = useAppContext();
  const todasLasActividades = [...(ordenanzaData?.actividadesComerciales || []), ...(ordenanzaData?.actividadesIndustriales || [])];
  
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [modoCenso, setModoCenso] = useState<'nuevo' | 'actualizacion'>('nuevo');
  const [searchContribQuery, setSearchContribQuery] = useState('');
  const [matchingContribs, setMatchingContribs] = useState<any[]>([]);
  const [isSearchingContrib, setIsSearchingContrib] = useState(false);
  const [selectedInmuebleId, setSelectedInmuebleId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'formulario' | 'control'>('formulario');
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);


  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get('tab');
      if (t === 'control') {
        setActiveTab('control');
      }
    }
  }, []);
  const [censoStats, setCensoStats] = useState<any[]>([]);
  const [censoLogsLoading, setCensoLogsLoading] = useState(false);
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<'TODOS' | 'CATASTRO' | 'HACIENDA'>('TODOS');
  const [censoSearch, setCensoSearch] = useState('');
  const [deptStats, setDeptStats] = useState<{
    CATASTRO: { total: number; usuarios: Record<string, number> };
    HACIENDA: { total: number; usuarios: Record<string, number> };
  }>({
    CATASTRO: { total: 0, usuarios: {} },
    HACIENDA: { total: 0, usuarios: {} }
  });

  // Estados para Tabla Comparativa de No Registrados (Catastro vs Hacienda)
  const [noRegRows, setNoRegRows] = useState<NoRegistradoRow[]>([]);
  const [compResumen, setCompResumen] = useState<ComparativoResumen>({
    catastro: { total: 0, registrados: 0, noRegistrados: 0, noRegistradosUnicos: 0 },
    hacienda: { total: 0, registrados: 0, noRegistrados: 0, noRegistradosUnicos: 0 },
    coincidentesEnAmbos: 0,
    totalUnicosNoRegistrados: 0,
  });
  const [compLoading, setCompLoading] = useState(false);
  const [compDeptFilter, setCompDeptFilter] = useState<'TODOS' | 'CATASTRO' | 'HACIENDA'>('TODOS');
  const [compSearch, setCompSearch] = useState('');
  const [compSoloUnicos, setCompSoloUnicos] = useState(false);
  const [compPage, setCompPage] = useState(1);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const loadComparativoNoRegistrados = async () => {
    setCompLoading(true);
    try {
      const fetchAll = async (table: string, cols: string) => {
        let all: any[] = [];
        let from = 0;
        while (true) {
          const { data, error } = await supabase.from(table).select(cols).range(from, from + 999);
          if (error || !data || data.length === 0) break;
          all = all.concat(data);
          if (data.length < 1000) break;
          from += 1000;
        }
        return all;
      };

      const [preAll, inmsAll] = await Promise.all([
        fetchAll('pre_registros', 'id, identidad, contribuyente, origen, tipo, actividad, registro, domicilio_fiscal, direccion_exacta, is_condominio, cantidad_inmuebles, created_at'),
        fetchAll('inmuebles', 'id, identidad'),
      ]);

      const normId = (s: string) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const normNum = (s: string) => (s || '').replace(/\D/g, '');

      const inmIdSet = new Set(inmsAll.map((i: any) => normId(i.identidad)).filter(Boolean));
      const inmNumSet = new Set(inmsAll.map((i: any) => normNum(i.identidad)).filter((n: string) => n.length >= 6));

      const esRegistrado = (id: string) => {
        const n = normId(id);
        const num = normNum(id);
        return (!!n && inmIdSet.has(n)) || (num.length >= 6 && inmNumSet.has(num));
      };

      const catAll: any[] = [];
      const hacAll: any[] = [];

      preAll.forEach((p: any) => {
        const orig = (p.origen || '').toUpperCase();
        if (orig.includes('CATASTRO') || orig.includes('EMDRONADOR') || orig.includes('EMPADRONADOR')) {
          catAll.push(p);
        } else if (orig.includes('HACIENDA')) {
          hacAll.push(p);
        }
      });

      const catNoReg = catAll.filter((p) => !esRegistrado(p.identidad));
      const hacNoReg = hacAll.filter((p) => !esRegistrado(p.identidad));

      const catIdSet = new Set(catNoReg.map((p) => normId(p.identidad)).filter(Boolean));
      const hacIdSet = new Set(hacNoReg.map((p) => normId(p.identidad)).filter(Boolean));

      let coincidentes = 0;
      catIdSet.forEach((id) => { if (hacIdSet.has(id)) coincidentes++; });

      const unionIds = new Set([...Array.from(catIdSet), ...Array.from(hacIdSet)]);

      const toRow = (p: any, dep: 'CATASTRO' | 'HACIENDA'): NoRegistradoRow => {
        const nid = normId(p.identidad);
        return {
          id: p.id,
          departamento: dep,
          origen: p.origen || `Censo - ${dep}`,
          identidad: (p.identidad || '').trim() || 'SIN ID',
          contribuyente: (p.contribuyente || '').trim() || '—',
          tipo: p.tipo || '—',
          actividad: p.actividad || '—',
          telefono: p.registro || '—',
          direccion: p.direccion_exacta || p.domicilio_fiscal || '—',
          is_condominio: Boolean(p.is_condominio),
          cantidad_inmuebles: Number(p.cantidad_inmuebles) || 1,
          created_at: p.created_at || '',
          enAmbos: !!nid && catIdSet.has(nid) && hacIdSet.has(nid),
        };
      };

      const combined: NoRegistradoRow[] = [
        ...catNoReg.map((p) => toRow(p, 'CATASTRO')),
        ...hacNoReg.map((p) => toRow(p, 'HACIENDA')),
      ].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      setNoRegRows(combined);
      setCompResumen({
        catastro: {
          total: catAll.length,
          registrados: catAll.length - catNoReg.length,
          noRegistrados: catNoReg.length,
          noRegistradosUnicos: catIdSet.size,
        },
        hacienda: {
          total: hacAll.length,
          registrados: hacAll.length - hacNoReg.length,
          noRegistrados: hacNoReg.length,
          noRegistradosUnicos: hacIdSet.size,
        },
        coincidentesEnAmbos: coincidentes,
        totalUnicosNoRegistrados: unionIds.size,
      });
    } catch (err) {
      console.error('Error cargando comparativo de no registrados:', err);
    } finally {
      setCompLoading(false);
    }
  };

  const filteredNoRegRows = React.useMemo(() => {
    let list = noRegRows;
    if (compDeptFilter !== 'TODOS') {
      list = list.filter((r) => r.departamento === compDeptFilter);
    }
    if (compSoloUnicos) {
      const seen = new Set<string>();
      list = list.filter((r) => {
        const key = `${r.departamento}-${(r.identidad || '').toUpperCase().replace(/[^A-Z0-9]/g, '') || r.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    if (compSearch.trim()) {
      const q = compSearch.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.identidad.toLowerCase().includes(q) ||
          r.contribuyente.toLowerCase().includes(q) ||
          r.actividad.toLowerCase().includes(q) ||
          r.direccion.toLowerCase().includes(q) ||
          r.telefono.toLowerCase().includes(q)
      );
    }
    return list;
  }, [noRegRows, compDeptFilter, compSoloUnicos, compSearch]);

  const handleDescargarExcelComparativo = async () => {
    setIsExportingExcel(true);
    try {
      let rowsToExport = noRegRows;
      if (compSoloUnicos) {
        const seen = new Set<string>();
        rowsToExport = noRegRows.filter((r) => {
          const key = `${r.departamento}-${(r.identidad || '').toUpperCase().replace(/[^A-Z0-9]/g, '') || r.id}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
      await generarExcelCensoComparativo(compResumen, rowsToExport, compSoloUnicos);
    } catch (e) {
      console.error('Error exportando Excel comparativo:', e);
      alert('Error al generar el archivo Excel.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const loadCensoControl = async () => {
    setCensoLogsLoading(true);
    try {
      const { data: logs } = await supabase
        .from('audit_logs')
        .select('*')
        .ilike('action', '%censo%')
        .order('created_at', { ascending: false })
        .limit(2000);

      const statsMap = {
        CATASTRO: { total: 0, usuarios: {} as Record<string, number> },
        HACIENDA: { total: 0, usuarios: {} as Record<string, number> }
      };

      const parsedLogs: any[] = [];
      (logs || []).forEach((l: any) => {
        const u = (l.user_id || '').toUpperCase();
        const d = (l.details || '').toUpperCase();
        let dept: 'CATASTRO' | 'HACIENDA' | null = null;
        let usuario = l.user_id || 'Operador';

        if (u.includes('CATASTRO') || d.includes('CATASTRO') || u.includes('EMDRONADOR') || u.includes('EMPADRONADOR') || d.includes('EMDRONADOR') || d.includes('EMPADRONADOR')) {
          dept = 'CATASTRO';
          usuario = 'CATASTRO'; // Unificado estrictamente en un solo usuario
        } else if (u.includes('HACIENDA') || d.includes('HACIENDA')) {
          dept = 'HACIENDA';
          usuario = 'HACIENDA';
        }

        // Si pertenece a CATASTRO o HACIENDA, incluirlo en las estadisticas
        if (dept) {
          statsMap[dept].total += 1;
          statsMap[dept].usuarios[usuario] = (statsMap[dept].usuarios[usuario] || 0) + 1;

          parsedLogs.push({
            ...l,
            departamento: dept,
            usuarioDisplay: usuario
          });
        }
      });

      setCensoStats(parsedLogs);
      setDeptStats(statsMap);
    } catch (e) {
      console.error('Error cargando control de censos:', e);
    } finally {
      setCensoLogsLoading(false);
    }
  };

  
  const handleExportarCensoPDF = async (preview: boolean = false) => {
    setIsExportingPdf(true);
    try {
      const stats = procesarEstadisticasCenso(censoStats);
      const res = generarReporteCensoEstadisticoPDF(stats, { previewOnly: preview });
      if (preview && res) {
        setPreviewPdfUrl(res);
      }
    } catch (err) {
      console.error('Error generando reporte PDF:', err);
      alert('Error al generar el reporte PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  React.useEffect(() => {
    if (activeTab === 'control') {
      loadCensoControl();
      loadComparativoNoRegistrados();
    }
  }, [activeTab]);

  
  // Calculation states
  const [isCalculating, setIsCalculating] = useState(false);
  const [showCalculation, setShowCalculation] = useState(false);
  const [bcvRate, setBcvRate] = useState<string | null>(null);
  const [bcvDate, setBcvDate] = useState<string>('');
  const [calculoDetalle, setCalculoDetalle] = useState<any>(null);
  
  const [formData, setFormData] = useState<any>({
    departamento: 'CATASTRO',
    IdentidadTipo: 'V',
    IdentidadNumero: '',
    Contribuyente: '',
    NombreComercial: '',
    telefonoPrefijo: '0414',
    telefonoNumero: '',
    correoNombre: '',
    correoDominio: '@gmail.com',
    correoDominioOtro: '',
    Direccion: '',
    DireccionExacta: '',
    coordenadas: null,
    Clasificacion: 'Residencial',
    TipoResidencia: ordenanzaData.tiposResidenciales[0].label,
    ActividadComercial: '',
    NivelMetraje: ordenanzaData.nivelesMetraje[0],
    isCondominio: false,
    cantidadInmuebles: 0,
    locales: [],
    Nota: '',
    FechaInicioActividad: new Date().toISOString().split('T')[0]
  });

  const generarLocales = () => {
    const val = formData.cantidadInmuebles || 0;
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
          tipoResidencia: ordenanzaData.tiposResidenciales[0].label,
          nombreContribuyente: '',
          documentoIdentidadTipo: 'V',
          documentoIdentidadNumero: '',
          catastro: '',
          patente: ''
        });
      }
    } else {
      newLocales = newLocales.slice(0, val);
    }
    setFormData({...formData, locales: newLocales});
  };

  const calcularTarifa = async () => {
    setIsCalculating(true);
    try {
      // Fetch BCV
      const res = await fetch('/api/bcv');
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


  const buscarContribuyentesExistentes = async (query: string) => {
    setSearchContribQuery(query);
    if (!query || query.trim().length < 2) {
      setMatchingContribs([]);
      return;
    }
    setIsSearchingContrib(true);
    try {
      const q = query.trim();
      const { data } = await supabase
        .from('inmuebles')
        .select('id, identidad, contribuyente, telefono, correo_electronico, direccion, clasificacion, actividad_principal, area, cant_inmuebles, inmueble')
        .or(`identidad.ilike.%${q}%,contribuyente.ilike.%${q}%`)
        .limit(10);
      setMatchingContribs(data || []);
    } catch (e) {
      console.warn('Error buscando contribuyentes:', e);
    }
    setIsSearchingContrib(false);
  };

  const seleccionarParaActualizar = (inm: any) => {
    setSelectedInmuebleId(inm.id);
    const idParts = (inm.identidad || '').split('-');
    const tipoId = ['V','J','E','G','P'].includes(idParts[0]?.toUpperCase()) ? idParts[0].toUpperCase() : 'V';
    const numId = idParts.length > 1 ? idParts.slice(1).join('') : (inm.identidad || '').replace(/^[VJEGP]-?/i, '');

    const tel = (inm.telefono || '').trim();
    let prefijo = '0414';
    let telNum = tel;
    if (tel.length >= 4) {
      const p = tel.substring(0, 4);
      if (['0414','0424','0412','0416','0426','0259'].includes(p)) {
        prefijo = p;
        telNum = tel.substring(4);
      }
    }

    const email = (inm.correo_electronico || '').trim();
    let correoNom = email;
    let correoDom = '@gmail.com';
    let correoOtro = '';
    if (email.includes('@')) {
      const [usr, dom] = email.split('@');
      correoNom = usr;
      const fullDom = '@' + dom;
      if (['@gmail.com', '@hotmail.com', '@yahoo.com', '@outlook.com'].includes(fullDom)) {
        correoDom = fullDom;
      } else {
        correoDom = 'Otro';
        correoOtro = fullDom;
      }
    }

    const clasif = inm.clasificacion?.includes('Comercial') ? 'Comercial' : 
                   inm.clasificacion === 'Industrial' ? 'Industrial' : 'Residencial';

    setFormData((prev: any) => ({
      ...prev,
      IdentidadTipo: tipoId,
      IdentidadNumero: numId,
      Contribuyente: inm.contribuyente || '',
      NombreComercial: inm.clasificacion !== 'Residencial' ? (inm.actividad_principal || '') : '',
      telefonoPrefijo: prefijo,
      telefonoNumero: telNum,
      correoNombre: correoNom,
      correoDominio: correoDom,
      correoDominioOtro: correoOtro,
      Direccion: inm.direccion || '',
      Clasificacion: clasif,
      ActividadComercial: clasif !== 'Residencial' ? (inm.actividad_principal || '') : '',
      TipoResidencia: clasif === 'Residencial' ? (inm.actividad_principal || prev.TipoResidencia) : prev.TipoResidencia,
      isCondominio: (parseInt(inm.cant_inmuebles) || 1) > 1,
      cantidadInmuebles: parseInt(inm.cant_inmuebles) || 1,
      Nota: `Actualización de censo para inmueble: ${inm.inmueble || 'Principal'}`
    }));

    setMatchingContribs([]);
    setSearchContribQuery(`${inm.identidad} - ${inm.contribuyente}`);
  };

  const handleSaveCenso = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const fullTelefono = formData.telefonoPrefijo + formData.telefonoNumero;
      const fullCorreo = formData.correoDominio === 'Otro' ? formData.correoNombre + formData.correoDominioOtro : formData.correoNombre + formData.correoDominio;
      const act = formData.Clasificacion === 'Residencial' ? formData.TipoResidencia : formData.ActividadComercial;
      const finalContribuyente = (formData.NombreComercial && formData.NombreComercial.trim()) ? `${formData.Contribuyente} | Comercial: ${formData.NombreComercial}` : formData.Contribuyente;

      // Save to pre_registros with advanced fields
      const { data: insertedData, error } = await supabase.from('pre_registros').insert([{
        identidad: `${formData.IdentidadTipo || 'V'}${formData.IdentidadNumero || ''}`,
        contribuyente: finalContribuyente,
        registro: fullTelefono,
        tipo: formData.Clasificacion,
        actividad: act,
        codigo: formData.Clasificacion === 'Residencial' ? formData.TipoResidencia : formData.NivelMetraje,
        origen: `Censo - ${formData.departamento || 'ISMA'}`, 
        departamento: formData.departamento || 'ISMA',
        fecha_inicio: formData.FechaInicioActividad,
        domicilio_fiscal: formData.Direccion,
        direccion_exacta: formData.DireccionExacta,
        coordenadas: formData.coordenadas,
        is_condominio: formData.isCondominio,
        cantidad_inmuebles: formData.cantidadInmuebles,
        locales: formData.isCondominio ? formData.locales.map((l: any) => ({
          ...l,
          documentoIdentidad: `${l.documentoIdentidadTipo || 'V'}${l.documentoIdentidadNumero || ''}`
        })) : formData.locales,
        nota: formData.Nota
      }]);

      if (error) throw error;
      
      // Para asegurar que los datos insertados puedan actualizar el estado
      const inserted = await supabase.from('pre_registros').select('*').order('id', {ascending: false}).limit(1);
      if (inserted.data && inserted.data.length > 0) {
         setPreRegistros([inserted.data[0], ...preRegistros]);
      }
      
      await addAuditLog('CENSO_CREADO', `[${formData.departamento || 'ISMA'}] Censo registrado para ${formData.IdentidadTipo || 'V'}${formData.IdentidadNumero || ''} - ${formData.Contribuyente}`);
      setShowSuccess(true);
      
      // Reset form
      setFormData({
        IdentidadTipo: 'V',
        IdentidadNumero: '',
        Contribuyente: '',
        telefonoPrefijo: '0414',
        telefonoNumero: '',
        correoNombre: '',
        correoDominio: '@gmail.com',
        correoDominioOtro: '',
        Direccion: '',
        DireccionExacta: '',
        coordenadas: null,
        Clasificacion: 'Residencial',
        TipoResidencia: ordenanzaData.tiposResidenciales[0].label,
        ActividadComercial: '',
        NivelMetraje: ordenanzaData.nivelesMetraje[0],
        isCondominio: false,
        cantidadInmuebles: 0,
        locales: [],
        Nota: '',
        FechaInicioActividad: new Date().toISOString().split('T')[0]
      });
      setShowCalculation(false);

      setTimeout(() => setShowSuccess(false), 3000);
    } catch (error) {
      console.error(error);
      alert('Hubo un error al guardar el censo.');
    }
    setIsSaving(false);
  };

  return (
    <div className="p-6">
      <div className="mb-6 flex justify-between items-center bg-white p-4 rounded-lg shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Censo de Contribuyentes</h1>
          <p className="text-sm text-slate-500">Formulario Avanzado de Empadronamiento</p>
        </div>
      </div>

      {activeTab === 'formulario' && (
      <>
      {showSuccess && (
        <div className="mb-6 p-4 bg-green-50 text-green-700 border border-green-200 rounded-lg flex items-center gap-2">
          <CheckCircle className="w-5 h-5" />
          ¡Censo avanzado guardado y enviado a pre-registros correctamente!
        </div>
      )}

      <form onSubmit={handleSaveCenso} className="bg-white p-6 rounded-lg shadow-sm mb-6">
        <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-700">Formulario de Censo</h2>
          <button 
            type="submit" 
            disabled={isSaving}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded text-sm font-medium flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            {isSaving ? <AlertCircle className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isSaving ? 'Guardando...' : 'Guardar en Pre-registros'}
          </button>
        </div>

        
        <div className="mb-4 bg-slate-50 border border-slate-200 p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-600" />
            <div>
              <span className="text-xs font-bold text-slate-800 uppercase block">Departamento Responsable del Censo *</span>
              <span className="text-[11px] text-slate-500">Seleccione la unidad administrativa que ejecuta este levantamiento</span>
            </div>
          </div>
          <div className="flex gap-2">
            {(['CATASTRO', 'HACIENDA'] as const).map(dep => (
              <button
                key={dep}
                type="button"
                onClick={() => setFormData({ ...formData, departamento: dep })}
                                  className={`px-4 py-2 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 border ${
                    (formData.departamento || 'CATASTRO') === dep
                      ? dep === 'CATASTRO'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-amber-600 text-white border-amber-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
              >
                
                {dep === 'CATASTRO' && <Landmark className="w-3.5 h-3.5" />}
                {dep === 'HACIENDA' && <Building2 className="w-3.5 h-3.5" />}
                {dep}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Razón Social / Nombre <span className="text-red-500">*</span></label>
            <input type="text" value={formData.Contribuyente} onChange={e => setFormData({...formData, Contribuyente: e.target.value})} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 uppercase" required />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Cédula / RIF <span className="text-red-500">*</span></label>
            <div className="flex gap-2">
              <select 
                value={formData.IdentidadTipo || 'V'}
                onChange={e => {
                  const newTipo = e.target.value;
                  const maxLength = 10;
                  const newNumero = (formData.IdentidadNumero || '').slice(0, maxLength);
                  setFormData({...formData, IdentidadTipo: newTipo, IdentidadNumero: newNumero});
                }}
                className="w-1/3 border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 uppercase"
              >
                <option value="V">V</option>
                <option value="E">E</option>
                <option value="J">J</option>
                <option value="G">G</option>
                <option value="P">P</option>
                <option value="C">C</option>
              </select>
              <input 
                type="text" 
                value={formData.IdentidadNumero || ''} 
                onChange={e => {
                  const val = e.target.value.replace(/\D/g, '');
                  const maxLength = 10;
                  if (val.length <= maxLength) {
                    setFormData({...formData, IdentidadNumero: val});
                  }
                }} 
                placeholder="12345678" 
                className="w-2/3 border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 uppercase" 
                required 
              />
            </div>
          </div>
          
          <div>
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Teléfono Móvil <span className="text-red-500">*</span></label>
            <div className="flex gap-2">
              <select value={formData.telefonoPrefijo} onChange={e => setFormData({...formData, telefonoPrefijo: e.target.value})} className="w-1/3 border border-slate-300 rounded px-2 py-2 text-sm text-slate-700 outline-none focus:border-blue-500">
                <option value="0412">0412</option>
                <option value="0414">0414</option>
                <option value="0424">0424</option>
                <option value="0416">0416</option>
                <option value="0426">0426</option>
                <option value="0422">0422</option>
              </select>
              <input type="tel" value={formData.telefonoNumero} onChange={e => setFormData({...formData, telefonoNumero: e.target.value.replace(/\D/g, '')})} placeholder="1234567" maxLength={7} className="w-2/3 border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" required />
            </div>
          </div>
          
          <div>
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Email <span className="text-red-500">*</span></label>
            <div className="flex gap-1 mb-1">
              <input type="text" value={formData.correoNombre} onChange={e => setFormData({...formData, correoNombre: e.target.value.replace(/\s/g, '')})} placeholder="usuario" className="w-1/2 border border-slate-300 rounded px-2 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" required />
              <select value={formData.correoDominio} onChange={e => setFormData({...formData, correoDominio: e.target.value})} className="w-1/2 border border-slate-300 rounded px-1 py-2 text-sm text-slate-700 outline-none focus:border-blue-500">
                <option value="@gmail.com">@gmail.com</option>
                <option value="@yahoo.com">@yahoo.com</option>
                <option value="@hotmail.com">@hotmail.com</option>
                <option value="@outlook.com">@outlook.com</option>
                <option value="Otro">Otro...</option>
              </select>
            </div>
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
                try {
                  const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${loc.lat}&lon=${loc.lng}&addressdetails=1`);
                  const data = await res.json();
                  const dirExacta = formatDireccionPrecisa(data, loc);
                  setFormData((prev: any) => ({
                    ...prev,
                    coordenadas: loc,
                    DireccionExacta: dirExacta,
                    Direccion: prev.Direccion && prev.Direccion.trim() ? prev.Direccion : dirExacta
                  }));
                } catch (err) {
                  console.error('Error in reverse geocoding:', err);
                  const fallback = `Punto GPS: [${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}], Municipio Silva`;
                  setFormData((prev: any) => ({ ...prev, coordenadas: loc, DireccionExacta: fallback }));
                }
              }} 
            />
          </div>

          <div>
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Domicilio fiscal (como aparece en el RIF) <span className="text-red-500">*</span></label>
            <input type="text" value={formData.Direccion} onChange={e => setFormData({...formData, Direccion: e.target.value})} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" required />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Dirección Exacta (Punto en el Mapa)</label>
            <input type="text" value={formData.DireccionExacta || ''} onChange={e => setFormData({...formData, DireccionExacta: e.target.value})} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" />
          </div>

          <div>
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Número de Patente (Si aplica)</label>
            <input type="text" value={formData.Patente || ''} onChange={e => setFormData({...formData, Patente: e.target.value})} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" placeholder="Ej: P-12345" />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Ficha Catastral</label>
            <input type="text" value={formData.FichaCatastral || ''} onChange={e => setFormData({...formData, FichaCatastral: e.target.value})} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" placeholder="Ej: 01-23-456-789" />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[10px] font-medium text-slate-500 mb-1">Notas / Observaciones</label>
            <textarea value={formData.Nota || ''} onChange={e => setFormData({...formData, Nota: e.target.value})} rows={2} className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" placeholder="Añade detalles adicionales o justificaciones aquí..." />
          </div>

          {/* Clasificación de Ordenanza */}
          <div className="md:col-span-2 mt-6 border-t border-slate-200 pt-6">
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
                    onChange={e => setFormData({...formData, TipoResidencia: e.target.value})}
                    className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                  >
                    {ordenanzaData.tiposResidenciales.map(t => <option key={t.label} value={t.label}>{t.label}</option>)}
                  </select>
                </div>
              )}

              {(formData.Clasificacion?.includes('Comercial') || formData.Clasificacion === 'Industrial' || formData.Clasificacion === 'Mixto') && !formData.isCondominio && (
                <>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-1">Actividad Económica</label>
                    <Select
                      options={todasLasActividades.map(a => ({ value: a.label, label: a.label }))}
                      value={{ value: formData.ActividadComercial, label: formData.ActividadComercial }}
                      onChange={(selected: any) => setFormData({...formData, ActividadComercial: selected?.value || ''})}
                      placeholder="Buscar o seleccionar..."
                      className="text-sm text-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-1">Nivel (Rango de Metraje)</label>
                    <select 
                      value={formData.NivelMetraje || ordenanzaData.nivelesMetraje[0]} 
                      onChange={e => setFormData({...formData, NivelMetraje: e.target.value})}
                      className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                    >
                      {ordenanzaData.nivelesMetraje.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                </>
              )}
            </div>

            {/* CONDOMINIOS */}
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
              <label htmlFor="isCondominio" className="text-xs font-medium text-slate-700">Es un Condominio (Contiene múltiples inmuebles)</label>
            </div>

            {formData.isCondominio && (
              <div className="mt-4 flex items-end gap-3">
                 <div>
                   <label className="block text-[10px] font-medium text-slate-500 mb-1">Cantidad de Locales / Apartamentos</label>
                   <input 
                     type="number" 
                     min="0"
                     max="200"
                     value={formData.cantidadInmuebles || ''}
                     onChange={e => setFormData({...formData, cantidadInmuebles: parseInt(e.target.value) || 0})}
                     className="w-32 border border-slate-300 rounded px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500" 
                   />
                 </div>
                 <button
                   type="button"
                   onClick={generarLocales}
                   className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded text-sm transition-colors shadow-sm"
                 >
                   Generar Formulario
                 </button>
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
                      onChange={e => setFormData({...formData, uniformConfig: e.target.checked})}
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
                          if(!val) return;
                          const newLocales = formData.locales.map((l: any) => ({
                            ...l,
                            tipoResidencia: l.uso === 'Residencial' ? val : l.tipoResidencia
                          }));
                          setFormData({...formData, locales: newLocales});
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
                            if(!val) return;
                            const newLocales = formData.locales.map((l: any) => ({
                              ...l,
                              nivel: l.uso === 'Comercial' ? val : l.nivel
                            }));
                            setFormData({...formData, locales: newLocales});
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
                         <label className="block text-[10px] font-medium text-slate-500 mb-1">Numeración / Identificador</label>
                         <input type="text" value={local.numeracion} onChange={e => {
                            const newLocales = [...formData.locales];
                            newLocales[index].numeracion = e.target.value;
                            setFormData({...formData, locales: newLocales});
                         }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none" />
                       </div>
                       <div>
                         <label className="block text-[10px] font-medium text-slate-500 mb-1">Uso</label>
                         <select value={local.uso} onChange={e => {
                            const val = e.target.value;
                            const newLocales = [...formData.locales];
                            newLocales[index].uso = val;
                            if(val === 'Residencial') newLocales[index].tipoResidencia = ordenanzaData.tiposResidenciales[0].label;
                            setFormData({...formData, locales: newLocales});
                         }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none">
                           <option value="Residencial">Residencial</option>
                           {(formData.Clasificacion.includes('Comercial') || formData.Clasificacion === 'Industrial' || formData.Clasificacion === 'Mixto') && (
                             <option value="Comercial">Comercial / Industrial</option>
                           )}
                         </select>
                       </div>
                       
                       {local.uso === 'Residencial' ? (
                         <div className="col-span-2">
                           <label className="block text-[10px] font-medium text-slate-500 mb-1">Clasificador Residencial</label>
                           <select value={local.tipoResidencia} onChange={e => {
                              const newLocales = [...formData.locales];
                              newLocales[index].tipoResidencia = e.target.value;
                              setFormData({...formData, locales: newLocales});
                           }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none">
                             {ordenanzaData.tiposResidenciales.map(t => <option key={t.label} value={t.label}>{t.label}</option>)}
                           </select>
                         </div>
                       ) : (
                         <>
                           <div>
                             <label className="block text-[10px] font-medium text-slate-500 mb-1">Estado</label>
                             <select value={local.estatus} onChange={e => {
                                const newLocales = [...formData.locales];
                                newLocales[index].estatus = e.target.value;
                                setFormData({...formData, locales: newLocales});
                             }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none">
                               <option value="Desocupado">Desocupado</option>
                               <option value="Ocupado">Ocupado / Activo</option>
                             </select>
                           </div>
                           
                           {local.estatus === 'Ocupado' && (
                             <div className="col-span-1 md:col-span-4">
                               <label className="block text-[10px] font-medium text-slate-500 mb-1">Actividad Económica</label>
                               <Select
                                 options={todasLasActividades.map(a => ({ value: a.label, label: a.label }))}
                                 value={{ value: local.actividad, label: local.actividad }}
                                 onChange={(selected: any) => {
                                   const newLocales = [...formData.locales];
                                   newLocales[index].actividad = selected?.value || '';
                                   setFormData({...formData, locales: newLocales});
                                 }}
                                 placeholder="Buscar actividad..."
                                 className="text-xs"
                               />
                             </div>
                           )}
                           
                           <div className="col-span-1 md:col-span-4">
                             <label className="block text-[10px] font-medium text-slate-500 mb-1">Nivel (Metraje Comercial)</label>
                             <select value={local.nivel} onChange={e => {
                                const newLocales = [...formData.locales];
                                newLocales[index].nivel = e.target.value;
                                setFormData({...formData, locales: newLocales});
                             }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none">
                               {ordenanzaData.nivelesMetraje.map(n => <option key={n} value={n}>{n}</option>)}
                             </select>
                           </div>
                         </>
                       )}

                       {/* Nuevos campos de identidad, catastro y patente */}
                       <div className="col-span-1 md:col-span-4 grid grid-cols-1 md:grid-cols-2 gap-3 mt-2 border-t border-slate-200 pt-3">
                                <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-1">Cédula / RIF</label>
                            <div className="flex gap-2">
                              <select 
                                value={local.documentoIdentidadTipo || 'V'}
                                onChange={e => {
                                    const newLocales = [...formData.locales];
                                    const newTipo = e.target.value;
                                    const maxLength = 10;
                                    const newNumero = (local.documentoIdentidadNumero || '').slice(0, maxLength);
                                    newLocales[index].documentoIdentidadTipo = newTipo;
                                    newLocales[index].documentoIdentidadNumero = newNumero;
                                    setFormData({...formData, locales: newLocales});
                                }} 
                                className="w-1/3 border border-slate-300 rounded px-2 py-1.5 text-xs outline-none focus:border-blue-500"
                              >
                                <option value="V">V</option>
                                <option value="E">E</option>
                                <option value="J">J</option>
                                <option value="G">G</option>
                                <option value="P">P</option>
                                <option value="C">C</option>
                              </select>
                              <input 
                                type="text" 
                                value={local.documentoIdentidadNumero || ''} 
                                onChange={e => {
                                    const val = e.target.value.replace(/\D/g, '');
                                    const tipo = local.documentoIdentidadTipo || 'V';
                                    const maxLength = 10;
                                    if (val.length <= maxLength) {
                                      const newLocales = [...formData.locales];
                                      newLocales[index].documentoIdentidadNumero = val;
                                      setFormData({...formData, locales: newLocales});
                                    }
                                }} 
                                className="w-2/3 border border-slate-300 rounded px-2 py-1.5 text-xs outline-none focus:border-blue-500" 
                                placeholder="12345678" 
                              />
                            </div>
                          </div>
                         <div>
                           <label className="block text-[10px] font-medium text-slate-500 mb-1">Nombre / Razón Social</label>
                           <input type="text" value={local.nombreContribuyente || ''} onChange={e => {
                               const newLocales = [...formData.locales];
                               newLocales[index].nombreContribuyente = e.target.value.toUpperCase();
                               setFormData({...formData, locales: newLocales});
                           }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none focus:border-blue-500" placeholder="Nombre completo" />
                         </div>
                         
                         <div>
                           <label className="block text-[10px] font-medium text-slate-500 mb-1">Ficha Catastral Individual</label>
                           <input type="text" value={local.catastro || ''} onChange={e => {
                               const newLocales = [...formData.locales];
                               newLocales[index].catastro = e.target.value;
                               setFormData({...formData, locales: newLocales});
                           }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none focus:border-blue-500" placeholder="Ej. CAT-0001" />
                         </div>
                         
                         {local.uso !== 'Residencial' && (
                           <div>
                             <label className="block text-[10px] font-medium text-slate-500 mb-1">Número de Patente</label>
                             <input type="text" value={local.patente || ''} onChange={e => {
                                 const newLocales = [...formData.locales];
                                 newLocales[index].patente = e.target.value;
                                 setFormData({...formData, locales: newLocales});
                             }} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs outline-none focus:border-blue-500" placeholder="Ej. PAT-123" />
                           </div>
                         )}
                       </div>

                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          <div className="md:col-span-2 mt-6 border-t border-slate-200 pt-6">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-4">Datos del Censo</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-semibold text-orange-600 mb-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  Fecha Inicio de Actividad Económica <span className="text-red-500">*</span>
                </label>
                <input 
                  type="date" 
                  value={formData.FechaInicioActividad} 
                  onChange={e => setFormData({...formData, FechaInicioActividad: e.target.value})} 
                  className="w-full border border-orange-300 bg-orange-50 rounded px-3 py-2 text-sm text-orange-800 outline-none focus:border-orange-500" 
                  required 
                />
                <p className="text-[10px] text-slate-500 mt-1">Se usará para calcular la deuda retroactiva al aprobar este registro.</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 mt-4 mb-4">
            <button 
              type="button" 
              onClick={calcularTarifa}
              disabled={isCalculating}
              className="bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-bold py-2 px-4 rounded w-full flex justify-center items-center gap-2 transition-colors"
            >
              <Calculator className="w-4 h-4" />
              {isCalculating ? 'Calculando...' : 'Pre-visualizar Tarifa / Calcular'}
            </button>
            
            {showCalculation && calculoDetalle && (
              <div className="mt-4 bg-indigo-50 border-2 border-indigo-200 rounded-lg p-4 animate-in fade-in slide-in-from-top-2">
                <div className="flex justify-between items-center mb-4 border-b border-indigo-100 pb-2">
                  <h3 className="font-bold text-indigo-900 flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-indigo-500" />
                    Simulación de Tarifa Mensual
                  </h3>
                  {bcvRate && <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-1 rounded font-mono font-bold">BCV: Bs. {bcvRate}</span>}
                </div>
                
                <div className="space-y-3">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-600 font-medium">Factor Total Mensual:</span>
                    <span className="font-bold text-slate-800">{calculoDetalle.factor.toFixed(2)} EUR (€) (Tarifa Real)</span>
                  </div>
                  {bcvRate && (
                    <div className="flex justify-between items-center text-sm bg-indigo-100/50 p-2 rounded">
                      <span className="text-indigo-800 font-medium">Equivalente Estimado (Bs):</span>
                      <span className="font-bold text-indigo-700">Bs. {(calculoDetalle.factor * parseFloat(bcvRate.replace(',', '.'))).toLocaleString('es-VE', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                    </div>
                  )}
                  
                  {calculoDetalle.desglose?.length > 0 ? (
                    <div className="bg-white border border-indigo-100 rounded p-3">
                      <p className="text-xs font-bold text-indigo-800 mb-2 uppercase">Desglose por Inmueble</p>
                      <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2">
                        {calculoDetalle.desglose.map((d: any, i: number) => (
                          <div key={i} className="flex justify-between items-center border-b border-slate-50 last:border-0 pb-2 last:pb-0">
                            <div>
                              <p className="text-xs font-bold text-slate-700">{d.numeracion}</p>
                              <p className="text-[10px] text-slate-500">{d.leyenda.substring(0, 45)}...</p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-bold text-slate-700">{d.factor.toFixed(2)} MMV</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-between items-center text-sm border-t border-indigo-100 pt-2">
                      <span className="text-slate-600 font-medium">Detalle:</span>
                      <span className="text-slate-700 text-xs text-right max-w-[200px]">{calculoDetalle.leyenda}</span>
                    </div>
                  )}

                  <div className="flex justify-between items-center bg-indigo-100 p-3 rounded mt-2">
                    <span className="font-bold text-indigo-900">Total Estimado en Bs:</span>
                    <span className="font-black text-indigo-700 text-lg">Bs. {calculoDetalle.totalBs}</span>
                  </div>
                  
                </div>
              </div>
            )}
          </div>

        </div>
      </form>
      </>
      )}
      {/* VISTA 2: CONTROL Y ESTADÍSTICAS POR DEPARTAMENTO */}
      {activeTab === 'control' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Tarjetas de Estadísticas Principales (Catastro y Hacienda) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white border-2 border-slate-200 p-4 rounded-xl shadow-sm">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Total Censos Registrados</span>
                <div className="text-3xl font-black text-slate-800">
                  {deptStats.CATASTRO.total + deptStats.HACIENDA.total}
                </div>
                <span className="text-[11px] text-slate-500 mt-1 block">Consolidado general (Catastro + Hacienda)</span>
              </div>

              <div 
                onClick={() => setSelectedDeptFilter(selectedDeptFilter === 'CATASTRO' ? 'TODOS' : 'CATASTRO')}
                className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  selectedDeptFilter === 'CATASTRO' ? 'border-blue-500 bg-blue-50 shadow-md ring-2 ring-blue-200' : 'bg-white border-blue-100 hover:border-blue-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase text-blue-700 bg-blue-100 px-2 py-0.5 rounded">CATASTRO</span>
                  <Landmark className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-3xl font-black text-blue-800 mt-2">{deptStats.CATASTRO.total}</div>
                <span className="text-[11px] text-blue-600 font-semibold mt-1 block">
                  {Object.keys(deptStats.CATASTRO.usuarios).length} operador / empadronador
                </span>
              </div>

              <div 
                onClick={() => setSelectedDeptFilter(selectedDeptFilter === 'HACIENDA' ? 'TODOS' : 'HACIENDA')}
                className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  selectedDeptFilter === 'HACIENDA' ? 'border-amber-500 bg-amber-50 shadow-md ring-2 ring-amber-200' : 'bg-white border-amber-100 hover:border-amber-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase text-amber-700 bg-amber-100 px-2 py-0.5 rounded">HACIENDA</span>
                  <Building2 className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-3xl font-black text-amber-800 mt-2">{deptStats.HACIENDA.total}</div>
                <span className="text-[11px] text-amber-600 font-semibold mt-1 block">
                  {Object.keys(deptStats.HACIENDA.usuarios).length} operador / fiscal
                </span>
              </div>
            </div>

            {/* Rendimiento y Desglose de Usuarios por Departamento */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['CATASTRO', 'HACIENDA'] as const).map(dep => {
              const info = deptStats[dep];
              const users = Object.entries(info.usuarios).sort((a, b) => b[1] - a[1]);
              const colorHead = dep === 'CATASTRO' ? 'bg-blue-50 border-blue-200 text-blue-800' : 'bg-amber-50 border-amber-200 text-amber-800';
              return (
                <div key={dep} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                  <div className={`px-4 py-3 border-b flex items-center justify-between ${colorHead}`}>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-sm">{dep}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/70">
                        {info.total} censados
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold">{users.length} usuarios</span>
                  </div>
                  <div className="p-3 divide-y divide-slate-100 max-h-56 overflow-y-auto flex-1">
                    {users.length === 0 ? (
                      <p className="text-center text-xs text-slate-400 py-4">Sin registros</p>
                    ) : (
                      users.map(([u, count], idx) => (
                        <div key={idx} className="py-2 flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-700">{u}</span>
                          <span className="font-mono font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md">
                            {count}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* TABLA COMPARATIVA: CENSADOS POR HACIENDA Y CATASTRO NO REGISTRADOS EN EL SISTEMA */}
          <div className="bg-white border-2 border-emerald-200/80 rounded-xl shadow-sm overflow-hidden">
            {/* Header + Botón Excel Profesional */}
            <div className="p-4 border-b border-emerald-200/70 bg-gradient-to-r from-emerald-50 via-white to-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 rounded-lg bg-red-100 text-red-700 shrink-0 mt-0.5">
                  <UserX className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 text-sm sm:text-base">
                    Comparativa de Usuarios NO Registrados en el Sistema (Catastro vs Hacienda)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cruce automático entre los censos levantados por Catastro y Hacienda contra el padrón oficial de contribuyentes registrados.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={loadComparativoNoRegistrados}
                  disabled={compLoading}
                  className="p-2 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-colors"
                  title="Actualizar cruce comparativo"
                >
                  <RefreshCw className={`w-4 h-4 ${compLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleDescargarExcelComparativo}
                  disabled={isExportingExcel || compLoading || noRegRows.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  {isExportingExcel ? 'Generando Excel...' : 'Descargar Excel Profesional (.xlsx)'}
                </button>
              </div>
            </div>

            {/* Mini Tabla Comparativa Resumen (Catastro vs Hacienda vs Total) */}
            <div className="p-4 bg-slate-50/70 border-b border-slate-200">
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-800 text-white uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-4 py-2.5">Departamento</th>
                      <th className="px-4 py-2.5 text-center">Total Censados</th>
                      <th className="px-4 py-2.5 text-center">Ya Registrados en Sistema</th>
                      <th className="px-4 py-2.5 text-center bg-red-900/40">NO Registrados (Total)</th>
                      <th className="px-4 py-2.5 text-center">NO Registrados (Únicos)</th>
                      <th className="px-4 py-2.5 text-center">% Sin Registro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(() => {
                      const totC = compResumen.catastro.total + compResumen.hacienda.total;
                      const totR = compResumen.catastro.registrados + compResumen.hacienda.registrados;
                      const totNR = compResumen.catastro.noRegistrados + compResumen.hacienda.noRegistrados;
                      const pct = (a: number, b: number) => (b > 0 ? ((a / b) * 100).toFixed(1) + '%' : '0.0%');
                      return (
                        <>
                          <tr className="bg-blue-50/40 hover:bg-blue-50/80">
                            <td className="px-4 py-2.5 font-black text-blue-800">
                              <span className="inline-flex items-center gap-1.5">
                                <Landmark className="w-3.5 h-3.5" /> CATASTRO
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-700">{compResumen.catastro.total.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-emerald-700">{compResumen.catastro.registrados.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-black text-red-700 bg-red-50/60">{compResumen.catastro.noRegistrados.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-800">{compResumen.catastro.noRegistradosUnicos.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-red-600">{pct(compResumen.catastro.noRegistrados, compResumen.catastro.total)}</td>
                          </tr>
                          <tr className="bg-amber-50/40 hover:bg-amber-50/80">
                            <td className="px-4 py-2.5 font-black text-amber-800">
                              <span className="inline-flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5" /> HACIENDA
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-700">{compResumen.hacienda.total.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-emerald-700">{compResumen.hacienda.registrados.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-black text-red-700 bg-red-50/60">{compResumen.hacienda.noRegistrados.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-800">{compResumen.hacienda.noRegistradosUnicos.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-red-600">{pct(compResumen.hacienda.noRegistrados, compResumen.hacienda.total)}</td>
                          </tr>
                          <tr className="bg-slate-100 font-black">
                            <td className="px-4 py-2.5 text-slate-900">TOTAL CONSOLIDADO</td>
                            <td className="px-4 py-2.5 text-center font-mono text-slate-900">{totC.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono text-emerald-800">{totR.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono text-red-800 bg-red-100/70">{totNR.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono text-slate-900">{compResumen.totalUnicosNoRegistrados.toLocaleString('es-VE')}</td>
                            <td className="px-4 py-2.5 text-center font-mono text-red-700">{pct(totNR, totC)}</td>
                          </tr>
                        </>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
              {compResumen.coincidentesEnAmbos > 0 && (
                <p className="text-[11px] text-slate-500 mt-2">
                  Nota: Se detectaron <strong className="text-slate-700">{compResumen.coincidentesEnAmbos}</strong> contribuyente(s) no registrado(s) que fueron censados tanto por Catastro como por Hacienda.
                </p>
              )}
            </div>

            {/* Barra de Filtros de la Tabla Detallada de No Registrados */}
            <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative min-w-[260px]">
                  <Search className="w-4 h-4 absolute left-3 top-2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar por RIF, nombre, actividad o dirección..."
                    value={compSearch}
                    onChange={(e) => { setCompSearch(e.target.value); setCompPage(1); }}
                    className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(['TODOS', 'CATASTRO', 'HACIENDA'] as const).map((dep) => (
                    <button
                      key={dep}
                      type="button"
                      onClick={() => { setCompDeptFilter(dep); setCompPage(1); }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all ${
                        compDeptFilter === dep
                          ? dep === 'CATASTRO'
                            ? 'bg-blue-700 text-white border-blue-700'
                            : dep === 'HACIENDA'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {dep}
                    </button>
                  ))}
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={compSoloUnicos}
                  onChange={(e) => { setCompSoloUnicos(e.target.checked); setCompPage(1); }}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Solo únicos por RIF/Cédula ({filteredNoRegRows.length.toLocaleString('es-VE')} mostrados)
              </label>
            </div>

            {/* Tabla Detallada de No Registrados */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100/80 text-slate-600 uppercase font-bold border-b border-slate-200 text-[11px]">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Departamento</th>
                    <th className="px-3 py-2.5">RIF / Cédula</th>
                    <th className="px-3 py-2.5">Contribuyente / Razón Social</th>
                    <th className="px-3 py-2.5">Tipo / Actividad</th>
                    <th className="px-3 py-2.5">Teléfono</th>
                    <th className="px-3 py-2.5">Dirección</th>
                    <th className="px-3 py-2.5">Fecha Censo</th>
                    <th className="px-3 py-2.5 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {compLoading ? (
                    <tr><td colSpan={9} className="py-12 text-center text-slate-400">Cruzando censos de Catastro y Hacienda con el padrón del sistema...</td></tr>
                  ) : filteredNoRegRows.length === 0 ? (
                    <tr><td colSpan={9} className="py-10 text-center text-slate-400">No se encontraron contribuyentes sin registrar con los filtros actuales.</td></tr>
                  ) : (
                    (() => {
                      const pageSize = 50;
                      const startIdx = (compPage - 1) * pageSize;
                      return filteredNoRegRows.slice(startIdx, startIdx + pageSize).map((r, i) => (
                        <tr key={`${r.departamento}-${r.id}-${i}`} className="hover:bg-slate-50/80">
                          <td className="px-3 py-2 font-mono text-slate-400">{startIdx + i + 1}</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full font-black text-[10px] border ${
                              r.departamento === 'CATASTRO'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}>
                              {r.departamento}
                            </span>
                            {r.enAmbos && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[9px] font-bold">AMBOS</span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono font-bold text-slate-800 whitespace-nowrap">{r.identidad}</td>
                          <td className="px-3 py-2 font-semibold text-slate-800 max-w-[220px] truncate" title={r.contribuyente}>{r.contribuyente}</td>
                          <td className="px-3 py-2 text-slate-600 max-w-[200px] truncate" title={`${r.tipo} — ${r.actividad}`}>
                            <span className="font-semibold text-slate-700">{r.tipo}</span>
                            {r.actividad && r.actividad !== '—' && <span className="block text-[10px] text-slate-500 truncate">{r.actividad}</span>}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">{r.telefono}</td>
                          <td className="px-3 py-2 text-slate-600 max-w-[220px] truncate" title={r.direccion}>{r.direccion}</td>
                          <td className="px-3 py-2 font-mono text-slate-500 whitespace-nowrap">
                            {r.created_at ? new Date(r.created_at).toLocaleDateString('es-VE') : '—'}
                          </td>
                          <td className="px-3 py-2 text-center whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                              No Registrado
                            </span>
                          </td>
                        </tr>
                      ));
                    })()
                  )}
                </tbody>
              </table>
            </div>

            {/* Paginación */}
            {filteredNoRegRows.length > 50 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Mostrando <strong>{((compPage - 1) * 50) + 1}</strong> – <strong>{Math.min(compPage * 50, filteredNoRegRows.length)}</strong> de <strong>{filteredNoRegRows.length.toLocaleString('es-VE')}</strong> registros
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={compPage <= 1}
                    onClick={() => setCompPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                  </button>
                  <span className="px-2 font-mono font-bold">
                    Pág. {compPage} / {Math.ceil(filteredNoRegRows.length / 50)}
                  </span>
                  <button
                    type="button"
                    disabled={compPage >= Math.ceil(filteredNoRegRows.length / 50)}
                    onClick={() => setCompPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold"
                  >
                    Siguiente <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Tabla Detallada con Filtros */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-800 text-sm">Registros y Trazabilidad de Censos</h3>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative min-w-[240px]">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar por usuario o detalle..."
                    value={censoSearch}
                    onChange={e => setCensoSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(['TODOS', 'CATASTRO', 'HACIENDA'] as const).map(f => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setSelectedDeptFilter(f)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all ${
                        selectedDeptFilter === f
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={loadCensoControl}
                  className="p-1.5 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
                  title="Recargar datos"
                >
                  <RefreshCw className={`w-4 h-4 ${censoLogsLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100/70 text-slate-600 uppercase font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Fecha y Hora</th>
                    <th className="px-4 py-3">Departamento</th>
                    <th className="px-4 py-3">Usuario / Censista</th>
                    <th className="px-4 py-3">Acción</th>
                    <th className="px-4 py-3">Detalle del Registro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {censoLogsLoading ? (
                    <tr><td colSpan={5} className="py-12 text-center text-slate-400">Cargando registros de censo...</td></tr>
                  ) : censoStats
                      .filter(l => selectedDeptFilter === 'TODOS' || l.departamento === selectedDeptFilter)
                      .filter(l => !censoSearch || l.usuarioDisplay?.toLowerCase().includes(censoSearch.toLowerCase()) || l.details?.toLowerCase().includes(censoSearch.toLowerCase()))
                      .slice(0, 150)
                      .map((l, i) => (
                        <tr key={l.id || i} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                            {new Date(l.created_at).toLocaleString('es-VE')}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className={`px-2 py-0.5 rounded-full font-black text-[10px] border ${
                              l.departamento === 'ISMA'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : l.departamento === 'CATASTRO'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}>
                              {l.departamento}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-bold text-slate-800 whitespace-nowrap">
                            {l.usuarioDisplay}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 font-mono text-[11px]">
                            {l.action}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 max-w-md truncate">
                            {l.details || '—'}
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
