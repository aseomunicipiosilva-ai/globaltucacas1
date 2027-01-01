'use client';
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { ordenanzaData } from '@/data/ordenanza';
import { ACTIVIDADES_COMERCIALES_2027, CUTOVER_ENERO_2027_UTC_MS } from '@/lib/ajusteTarifarioEnero2027';

type AppState = {
  inmuebles: any[];
  contribuyentes: any[];
  preRegistros: any[];
  recibos: any[];
  documentos: any[];
  certificados: any[];
  condominios: any[];
  reclamos: any[];
  convenios: any[];
  preLiquidaciones: any[];
  ordenanzasConfig: typeof ordenanzaData;
  addCertificado: (cert: any) => void;
  tcmmv: number;
  isLoading: boolean;
  setInmuebles: (inmuebles: any[]) => void;
  updateContribuyente: (id: string, data: any) => void;
  addContribuyente: (data: any) => void;
  aprobarPreRegistro: (item: number) => void;
  addFactura: (recibo: any) => Promise<void>;
  addAuditLog: (action: string, details: string) => Promise<void>;
  auditLogs: any[];
  setPreRegistros: React.Dispatch<React.SetStateAction<any[]>>;
  setFacturas: React.Dispatch<React.SetStateAction<any[]>>;
};

const AppContext = createContext<AppState | undefined>(undefined);


function sanitizeTcmmvRate(rate: any): number {
  if (!rate) return 0;
  let str = String(rate).trim();
  if (str.includes('.') && str.includes(',')) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else if (str.includes(',')) {
    str = str.replace(',', '.');
  }
  let n = parseFloat(str);
  if (isNaN(n)) return 0;
  if (n > 0 && n < 10) {
    n = n * 1000;
  }
  return parseFloat(n.toFixed(2));
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [inmuebles, setInmuebles] = useState<any[]>([]);
  const [contribuyentes, setContribuyentes] = useState<any[]>([]);
  const [preRegistros, setPreRegistros] = useState<any[]>([]);
  const [recibos, setFacturas] = useState<any[]>([]);
  const [documentos, setDocumentos] = useState<any[]>([]);
  const [certificados, setCertificados] = useState<any[]>([]);
  const [condominios, setCondominios] = useState<any[]>([]);
  const [reclamos, setReclamos] = useState<any[]>([]);
  const [convenios, setConvenios] = useState<any[]>([]);
  const [preLiquidaciones, setPreLiquidaciones] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [ordenanzasConfig, setOrdenanzasConfig] = useState<any>(ordenanzaData);
  const [tcmmv, setTcmmv] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);

  const loadAllData = async () => {
    try {
      setIsLoading(true);
      
      // Ejecutar paginaciones y tablas en PARALELO + filtrar sistema_config solo a las 3 claves que usa AppContext (evita descargar fotos base64 de jornadas)
      const fetchAllFacturas = async () => {
        let all: any[] = [];
        let from = 0;
        const step = 999;
        while (true) {
          const { data: chunk } = await supabase
            .from('facturas')
            .select('id, referencia, contribuyente, identidad, monto, emision, vencimiento, estado, created_at')
            .in('estado', ['Pendiente', 'Abonado', 'Por Verificar'])
            .range(from, from + step);
          if (!chunk || chunk.length === 0) break;
          all = all.concat(chunk);
          if (chunk.length <= step) break;
          from += step + 1;
        }
        return all;
      };

      const fetchAllInmuebles = async () => {
        let all: any[] = [];
        let from = 0;
        const step = 999;
        while (true) {
          const { data: chunk } = await supabase
            .from('inmuebles')
            .select('*')
            .order('id', { ascending: true })
            .range(from, from + step);
          if (!chunk || chunk.length === 0) break;
          all = all.concat(chunk);
          if (chunk.length <= step) break;
          from += step + 1;
        }
        return all;
      };

      const [
        allFacturas,
        allInmuebles,
        { data: dbPreRegistros },
        { data: dbDocumentos },
        { data: dbCertificados },
        { data: dbCondominios },
        { data: dbReclamos },
        { data: dbConvenios },
        { data: dbPreLiquidaciones },
        { data: dbAuditLogs },
        { data: dbConfig },
        apiBcv
      ] = await Promise.all([
        fetchAllFacturas(),
        fetchAllInmuebles(),
        supabase.from('pre_registros').select('*').order('created_at', { ascending: false }).limit(1500),
        supabase.from('documentos').select('*').limit(500),
        supabase.from('certificados').select('*').limit(500),
        supabase.from('condominios').select('*'),
        supabase.from('reclamos').select('*').limit(500),
        supabase.from('convenios').select('*'),
        supabase.from('pre_liquidaciones').select('*').limit(500),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('sistema_config').select('*').in('id', ['tarifas_ordenanza', 'tasa_bcv_manual', 'tasa_bcv_semanal']),
        fetch(`/api/bcv?t=${Date.now()}`, { cache: 'no-store' }).then(res => res.json()).catch(() => ({ tcmmv: 0 }))
      ]);
      const dbInmuebles = allInmuebles;

      let manualTcmmv = 0;
      if (dbConfig && dbConfig.length > 0) {
        manualTcmmv = parseFloat(dbConfig[0].tcmmv || '0');
      }

      const dbFacturas = allFacturas;
      let semanalTcmmv = 0;
      if (dbConfig) {
        const ordenanza = dbConfig.find(c => c.id === 'tarifas_ordenanza');
        if (ordenanza && ordenanza.valor) {
          const es2027 = Date.now() >= CUTOVER_ENERO_2027_UTC_MS;
          const tiene2027EnDb = Array.isArray(ordenanza.valor.actividadesComerciales) &&
            ordenanza.valor.actividadesComerciales.some((a: any) => a?.label === 'Marinas Privadas');
          setOrdenanzasConfig({
            ...ordenanzaData,
            ...ordenanza.valor,
            ...(es2027 && !tiene2027EnDb ? { actividadesComerciales: ACTIVIDADES_COMERCIALES_2027 } : {}),
          });
        }
        
        const manual = dbConfig.find(c => c.id === 'tasa_bcv_manual');
        if (manual && manual.valor) manualTcmmv = sanitizeTcmmvRate(manual.valor);
        
        const semanal = dbConfig.find(c => c.id === 'tasa_bcv_semanal');
        if (semanal && semanal.valor) semanalTcmmv = sanitizeTcmmvRate(semanal.valor);
      }

      const bcvData = apiBcv as any;
      let currentTcmmv = sanitizeTcmmvRate(
        manualTcmmv > 0 
          ? manualTcmmv 
          : (bcvData?.tcmmv > 0 ? bcvData.tcmmv : (semanalTcmmv > 0 ? semanalTcmmv : 0))
      );

      // Si aAon es 0 (por ejemplo si el API de Nextjs estA! caA-do en Amplify), intentamos directo desde el cliente
      if (currentTcmmv <= 0) {
        try {
          const eurRes = await fetch('https://ve.dolarapi.com/v1/euros/oficial');
          const eurData = await eurRes.json();
          if (eurData && eurData.promedio > 0 && eurData.promedio < 2000) {
            currentTcmmv = eurData.promedio;
          }
        } catch (e) {
          console.error("DolarAPI Frontend Fallback failed", e);
        }
      }

      setTcmmv(currentTcmmv);
      
      // Reutilizar dbAuditLogs ya cargado en el Promise.all paralelo (evita segunda consulta completa a audit_logs)
      setAuditLogs(dbAuditLogs || []);

      if (dbInmuebles) {
        const mappedInmuebles = dbInmuebles.map((row: any) => ({
          ...row,
          'Inmueble': row.inmueble || row.cod_cont,
          'Clasificacion': row.clasificacion || 'Residencial',
          'Tipo': 'Urbano',
          'Saldo': (parseFloat(row.deuda_congelada_bs || 0) + (parseFloat(row.deuda_mmv || 0) * currentTcmmv)).toFixed(2),
          'DeudaMMV': parseFloat(row.deuda_mmv || 0),
          'DeudaCongelada': parseFloat(row.deuda_congelada_bs || 0),
          'Cant Inmuebles': 1,
          'Actividad Principal': row.actividad_principal || row.actividad || 'No aplica',
          'Direccion': row.direccion
        }));
        setInmuebles(mappedInmuebles);
        
        const map = new Map();
        dbInmuebles.forEach((row: any) => {
          if (row.identidad && !map.has(row.identidad)) {
            let clase = row.clasificacion;
            const act = row.actividad_principal || row.actividad || '';
            
            if (!clase || clase.startsWith('TIPO') || clase === 'A') {
              clase = 'Residencial';
              if (ordenanzaData.actividadesIndustriales.some(a => a.label === act)) {
                clase = 'Industrial';
              } else if (ordenanzaData.actividadesComerciales.some(a => a.label === act)) {
                clase = 'Comercial/Institucional';
              } else if (act && act !== 'No aplica') {
                if (!act.toLowerCase().includes('condominio') && !act.toLowerCase().includes('residencial')) {
                   clase = 'Comercial/Institucional';
                }
              }
            }

            map.set(row.identidad, {
              id: row.id,
              Identidad: row.identidad,
              Contribuyente: row.contribuyente,
              Telefono: row.telefono || 'No registrado',
              Correo: row.correo_electronico || row.correo || 'No registrado',
              CodCont: row.cod_cont,
              cod_cont: row.cod_cont,
              Direccion: row.direccion,
              Actividad: act || 'No aplica',
              ActividadComercial: act || '',
              TipoResidencia: act || '',
              Clasificacion: clase,
              SaldoFavor: parseFloat(row.saldo_favor_bs || '0'),
              Estado: row.estado || 'Activo',
              FechaRegistro: row.created_at || null,
              Cant_Inmuebles: 1,
              inmueblesCount: 1
            });
          } else if (row.identidad && map.has(row.identidad)) {
            // Si ya existe, sumar saldo a favor
            const existing = map.get(row.identidad);
            existing.SaldoFavor += parseFloat(row.saldo_favor_bs || '0');
            existing.Cant_Inmuebles = (existing.Cant_Inmuebles || 1) + 1;
            existing.inmueblesCount = (existing.inmueblesCount || 1) + 1;
            const act = row.actividad_principal || row.actividad || '';
            if (act && (!existing.Actividad || existing.Actividad === 'No aplica')) {
              existing.Actividad = act;
              existing.ActividadComercial = act;
            }
            // Si tiene al menos un inmueble Activo, el contribuyente debe permanecer Activo
            if (existing.Estado === 'Eliminado' && (row.estado === 'Activo' || !row.estado)) {
              existing.Estado = 'Activo';
            } else if (existing.Estado !== 'Activo' && row.estado === 'Activo') {
              existing.Estado = 'Activo';
            }
            map.set(row.identidad, existing);
          }
        });
        setContribuyentes(Array.from(map.values()));
      }

      if (dbPreRegistros) setPreRegistros(dbPreRegistros);
      if (dbFacturas) setFacturas(dbFacturas);
      if (dbDocumentos) setDocumentos(dbDocumentos);
      if (dbCertificados) setCertificados(dbCertificados);
      if (dbCondominios) setCondominios(dbCondominios);
      if (dbReclamos) setReclamos(dbReclamos);
      if (dbConvenios) setConvenios(dbConvenios);
      if (dbPreLiquidaciones) setPreLiquidaciones(dbPreLiquidaciones);

    } catch (error) {
      console.error("Error loading data from Supabase:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const addAuditLog = async (action: string, details: string) => {
    try {
      const user = (typeof window !== 'undefined' ? localStorage.getItem('adminUser') : null) || 'Administrador';
      const letra = (typeof window !== 'undefined' ? localStorage.getItem('adminLetra') : null);
      const user_id = letra && user !== 'Administrador' ? `${letra}-${user}` : user;
      
      const { error } = await supabase.from('audit_logs').insert([{
        user_id,
        action,
        ip_address: 'Registrado por Sistema',
        details
      }]);
      if (error) console.error("Error logging audit:", error);
      else {
        // Refetch audit logs ideally, but we can just reload them in the component or rely on DB
      }
    } catch (e) {
      console.error(e);
    }
  };

  const updateContribuyente = async (id: string, data: any) => {
    try {
      const parseLevelToArea = (nivel: string) => {
        if (!nivel) return null;
        if (nivel.includes('0 - 50')) return 50;
        if (nivel.includes('51 - 100')) return 100;
        if (nivel.includes('101 - 200')) return 200;
        if (nivel.includes('201')) return 201;
        return null;
      };

      const isComercial = data.Clasificacion?.includes('Comercial') || data.Clasificacion === 'Industrial' || data.Clasificacion === 'Mixto';
      const cleanId = (id || '').replace(/-/g, '').trim().toUpperCase();
      const targetIdentidad = (data.Identidad || id || '').trim();

      // Buscar todos los inmuebles asociados a este contribuyente
      const { data: dbMatches } = await supabase
        .from('inmuebles')
        .select('*')
        .or(`identidad.eq.${id},identidad.eq.${cleanId},identidad.eq.${targetIdentidad}`);

      const existingInms = dbMatches || [];

      // Si tiene múltiples inmuebles/locales configurados
      if (data.isCondominio && data.locales && data.locales.length > 0) {
        for (let i = 0; i < data.locales.length; i++) {
          const local = data.locales[i];
          const localUsoCom = local.uso === 'Comercial' || local.uso?.includes('Comercial');
          const localActividad = localUsoCom ? (local.actividad || '') : (local.tipoResidencia || 'No aplica');
          const localArea = localUsoCom ? parseLevelToArea(local.nivel) : null;
          const localMmv = calcularMmvMes(local, ordenanzasConfig);

          // Si el local tiene un dbId o coincide por numeración / índice
          const existingInm = existingInms.find((inm: any) => 
            (local.dbId && inm.id === local.dbId) || 
            (inm.inmueble && inm.inmueble === local.numeracion)
          ) || (i < existingInms.length ? existingInms[i] : null);

          if (existingInm) {
            await supabase
              .from('inmuebles')
              .update({
                identidad: targetIdentidad,
                contribuyente: data.Contribuyente,
                telefono: data.Telefono,
                correo_electronico: data.Correo,
                direccion: data.DireccionExacta ? `${data.Direccion} | Exacta: ${data.DireccionExacta}` : data.Direccion,
                inmueble: local.numeracion || existingInm.inmueble || `Inmueble ${i + 1}`,
                clasificacion: localUsoCom ? 'Comercial/Institucional' : 'Residencial',
                actividad_principal: localActividad,
                area: localArea,
                area_operativa: localArea,
                mmv_mes: localMmv
              })
              .eq('id', existingInm.id);
          } else {
            // Local nuevo agregado por el usuario
            await supabase
              .from('inmuebles')
              .insert([{
                identidad: targetIdentidad,
                contribuyente: data.Contribuyente,
                telefono: data.Telefono,
                correo_electronico: data.Correo,
                direccion: data.DireccionExacta ? `${data.Direccion} | Exacta: ${data.DireccionExacta}` : data.Direccion,
                cod_cont: data.CodCont || `N-${Math.floor(Math.random() * 100000)}`,
                inmueble: local.numeracion || `Inmueble ${i + 1}`,
                clasificacion: localUsoCom ? 'Comercial/Institucional' : 'Residencial',
                actividad_principal: localActividad,
                area: localArea,
                area_operativa: localArea,
                mmv_mes: localMmv
              }]);
          }
        }
      } else {
        // Inmueble individual
        const actividadPrincipal = isComercial ? (data.ActividadComercial || data.Actividad || '') : (data.TipoResidencia || 'No aplica');
        const areaVal = isComercial ? parseLevelToArea(data.NivelMetraje) : null;
        const mmvMes = calcularMmvMes(data, ordenanzasConfig);

        const updatePayload = {
          identidad: targetIdentidad,
          contribuyente: data.Contribuyente,
          telefono: data.Telefono,
          correo_electronico: data.Correo,
          direccion: data.DireccionExacta ? `${data.Direccion} | Exacta: ${data.DireccionExacta}` : data.Direccion,
          clasificacion: data.Clasificacion || 'Residencial',
          actividad_principal: actividadPrincipal,
          area: areaVal,
          area_operativa: areaVal,
          mmv_mes: mmvMes
        };

        if (existingInms.length > 0) {
          const ids = existingInms.map(inm => inm.id);
          const { error: updErr } = await supabase
            .from('inmuebles')
            .update(updatePayload)
            .in('id', ids);
          if (updErr) throw updErr;
        } else {
          const { error: updErr } = await supabase
            .from('inmuebles')
            .update(updatePayload)
            .eq('identidad', id);
          if (updErr) throw updErr;
        }

        // Si se seleccionaron coordenadas en el mapa, sincronizar también pre_registros para geolocalización satelital inmediata
        if (data.coordenadas && data.coordenadas.lat && data.coordenadas.lng) {
          try {
            await supabase
              .from('pre_registros')
              .update({
                coordenadas: data.coordenadas,
                direccion_exacta: data.DireccionExacta || data.Direccion,
                contribuyente: data.Contribuyente
              })
              .or(`identidad.eq.${id},identidad.eq.${cleanId},identidad.eq.${targetIdentidad}`);
          } catch (preErr) {
            console.warn("Could not sync pre_registros coords:", preErr);
          }
        }

        // Sincronizar monto en facturas pendientes con el nuevo metraje/actividad
        if (mmvMes > 0 && tcmmv && tcmmv > 0) {
          const nuevoMontoMes = (mmvMes * tcmmv).toFixed(2);
          await supabase
            .from('facturas')
            .update({ monto: nuevoMontoMes, identidad: targetIdentidad })
            .in('estado', ['Pendiente'])
            .or(`identidad.eq.${id},identidad.eq.${cleanId},identidad.eq.${targetIdentidad}`);
        }
      }

      // Re-cargar inmediatamente todo el estado para sincronizar la UI
      await loadAllData();
      
      let logMsg = `Se actualizaron los datos del contribuyente: ${data.Contribuyente} (Identidad: ${targetIdentidad})`;
      if (data.Nota?.trim()) logMsg += ` | Nota Simple: ${data.Nota}`;
      if (data.Notas_Adicionales?.trim()) logMsg += ` | Notas Adicionales: ${data.Notas_Adicionales}`;
      
      await addAuditLog('ACTUALIZAR_CONTRIBUYENTE', logMsg);
    } catch (e) {
      console.error("Error updating contribuyente in Supabase:", e);
      throw e;
    }
  };

  const calcularMmvMes = (localOrData: any, config: any) => {
    let mmv = 0;
    const clasificacion = localOrData.uso || localOrData.Clasificacion || 'Residencial';
    
    if (clasificacion === 'Residencial' || clasificacion.startsWith?.('TIPO')) {
      const tipo = localOrData.tipoResidencia || localOrData.TipoResidencia;
      const tarifa = config.tiposResidenciales?.find((t: any) => t.label === tipo);
      if (tarifa) mmv = tarifa.factor;
    } else {
      const act = localOrData.actividad || localOrData.ActividadComercial;
      const tarifa = config.actividadesComerciales?.find((t: any) => t.label === act) || 
                     config.actividadesIndustriales?.find((t: any) => t.label === act);
      
      if (tarifa && tarifa.factores) {
        const nivel = localOrData.nivel || localOrData.NivelMetraje;
        const index = config.nivelesMetraje?.indexOf(nivel) ?? 0;
        if (index >= 0 && index < tarifa.factores.length) {
          mmv = tarifa.factores[index];
        } else {
          mmv = tarifa.factores[0];
        }
      }
    }
    return mmv;
  };

  const addContribuyente = async (data: any) => {
    try {
      const parseLevelToArea = (nivel: string) => {
        if (!nivel) return null;
        if (nivel.includes('0 - 50')) return 50;
        if (nivel.includes('51 - 100')) return 100;
        if (nivel.includes('101 - 200')) return 200;
        if (nivel.includes('201')) return 201;
        return null;
      };

      const codCont = data.CodCont || `N-${Math.floor(Math.random() * 100000)}`;
      const rowsToInsert = [];
      const isComercial = data.Clasificacion?.includes('Comercial') || data.Clasificacion === 'Industrial' || data.Clasificacion === 'Mixto';
      
      if (data.isCondominio && data.locales && data.locales.length > 0) {
        data.locales.forEach((local: any) => {
          const localUsoCom = local.uso === 'Comercial' || local.uso?.includes('Comercial');
          const localArea = localUsoCom ? parseLevelToArea(local.nivel) : null;
          rowsToInsert.push({
            identidad: data.Identidad,
            contribuyente: data.Contribuyente,
            telefono: data.Telefono,
            correo_electronico: data.Correo,
            direccion: data.DireccionExacta ? `${data.Direccion} | Exacta: ${data.DireccionExacta}` : data.Direccion,
            cod_cont: codCont,
            clasificacion: localUsoCom ? 'Comercial/Institucional' : 'Residencial',
            actividad_principal: localUsoCom ? (local.actividad || '') : (local.tipoResidencia || 'No aplica'),
            inmueble: local.numeracion,
            area: localArea,
            area_operativa: localArea,
            mmv_mes: calcularMmvMes(local, ordenanzasConfig)
          });
        });
      } else {
        const areaVal = isComercial ? parseLevelToArea(data.NivelMetraje) : null;
        rowsToInsert.push({
          identidad: data.Identidad,
          contribuyente: data.Contribuyente,
          telefono: data.Telefono,
          correo_electronico: data.Correo,
          direccion: data.DireccionExacta ? `${data.Direccion} | Exacta: ${data.DireccionExacta}` : data.Direccion,
          cod_cont: codCont,
          clasificacion: data.Clasificacion || 'Residencial',
          actividad_principal: isComercial ? (data.ActividadComercial || '') : (data.TipoResidencia || 'No aplica'),
          inmueble: 'Principal',
          area: areaVal,
          area_operativa: areaVal,
          mmv_mes: calcularMmvMes(data, ordenanzasConfig)
        });
      }
      
      const { error } = await supabase.from('inmuebles').insert(rowsToInsert);
      
      if (error) throw error;
      
      // Update local state
      await loadAllData();
      await addAuditLog('NUEVO_CONTRIBUYENTE', `Se registró un nuevo contribuyente: ${data.Contribuyente} (Identidad: ${data.Identidad})`);
    } catch (e) {
      console.error("Error adding contribuyente to Supabase:", e);
      throw e;
    }
  };

  const addCertificado = (cert: any) => {
    setCertificados(prev => [cert, ...prev]);
  };

  const aprobarPreRegistro = async (item: number) => {
    try {
      const { error } = await supabase
        .from('pre_registros')
        .delete()
        .eq('id', item);
        
      if (error) throw error;
      setPreRegistros(prev => prev.filter(r => r.id !== item));
      await addAuditLog('APROBAR_PREREGISTRO', `Se procesó el pre-registro ID: ${item}`);
    } catch (e) {
      console.error("Error approving pre-registro:", e);
      throw e;
    }
  };

  const addFactura = async (data: any) => {
    try {
      const { data: result, error } = await supabase
        .from('facturas')
        .insert([{
          referencia: data.referencia || `RECIB-${Math.floor(Math.random() * 1000000)}`,
          contribuyente: data.contribuyente,
          monto: data.monto.toString(),
          emision: data.emision || new Date().toISOString().split('T')[0],
          vencimiento: data.vencimiento || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          estado: 'Pendiente'
        }])
        .select()
        .single();
        
      if (error) throw error;
      if (result) {
        setFacturas(prev => [result, ...prev]);
        await addAuditLog('GENERAR_FACTURA', `Se generó la recibo ${result.referencia} para ${result.contribuyente} por Bs. ${result.monto}`);
      }
    } catch (e) {
      console.error("Error adding recibo:", e);
      throw e;
    }
  };

  return (
    <AppContext.Provider value={{
      inmuebles,
      contribuyentes,
      preRegistros,
      recibos,
      documentos,
      certificados,
      condominios,
      reclamos,
      convenios,
      preLiquidaciones,
      ordenanzasConfig,
      addCertificado,
      addAuditLog,
      auditLogs,
      tcmmv,
      isLoading,
      setInmuebles,
      updateContribuyente,
      addContribuyente,
      aprobarPreRegistro,
      addFactura,
      setPreRegistros,
      setFacturas
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}
