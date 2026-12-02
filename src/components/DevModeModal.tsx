'use client';
import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Terminal,
  Lock,
  Unlock,
  FolderPlus,
  Folder,
  Trash2,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Save,
  RotateCcw,
  Settings2,
  Database,
  Loader2,
  CheckCircle2,
  BellOff,
  LogOut,
  Zap,
  Search,
  History,
  Menu,
  RefreshCw,
  Undo2,
  ArrowLeft,
  Edit3,
  Calendar,
  Plus
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

export interface MenuFolder {
  id: string;
  name: string;
  defaultOpen?: boolean;
}

export interface SidebarMenuConfig {
  folders: MenuFolder[];
  itemFolder: Record<string, string>;
  hiddenHrefs: string[];
  itemOrder: string[];
  customLabels?: Record<string, string>;
}

export const SIDEBAR_CONFIG_ID = 'sidebar_menu_config';

export const EMPTY_MENU_CONFIG: SidebarMenuConfig = {
  folders: [],
  itemFolder: {},
  hiddenHrefs: [],
  itemOrder: [],
  customLabels: {},
};

export interface MenuItemDef {
  name: string;
  href: string;
}

interface TableDef {
  id: string;
  label: string;
  pk: string;
  searchCols: string[];
  orderCol: string;
  titleCol: string;
  subCols: string[];
}

const SYSTEM_TABLES: TableDef[] = [
  {
    id: 'inmuebles',
    label: 'Contribuyentes / Inmuebles',
    pk: 'id',
    searchCols: ['contribuyente', 'identidad', 'cod_cont', 'inmueble', 'sector'],
    orderCol: 'id',
    titleCol: 'contribuyente',
    subCols: ['identidad', 'cod_cont', 'inmueble', 'estado', 'saldo_favor_bs'],
  },
  {
    id: 'facturas',
    label: 'Recibos / Facturas',
    pk: 'id',
    searchCols: ['referencia', 'identidad', 'contribuyente', 'estado'],
    orderCol: 'id',
    titleCol: 'referencia',
    subCols: ['contribuyente', 'identidad', 'emision', 'monto', 'estado'],
  },
  {
    id: 'pagos_reportados',
    label: 'Pagos Reportados / Conciliación',
    pk: 'id',
    searchCols: ['identidad', 'referencia', 'banco', 'estado', 'tipo'],
    orderCol: 'id',
    titleCol: 'referencia',
    subCols: ['identidad', 'monto', 'banco', 'tipo', 'estado'],
  },
  {
    id: 'servicios_especiales',
    label: 'Servicios Especiales / Call Center',
    pk: 'id',
    searchCols: ['referencia', 'identidad', 'contribuyente', 'tipo', 'estado'],
    orderCol: 'id',
    titleCol: 'referencia',
    subCols: ['contribuyente', 'identidad', 'tipo', 'monto', 'estado'],
  },
  {
    id: 'convenios',
    label: 'Convenios de Pago',
    pk: 'id',
    searchCols: ['identidad', 'contribuyente', 'estado'],
    orderCol: 'id',
    titleCol: 'contribuyente',
    subCols: ['identidad', 'estado'],
  },
  {
    id: 'trabajadores',
    label: 'Trabajadores / Usuarios',
    pk: 'id',
    searchCols: ['nombre', 'usuario', 'rol', 'estado'],
    orderCol: 'id',
    titleCol: 'nombre',
    subCols: ['usuario', 'rol', 'estado'],
  },
  {
    id: 'pre_registros',
    label: 'Pre-registros WEB',
    pk: 'id',
    searchCols: ['contribuyente', 'identidad', 'correo_electronico'],
    orderCol: 'id',
    titleCol: 'contribuyente',
    subCols: ['identidad', 'telefono'],
  },
  {
    id: 'reclamos',
    label: 'Buzón / Reclamos',
    pk: 'id',
    searchCols: ['identidad', 'contribuyente', 'asunto', 'estado'],
    orderCol: 'id',
    titleCol: 'asunto',
    subCols: ['identidad', 'estado'],
  },
  {
    id: 'certificados',
    label: 'Certificados / Solvencias',
    pk: 'id',
    searchCols: ['codigo', 'identidad', 'contribuyente'],
    orderCol: 'id',
    titleCol: 'codigo',
    subCols: ['contribuyente', 'identidad'],
  },
  {
    id: 'sistema_config',
    label: 'Configuración Global (sistema_config)',
    pk: 'id',
    searchCols: ['id'],
    orderCol: 'id',
    titleCol: 'id',
    subCols: [],
  },
  {
    id: 'audit',
    label: 'Auditoría',
    pk: 'id',
    searchCols: ['accion', 'modulo'],
    orderCol: 'id',
    titleCol: 'accion',
    subCols: ['modulo', 'created_at'],
  },
];

interface HistoryEntry {
  id: string;
  timestamp: string;
  table: string;
  pkCol: string;
  pkVal: any;
  action: 'update' | 'delete' | 'insert';
  before: Record<string, any>;
  after?: Record<string, any>;
  label: string;
}

const MESES_CORTO = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const HISTORY_STORAGE_KEY = 'dev_god_history_v1';

interface DevModeModalProps {
  isOpen: boolean;
  isDevMode: boolean;
  initialSearch?: string;
  menuItems: MenuItemDef[];
  menuConfig: SidebarMenuConfig;
  onClose: () => void;
  onUnlock: () => void;
  onLock: () => void;
  onStartInlineMenuEdit: () => void;
  onSaveMenuConfig: (cfg: SidebarMenuConfig) => Promise<void>;
  onResetSeenNotifs: () => void;
}

export default function DevModeModal({
  isOpen,
  isDevMode,
  initialSearch = '',
  menuItems,
  menuConfig,
  onClose,
  onUnlock,
  onLock,
  onStartInlineMenuEdit,
  onSaveMenuConfig,
  onResetSeenNotifs,
}: DevModeModalProps) {
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [checkingAuth, setCheckingAuth] = useState(false);

  const [activeTab, setActiveTab] = useState<'buscar' | 'tablas' | 'menu' | 'historial'>('buscar');
  const [statusMsg, setStatusMsg] = useState('');

  // --- TAB 1: BUSCAR Y EDITAR GLOBAL ---
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchingGlobal, setSearchingGlobal] = useState(false);
  const [globalResults, setGlobalResults] = useState<{ table: TableDef; row: Record<string, any> }[]>([]);

  // --- TAB 2: TODAS LAS TABLAS ---
  const [selectedTableId, setSelectedTableId] = useState<string>('inmuebles');
  const [tableFilter, setTableFilter] = useState('');
  const [tableRows, setTableRows] = useState<Record<string, any>[]>([]);
  const [loadingTable, setLoadingTable] = useState(false);
  const [tablePage, setTablePage] = useState(0);

  // --- EDITOR DE REGISTRO ACTIVO (compartido por Tab 1 y Tab 2) ---
  const [editingRecord, setEditingRecord] = useState<{
    table: TableDef;
    original: Record<string, any>;
    draft: Record<string, string>;
  } | null>(null);
  const [savingRecord, setSavingRecord] = useState(false);

  // --- GESTOR DE MESES / FACTURAS (cuando se edita un registro de inmuebles) ---
  const [mesesYear, setMesesYear] = useState<number>(new Date().getFullYear());
  const [inmFacturas, setInmFacturas] = useState<Record<string, any>[]>([]);
  const [loadingMeses, setLoadingMeses] = useState(false);
  const [selectedMeses, setSelectedMeses] = useState<number[]>([]);
  const [mesesEstadoNuevo, setMesesEstadoNuevo] = useState<'Pendiente' | 'Pagado'>('Pendiente');
  const [mesesMontoCustom, setMesesMontoCustom] = useState<string>('');
  const [tasaBcvLive, setTasaBcvLive] = useState<number>(0);
  const [savingMeses, setSavingMeses] = useState(false);

  // --- TAB 3: ORDEN DEL MENÚ ---
  const [draft, setDraft] = useState<SidebarMenuConfig>(EMPTY_MENU_CONFIG);
  const [newFolderName, setNewFolderName] = useState('');
  const [savingMenu, setSavingMenu] = useState(false);

  // --- TAB 4: HISTORIAL / DESHACER ---
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3500);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) setHistory(JSON.parse(raw));
    } catch {}
  }, []);

  const pushHistory = (entry: Omit<HistoryEntry, 'id' | 'timestamp'>) => {
    const full: HistoryEntry = {
      ...entry,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleString('es-VE'),
    };
    setHistory((prev) => {
      const next = [full, ...prev].slice(0, 60);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    setPassword('');
    setAuthError('');
    setStatusMsg('');
    if (initialSearch) {
      setActiveTab('buscar');
      setGlobalQuery(initialSearch);
      setEditingRecord(null);
    }
    const orderedHrefs = [
      ...(menuConfig.itemOrder || []).filter((h) => menuItems.some((m) => m.href === h)),
      ...menuItems.map((m) => m.href).filter((h) => !(menuConfig.itemOrder || []).includes(h)),
    ];
    setDraft({
      folders: Array.isArray(menuConfig.folders) ? menuConfig.folders.map((f) => ({ ...f })) : [],
      itemFolder: { ...(menuConfig.itemFolder || {}) },
      hiddenHrefs: Array.isArray(menuConfig.hiddenHrefs) ? [...menuConfig.hiddenHrefs] : [],
      itemOrder: orderedHrefs,
      customLabels: { ...(menuConfig.customLabels || {}) },
    });
  }, [isOpen, initialSearch, menuConfig, menuItems]);

  // Búsqueda global multi-tabla en tiempo real
  useEffect(() => {
    if (!isOpen || !isDevMode || activeTab !== 'buscar') return;
    const q = globalQuery.trim();
    if (q.length < 2) {
      setGlobalResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingGlobal(true);
      try {
        const quickTables = SYSTEM_TABLES.filter((t) =>
          ['inmuebles', 'facturas', 'pagos_reportados', 'servicios_especiales', 'convenios', 'trabajadores', 'certificados'].includes(t.id)
        );
        const promises = quickTables.map(async (t) => {
          const orFilter = t.searchCols.map((c) => `${c}.ilike.%${q}%`).join(',');
          const { data } = await supabase.from(t.id).select('*').or(orFilter).limit(10);
          return ((data as Record<string, any>[]) || []).map((row) => ({ table: t, row }));
        });
        const settled = await Promise.allSettled(promises);
        const merged: { table: TableDef; row: Record<string, any> }[] = [];
        settled.forEach((s) => {
          if (s.status === 'fulfilled') merged.push(...s.value);
        });
        setGlobalResults(merged);
      } catch {
        setGlobalResults([]);
      } finally {
        setSearchingGlobal(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [globalQuery, isOpen, isDevMode, activeTab]);

  // Cargar filas de tabla seleccionada en Tab 2
  const loadSelectedTable = useCallback(async () => {
    if (!isOpen || !isDevMode || activeTab !== 'tablas') return;
    const tDef = SYSTEM_TABLES.find((t) => t.id === selectedTableId);
    if (!tDef) return;
    setLoadingTable(true);
    try {
      const pageSize = 25;
      const from = tablePage * pageSize;
      const to = from + pageSize - 1;
      let query = supabase.from(tDef.id).select('*').order(tDef.orderCol, { ascending: false }).range(from, to);
      const q = tableFilter.trim();
      if (q && tDef.searchCols.length > 0) {
        const orFilter = tDef.searchCols.map((c) => `${c}.ilike.%${q}%`).join(',');
        query = query.or(orFilter);
      }
      const { data, error } = await query;
      if (error) throw error;
      setTableRows((data as Record<string, any>[]) || []);
    } catch {
      setTableRows([]);
    } finally {
      setLoadingTable(false);
    }
  }, [isOpen, isDevMode, activeTab, selectedTableId, tableFilter, tablePage]);

  useEffect(() => {
    const timer = setTimeout(loadSelectedTable, 220);
    return () => clearTimeout(timer);
  }, [loadSelectedTable]);

  // Cargar facturas del contribuyente y tasa BCV cuando se edita un inmueble
  const loadInmuebleFacturas = useCallback(async (identidad: string) => {
    if (!identidad) {
      setInmFacturas([]);
      return;
    }
    setLoadingMeses(true);
    try {
      const [facRes, bcvRes] = await Promise.all([
        supabase.from('facturas').select('*').eq('identidad', identidad).order('emision', { ascending: true }),
        supabase.from('sistema_config').select('valor').eq('id', 'tasa_bcv_semanal').maybeSingle(),
      ]);
      setInmFacturas((facRes.data as Record<string, any>[]) || []);
      let tc = 0;
      if (bcvRes.data?.valor) {
        try {
          const parsed = typeof bcvRes.data.valor === 'string' ? JSON.parse(bcvRes.data.valor) : bcvRes.data.valor;
          tc = Number(parsed?.tasa || parsed?.tcmmv || parsed || 0);
        } catch {
          tc = Number(bcvRes.data.valor || 0);
        }
      }
      if (!tc) {
        try {
          const r = await fetch('/api/bcv');
          const d = await r.json();
          tc = Number(d?.tcmmv || d?.eur || d?.usd || 0);
        } catch {}
      }
      if (tc > 0) setTasaBcvLive(tc);
    } catch {
      setInmFacturas([]);
    } finally {
      setLoadingMeses(false);
    }
  }, []);

  useEffect(() => {
    if (editingRecord && editingRecord.table.id === 'inmuebles') {
      const ident = String(editingRecord.original.identidad || '');
      setSelectedMeses([]);
      setMesesMontoCustom('');
      loadInmuebleFacturas(ident);
    } else {
      setInmFacturas([]);
      setSelectedMeses([]);
    }
  }, [editingRecord?.table.id, editingRecord?.original?.id, editingRecord?.original?.identidad, loadInmuebleFacturas]);

  if (!isOpen) return null;

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwd = password.trim();
    if (!pwd) return;
    setCheckingAuth(true);
    setAuthError('');
    try {
      let valid = pwd === 'dzara' || pwd === 'andministrador';
      if (!valid) {
        const { data } = await supabase
          .from('trabajadores')
          .select('clave')
          .ilike('usuario', 'dzara')
          .maybeSingle();
        if (data?.clave && String(data.clave) === pwd) valid = true;
      }
      if (valid) {
        onUnlock();
        setPassword('');
      } else {
        setAuthError('Clave incorrecta. Acceso denegado.');
      }
    } catch {
      if (pwd === 'dzara') onUnlock();
      else setAuthError('Clave incorrecta.');
    } finally {
      setCheckingAuth(false);
    }
  };

  // --- Abrir editor de cualquier registro ---
  const openRecordEditor = (table: TableDef, row: Record<string, any>) => {
    const draftObj: Record<string, string> = {};
    Object.entries(row).forEach(([k, v]) => {
      if (v === null || v === undefined) draftObj[k] = '';
      else if (typeof v === 'object') draftObj[k] = JSON.stringify(v, null, 2);
      else draftObj[k] = String(v);
    });
    setEditingRecord({ table, original: row, draft: draftObj });
  };

  const handleSaveRecord = async () => {
    if (!editingRecord) return;
    const { table, original, draft: draftFields } = editingRecord;
    const pkCol = original[table.pk] !== undefined ? table.pk : 'id';
    const pkVal = original[pkCol];
    if (pkVal === undefined || pkVal === null) {
      alert('No se encontró clave primaria (id) para actualizar este registro.');
      return;
    }

    const payload: Record<string, any> = {};
    Object.entries(draftFields).forEach(([k, strVal]) => {
      if (k === pkCol) return;
      const origVal = original[k];
      if (strVal === '' && (origVal === null || origVal === undefined)) return;

      let parsed: any = strVal;
      if (strVal === '') {
        parsed = typeof origVal === 'number' ? null : '';
      } else if (typeof origVal === 'number') {
        const num = Number(strVal);
        parsed = Number.isNaN(num) ? strVal : num;
      } else if (typeof origVal === 'boolean') {
        parsed = strVal.toLowerCase() === 'true';
      } else if (origVal !== null && typeof origVal === 'object') {
        try {
          parsed = JSON.parse(strVal);
        } catch {
          parsed = strVal;
        }
      }
      if (JSON.stringify(parsed) !== JSON.stringify(origVal)) {
        payload[k] = parsed;
      }
    });

    if (Object.keys(payload).length === 0) {
      flashStatus('No hay cambios pendientes.');
      return;
    }

    setSavingRecord(true);
    try {
      const { error } = await supabase.from(table.id).update(payload).eq(pkCol, pkVal);
      if (error) throw error;

      const updatedRow = { ...original, ...payload };
      pushHistory({
        table: table.id,
        pkCol,
        pkVal,
        action: 'update',
        before: original,
        after: updatedRow,
        label: String(original[table.titleCol] || pkVal),
      });

      setEditingRecord({ ...editingRecord, original: updatedRow });
      setGlobalResults((prev) =>
        prev.map((item) =>
          item.table.id === table.id && item.row[pkCol] === pkVal ? { ...item, row: updatedRow } : item
        )
      );
      setTableRows((prev) => prev.map((r) => (r[pkCol] === pkVal ? updatedRow : r)));
      flashStatus(`Registro actualizado en ${table.id}.`);
    } catch (err: any) {
      alert('Error actualizando registro: ' + (err?.message || 'Error'));
    } finally {
      setSavingRecord(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!editingRecord) return;
    const { table, original } = editingRecord;
    const pkCol = original[table.pk] !== undefined ? table.pk : 'id';
    const pkVal = original[pkCol];
    if (!confirm(`⚠️ ¿Eliminar permanentemente el registro #${pkVal} de "${table.id}"? (Podrás deshacerlo desde Historial)`)) {
      return;
    }
    setSavingRecord(true);
    try {
      const { error } = await supabase.from(table.id).delete().eq(pkCol, pkVal);
      if (error) throw error;

      pushHistory({
        table: table.id,
        pkCol,
        pkVal,
        action: 'delete',
        before: original,
        label: String(original[table.titleCol] || pkVal),
      });

      setGlobalResults((prev) => prev.filter((item) => !(item.table.id === table.id && item.row[pkCol] === pkVal)));
      setTableRows((prev) => prev.filter((r) => r[pkCol] !== pkVal));
      setEditingRecord(null);
      flashStatus(`Registro eliminado de ${table.id}.`);
    } catch (err: any) {
      alert('Error eliminando registro: ' + (err?.message || 'Error'));
    } finally {
      setSavingRecord(false);
    }
  };

  const handleUndoHistory = async (entry: HistoryEntry) => {
    setUndoingId(entry.id);
    try {
      if (entry.action === 'update') {
        const restorePayload = { ...entry.before };
        delete restorePayload[entry.pkCol];
        const { error } = await supabase
          .from(entry.table)
          .update(restorePayload)
          .eq(entry.pkCol, entry.pkVal);
        if (error) throw error;
      } else if (entry.action === 'insert') {
        const { error } = await supabase
          .from(entry.table)
          .delete()
          .eq(entry.pkCol, entry.pkVal);
        if (error) throw error;
      } else {
        const { error } = await supabase.from(entry.table).insert([entry.before]);
        if (error) throw error;
      }
      setHistory((prev) => {
        const next = prev.filter((h) => h.id !== entry.id);
        try {
          localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      flashStatus(`Cambio revertido en ${entry.table} (#${entry.pkVal}).`);
    } catch (err: any) {
      alert('Error al deshacer cambio: ' + (err?.message || 'Error'));
    } finally {
      setUndoingId(null);
    }
  };

  // --- Asignar / cambiar / eliminar meses (facturas) directamente en Supabase ---
  const getFacturaForMonth = (year: number, monthIdx: number) => {
    const prefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    return inmFacturas.find((f) => String(f.emision || '').startsWith(prefix));
  };

  const handleAsignarMeses = async () => {
    if (!editingRecord || editingRecord.table.id !== 'inmuebles' || selectedMeses.length === 0) return;
    const inm = editingRecord.original;
    const identidad = String(editingRecord.draft.identidad || inm.identidad || '').trim();
    const contribuyente = String(editingRecord.draft.contribuyente || inm.contribuyente || '').trim();
    const mmv = Number(editingRecord.draft.mmv_mes || inm.mmv_mes || 0);
    const montoCalculado =
      mesesMontoCustom.trim() !== ''
        ? Number(mesesMontoCustom.replace(',', '.'))
        : mmv > 0 && tasaBcvLive > 0
          ? Number((mmv * tasaBcvLive).toFixed(2))
          : 0;

    if (!identidad) {
      alert('Este registro no tiene identidad (RIF/C.I.).');
      return;
    }

    const inmRaw = String(inm.inmueble || '').trim();
    const codBase = /^I-\d+/i.test(inmRaw)
      ? inmRaw.toUpperCase()
      : String(inm.cod_cont || identidad || inm.id || 'GEN')
          .trim()
          .replace(/[^A-Z0-9-]/gi, '')
          .toUpperCase();

    const targetMonths = selectedMeses.filter((mIdx) => !getFacturaForMonth(mesesYear, mIdx));
    if (targetMonths.length === 0) {
      flashStatus('Los meses seleccionados ya tienen recibo asignado.');
      return;
    }

    setSavingMeses(true);
    try {
      const candidateRefs = targetMonths.map((mIdx) => {
        const mm = String(mIdx + 1).padStart(2, '0');
        return `CM-${codBase}-${mm}-${mesesYear}`;
      });
      const { data: existingRefsData } = await supabase
        .from('facturas')
        .select('referencia')
        .in('referencia', candidateRefs);
      const takenRefs = new Set(((existingRefsData as any[]) || []).map((r) => String(r.referencia)));

      const rowsToInsert = targetMonths.map((mIdx) => {
        const mm = String(mIdx + 1).padStart(2, '0');
        const lastDay = new Date(mesesYear, mIdx + 1, 0).getDate();
        const baseRef = `CM-${codBase}-${mm}-${mesesYear}`;
        const finalRef = takenRefs.has(baseRef)
          ? `${baseRef}-${Date.now().toString().slice(-4)}`
          : baseRef;
        return {
          referencia: finalRef,
          identidad,
          contribuyente,
          monto: montoCalculado.toFixed(2),
          emision: `${mesesYear}-${mm}-01`,
          vencimiento: `${mesesYear}-${mm}-${String(lastDay).padStart(2, '0')}`,
          estado: mesesEstadoNuevo,
        };
      });

      const { data, error } = await supabase.from('facturas').insert(rowsToInsert).select();
      if (error) throw error;
      const inserted = (data as Record<string, any>[]) || [];
      inserted.forEach((row) => {
        pushHistory({
          table: 'facturas',
          pkCol: 'id',
          pkVal: row.id,
          action: 'insert',
          before: {},
          after: row,
          label: `${row.referencia} (${row.emision})`,
        });
      });
      setSelectedMeses([]);
      await loadInmuebleFacturas(identidad);
      flashStatus(`${inserted.length} mes(es) asignado(s) y guardado(s) en el sistema.`);
    } catch (err: any) {
      alert('Error asignando meses: ' + (err?.message || 'Error'));
    } finally {
      setSavingMeses(false);
    }
  };

  const handleToggleEstadoMes = async (fac: Record<string, any>) => {
    const nextEstado = fac.estado === 'Pagado' ? 'Pendiente' : 'Pagado';
    setSavingMeses(true);
    try {
      const { error } = await supabase.from('facturas').update({ estado: nextEstado }).eq('id', fac.id);
      if (error) throw error;
      pushHistory({
        table: 'facturas',
        pkCol: 'id',
        pkVal: fac.id,
        action: 'update',
        before: fac,
        after: { ...fac, estado: nextEstado },
        label: `${fac.referencia} → ${nextEstado}`,
      });
      setInmFacturas((prev) => prev.map((f) => (f.id === fac.id ? { ...f, estado: nextEstado } : f)));
      flashStatus(`Recibo ${fac.referencia} marcado como ${nextEstado}.`);
    } catch (err: any) {
      alert('Error cambiando estado del mes: ' + (err?.message || 'Error'));
    } finally {
      setSavingMeses(false);
    }
  };

  const handleEliminarMes = async (fac: Record<string, any>) => {
    if (!confirm(`¿Eliminar el recibo ${fac.referencia} (${fac.emision}) del sistema?`)) return;
    setSavingMeses(true);
    try {
      const { error } = await supabase.from('facturas').delete().eq('id', fac.id);
      if (error) throw error;
      pushHistory({
        table: 'facturas',
        pkCol: 'id',
        pkVal: fac.id,
        action: 'delete',
        before: fac,
        label: `${fac.referencia} (${fac.emision})`,
      });
      setInmFacturas((prev) => prev.filter((f) => f.id !== fac.id));
      flashStatus(`Recibo ${fac.referencia} eliminado.`);
    } catch (err: any) {
      alert('Error eliminando recibo: ' + (err?.message || 'Error'));
    } finally {
      setSavingMeses(false);
    }
  };

  // --- Helpers de carpetas y menú ---
  const addFolder = () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      folders: [...prev.folders, { id: `carp_${Date.now()}`, name: clean, defaultOpen: false }],
    }));
    setNewFolderName('');
  };

  const deleteFolder = (id: string) => {
    setDraft((prev) => {
      const nextMap = { ...prev.itemFolder };
      Object.keys(nextMap).forEach((href) => {
        if (nextMap[href] === id) delete nextMap[href];
      });
      return { ...prev, folders: prev.folders.filter((f) => f.id !== id), itemFolder: nextMap };
    });
  };

  const toggleHidden = (href: string) => {
    setDraft((prev) => ({
      ...prev,
      hiddenHrefs: prev.hiddenHrefs.includes(href)
        ? prev.hiddenHrefs.filter((h) => h !== href)
        : [...prev.hiddenHrefs, href],
    }));
  };

  const assignItemFolder = (href: string, folderId: string) => {
    setDraft((prev) => {
      const next = { ...prev.itemFolder };
      if (!folderId) delete next[href];
      else next[href] = folderId;
      return { ...prev, itemFolder: next };
    });
  };

  const moveItemOrder = (href: string, dir: -1 | 1) => {
    setDraft((prev) => {
      const idx = prev.itemOrder.indexOf(href);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.itemOrder.length) return prev;
      const next = [...prev.itemOrder];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, itemOrder: next };
    });
  };

  const handleSaveMenu = async () => {
    setSavingMenu(true);
    try {
      await onSaveMenuConfig(draft);
      flashStatus('Menú y carpetas guardados globalmente.');
    } catch (err: any) {
      alert('Error guardando menú: ' + (err?.message || 'Error'));
    } finally {
      setSavingMenu(false);
    }
  };

  const handleResetMenu = async () => {
    if (!confirm('¿Restaurar el menú original?')) return;
    setSavingMenu(true);
    try {
      await onSaveMenuConfig(EMPTY_MENU_CONFIG);
      setDraft({ ...EMPTY_MENU_CONFIG, itemOrder: menuItems.map((m) => m.href) });
      flashStatus('Menú restaurado al estado original.');
    } finally {
      setSavingMenu(false);
    }
  };

  // --- PANTALLA 1: DESBLOQUEO OCULTO ---
  if (!isDevMode) {
    return (
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-[9999]">
        <div className="bg-[#0b1120] border border-emerald-500/40 rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden text-slate-200">
          <div className="px-5 py-4 bg-gradient-to-r from-emerald-950 to-slate-900 border-b border-emerald-500/30 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400">
                <Terminal className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black tracking-wider uppercase text-emerald-400">
                  Modo Desarrollador
                </h3>
                <p className="text-[10px] text-slate-400">Acceso Maestro (dzara)</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-white/10 text-slate-400">
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleUnlockSubmit} className="p-5 space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Clave de Desarrollador
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingrese clave..."
                  autoFocus
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              {authError && <p className="mt-1.5 text-xs font-bold text-rose-400">{authError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={checkingAuth}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5"
              >
                <Unlock className="w-3.5 h-3.5" />
                {checkingAuth ? 'Verificando...' : 'Activar Modo Dios'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const itemByHref = new globalThis.Map(menuItems.map((m) => [m.href, m]));

  // --- PANTALLA 2: ⚡ MODO DIOS (estilo limpio igual al screenshot) ---
  return (
    <div data-dev-modal="1" className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 z-[9999]">
      <div className="bg-white border border-slate-300 rounded-2xl w-full max-w-5xl h-[88vh] shadow-2xl overflow-hidden flex flex-col text-slate-800">
        {/* Top Dark Bar (igual a la captura) */}
        <div className="px-5 py-3 bg-[#151e2e] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-black text-base tracking-tight">
              <Zap className="w-4 h-4 text-orange-400 fill-orange-400" /> Modo Dios
            </span>
            <span className="text-xs font-semibold text-amber-300">
              Alt + clic en cualquier código/cédula de la pantalla para editarlo
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 rounded-lg bg-slate-700/80 hover:bg-slate-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Recargar página
            </button>
            <button
              type="button"
              onClick={() => { onLock(); onClose(); }}
              className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 border border-rose-500/40 text-rose-300 text-xs font-bold inline-flex items-center gap-1"
              title="Salir del Modo Desarrollador"
            >
              <LogOut className="w-3.5 h-3.5" /> Salir DEV
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-700/70 hover:bg-slate-600 text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4 Tabs */}
        <div className="px-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto">
            {[
              { id: 'buscar', label: 'Buscar y editar', icon: Search },
              { id: 'tablas', label: 'Todas las tablas', icon: Database },
              { id: 'menu', label: 'Orden del menú', icon: Menu },
              { id: 'historial', label: `Historial / deshacer (${history.length})`, icon: History },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id as any);
                    setEditingRecord(null);
                  }}
                  className={`px-3.5 py-3 text-xs font-bold inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {statusMsg && (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> {statusMsg}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 bg-slate-50/40">
          {/* EDITOR DE REGISTRO FULL (si seleccionaste una fila en Buscar o Todas las tablas) */}
          {editingRecord ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRecord(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Volver
                  </button>
                  <div>
                    <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-black uppercase mr-2">
                      {editingRecord.table.id}
                    </span>
                    <span className="text-sm font-black text-slate-800">
                      Editando registro #{String(editingRecord.original[editingRecord.table.pk] ?? '')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingRecord}
                    onClick={handleDeleteRecord}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Eliminar registro
                  </button>
                  <button
                    type="button"
                    disabled={savingRecord}
                    onClick={handleSaveRecord}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingRecord ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>
              </div>

              {/* PANEL ASIGNAR / GESTIONAR MESES (solo cuando se edita un inmueble/contribuyente) */}
              {editingRecord.table.id === 'inmuebles' && (
                <div className="p-4 rounded-xl bg-white border border-emerald-200 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-emerald-600" />
                      <h4 className="text-xs font-black uppercase text-slate-800">
                        Asignar / Gestionar Meses (Recibos)
                      </h4>
                      {loadingMeses && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[2024, 2025, 2026, 2027].map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => { setMesesYear(yr); setSelectedMeses([]); }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                            mesesYear === yr
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {yr}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Grilla de los 12 meses */}
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {MESES_CORTO.map((mesLabel, mIdx) => {
                      const fac = getFacturaForMonth(mesesYear, mIdx);
                      const isSelected = selectedMeses.includes(mIdx);

                      if (fac) {
                        const isPagado = fac.estado === 'Pagado';
                        return (
                          <div
                            key={mIdx}
                            className={`p-2 rounded-xl border text-center space-y-1 ${
                              isPagado
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                : 'bg-amber-50 border-amber-300 text-amber-900'
                            }`}
                          >
                            <div className="text-[11px] font-black">{mesLabel} {mesesYear}</div>
                            <div className="text-[10px] font-bold truncate">{fac.estado}</div>
                            <div className="text-[10px] font-mono opacity-80 truncate">
                              Bs. {String(fac.monto || '0').replace(/\s*Bs$/i, '')}
                            </div>
                            <div className="flex items-center justify-center gap-1 pt-0.5">
                              <button
                                type="button"
                                disabled={savingMeses}
                                onClick={() => handleToggleEstadoMes(fac)}
                                className="px-1.5 py-0.5 rounded bg-white/90 hover:bg-white border border-slate-300 text-[9px] font-black text-slate-700"
                                title={isPagado ? 'Cambiar a Pendiente' : 'Cambiar a Pagado'}
                              >
                                {isPagado ? '→ Pend.' : '→ Pagado'}
                              </button>
                              <button
                                type="button"
                                disabled={savingMeses}
                                onClick={() => handleEliminarMes(fac)}
                                className="p-0.5 rounded bg-white/90 hover:bg-rose-100 border border-rose-200 text-rose-600"
                                title="Eliminar recibo de este mes"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={mIdx}
                          type="button"
                          onClick={() =>
                            setSelectedMeses((prev) =>
                              prev.includes(mIdx) ? prev.filter((x) => x !== mIdx) : [...prev, mIdx]
                            )
                          }
                          className={`p-2 rounded-xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1 min-h-[76px] ${
                            isSelected
                              ? 'bg-orange-50 border-orange-500 text-orange-800 shadow-xs'
                              : 'bg-slate-50 border-dashed border-slate-300 text-slate-400 hover:border-emerald-400 hover:text-emerald-700'
                          }`}
                        >
                          <span className="text-[11px] font-black">{mesLabel} {mesesYear}</span>
                          <span className="text-[10px] font-bold">
                            {isSelected ? '✓ Seleccionado' : '+ Asignar'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Barra de asignación masiva */}
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          const faltantes = MESES_CORTO.map((_, i) => i).filter((i) => !getFacturaForMonth(mesesYear, i));
                          setSelectedMeses(faltantes);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                      >
                        Seleccionar faltantes ({mesesYear})
                      </button>
                      <select
                        value={mesesEstadoNuevo}
                        onChange={(e) => setMesesEstadoNuevo(e.target.value as 'Pendiente' | 'Pagado')}
                        className="border border-slate-300 rounded-lg px-2 py-1.5 text-[11px] font-bold bg-white"
                      >
                        <option value="Pendiente">Estado: Pendiente</option>
                        <option value="Pagado">Estado: Pagado</option>
                      </select>
                      <input
                        type="text"
                        value={mesesMontoCustom}
                        onChange={(e) => setMesesMontoCustom(e.target.value)}
                        placeholder={
                          Number(editingRecord.draft.mmv_mes || 0) > 0 && tasaBcvLive > 0
                            ? `Auto: Bs. ${(Number(editingRecord.draft.mmv_mes) * tasaBcvLive).toFixed(2)}`
                            : 'Monto Bs. (opcional)'
                        }
                        className="w-40 border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] bg-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingMeses || selectedMeses.length === 0}
                      onClick={handleAsignarMeses}
                      className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {savingMeses ? 'Guardando...' : `Asignar ${selectedMeses.length} mes(es)`}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {Object.entries(editingRecord.draft).map(([col, val]) => {
                  const isPk = col === editingRecord.table.pk;
                  const isLong = val.length > 70 || val.includes('\n') || col === 'valor' || col === 'detalles' || col === 'detalle_cuotas';
                  return (
                    <div key={col} className={isLong ? 'md:col-span-2' : ''}>
                      <label className="block text-[11px] font-mono font-bold text-slate-600 mb-1">
                        {col} {isPk && <span className="text-[10px] text-orange-600">(PK)</span>}
                      </label>
                      {isLong ? (
                        <textarea
                          rows={col === 'valor' ? 10 : 3}
                          disabled={isPk}
                          value={val}
                          onChange={(e) =>
                            setEditingRecord((prev) =>
                              prev ? { ...prev, draft: { ...prev.draft, [col]: e.target.value } } : prev
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-800 focus:outline-none focus:border-orange-500 disabled:bg-slate-100"
                        />
                      ) : (
                        <input
                          type="text"
                          disabled={isPk}
                          value={val}
                          onChange={(e) =>
                            setEditingRecord((prev) =>
                              prev ? { ...prev, draft: { ...prev.draft, [col]: e.target.value } } : prev
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-orange-500 disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeTab === 'buscar' ? (
            /* TAB 1: BUSCAR Y EDITAR */
            <div className="space-y-4">
              <div>
                <div className="relative">
                  <input
                    type="text"
                    value={globalQuery}
                    onChange={(e) => setGlobalQuery(e.target.value)}
                    placeholder="Código, cédula/RIF, referencia o nombre (contribuyentes, condominios, recibos, pagos, usuarios)..."
                    autoFocus
                    className="w-full px-4 py-3 bg-white border-2 border-slate-800 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
                  />
                  {searchingGlobal && (
                    <Loader2 className="w-4 h-4 animate-spin text-orange-500 absolute right-4 top-1/2 -translate-y-1/2" />
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  💡 Ayuda: también puede mantener <strong>Alt</strong> y hacer clic sobre cualquier dato en la pantalla. Para otras tablas (configuraciones, auditoría, pre-registros...) use <strong>&ldquo;Todas las tablas&rdquo;</strong>.
                </p>
              </div>

              <div className="border-t border-slate-300 pt-3">
                {globalQuery.trim().length < 2 ? (
                  <p className="text-xs text-slate-400 text-center py-10">
                    Escribe al menos 2 caracteres para buscar en todo el sistema...
                  </p>
                ) : globalResults.length === 0 && !searchingGlobal ? (
                  <p className="text-xs text-slate-500 text-center py-10">
                    No se encontraron registros para &ldquo;{globalQuery}&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-500">
                      {globalResults.length} resultado(s) encontrados — haz clic en cualquiera para editarlo
                    </div>
                    {globalResults.map((res, idx) => (
                      <button
                        key={`${res.table.id}_${res.row[res.table.pk]}_${idx}`}
                        type="button"
                        onClick={() => openRecordEditor(res.table, res.row)}
                        className="w-full text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-orange-400 hover:bg-orange-50/30 transition-all flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-black uppercase">
                              {res.table.id}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900 truncate">
                              {String(res.row[res.table.titleCol] || `#${res.row[res.table.pk]}`)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                            {res.table.subCols.map((sc) =>
                              res.row[sc] !== undefined && res.row[sc] !== null && res.row[sc] !== '' ? (
                                <span key={sc}>
                                  <strong className="text-slate-600">{sc}:</strong> {String(res.row[sc])}
                                </span>
                              ) : null
                            )}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-orange-100 text-orange-700 text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
                          <Edit3 className="w-3 h-3" /> Editar
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === 'tablas' ? (
            /* TAB 2: TODAS LAS TABLAS */
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 h-full">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 text-[11px] font-black uppercase text-slate-600">
                  Tablas del Sistema ({SYSTEM_TABLES.length})
                </div>
                <div className="divide-y divide-slate-100 overflow-y-auto">
                  {SYSTEM_TABLES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTableId(t.id);
                        setTablePage(0);
                        setTableFilter('');
                      }}
                      className={`w-full text-left px-3 py-2.5 text-xs transition-colors ${
                        selectedTableId === t.id
                          ? 'bg-orange-50 text-orange-700 font-black border-l-4 border-orange-500'
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <div>{t.label}</div>
                      <div className="text-[10px] font-mono text-slate-400">{t.id}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-3 flex flex-col gap-3 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tableFilter}
                      onChange={(e) => { setTableFilter(e.target.value); setTablePage(0); }}
                      placeholder={`Buscar en ${selectedTableId}...`}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={loadSelectedTable}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingTable ? 'animate-spin' : ''}`} /> Refrescar
                  </button>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex-1 flex flex-col">
                  {loadingTable ? (
                    <div className="py-12 flex items-center justify-center text-slate-400 gap-2 text-xs">
                      <Loader2 className="w-5 h-5 animate-spin text-orange-500" /> Cargando {selectedTableId}...
                    </div>
                  ) : tableRows.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Sin registros para mostrar en {selectedTableId}.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 overflow-y-auto">
                      {tableRows.map((row, idx) => {
                        const tDef = SYSTEM_TABLES.find((t) => t.id === selectedTableId)!;
                        return (
                          <button
                            key={String(row[tDef.pk] ?? idx)}
                            type="button"
                            onClick={() => openRecordEditor(tDef, row)}
                            className="w-full text-left px-4 py-2.5 hover:bg-orange-50/40 flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                <span className="font-mono text-slate-400 mr-1.5">#{String(row[tDef.pk] ?? '')}</span>
                                {String(row[tDef.titleCol] || '—')}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {tDef.subCols
                                  .map((sc) => (row[sc] !== undefined && row[sc] !== null ? `${sc}: ${row[sc]}` : null))
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            </div>
                            <span className="text-[11px] font-bold text-orange-600 shrink-0">Editar →</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Página {tablePage + 1} ({tableRows.length} filas)</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={tablePage === 0}
                        onClick={() => setTablePage((p) => Math.max(0, p - 1))}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 font-bold"
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        disabled={tableRows.length < 25}
                        onClick={() => setTablePage((p) => p + 1)}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 font-bold"
                      >
                        Siguiente
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : activeTab === 'menu' ? (
            /* TAB 3: ORDEN DEL MENÚ */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-black text-emerald-900">
                    Editor visual con Arrastrar y Soltar en el menú lateral
                  </div>
                  <p className="text-[11px] text-emerald-700">
                    Arrastra opciones sobre otras para crear carpetas desplegables directamente en la barra izquierda.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetSeenNotifs();
                      flashStatus('Burbujas de notificación reiniciadas.');
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <BellOff className="w-3.5 h-3.5" /> Reiniciar burbujas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartInlineMenuEdit();
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <Settings2 className="w-3.5 h-3.5" /> Abrir Editor en Menú Lateral
                  </button>
                </div>
              </div>

              {/* Carpetas rápidas */}
              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addFolder(); } }}
                    placeholder="Crear nueva carpeta (ej: Administrativo, Contribuyentes...)"
                    className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={addFolder}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <FolderPlus className="w-4 h-4" /> Crear
                  </button>
                </div>

                {draft.folders.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {draft.folders.map((f) => (
                      <span
                        key={f.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700"
                      >
                        <Folder className="w-3.5 h-3.5 text-emerald-600" /> {f.name}
                        <button type="button" onClick={() => deleteFolder(f.id)} className="text-rose-500 hover:text-rose-700">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {draft.itemOrder.map((href, idx) => {
                    const item = itemByHref.get(href);
                    if (!item) return null;
                    const isHidden = draft.hiddenHrefs.includes(href);
                    return (
                      <div key={href} className={`px-3 py-2 flex items-center gap-2 text-xs ${isHidden ? 'opacity-50 bg-rose-50/40' : ''}`}>
                        <button type="button" onClick={() => moveItemOrder(href, -1)} disabled={idx === 0} className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25">
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => moveItemOrder(href, 1)} disabled={idx === draft.itemOrder.length - 1} className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25">
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <span className={`flex-1 font-bold truncate ${isHidden ? 'line-through' : ''}`}>
                          {draft.customLabels?.[href] || item.name}
                        </span>
                        <select
                          value={draft.itemFolder[href] || ''}
                          onChange={(e) => assignItemFolder(href, e.target.value)}
                          className="border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-semibold"
                        >
                          <option value="">Sin carpeta</option>
                          {draft.folders.map((f) => (
                            <option key={f.id} value={f.id}>📁 {f.name}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => toggleHidden(href)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                            isHidden ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {isHidden ? 'Oculto' : 'Visible'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={handleResetMenu}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restaurar original
                  </button>
                  <button
                    type="button"
                    disabled={savingMenu}
                    onClick={handleSaveMenu}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> {savingMenu ? 'Guardando...' : 'Guardar menú'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* TAB 4: HISTORIAL / DESHACER */
            <div className="space-y-3">
              {history.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Aún no has realizado cambios en Modo Dios. Cada edición o eliminación quedará registrada aquí con opción de deshacer.
                </div>
              ) : (
                history.map((h) => (
                  <div
                    key={h.id}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          h.action === 'delete'
                            ? 'bg-rose-100 text-rose-700'
                            : h.action === 'insert'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-blue-100 text-blue-700'
                        }`}>
                          {h.action === 'delete' ? 'Eliminado' : h.action === 'insert' ? 'Creado' : 'Editado'}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800">{h.table}</span>
                        <span className="text-xs text-slate-600">#{String(h.pkVal)} — {h.label}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{h.timestamp}</div>
                    </div>
                    <button
                      type="button"
                      disabled={undoingId === h.id}
                      onClick={() => handleUndoHistory(h)}
                      className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      {undoingId === h.id ? 'Revirtiendo...' : 'Deshacer'}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
