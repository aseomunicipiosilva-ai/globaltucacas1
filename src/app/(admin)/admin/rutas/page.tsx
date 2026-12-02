'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { DataTable } from '@/components/DataTable';
import {
  Truck,
  Edit,
  X,
  Plus,
  Trash2,
  UserCheck,
  Save,
  Wrench,
  CheckCircle2,
  MapPin
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

const TIPOS_VEHICULO = [
  'Compactadora',
  'Trimoto',
  'Volteo',
  'Barrido',
  'Desmalezamiento',
  'Limpieza',
] as const;

type TipoVehiculo = (typeof TIPOS_VEHICULO)[number];

interface VehiculoFlota {
  id: string;
  unidad: string;
  tipo: TipoVehiculo;
  placa: string;
  marcaModelo: string;
  capacidadTon: string;
  chofer: string;
  supervisorUsuario: string;
  supervisorNombre: string;
  estado: 'Operativo' | 'En Mantenimiento' | 'Inactivo';
}

interface RutaAsignacionMeta {
  supervisorUsuario?: string;
  supervisorNombre?: string;
  vehiculoId?: string;
  vehiculoNombre?: string;
  tipoVehiculo?: TipoVehiculo | '';
  chofer?: string;
}

interface Trabajador {
  id: string | number;
  nombre: string;
  usuario: string;
  rol: string;
}

const FLOTA_CONFIG_ID = 'flota_vehiculos_catalogo';
const RUTAS_META_CONFIG_ID = 'rutas_asignaciones_meta';

const RUTAS_POR_DEFECTO = [
  { id: 'LUN-1', nombre: 'Ruta #1', frecuencia: 'Lunes', sectores: 'Casco Central, Av. Silva, Iglesia, La Quinta. El Cañito y Marinas.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'LUN-2', nombre: 'Ruta #2', frecuencia: 'Lunes', sectores: 'Av. Libertador, Av. Hugo Chávez y Calles de Servicio.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'LUN-3', nombre: 'Ruta #3', frecuencia: 'Lunes', sectores: 'Carretera 1; Puente Izate Hasta el Elevado, Brisas del Mar, Km 60, Luxor (ambos sentidos).', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'MAR-1', nombre: 'Ruta #1', frecuencia: 'Martes', sectores: 'Boca de Aroa, Parque Jurásico, Carretera Nacional, Los Corales, Caribean al Elevado.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'MAR-2', nombre: 'Ruta #2', frecuencia: 'Martes', sectores: 'Las Delicias de Boca de Aroa (Todos los sectores).', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'MAR-3', nombre: 'Ruta #3', frecuencia: 'Martes', sectores: 'Granja El Tuque I.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'MIE-1', nombre: 'Ruta #1', frecuencia: 'Miércoles', sectores: 'Sanare y Buena Vista.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'MIE-2', nombre: 'Ruta #2', frecuencia: 'Miércoles', sectores: 'Morrocoy, Agua Salabra.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'MIE-3', nombre: 'Ruta #3', frecuencia: 'Miércoles', sectores: 'Av. Libertador y Calles de Servicio.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'JUE-1', nombre: 'Ruta #1', frecuencia: 'Jueves', sectores: 'Izate, Brisas del Mar 2, Federico Eeckhout (Tucacas).', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'JUE-2', nombre: 'Ruta #2', frecuencia: 'Jueves', sectores: 'Ali Primera, Santa Rosa, 8 de Diciembre, Tucanica (Tucacas).', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'JUE-3', nombre: 'Ruta #3', frecuencia: 'Jueves', sectores: 'Las Lapas, Felipito y Santa Bárbara.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'VIE-1', nombre: 'Ruta #1', frecuencia: 'Viernes', sectores: 'Pescadores, El tuque II, El Calvario, Altos de Nueva Tucacas, José Laurencio Silva, Km3 (Tucacas).', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'VIE-2', nombre: 'Ruta #2', frecuencia: 'Viernes', sectores: 'Coco Mango, Puerto Flechado, El Esfuerzo (Tucacas).', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'SAB-1', nombre: 'Ruta #1', frecuencia: 'Sábado', sectores: 'Av. Libertador de Tucacas, Av. Hugo Chavez y Calles de Servicio.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' },
  { id: 'SAB-2', nombre: 'Ruta #2', frecuencia: 'Sábado', sectores: 'Carretera Boca de Aroa hasta Tucacas.', chofer: 'Sin Asignar', vehiculo: 'N/A', estado: 'Activa' }
];

const EMPTY_VEHICULO: Omit<VehiculoFlota, 'id'> = {
  unidad: '',
  tipo: 'Compactadora',
  placa: '',
  marcaModelo: '',
  capacidadTon: '',
  chofer: '',
  supervisorUsuario: '',
  supervisorNombre: '',
  estado: 'Operativo',
};

export default function RutasCamionesPage() {
  const [activeTab, setActiveTab] = useState<'rutas' | 'flota'>('rutas');
  const [rutas, setRutas] = useState<any[]>(RUTAS_POR_DEFECTO);
  const [rutasMeta, setRutasMeta] = useState<Record<string, RutaAsignacionMeta>>({});
  const [flota, setFlota] = useState<VehiculoFlota[]>([]);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [saveMsg, setSaveMsg] = useState('');

  // Modal Ruta (Crear / Editar unificado)
  const [rutaModalMode, setRutaModalMode] = useState<'add' | 'edit' | null>(null);
  const [rutaForm, setRutaForm] = useState({
    id: '',
    nombre: '',
    frecuencia: 'Lunes',
    sectores: '',
    chofer: '',
    vehiculoId: '',
    vehiculo: '',
    tipoVehiculo: 'Compactadora' as TipoVehiculo,
    supervisorUsuario: '',
    supervisorNombre: '',
    estado: 'Activa',
  });

  // Modal Vehículo (Registrar / Editar)
  const [vehModalMode, setVehModalMode] = useState<'add' | 'edit' | null>(null);
  const [vehForm, setVehForm] = useState<VehiculoFlota>({ id: '', ...EMPTY_VEHICULO });

  const flashMsg = (msg: string) => {
    setSaveMsg(msg);
    setTimeout(() => setSaveMsg(''), 3500);
  };

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [rutasRes, metaRes, flotaRes, trabRes] = await Promise.all([
        supabase.from('rutas').select('*'),
        supabase.from('sistema_config').select('valor').eq('id', RUTAS_META_CONFIG_ID).maybeSingle(),
        supabase.from('sistema_config').select('valor').eq('id', FLOTA_CONFIG_ID).maybeSingle(),
        supabase.from('trabajadores').select('id, nombre, usuario, rol, estado').eq('estado', 'Activo').order('nombre', { ascending: true }),
      ]);

      if (rutasRes.data && rutasRes.data.length > 0) {
        setRutas(rutasRes.data);
      } else {
        setRutas(RUTAS_POR_DEFECTO);
      }

      if (metaRes.data?.valor) {
        try {
          const parsed = typeof metaRes.data.valor === 'string' ? JSON.parse(metaRes.data.valor) : metaRes.data.valor;
          if (parsed && typeof parsed === 'object') setRutasMeta(parsed);
        } catch {}
      }

      if (flotaRes.data?.valor) {
        try {
          const parsed = typeof flotaRes.data.valor === 'string' ? JSON.parse(flotaRes.data.valor) : flotaRes.data.valor;
          if (Array.isArray(parsed)) setFlota(parsed);
        } catch {}
      }

      if (trabRes.data) {
        const list = (trabRes.data as Trabajador[])
          .filter((t) => t.usuario && !['catastro', 'hacienda'].includes(t.usuario.toLowerCase()))
          .sort((a, b) => {
            const aSup = (a.rol || '').toLowerCase().includes('supervisor') || (a.rol || '').toLowerCase().includes('ruta') ? 0 : 1;
            const bSup = (b.rol || '').toLowerCase().includes('supervisor') || (b.rol || '').toLowerCase().includes('ruta') ? 0 : 1;
            if (aSup !== bSup) return aSup - bSup;
            return (a.nombre || '').localeCompare(b.nombre || '');
          });
        setTrabajadores(list);
      }
    } catch (error) {
      console.error('Error cargando rutas y flota:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const persistFlota = async (nextFlota: VehiculoFlota[]) => {
    const { error } = await supabase
      .from('sistema_config')
      .upsert({ id: FLOTA_CONFIG_ID, valor: JSON.stringify(nextFlota) });
    if (error) throw error;
    setFlota(nextFlota);
  };

  const persistRutasMeta = async (nextMeta: Record<string, RutaAsignacionMeta>) => {
    const { error } = await supabase
      .from('sistema_config')
      .upsert({ id: RUTAS_META_CONFIG_ID, valor: JSON.stringify(nextMeta) });
    if (error) throw error;
    setRutasMeta(nextMeta);
  };

  // --- Acciones Vehículos ---
  const openAddVehiculo = () => {
    setVehForm({ id: `VEH-${Date.now().toString().slice(-6)}`, ...EMPTY_VEHICULO });
    setVehModalMode('add');
  };

  const openEditVehiculo = (v: VehiculoFlota) => {
    setVehForm({ ...v });
    setVehModalMode('edit');
  };

  const handleSaveVehiculo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehForm.unidad.trim()) return;
    try {
      const supObj = trabajadores.find((t) => t.usuario === vehForm.supervisorUsuario);
      const cleanVeh: VehiculoFlota = {
        ...vehForm,
        unidad: vehForm.unidad.trim(),
        placa: vehForm.placa.trim().toUpperCase(),
        marcaModelo: vehForm.marcaModelo.trim(),
        capacidadTon: vehForm.capacidadTon.trim(),
        chofer: vehForm.chofer.trim(),
        supervisorNombre: supObj ? (supObj.nombre || supObj.usuario) : vehForm.supervisorNombre,
      };
      const nextFlota =
        vehModalMode === 'add'
          ? [...flota, cleanVeh]
          : flota.map((v) => (v.id === cleanVeh.id ? cleanVeh : v));
      await persistFlota(nextFlota);
      setVehModalMode(null);
      flashMsg(vehModalMode === 'add' ? 'Vehículo registrado en la flota.' : 'Vehículo actualizado.');
    } catch (err: any) {
      alert('Error guardando vehículo: ' + (err?.message || 'Error'));
    }
  };

  const handleDeleteVehiculo = async (v: VehiculoFlota) => {
    if (!confirm(`¿Eliminar el vehículo "${v.unidad}" (${v.tipo}) de la flota?`)) return;
    try {
      await persistFlota(flota.filter((x) => x.id !== v.id));
      flashMsg('Vehículo eliminado.');
    } catch (err: any) {
      alert('Error eliminando vehículo: ' + (err?.message || 'Error'));
    }
  };

  // --- Acciones Rutas ---
  const openAddRuta = () => {
    setRutaForm({
      id: '',
      nombre: '',
      frecuencia: 'Lunes',
      sectores: '',
      chofer: '',
      vehiculoId: '',
      vehiculo: '',
      tipoVehiculo: 'Compactadora',
      supervisorUsuario: '',
      supervisorNombre: '',
      estado: 'Activa',
    });
    setRutaModalMode('add');
  };

  const openEditRuta = (row: any) => {
    const meta = rutasMeta[row.id] || {};
    setRutaForm({
      id: row.id,
      nombre: row.nombre || '',
      frecuencia: row.frecuencia || 'Lunes',
      sectores: row.sectores || '',
      chofer: meta.chofer || (row.chofer && row.chofer !== 'Sin Asignar' ? row.chofer : ''),
      vehiculoId: meta.vehiculoId || '',
      vehiculo: meta.vehiculoNombre || (row.vehiculo && row.vehiculo !== 'N/A' ? row.vehiculo : ''),
      tipoVehiculo: (meta.tipoVehiculo as TipoVehiculo) || 'Compactadora',
      supervisorUsuario: meta.supervisorUsuario || '',
      supervisorNombre: meta.supervisorNombre || '',
      estado: row.estado || 'Activa',
    });
    setRutaModalMode('edit');
  };

  const handleSelectVehiculoEnRuta = (vehId: string) => {
    const v = flota.find((x) => x.id === vehId);
    if (!v) {
      setRutaForm((prev) => ({ ...prev, vehiculoId: '' }));
      return;
    }
    setRutaForm((prev) => ({
      ...prev,
      vehiculoId: v.id,
      vehiculo: v.placa ? `${v.unidad} (${v.placa})` : v.unidad,
      tipoVehiculo: v.tipo,
      chofer: v.chofer || prev.chofer,
      supervisorUsuario: prev.supervisorUsuario || v.supervisorUsuario,
      supervisorNombre: prev.supervisorNombre || v.supervisorNombre,
    }));
  };

  const handleSaveRuta = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const idFinal =
        rutaModalMode === 'edit' && rutaForm.id
          ? rutaForm.id
          : `${rutaForm.frecuencia.substring(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;

      const supObj = trabajadores.find((t) => t.usuario === rutaForm.supervisorUsuario);
      const supNombre = supObj ? (supObj.nombre || supObj.usuario) : rutaForm.supervisorNombre;
      const vehTexto = rutaForm.vehiculo.trim() || 'N/A';
      const choferTexto = rutaForm.chofer.trim() || 'Sin Asignar';

      const payload = {
        id: idFinal,
        nombre: rutaForm.nombre.trim(),
        frecuencia: rutaForm.frecuencia,
        sectores: rutaForm.sectores.trim(),
        chofer: choferTexto,
        vehiculo: vehTexto,
        estado: rutaForm.estado,
      };

      const { error } = await supabase.from('rutas').upsert([payload]);
      if (error) throw error;

      const nextMeta: Record<string, RutaAsignacionMeta> = {
        ...rutasMeta,
        [idFinal]: {
          supervisorUsuario: rutaForm.supervisorUsuario,
          supervisorNombre: supNombre,
          vehiculoId: rutaForm.vehiculoId,
          vehiculoNombre: rutaForm.vehiculo.trim(),
          tipoVehiculo: rutaForm.tipoVehiculo,
          chofer: rutaForm.chofer.trim(),
        },
      };
      await persistRutasMeta(nextMeta);

      setRutas((prev) => {
        const exists = prev.some((r) => r.id === idFinal);
        return exists ? prev.map((r) => (r.id === idFinal ? { ...r, ...payload } : r)) : [...prev, payload];
      });

      setRutaModalMode(null);
      flashMsg('Ruta, vehículo y supervisor guardados y sincronizados con Operador de Ruta.');
    } catch (err: any) {
      console.error('Error guardando ruta:', err);
      alert('Error guardando la ruta: ' + (err?.message || 'Error'));
    }
  };

  const handleDeleteRuta = async (row: any) => {
    if (!confirm(`¿Eliminar la ruta "${row.nombre}" (${row.frecuencia})?`)) return;
    try {
      await supabase.from('rutas').delete().eq('id', row.id);
      const nextMeta = { ...rutasMeta };
      delete nextMeta[row.id];
      await persistRutasMeta(nextMeta);
      setRutas((prev) => prev.filter((r) => r.id !== row.id));
      flashMsg('Ruta eliminada.');
    } catch (err: any) {
      alert('Error eliminando ruta: ' + (err?.message || 'Error'));
    }
  };

  const rutasEnriquecidas = rutas.map((r) => {
    const meta = rutasMeta[r.id] || {};
    return {
      ...r,
      supervisorDisplay: meta.supervisorNombre || 'Sin Asignar',
      tipoVehiculoDisplay: meta.tipoVehiculo || '',
      vehiculoDisplay: meta.vehiculoNombre || r.vehiculo || 'N/A',
    };
  });

  const columns = [
    { key: 'frecuencia', header: 'Día' },
    { key: 'nombre', header: 'Ruta' },
    { key: 'sectores', header: 'Sectores Atendidos' },
    {
      key: 'supervisorDisplay',
      header: 'Supervisor / Operador',
      render: (row: any) =>
        row.supervisorDisplay !== 'Sin Asignar' ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
            <UserCheck className="w-3 h-3" /> {row.supervisorDisplay}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Sin Asignar</span>
        ),
    },
    {
      key: 'vehiculoDisplay',
      header: 'Vehículo / Tipo',
      render: (row: any) => (
        <div className="space-y-0.5">
          <div className="text-xs font-bold text-slate-800">{row.vehiculoDisplay}</div>
          {row.tipoVehiculoDisplay && (
            <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
              {row.tipoVehiculoDisplay}
            </span>
          )}
        </div>
      ),
    },
    { key: 'chofer', header: 'Chofer' },
    {
      key: 'estado',
      header: 'Estatus',
      render: (row: any) => (
        <span
          className={`px-2 py-1 rounded text-xs font-semibold ${
            row.estado === 'Activa' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
          }`}
        >
          {row.estado}
        </span>
      ),
    },
    {
      key: 'acciones',
      header: 'Gestión',
      render: (row: any) => (
        <div className="flex gap-1.5">
          <button
            onClick={() => openEditRuta(row)}
            className="bg-slate-100 text-slate-600 hover:bg-emerald-100 hover:text-emerald-700 p-1.5 rounded transition-colors"
            title="Editar Ruta / Asignar Vehículo y Supervisor"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleDeleteRuta(row)}
            className="bg-rose-50 text-rose-600 hover:bg-rose-100 p-1.5 rounded transition-colors"
            title="Eliminar Ruta"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <Truck className="w-5 h-5 text-emerald-700" />
          <div>
            <h1 className="text-lg font-bold text-slate-800 uppercase tracking-wide">
              Programación de Rutas y Flota de Camiones
            </h1>
            <p className="text-xs text-slate-500">
              Registra vehículos, asigna el camión y supervisor de ruta — lo configurado aquí aparece automáticamente en Operador de Ruta
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openAddVehiculo}
            className="bg-emerald-600 text-white hover:bg-emerald-700 px-4 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Truck size={16} /> + Registrar Vehículo
          </button>
          <button
            onClick={openAddRuta}
            className="bg-slate-800 text-white hover:bg-slate-700 px-4 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Plus size={16} /> Nueva Ruta
          </button>
        </div>
      </div>

      {saveMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {saveMsg}
        </div>
      )}

      {/* Pestañas: Rutas vs Flota de Vehículos */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('rutas')}
          className={`px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'rutas'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MapPin className="w-4 h-4" /> Rutas y Asignaciones ({rutas.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('flota')}
          className={`px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'flota'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Truck className="w-4 h-4" /> Flota de Vehículos Registrados ({flota.length})
        </button>
      </div>

      {activeTab === 'rutas' ? (
        <>
          <div className="bg-blue-50 border-l-4 border-blue-500 p-3.5 rounded-r-lg">
            <p className="text-xs sm:text-sm text-blue-800">
              Asigna a cada ruta su <strong>Supervisor / Operador de Ruta</strong>, el <strong>Vehículo</strong> y su <strong>Tipo</strong>. Cuando ese supervisor inicie sesión en <strong>Supervisor de Ruta</strong>, verá su camión y rutas asignadas automáticamente.
            </p>
          </div>
          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-400">Cargando programación de rutas...</div>
          ) : (
            <DataTable data={rutasEnriquecidas} columns={columns} itemsPerPage={20} />
          )}
        </>
      ) : (
        <div className="space-y-4">
          {flota.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <Truck className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">Aún no hay vehículos registrados en la flota</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Registra aquí tus compactadoras, trimotos, volteos y equipos con su placa, tipo, chofer y supervisor de ruta asignado.
              </p>
              <button
                type="button"
                onClick={openAddVehiculo}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Registrar Primer Vehículo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {flota.map((v) => (
                <div
                  key={v.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase">
                          {v.tipo}
                        </span>
                        <h3 className="text-base font-black text-slate-800 mt-1">{v.unidad}</h3>
                        <p className="text-xs text-slate-500">
                          {v.marcaModelo || 'Sin marca/modelo'} {v.placa ? `· Placa: ${v.placa}` : ''}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          v.estado === 'Operativo'
                            ? 'bg-emerald-100 text-emerald-700'
                            : v.estado === 'En Mantenimiento'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {v.estado}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Supervisor de Ruta:</span>
                        <span className="font-bold text-indigo-700">{v.supervisorNombre || 'Sin Asignar'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Chofer habitual:</span>
                        <span className="font-semibold text-slate-800">{v.chofer || 'Sin Asignar'}</span>
                      </div>
                      {v.capacidadTon && (
                        <div className="flex justify-between">
                          <span className="text-slate-400">Capacidad:</span>
                          <span className="font-semibold text-slate-800">{v.capacidadTon} Ton.</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openEditVehiculo(v)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Edit className="w-3.5 h-3.5" /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVehiculo(v)}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"
                      title="Eliminar vehículo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL NUEVA / EDITAR RUTA */}
      {rutaModalMode && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-800 text-white">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-400" />
                {rutaModalMode === 'add' ? 'Añadir Nueva Ruta' : `Editar Ruta (${rutaForm.nombre})`}
              </h3>
              <button onClick={() => setRutaModalMode(null)} className="text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRuta} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Nombre / Ruta *</label>
                  <input
                    type="text"
                    value={rutaForm.nombre}
                    onChange={(e) => setRutaForm({ ...rutaForm, nombre: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none"
                    placeholder="Ej. Ruta #1"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Día de Frecuencia</label>
                  <select
                    value={rutaForm.frecuencia}
                    onChange={(e) => setRutaForm({ ...rutaForm, frecuencia: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none bg-white"
                  >
                    {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Sectores Atendidos *</label>
                <textarea
                  value={rutaForm.sectores}
                  onChange={(e) => setRutaForm({ ...rutaForm, sectores: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none resize-none"
                  rows={2}
                  required
                />
              </div>

              {/* Supervisor de Ruta */}
              <div>
                <label className="block text-xs font-bold text-indigo-700 uppercase mb-1">
                  Supervisor / Operador de Ruta Asignado
                </label>
                <select
                  value={rutaForm.supervisorUsuario}
                  onChange={(e) => {
                    const u = e.target.value;
                    const t = trabajadores.find((x) => x.usuario === u);
                    setRutaForm({
                      ...rutaForm,
                      supervisorUsuario: u,
                      supervisorNombre: t ? (t.nombre || t.usuario) : '',
                    });
                  }}
                  className="w-full border border-indigo-200 bg-indigo-50/40 rounded-lg px-3 py-2 text-sm font-semibold text-slate-800 focus:border-indigo-500 outline-none"
                >
                  <option value="">— Sin supervisor asignado —</option>
                  {trabajadores.map((t) => (
                    <option key={t.id} value={t.usuario}>
                      {t.nombre || t.usuario} (@{t.usuario}) — {t.rol}
                    </option>
                  ))}
                </select>
              </div>

              {/* Vehículo registrado + Tipo */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-slate-700">Camión / Vehículo Asignado</span>
                  {flota.length === 0 && (
                    <button
                      type="button"
                      onClick={() => { setRutaModalMode(null); openAddVehiculo(); }}
                      className="text-[11px] font-bold text-emerald-700 hover:underline"
                    >
                      + Registrar camión primero
                    </button>
                  )}
                </div>

                {flota.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Seleccionar vehículo registrado en flota
                    </label>
                    <select
                      value={rutaForm.vehiculoId}
                      onChange={(e) => handleSelectVehiculoEnRuta(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs font-bold text-slate-800 focus:border-emerald-500 outline-none"
                    >
                      <option value="">— Seleccionar de la flota (o escribir manual abajo) —</option>
                      {flota.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.unidad} [{v.tipo}] {v.placa ? `· ${v.placa}` : ''} {v.chofer ? `— Chofer: ${v.chofer}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Tipo de Vehículo</label>
                    <select
                      value={rutaForm.tipoVehiculo}
                      onChange={(e) => setRutaForm({ ...rutaForm, tipoVehiculo: e.target.value as TipoVehiculo })}
                      className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-bold focus:border-emerald-500 outline-none"
                    >
                      {TIPOS_VEHICULO.map((tp) => (
                        <option key={tp} value={tp}>{tp}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Unidad / Camión</label>
                    <input
                      type="text"
                      value={rutaForm.vehiculo}
                      onChange={(e) => setRutaForm({ ...rutaForm, vehiculo: e.target.value })}
                      placeholder="Ej. Compactadora #01"
                      className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-semibold focus:border-emerald-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Chofer</label>
                  <input
                    type="text"
                    value={rutaForm.chofer}
                    onChange={(e) => setRutaForm({ ...rutaForm, chofer: e.target.value })}
                    placeholder="Nombre del chofer..."
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Estatus</label>
                  <select
                    value={rutaForm.estado}
                    onChange={(e) => setRutaForm({ ...rutaForm, estado: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none bg-white"
                  >
                    <option value="Activa">Activa</option>
                    <option value="Inactiva">Inactiva</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRutaModalMode(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-black bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-4 h-4" /> Guardar Asignación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL REGISTRAR / EDITAR VEHÍCULO EN FLOTA */}
      {vehModalMode && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-700 text-white">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Wrench className="w-4 h-4" />
                {vehModalMode === 'add' ? 'Registrar Vehículo en Flota' : `Editar Vehículo (${vehForm.unidad})`}
              </h3>
              <button onClick={() => setVehModalMode(null)} className="text-emerald-100 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVehiculo} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Nombre / Unidad *</label>
                  <input
                    type="text"
                    value={vehForm.unidad}
                    onChange={(e) => setVehForm({ ...vehForm, unidad: e.target.value })}
                    placeholder="Ej. Compactadora #01"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold focus:border-emerald-500 outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Tipo de Vehículo *</label>
                  <select
                    value={vehForm.tipo}
                    onChange={(e) => setVehForm({ ...vehForm, tipo: e.target.value as TipoVehiculo })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold focus:border-emerald-500 outline-none bg-white"
                  >
                    {TIPOS_VEHICULO.map((tp) => (
                      <option key={tp} value={tp}>{tp}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Placa</label>
                  <input
                    type="text"
                    value={vehForm.placa}
                    onChange={(e) => setVehForm({ ...vehForm, placa: e.target.value })}
                    placeholder="Ej. A12BC3D"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm uppercase focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Marca / Modelo</label>
                  <input
                    type="text"
                    value={vehForm.marcaModelo}
                    onChange={(e) => setVehForm({ ...vehForm, marcaModelo: e.target.value })}
                    placeholder="Ej. Iveco Cargo"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Capacidad (Ton)</label>
                  <input
                    type="text"
                    value={vehForm.capacidadTon}
                    onChange={(e) => setVehForm({ ...vehForm, capacidadTon: e.target.value })}
                    placeholder="Ej. 8"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Chofer Habitual</label>
                  <input
                    type="text"
                    value={vehForm.chofer}
                    onChange={(e) => setVehForm({ ...vehForm, chofer: e.target.value })}
                    placeholder="Nombre del chofer..."
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Estatus</label>
                  <select
                    value={vehForm.estado}
                    onChange={(e) => setVehForm({ ...vehForm, estado: e.target.value as any })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 outline-none bg-white"
                  >
                    <option value="Operativo">Operativo</option>
                    <option value="En Mantenimiento">En Mantenimiento</option>
                    <option value="Inactivo">Inactivo</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-indigo-700 uppercase mb-1">
                  Supervisor / Operador de Ruta Asignado
                </label>
                <select
                  value={vehForm.supervisorUsuario}
                  onChange={(e) => {
                    const u = e.target.value;
                    const t = trabajadores.find((x) => x.usuario === u);
                    setVehForm({
                      ...vehForm,
                      supervisorUsuario: u,
                      supervisorNombre: t ? (t.nombre || t.usuario) : '',
                    });
                  }}
                  className="w-full border border-indigo-200 bg-indigo-50/40 rounded-lg px-3 py-2 text-sm font-semibold focus:border-indigo-500 outline-none"
                >
                  <option value="">— Sin supervisor fijo —</option>
                  {trabajadores.map((t) => (
                    <option key={t.id} value={t.usuario}>
                      {t.nombre || t.usuario} (@{t.usuario}) — {t.rol}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setVehModalMode(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-black bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-4 h-4" /> Guardar Vehículo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
