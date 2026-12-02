'use client';
import React, { useState, useEffect } from 'react';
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
  ShieldCheck,
  Loader2,
  CheckCircle2,
  BellOff,
  LogOut
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

export interface MenuFolder {
  id: string;
  name: string;
  defaultOpen?: boolean;
}

export interface SidebarMenuConfig {
  folders: MenuFolder[];
  /** href -> folderId (o '' para raíz sin carpeta) */
  itemFolder: Record<string, string>;
  /** hrefs ocultos para usuarios normales */
  hiddenHrefs: string[];
  /** orden personalizado de hrefs */
  itemOrder: string[];
  /** nombres personalizados opcionales href -> label */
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

interface DevModeModalProps {
  isOpen: boolean;
  isDevMode: boolean;
  menuItems: MenuItemDef[];
  menuConfig: SidebarMenuConfig;
  onClose: () => void;
  onUnlock: () => void;
  onLock: () => void;
  onSaveMenuConfig: (cfg: SidebarMenuConfig) => Promise<void>;
  onResetSeenNotifs: () => void;
}

export default function DevModeModal({
  isOpen,
  isDevMode,
  menuItems,
  menuConfig,
  onClose,
  onUnlock,
  onLock,
  onSaveMenuConfig,
  onResetSeenNotifs,
}: DevModeModalProps) {
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [checkingAuth, setCheckingAuth] = useState(false);

  const [activeTab, setActiveTab] = useState<'menu' | 'sistema'>('menu');

  // Estado local editable del menú
  const [draft, setDraft] = useState<SidebarMenuConfig>(EMPTY_MENU_CONFIG);
  const [newFolderName, setNewFolderName] = useState('');
  const [savingMenu, setSavingMenu] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Estado Modo Dios: editor directo de sistema_config
  const [sysConfigs, setSysConfigs] = useState<{ id: string; valor: any }[]>([]);
  const [loadingSys, setLoadingSys] = useState(false);
  const [selectedConfigId, setSelectedConfigId] = useState('');
  const [selectedConfigVal, setSelectedConfigVal] = useState('');
  const [savingSys, setSavingSys] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPassword('');
    setAuthError('');
    setStatusMsg('');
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
  }, [isOpen, menuConfig, menuItems]);

  useEffect(() => {
    if (!isOpen || !isDevMode || activeTab !== 'sistema') return;
    const loadConfigs = async () => {
      setLoadingSys(true);
      try {
        const { data } = await supabase.from('sistema_config').select('id, valor').order('id', { ascending: true });
        const list = (data as { id: string; valor: any }[]) || [];
        setSysConfigs(list);
        if (list.length > 0 && !selectedConfigId) {
          setSelectedConfigId(list[0].id);
          setSelectedConfigVal(
            typeof list[0].valor === 'string' ? list[0].valor : JSON.stringify(list[0].valor, null, 2)
          );
        }
      } catch {}
      setLoadingSys(false);
    };
    loadConfigs();
  }, [isOpen, isDevMode, activeTab, selectedConfigId]);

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
        if (data?.clave && String(data.clave) === pwd) {
          valid = true;
        }
      }
      if (valid) {
        onUnlock();
        setPassword('');
      } else {
        setAuthError('Clave incorrecta. Acceso denegado.');
      }
    } catch {
      if (pwd === 'dzara') {
        onUnlock();
      } else {
        setAuthError('Clave incorrecta.');
      }
    } finally {
      setCheckingAuth(false);
    }
  };

  // --- Helpers de carpetas y menú ---
  const addFolder = () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    const id = `carp_${Date.now()}`;
    setDraft((prev) => ({
      ...prev,
      folders: [...prev.folders, { id, name: clean, defaultOpen: false }],
    }));
    setNewFolderName('');
  };

  const renameFolder = (id: string, name: string) => {
    setDraft((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => (f.id === id ? { ...f, name } : f)),
    }));
  };

  const toggleFolderDefaultOpen = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => (f.id === id ? { ...f, defaultOpen: !f.defaultOpen } : f)),
    }));
  };

  const moveFolder = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.folders.length) return prev;
      const next = [...prev.folders];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, folders: next };
    });
  };

  const deleteFolder = (id: string) => {
    setDraft((prev) => {
      const nextMap = { ...prev.itemFolder };
      Object.keys(nextMap).forEach((href) => {
        if (nextMap[href] === id) delete nextMap[href];
      });
      return {
        ...prev,
        folders: prev.folders.filter((f) => f.id !== id),
        itemFolder: nextMap,
      };
    });
  };

  const toggleHidden = (href: string) => {
    setDraft((prev) => {
      const exists = prev.hiddenHrefs.includes(href);
      return {
        ...prev,
        hiddenHrefs: exists ? prev.hiddenHrefs.filter((h) => h !== href) : [...prev.hiddenHrefs, href],
      };
    });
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

  const updateItemLabel = (href: string, label: string) => {
    setDraft((prev) => {
      const next = { ...(prev.customLabels || {}) };
      if (!label.trim()) delete next[href];
      else next[href] = label;
      return { ...prev, customLabels: next };
    });
  };

  const handleSaveMenu = async () => {
    setSavingMenu(true);
    setStatusMsg('');
    try {
      await onSaveMenuConfig(draft);
      setStatusMsg('Menú y carpetas guardados globalmente.');
      setTimeout(() => setStatusMsg(''), 3000);
    } catch (err: any) {
      alert('Error guardando configuración del menú: ' + (err?.message || 'Error'));
    } finally {
      setSavingMenu(false);
    }
  };

  const handleResetMenu = async () => {
    if (!confirm('¿Restaurar el menú a su estructura original (sin carpetas ni ocultos)?')) return;
    setSavingMenu(true);
    try {
      await onSaveMenuConfig(EMPTY_MENU_CONFIG);
      setDraft({
        ...EMPTY_MENU_CONFIG,
        itemOrder: menuItems.map((m) => m.href),
      });
      setStatusMsg('Menú restaurado al estado original.');
      setTimeout(() => setStatusMsg(''), 3000);
    } finally {
      setSavingMenu(false);
    }
  };

  const handleSaveSysConfig = async () => {
    if (!selectedConfigId) return;
    setSavingSys(true);
    setStatusMsg('');
    try {
      const { error } = await supabase
        .from('sistema_config')
        .upsert({ id: selectedConfigId, valor: selectedConfigVal });
      if (error) throw error;
      setSysConfigs((prev) =>
        prev.map((c) => (c.id === selectedConfigId ? { ...c, valor: selectedConfigVal } : c))
      );
      setStatusMsg(`Configuración "${selectedConfigId}" actualizada.`);
      setTimeout(() => setStatusMsg(''), 3000);
    } catch (err: any) {
      alert('Error actualizando sistema_config: ' + (err?.message || 'Error'));
    } finally {
      setSavingSys(false);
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
              {authError && (
                <p className="mt-1.5 text-xs font-bold text-rose-400">{authError}</p>
              )}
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

  // --- PANTALLA 2: CONSOLA MODO DESARROLLADOR / AJUSTAR MENÚ ---
  const itemByHref = new Map(menuItems.map((m) => [m.href, m]));

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-[9999]">
      <div className="bg-[#0b1120] border border-emerald-500/40 rounded-3xl w-full max-w-4xl max-h-[92vh] shadow-2xl overflow-hidden flex flex-col text-slate-200">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 border-b border-emerald-500/30 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black tracking-wider uppercase text-emerald-400">
                  Modo Desarrollador
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase">
                  Modo Dios Activo
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Organiza el menú en carpetas, oculta opciones y edita configuraciones del sistema
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onLock();
                onClose();
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold inline-flex items-center gap-1.5"
              title="Desactivar Modo Desarrollador"
            >
              <LogOut className="w-3.5 h-3.5" /> Salir Modo Dev
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 bg-slate-900/70 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`px-4 py-2 rounded-t-xl text-xs font-black uppercase tracking-wide inline-flex items-center gap-1.5 border-b-2 transition-colors ${
                activeTab === 'menu'
                  ? 'border-emerald-400 text-emerald-400 bg-emerald-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Settings2 className="w-4 h-4" /> Ajustar Menú y Carpetas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sistema')}
              className={`px-4 py-2 rounded-t-xl text-xs font-black uppercase tracking-wide inline-flex items-center gap-1.5 border-b-2 transition-colors ${
                activeTab === 'sistema'
                  ? 'border-emerald-400 text-emerald-400 bg-emerald-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Database className="w-4 h-4" /> Modo Dios (Configuración Sistema)
            </button>
          </div>

          {statusMsg && (
            <div className="text-xs font-bold text-emerald-400 inline-flex items-center gap-1 pb-2">
              <CheckCircle2 className="w-4 h-4" /> {statusMsg}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {activeTab === 'menu' ? (
            <>
              {/* SECCIÓN CARPETAS */}
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <Folder className="w-4 h-4" /> Carpetas del Menú ({draft.folders.length})
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Crea carpetas para agrupar módulos del menú lateral de forma ordenada
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addFolder();
                      }
                    }}
                    placeholder="Nombre de la nueva carpeta (ej: Recaudación y Caja, Censo y Campo...)"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={addFolder}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 shrink-0"
                  >
                    <FolderPlus className="w-4 h-4" /> Crear Carpeta
                  </button>
                </div>

                {draft.folders.length > 0 && (
                  <div className="space-y-1.5">
                    {draft.folders.map((f, idx) => (
                      <div
                        key={f.id}
                        className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-slate-950/90 border border-slate-800"
                      >
                        <Folder className="w-4 h-4 text-[#c8e64c] shrink-0 ml-1" />
                        <input
                          type="text"
                          value={f.name}
                          onChange={(e) => renameFolder(f.id, e.target.value)}
                          className="flex-1 min-w-[160px] bg-transparent border border-transparent focus:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-white focus:outline-none"
                        />
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer select-none px-2">
                          <input
                            type="checkbox"
                            checked={Boolean(f.defaultOpen)}
                            onChange={() => toggleFolderDefaultOpen(f.id)}
                            className="rounded accent-emerald-500"
                          />
                          Abierta por defecto
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveFolder(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                            title="Subir carpeta"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveFolder(idx, 1)}
                            disabled={idx === draft.folders.length - 1}
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                            title="Bajar carpeta"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteFolder(f.id)}
                            className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-400"
                            title="Eliminar carpeta (los ítems vuelven a la raíz)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECCIÓN OPCIONES DEL MENÚ */}
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-400">
                      Opciones del Menú ({draft.itemOrder.length}) — {draft.hiddenHrefs.length} ocultas
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Asigna cada opción a una carpeta, cambia su orden, renómbrala u ocúltala del menú
                    </p>
                  </div>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-950/70">
                  {draft.itemOrder.map((href, idx) => {
                    const item = itemByHref.get(href);
                    if (!item) return null;
                    const isHidden = draft.hiddenHrefs.includes(href);
                    const assignedFolder = draft.itemFolder[href] || '';
                    const customLabel = draft.customLabels?.[href] ?? '';

                    return (
                      <div
                        key={href}
                        className={`px-3 py-2 flex flex-wrap items-center gap-2 text-xs transition-colors ${
                          isHidden ? 'opacity-50 bg-rose-950/20' : 'hover:bg-slate-900/60'
                        }`}
                      >
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveItemOrder(href, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItemOrder(href, 1)}
                            disabled={idx === draft.itemOrder.length - 1}
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="flex-1 min-w-[160px]">
                          <input
                            type="text"
                            value={customLabel}
                            onChange={(e) => updateItemLabel(href, e.target.value)}
                            placeholder={item.name}
                            className="w-full bg-transparent border border-transparent hover:border-slate-800 focus:border-emerald-500 rounded-lg px-2 py-1 text-xs font-bold text-slate-100 placeholder:text-slate-200 focus:outline-none"
                            title={`Ruta: ${href} (escribe para renombrar)`}
                          />
                          <div className="text-[10px] font-mono text-slate-500 px-2 truncate">{href}</div>
                        </div>

                        <select
                          value={assignedFolder}
                          onChange={(e) => assignItemFolder(href, e.target.value)}
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-200 focus:outline-none focus:border-emerald-500"
                        >
                          <option value="">Sin carpeta (Raíz)</option>
                          {draft.folders.map((f) => (
                            <option key={f.id} value={f.id}>
                              📁 {f.name}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => toggleHidden(href)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border shrink-0 ${
                            isHidden
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                          }`}
                          title={isHidden ? 'Mostrar en menú' : 'Ocultar del menú'}
                        >
                          {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {isHidden ? 'Oculto' : 'Visible'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            /* TAB 2: MODO DIOS (SISTEMA Y CONFIGURACIONES) */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xs font-black uppercase text-emerald-300">
                      Privilegios Modo Dios Activos
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Tienes acceso total a todos los módulos del menú (incluso los ocultos) y edición directa de parámetros en <code>sistema_config</code>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onResetSeenNotifs();
                    setStatusMsg('Burbujas de notificación reiniciadas.');
                    setTimeout(() => setStatusMsg(''), 2500);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5"
                >
                  <BellOff className="w-3.5 h-3.5" /> Reiniciar burbujas vistas
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <Database className="w-4 h-4" /> Editor Directo de sistema_config
                  </h4>
                  {loadingSys && <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="border border-slate-800 rounded-xl bg-slate-950 max-h-72 overflow-y-auto divide-y divide-slate-800/70">
                    {sysConfigs.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedConfigId(c.id);
                          setSelectedConfigVal(
                            typeof c.valor === 'string' ? c.valor : JSON.stringify(c.valor, null, 2)
                          );
                        }}
                        className={`w-full text-left px-3 py-2 text-xs font-mono truncate transition-colors ${
                          selectedConfigId === c.id
                            ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                            : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                        }`}
                      >
                        {c.id}
                      </button>
                    ))}
                  </div>

                  <div className="md:col-span-2 flex flex-col gap-2">
                    <div className="text-[11px] font-mono text-slate-400">
                      Clave seleccionada: <span className="text-emerald-400 font-bold">{selectedConfigId || '—'}</span>
                    </div>
                    <textarea
                      rows={11}
                      value={selectedConfigVal}
                      onChange={(e) => setSelectedConfigVal(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs font-mono text-emerald-200 focus:outline-none focus:border-emerald-500"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingSys || !selectedConfigId}
                        onClick={handleSaveSysConfig}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5"
                      >
                        <Save className="w-4 h-4" />
                        {savingSys ? 'Guardando...' : 'Guardar en sistema_config'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer (visible en tab menú) */}
        {activeTab === 'menu' && (
          <div className="px-6 py-3.5 bg-slate-900/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              disabled={savingMenu}
              onClick={handleResetMenu}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restaurar Menú Original
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={savingMenu}
                onClick={handleSaveMenu}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
              >
                <Save className="w-4 h-4" />
                {savingMenu ? 'Guardando...' : 'Guardar Cambios del Menú'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
