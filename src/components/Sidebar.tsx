'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Home, Radio, Search, FileText, FlaskConical, Wrench, UserPlus, Users, FileSpreadsheet,
  History, Award, Building2, AlertTriangle, Handshake, LayoutDashboard, Mail, User,
  PieChart, Truck, Inbox, Calculator, Briefcase, Landmark, BookOpen, Car, Map, Bus,
  TreePine, ShieldAlert, Wallet, FileCheck, Package, ShoppingCart, Target, BarChart3,
  ClipboardCheck, Smartphone, Compass, Folder, FolderOpen, ChevronDown, ChevronRight,
  Terminal, Eye, EyeOff, Ban, Pencil, X, ChevronUp, GripVertical, ArrowUpLeft,
  Save, RotateCcw, Database, LogOut, Settings2, Gavel
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import DevModeModal, {
  SidebarMenuConfig,
  SIDEBAR_CONFIG_ID,
  EMPTY_MENU_CONFIG,
} from './DevModeModal';

interface NotifInfo {
  count: number;
  signature: string;
}

interface SeenRecord {
  seenCount: number;
  signature: string;
}

type SidebarNode =
  | { type: 'item'; href: string }
  | { type: 'folder'; id: string; name: string; items: string[] };

interface SidebarLayoutConfig {
  nodes: SidebarNode[];
  hiddenHrefs: string[];
  customLabels: Record<string, string>;
}

const toIsoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Reconcilia un layout guardado con la lista actual de items (agrega cualquier ítem nuevo al final)
function reconcileLayout(
  saved: Partial<SidebarLayoutConfig> | null,
  allHrefs: string[]
): SidebarLayoutConfig {
  const validSet = new Set(allHrefs);
  const used = new Set<string>();
  const nodes: SidebarNode[] = [];

  if (saved && Array.isArray(saved.nodes)) {
    for (const node of saved.nodes) {
      if (node.type === 'item') {
        if (validSet.has(node.href) && !used.has(node.href)) {
          used.add(node.href);
          nodes.push({ type: 'item', href: node.href });
        }
      } else if (node.type === 'folder') {
        const cleanItems = (node.items || []).filter((h) => validSet.has(h) && !used.has(h));
        cleanItems.forEach((h) => used.add(h));
        nodes.push({
          type: 'folder',
          id: node.id || `carp_${Date.now()}_${Math.random()}`,
          name: node.name || 'Carpeta',
          items: cleanItems,
        });
      }
    }
  }

  for (const h of allHrefs) {
    if (!used.has(h)) {
      nodes.push({ type: 'item', href: h });
    }
  }

  return {
    nodes,
    hiddenHrefs: Array.isArray(saved?.hiddenHrefs) ? saved.hiddenHrefs.filter((h) => validSet.has(h)) : [],
    customLabels: saved?.customLabels && typeof saved.customLabels === 'object' ? saved.customLabels : {},
  };
}

export default function Sidebar() {
  const pathname = usePathname();
  const isAdminPath = pathname.startsWith('/admin') || pathname.startsWith('/audit');

  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isCajero, setIsCajero] = useState(false);
  const [userKey, setUserKey] = useState<string>('');
  const [notifMap, setNotifMap] = useState<Record<string, NotifInfo>>({});
  const [seenMap, setSeenMap] = useState<Record<string, SeenRecord>>({});

  // Modo Desarrollador oculto (doble clic al logo + clave dzara)
  const [isDevMode, setIsDevMode] = useState(false);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [devInitialSearch, setDevInitialSearch] = useState('');
  const [isEditingMenu, setIsEditingMenu] = useState(false);

  // Layout global guardado + borrador mientras se edita inline
  const [savedLayoutRaw, setSavedLayoutRaw] = useState<Partial<SidebarLayoutConfig> | null>(null);
  const [draftLayout, setDraftLayout] = useState<SidebarLayoutConfig | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});

  // Estado Drag & Drop
  const [dragPayload, setDragPayload] = useState<{
    kind: 'root-item' | 'folder' | 'folder-item';
    href?: string;
    folderId?: string;
  } | null>(null);
  const [dropHint, setDropHint] = useState<{
    targetKey: string;
    zone: 'top' | 'center' | 'bottom';
  } | null>(null);

  useEffect(() => {
    try {
      const userData = JSON.parse(localStorage.getItem('admin_user_data') || '{}');
      const user = localStorage.getItem('adminUser') || '';
      const resolvedKey = String(userData.usuario || userData.id || user || userData.nombre || 'anon').trim().toLowerCase();
      setUserKey(resolvedKey);

      const savedSeen = localStorage.getItem(`sidebar_seen_notifs_${resolvedKey}`);
      if (savedSeen) {
        setSeenMap(JSON.parse(savedSeen));
      }

      if (sessionStorage.getItem('dev_god_mode') === '1') {
        setIsDevMode(true);
      }

      if (userData.rol === 'Administrador' || userData.rol === 'SuperAdmin' || user === 'Administrador' || user === 'dzara') {
        setIsSuperAdmin(true);
      }
      if (userData.rol === 'Cajero' || userData.rol === 'Taquilla' || (userData.rol && userData.rol.includes('Taquilla')) || (userData.rol && userData.rol.includes('Cajero')) || (userData.rol && userData.rol.includes('Operador'))) {
        setIsCajero(true);
      }
    } catch {}
  }, []);

  // Cargar configuración de carpetas y visibilidad del menú desde Supabase
  const loadMenuConfig = useCallback(async () => {
    if (!isAdminPath) return;
    try {
      const { data } = await supabase
        .from('sistema_config')
        .select('valor')
        .eq('id', SIDEBAR_CONFIG_ID)
        .maybeSingle();
      if (data?.valor) {
        const parsed = typeof data.valor === 'string' ? JSON.parse(data.valor) : data.valor;
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.nodes)) {
            setSavedLayoutRaw(parsed as SidebarLayoutConfig);
          } else if (Array.isArray(parsed.folders)) {
            // Compatibilidad con formato anterior (folders + itemFolder)
            const nodes: SidebarNode[] = [];
            const folderMap: Record<string, string[]> = {};
            parsed.folders.forEach((f: any) => { folderMap[f.id] = []; });
            const itemFolder = parsed.itemFolder || {};
            const order: string[] = Array.isArray(parsed.itemOrder) ? parsed.itemOrder : [];
            order.forEach((h) => {
              const fid = itemFolder[h];
              if (fid && folderMap[fid]) folderMap[fid].push(h);
              else nodes.push({ type: 'item', href: h });
            });
            parsed.folders.forEach((f: any) => {
              nodes.push({ type: 'folder', id: f.id, name: f.name, items: folderMap[f.id] || [] });
            });
            setSavedLayoutRaw({
              nodes,
              hiddenHrefs: Array.isArray(parsed.hiddenHrefs) ? parsed.hiddenHrefs : [],
              customLabels: parsed.customLabels || {},
            });
          }
        }
      }
    } catch {}
  }, [isAdminPath]);

  useEffect(() => {
    loadMenuConfig();
  }, [loadMenuConfig]);

  // Alt + clic en cualquier código/cédula de la pantalla cuando Modo Desarrollador está activo
  useEffect(() => {
    if (!isDevMode) return;
    const handleAltClick = (e: MouseEvent) => {
      if (!e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Ignorar clics dentro del propio modal
      if (target.closest('[data-dev-modal="1"]')) return;
      const sel = window.getSelection()?.toString().trim();
      const rawText = sel || (target.innerText || target.textContent || '').trim();
      if (!rawText) return;
      e.preventDefault();
      e.stopPropagation();

      // Extraer RIF/Cédula, referencia de factura o código si existe; si no, las primeras palabras
      const match =
        rawText.match(/\b(?:CM-[A-Z0-9-]+|[VJEG]-?\d{5,10}|[CI]-\d{4,})\b/i)?.[0] ||
        rawText.split(/\s+/).slice(0, 4).join(' ').slice(0, 40);
      setDevInitialSearch(match);
      setDevModalOpen(true);
    };
    window.addEventListener('click', handleAltClick, true);
    return () => window.removeEventListener('click', handleAltClick, true);
  }, [isDevMode]);

  const persistLayout = async (cfg: SidebarLayoutConfig) => {
    setSavingLayout(true);
    try {
      const { error } = await supabase
        .from('sistema_config')
        .upsert({ id: SIDEBAR_CONFIG_ID, valor: JSON.stringify(cfg) });
      if (error) throw error;
      setSavedLayoutRaw(cfg);
      setIsEditingMenu(false);
      setDraftLayout(null);
    } catch (err: any) {
      alert('Error guardando menú: ' + (err?.message || 'Error'));
    } finally {
      setSavingLayout(false);
    }
  };

  const fetchNotifications = useCallback(async () => {
    if (!isAdminPath) return;
    try {
      const hoy = new Date();
      const manana = new Date(hoy);
      manana.setDate(manana.getDate() + 1);
      const hoyStr = toIsoLocal(hoy);
      const mananaStr = toIsoLocal(manana);

      const [jornadasRes, preRegRes, pagosRes, reclamosRes, servRes] = await Promise.all([
        supabase.from('sistema_config').select('valor').eq('id', 'jornadas_campo_cronograma').maybeSingle(),
        supabase.from('pre_registros').select('id', { count: 'exact' }).order('id', { ascending: false }).limit(1),
        supabase.from('pagos_reportados').select('id', { count: 'exact' }).eq('estado', 'Por Verificar').order('id', { ascending: false }).limit(1),
        supabase.from('reclamos').select('id', { count: 'exact' }).eq('estado', 'Pendiente').order('id', { ascending: false }).limit(1),
        supabase.from('servicios_especiales').select('id, tipo, estado, referencia, origen').eq('estado', 'Pendiente').neq('origen', 'supervisor_ruta').not('referencia', 'ilike', 'CALL-%').not('referencia', 'ilike', 'VJ-%').order('id', { ascending: false }).limit(100),
      ]);

      const next: Record<string, NotifInfo> = {};

      const jornadasFaltantes: string[] = [];
      if (jornadasRes.data?.valor) {
        try {
          const parsed = typeof jornadasRes.data.valor === 'string' ? JSON.parse(jornadasRes.data.valor) : jornadasRes.data.valor;
          if (parsed && typeof parsed === 'object') {
            [hoyStr, mananaStr].forEach((f) => {
              const d = parsed[f];
              if (d && typeof d.actividad === 'string' && d.actividad.trim() !== '' && (!Array.isArray(d.analistas) || d.analistas.length === 0)) {
                jornadasFaltantes.push(f);
              }
            });
          }
        } catch {}
      }
      next['/admin/jornadas'] = {
        count: jornadasFaltantes.length,
        signature: jornadasFaltantes.join(','),
      };

      const preCount = preRegRes.count || 0;
      const preTopId = preRegRes.data?.[0]?.id ?? '';
      next['/admin/pre-registros'] = { count: preCount, signature: `${preCount}:${preTopId}` };

      const pagosCount = pagosRes.count || 0;
      const pagosTopId = pagosRes.data?.[0]?.id ?? '';
      next['/admin/caja/conciliacion'] = { count: pagosCount, signature: `${pagosCount}:${pagosTopId}` };

      const recCount = reclamosRes.count || 0;
      const recTopId = reclamosRes.data?.[0]?.id ?? '';
      next['/admin/buzon'] = { count: recCount, signature: `${recCount}:${recTopId}` };

      const servList = ((servRes.data as any[]) || []).filter((s) => {
        const ref = String(s.referencia || '').toUpperCase();
        return s.tipo !== 'multa' && !ref.startsWith('CALL-') && !ref.startsWith('VJ-') && !ref.startsWith('MULTA-');
      });
      const multasPend = ((servRes.data as any[]) || []).filter((s) => {
        const ref = String(s.referencia || '').toUpperCase();
        return s.tipo === 'multa' || ref.startsWith('MULTA-');
      });
      next['/admin/multas'] = {
        count: multasPend.length,
        signature: `${multasPend.length}:${multasPend[0]?.id ?? ''}`,
      };
      const extraordinarios = servList.filter((s) => String(s.tipo || '').toLowerCase().includes('extraordinario'));
      const especiales = servList.filter((s) => !String(s.tipo || '').toLowerCase().includes('extraordinario'));

      next['/admin/servicios-especiales?tab=especial'] = {
        count: especiales.length,
        signature: `${especiales.length}:${especiales[0]?.id ?? ''}`,
      };
      next['/admin/servicios-especiales?tab=extraordinario'] = {
        count: extraordinarios.length,
        signature: `${extraordinarios.length}:${extraordinarios[0]?.id ?? ''}`,
      };

      setNotifMap(next);
    } catch {}
  }, [isAdminPath]);

  useEffect(() => {
    if (!isAdminPath) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 45000);
    const onFocus = () => fetchNotifications();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [isAdminPath, fetchNotifications]);

  const markRouteSeen = useCallback((href: string) => {
    if (!userKey) return;
    const info = notifMap[href];
    if (!info || info.count <= 0) return;
    setSeenMap((prev) => {
      const existing = prev[href];
      if (existing && existing.signature === info.signature && existing.seenCount === info.count) {
        return prev;
      }
      const updated = {
        ...prev,
        [href]: { seenCount: info.count, signature: info.signature },
      };
      try {
        localStorage.setItem(`sidebar_seen_notifs_${userKey}`, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, [userKey, notifMap]);

  useEffect(() => {
    if (!userKey) return;
    Object.keys(notifMap).forEach((href) => {
      const baseHref = href.split('?')[0];
      if (pathname === href || pathname === baseHref) {
        markRouteSeen(href);
      }
    });
  }, [pathname, userKey, notifMap, markRouteSeen]);

  const fullMenuAseo = useMemo(() => [
    { icon: Home, name: 'Inicio Aseo', href: '/admin' },
    ...((isSuperAdmin || isDevMode) ? [{ icon: PieChart, name: 'Administrativo', href: '/admin/administrativo' }] : []),
    { icon: FileText, name: 'Tarifas / Ordenanza', href: '/admin/tarifas' },
    { icon: ClipboardCheck, name: 'Censo de Contribuyentes', href: '/admin/censo' },
    { icon: BarChart3, name: 'Control de Censos (Dptos)', href: '/admin/censo?tab=control' },
    { icon: User, name: 'Contribuyentes', href: '/admin/contribuyentes' },
    { icon: Users, name: 'Condominios COB', href: '/admin/condominios-cob' },
    { icon: FileText, name: 'Pre-registros WEB', href: '/admin/pre-registros' },
    { icon: Map, name: 'Jornadas de Campo', href: '/admin/jornadas' },
    { icon: BarChart3, name: 'Análisis de Deudas', href: '/admin/herramientas' },
    { icon: Calculator, name: 'Cálculo y Proyección', href: '/admin/calculo' },
    { icon: Briefcase, name: 'Caja / Pagos', href: '/admin/caja' },
    { icon: Landmark, name: 'Conciliacion Bancaria', href: '/admin/caja/conciliacion' },
    { icon: FileSpreadsheet, name: 'Emisión de recibos', href: '/admin/estado-cuenta' },
    { icon: Handshake, name: 'Convenios de Pago', href: '/admin/convenios-pago' },
    { icon: FileCheck, name: 'Decretos', href: '/admin/decretos' },
    { icon: Gavel, name: 'Multas y Sanciones', href: '/admin/multas' },
    { icon: Award, name: 'Certificados Emitidos', href: '/admin/certificados' },
    { icon: History, name: 'Historial Documentos', href: '/admin/historial-documentos' },
    { icon: Inbox, name: 'Buzón de Solicitudes', href: '/admin/buzon' },
    { icon: AlertTriangle, name: 'Denuncias Ciudadanas', href: '/admin/denuncias' },
    { icon: Truck, name: 'Rutas Camiones', href: '/admin/rutas' },
    { icon: Compass, name: 'Supervisor de Ruta', href: '/supervisor-ruta' },
    { icon: Radio, name: 'Sala Situacional GPS', href: '/admin/sala-situacional' },
    { icon: Wrench, name: 'Servicios Especiales', href: '/admin/servicios-especiales?tab=especial' },
    { icon: FlaskConical, name: 'Serv. Extraordinarios', href: '/admin/servicios-especiales?tab=extraordinario' },
    { icon: PieChart, name: 'Reportes Generales', href: '/admin/reportes' },
    { icon: Mail, name: 'Correos Informativos', href: '/admin/correos' },
    { icon: UserPlus, name: 'Trabajadores Aseo', href: '/admin/trabajadores' },
    { icon: Smartphone, name: 'Cobro Móvil', href: '/cobro-movil' },
    { icon: Map, name: 'Plan de Acción', href: '/admin/plan-accion' },
    { icon: ShieldAlert, name: 'Auditoría', href: '/admin/auditoria' },
    { icon: BookOpen, name: 'Manuales y Guías', href: '/admin/manuales' }
  ], [isSuperAdmin, isDevMode]);

  const effectiveLayout = useMemo(
    () => reconcileLayout(savedLayoutRaw, fullMenuAseo.map((m) => m.href)),
    [savedLayoutRaw, fullMenuAseo]
  );

  // Auto-abrir carpeta que contiene la ruta activa
  useEffect(() => {
    effectiveLayout.nodes.forEach((n) => {
      if (n.type === 'folder') {
        const hasActive = n.items.some((h) => pathname === h || pathname === h.split('?')[0]);
        if (hasActive) {
          setOpenFolders((prev) => ({ ...prev, [n.id]: true }));
        }
      }
    });
  }, [pathname, effectiveLayout]);

  const getUnreadBadgeCount = (href: string): number => {
    const info = notifMap[href];
    if (!info || info.count <= 0) return 0;
    const baseHref = href.split('?')[0];
    if (pathname === href || pathname === baseHref) return 0;
    const seen = seenMap[href];
    if (seen && seen.signature === info.signature) return 0;
    return info.count;
  };

  // --- Acciones del Editor Inline de Menú (estilo screenshot) ---
  const startEditingMenu = () => {
    const clone: SidebarLayoutConfig = {
      nodes: effectiveLayout.nodes.map((n) =>
        n.type === 'folder' ? { ...n, items: [...n.items] } : { ...n }
      ),
      hiddenHrefs: [...effectiveLayout.hiddenHrefs],
      customLabels: { ...effectiveLayout.customLabels },
    };
    setDraftLayout(clone);
    setIsEditingMenu(true);
  };

  const updateDraft = (updater: (prev: SidebarLayoutConfig) => SidebarLayoutConfig) => {
    setDraftLayout((prev) => (prev ? updater(prev) : prev));
  };

  const toggleDraftHidden = (href: string) => {
    updateDraft((prev) => ({
      ...prev,
      hiddenHrefs: prev.hiddenHrefs.includes(href)
        ? prev.hiddenHrefs.filter((h) => h !== href)
        : [...prev.hiddenHrefs, href],
    }));
  };

  const renameDraftItem = (href: string, currentName: string) => {
    const nuevo = window.prompt('Nuevo nombre para esta opción:', currentName);
    if (nuevo === null) return;
    updateDraft((prev) => {
      const next = { ...prev.customLabels };
      if (nuevo.trim()) next[href] = nuevo.trim();
      else delete next[href];
      return { ...prev, customLabels: next };
    });
  };

  const renameDraftFolder = (folderId: string, currentName: string) => {
    const nuevo = window.prompt('Nuevo nombre para la carpeta:', currentName);
    if (!nuevo || !nuevo.trim()) return;
    updateDraft((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.type === 'folder' && n.id === folderId ? { ...n, name: nuevo.trim() } : n
      ),
    }));
  };

  const deleteDraftFolder = (folderId: string) => {
    updateDraft((prev) => {
      const idx = prev.nodes.findIndex((n) => n.type === 'folder' && n.id === folderId);
      if (idx === -1) return prev;
      const folder = prev.nodes[idx];
      if (folder.type !== 'folder') return prev;
      const expanded: SidebarNode[] = folder.items.map((h) => ({ type: 'item', href: h }));
      const next = [...prev.nodes];
      next.splice(idx, 1, ...expanded);
      return { ...prev, nodes: next };
    });
  };

  const moveRootNode = (idx: number, dir: -1 | 1) => {
    updateDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.nodes.length) return prev;
      const next = [...prev.nodes];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, nodes: next };
    });
  };

  const moveItemInFolder = (folderId: string, itemIdx: number, dir: -1 | 1) => {
    updateDraft((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        if (n.type !== 'folder' || n.id !== folderId) return n;
        const target = itemIdx + dir;
        if (target < 0 || target >= n.items.length) return n;
        const nextItems = [...n.items];
        [nextItems[itemIdx], nextItems[target]] = [nextItems[target], nextItems[itemIdx]];
        return { ...n, items: nextItems };
      }),
    }));
  };

  const ejectItemFromFolder = (folderId: string, href: string) => {
    updateDraft((prev) => {
      const idx = prev.nodes.findIndex((n) => n.type === 'folder' && n.id === folderId);
      if (idx === -1) return prev;
      const folder = prev.nodes[idx];
      if (folder.type !== 'folder') return prev;
      const nextNodes = prev.nodes.map((n) =>
        n.type === 'folder' && n.id === folderId
          ? { ...n, items: n.items.filter((h) => h !== href) }
          : n
      );
      nextNodes.splice(idx + 1, 0, { type: 'item', href });
      return { ...prev, nodes: nextNodes };
    });
  };

  const handleResetDraft = () => {
    if (!confirm('¿Restaurar el menú a su orden original (sin carpetas ni ocultos)?')) return;
    setDraftLayout({
      nodes: fullMenuAseo.map((m) => ({ type: 'item', href: m.href })),
      hiddenHrefs: [],
      customLabels: {},
    });
  };

  // --- Drag & Drop Handlers ---
  const computeZone = (e: React.DragEvent, allowCenter: boolean): 'top' | 'center' | 'bottom' => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (!allowCenter) return ratio < 0.5 ? 'top' : 'bottom';
    if (ratio < 0.25) return 'top';
    if (ratio > 0.75) return 'bottom';
    return 'center';
  };

  const handleDropOnRoot = (e: React.DragEvent, targetIdx: number) => {
    e.preventDefault();
    setDropHint(null);
    if (!dragPayload || !draftLayout) return;

    const targetNode = draftLayout.nodes[targetIdx];
    const allowCenter = dragPayload.kind !== 'folder';
    const zone = computeZone(e, allowCenter);

    // Extraer el elemento arrastrado
    if (dragPayload.kind === 'folder' && dragPayload.folderId) {
      const fromIdx = draftLayout.nodes.findIndex((n) => n.type === 'folder' && n.id === dragPayload.folderId);
      if (fromIdx === -1 || fromIdx === targetIdx) return;
      updateDraft((prev) => {
        const next = [...prev.nodes];
        const [moved] = next.splice(fromIdx, 1);
        let ins = targetIdx > fromIdx ? targetIdx - 1 : targetIdx;
        if (zone === 'bottom') ins += 1;
        next.splice(ins, 0, moved);
        return { ...prev, nodes: next };
      });
      setDragPayload(null);
      return;
    }

    const draggedHref = dragPayload.href;
    if (!draggedHref) return;
    if (targetNode.type === 'item' && targetNode.href === draggedHref) return;

    // Soltar en el CENTRO de otro ítem -> Crear carpeta nueva
    if (zone === 'center' && targetNode.type === 'item') {
      const nombreCarpeta = window.prompt('Nombre para el nuevo menú desplegable / carpeta:');
      if (!nombreCarpeta || !nombreCarpeta.trim()) {
        setDragPayload(null);
        return;
      }
      const newFolderId = `carp_${Date.now()}`;
      updateDraft((prev) => {
        // Quitar draggedHref de donde estaba
        const cleaned: SidebarNode[] = prev.nodes
          .map((n) => {
            if (n.type === 'folder') {
              return { ...n, items: n.items.filter((h) => h !== draggedHref) };
            }
            return n;
          })
          .filter((n) => !(n.type === 'item' && n.href === draggedHref));

        const tIdx = cleaned.findIndex((n) => n.type === 'item' && n.href === targetNode.href);
        if (tIdx === -1) return prev;
        cleaned.splice(tIdx, 1, {
          type: 'folder',
          id: newFolderId,
          name: nombreCarpeta.trim(),
          items: [targetNode.href, draggedHref],
        });
        return { ...prev, nodes: cleaned };
      });
      setOpenFolders((prev) => ({ ...prev, [newFolderId]: true }));
      setDragPayload(null);
      return;
    }

    // Soltar en el CENTRO de una carpeta -> Meter dentro de la carpeta
    if (zone === 'center' && targetNode.type === 'folder') {
      updateDraft((prev) => {
        const cleaned: SidebarNode[] = prev.nodes
          .map((n) => (n.type === 'folder' ? { ...n, items: n.items.filter((h) => h !== draggedHref) } : n))
          .filter((n) => !(n.type === 'item' && n.href === draggedHref));
        return {
          ...prev,
          nodes: cleaned.map((n) =>
            n.type === 'folder' && n.id === targetNode.id
              ? { ...n, items: [...n.items, draggedHref] }
              : n
          ),
        };
      });
      setOpenFolders((prev) => ({ ...prev, [targetNode.id]: true }));
      setDragPayload(null);
      return;
    }

    // Soltar en borde superior/inferior -> Reordenar en raíz
    updateDraft((prev) => {
      const cleaned: SidebarNode[] = prev.nodes
        .map((n) => (n.type === 'folder' ? { ...n, items: n.items.filter((h) => h !== draggedHref) } : n))
        .filter((n) => !(n.type === 'item' && n.href === draggedHref));
      const tIdx = cleaned.findIndex((n) =>
        targetNode.type === 'folder'
          ? n.type === 'folder' && n.id === targetNode.id
          : n.type === 'item' && n.href === targetNode.href
      );
      if (tIdx === -1) return prev;
      const ins = zone === 'bottom' ? tIdx + 1 : tIdx;
      cleaned.splice(ins, 0, { type: 'item', href: draggedHref });
      return { ...prev, nodes: cleaned };
    });
    setDragPayload(null);
  };

  const handleDropOnFolderItem = (e: React.DragEvent, targetFolderId: string, targetItemIdx: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDropHint(null);
    if (!dragPayload || !draftLayout || dragPayload.kind === 'folder' || !dragPayload.href) return;
    const draggedHref = dragPayload.href;
    const zone = computeZone(e, false);

    updateDraft((prev) => {
      // Quitar draggedHref de donde estaba
      const cleaned: SidebarNode[] = prev.nodes
        .map((n) => (n.type === 'folder' ? { ...n, items: n.items.filter((h) => h !== draggedHref) } : n))
        .filter((n) => !(n.type === 'item' && n.href === draggedHref));

      return {
        ...prev,
        nodes: cleaned.map((n) => {
          if (n.type !== 'folder' || n.id !== targetFolderId) return n;
          const nextItems = [...n.items];
          let ins = Math.min(targetItemIdx, nextItems.length);
          if (zone === 'bottom') ins = Math.min(targetItemIdx + 1, nextItems.length);
          nextItems.splice(ins, 0, draggedHref);
          return { ...n, items: nextItems };
        }),
      };
    });
    setDragPayload(null);
  };

  if (!isAdminPath) {
    return null;
  }

  const isRecaudacion = pathname.startsWith('/admin/recaudacion');
  const isAdministracion = pathname.startsWith('/admin/administracion');

  let baseMenuAseo = fullMenuAseo;
  if (isCajero && !isDevMode) {
    const permitidos = [
      '/admin', '/admin/tarifas', '/admin/censo', '/admin/contribuyentes', '/admin/condominios-cob',
      '/admin/caja', '/admin/estado-cuenta', '/admin/certificados', '/admin/historial-documentos',
      '/admin/buzon', '/admin/denuncias', '/admin/rutas', '/admin/servicios-especiales?tab=especial',
      '/admin/servicios-especiales?tab=extraordinario', '/admin/reportes', '/admin/correos',
      '/cobro-movil', '/admin/plan-accion'
    ];
    baseMenuAseo = baseMenuAseo.filter(item => permitidos.some(p => item.href.startsWith(p.split('?')[0])));
  }

  const menuRecaudacion = [
    { icon: Landmark, name: 'Dashboard Hacienda', href: '/admin/recaudacion' },
    { icon: Briefcase, name: 'Actividades Económicas', href: '/admin/recaudacion/actividades-economicas' },
    { icon: Building2, name: 'Catastro y Propiedad', href: '/admin/recaudacion/catastro' },
    { icon: Car, name: 'Vehículos y Patentes', href: '/admin/recaudacion/vehiculos' },
    { icon: Map, name: 'Ordenamiento Territorial', href: '/admin/recaudacion/ordenamiento' },
    { icon: Truck, name: 'Vialidad y Tránsito', href: '/admin/recaudacion/vialidad' },
    { icon: Bus, name: 'Terminal de Pasajeros', href: '/admin/recaudacion/terminal' },
    { icon: Users, name: 'Servicios Públicos', href: '/admin/recaudacion/servicios' },
    { icon: TreePine, name: 'Ambiente', href: '/admin/recaudacion/ambiente' },
    { icon: ShieldAlert, name: 'Policía Municipal', href: '/admin/recaudacion/policia' },
    { icon: Handshake, name: 'Convenios y Exoneraciones', href: '/admin/recaudacion/convenios' },
    { icon: Search, name: 'Fiscalización / Auditoría', href: '/admin/recaudacion/fiscalizacion' },
    { icon: FileSpreadsheet, name: 'Pasarela de Pagos', href: '/admin/recaudacion/pagos' }
  ];

  const menuAdministracion = [
    { icon: LayoutDashboard, name: 'Dashboard Admin', href: '/admin/administracion' },
    { icon: Calculator, name: 'Presupuesto Público', href: '/admin/administracion/presupuesto' },
    { icon: Wallet, name: 'Finanzas y Pagos', href: '/admin/administracion/finanzas' },
    { icon: Users, name: 'RRHH y Nómina', href: '/admin/administracion/rrhh' },
    { icon: ShoppingCart, name: 'Compras y Servicios', href: '/admin/administracion/compras' },
    { icon: FileCheck, name: 'Contrataciones', href: '/admin/administracion/contrataciones' },
    { icon: Package, name: 'Almacén e Inventario', href: '/admin/administracion/almacen' },
    { icon: Building2, name: 'Bienes Nacionales', href: '/admin/administracion/bienes' },
    { icon: Target, name: 'Plan Operativo Anual', href: '/admin/administracion/poa' },
    { icon: ShieldAlert, name: 'Auditoría', href: '/admin/auditoria' }
  ];

  let activeMenu = baseMenuAseo;
  let title = 'Aseo Urbano';
  if (isRecaudacion) { activeMenu = menuRecaudacion; title = 'Hacienda Municipal'; }
  else if (isAdministracion) { activeMenu = menuAdministracion; title = 'Administración Interna'; }

  const applyConfigToAseo = !isRecaudacion && !isAdministracion;
  const itemByHref = new globalThis.Map(activeMenu.map((m) => [m.href, m]));

  // Puente de compatibilidad para DevModeModal
  const modalCompatConfig: SidebarMenuConfig = useMemo(() => {
    const folders = effectiveLayout.nodes
      .filter((n): n is Extract<SidebarNode, { type: 'folder' }> => n.type === 'folder')
      .map((f) => ({ id: f.id, name: f.name, defaultOpen: false }));
    const itemFolder: Record<string, string> = {};
    const itemOrder: string[] = [];
    effectiveLayout.nodes.forEach((n) => {
      if (n.type === 'item') itemOrder.push(n.href);
      else {
        n.items.forEach((h) => {
          itemFolder[h] = n.id;
          itemOrder.push(h);
        });
      }
    });
    return {
      folders,
      itemFolder,
      hiddenHrefs: effectiveLayout.hiddenHrefs,
      itemOrder,
      customLabels: effectiveLayout.customLabels,
    };
  }, [effectiveLayout]);

  const handleSaveFromModal = async (cfg: SidebarMenuConfig) => {
    const nodes: SidebarNode[] = [];
    const folderItems: Record<string, string[]> = {};
    cfg.folders.forEach((f) => { folderItems[f.id] = []; });
    cfg.itemOrder.forEach((h) => {
      const fid = cfg.itemFolder[h];
      if (fid && folderItems[fid]) folderItems[fid].push(h);
      else nodes.push({ type: 'item', href: h });
    });
    cfg.folders.forEach((f) => {
      nodes.push({ type: 'folder', id: f.id, name: f.name, items: folderItems[f.id] || [] });
    });
    await persistLayout({
      nodes,
      hiddenHrefs: cfg.hiddenHrefs,
      customLabels: cfg.customLabels || {},
    });
  };

  const renderNormalItem = (href: string, indented = false) => {
    const item = itemByHref.get(href);
    if (!item) return null;
    const isHidden = effectiveLayout.hiddenHrefs.includes(href);
    if (isHidden && !isDevMode) return null;
    const unread = getUnreadBadgeCount(href);
    const displayLabel = effectiveLayout.customLabels[href] || item.name;
    const isActive = pathname === href;

    return (
      <li key={href}>
        <Link
          href={href}
          onClick={() => markRouteSeen(href)}
          className={`flex items-center gap-3 ${indented ? 'pl-8 pr-4 py-1.5' : 'px-4 py-2'} hover:bg-white/5 hover:text-[#c8e64c] transition-colors ${
            isActive ? 'bg-white/10 text-[#c8e64c] border-l-4 border-[#c8e64c]' : ''
          } ${isHidden ? 'opacity-45' : ''}`}
        >
          <item.icon className={`${indented ? 'w-4 h-4' : 'w-5 h-5'} shrink-0`} />
          <span className={`${indented ? 'text-xs' : 'text-sm'} font-medium flex-1 truncate ${isHidden ? 'line-through' : ''}`}>
            {displayLabel}
          </span>
          {isHidden && (
            <span title="Oculto para usuarios normales">
              <EyeOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            </span>
          )}
          {unread > 0 && (
            <span
              className="ml-auto inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-black shadow-sm shadow-rose-500/40 animate-pulse"
              title={`${unread} notificación(es) pendiente(s)`}
            >
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <>
      <aside className="w-64 bg-[#111827] h-screen text-slate-300 flex flex-col fixed left-0 top-0 z-50">
        {/* Logo Global Rec — doble clic oculto activa Modo Desarrollador */}
        <div
          onDoubleClick={() => {
            if (!isDevMode) setDevModalOpen(true);
            else if (isEditingMenu) { setIsEditingMenu(false); setDraftLayout(null); }
            else startEditingMenu();
          }}
          className="relative flex items-center justify-center border-b border-white/10 bg-[#111827] px-4 py-4 select-none"
        >
          {isDevMode && (
            <button
              type="button"
              onClick={() => (isEditingMenu ? (setIsEditingMenu(false), setDraftLayout(null)) : startEditingMenu())}
              className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[10px] font-black tracking-wider uppercase shadow-md shadow-fuchsia-600/40"
              title="Modo Desarrollador activo — Clic para editar el menú"
            >
              DEV
            </button>
          )}
          <img
            src="/logos/logo_global_rec.png"
            alt="Global Rec"
            draggable={false}
            className="w-40 max-w-full h-auto object-contain"
            style={{ filter: 'brightness(0) invert(1)' }}
          />
        </div>

        <div className="p-3 bg-[#111827] border-b border-white/10 text-sm text-[#c8e64c] text-center uppercase tracking-wider font-semibold">
          {title}
        </div>

        {/* Barra de control SOLO visible en Modo Desarrollador */}
        {isDevMode && (
          <div className="px-2.5 py-2 bg-emerald-950/70 border-b border-emerald-500/30 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => (isEditingMenu ? (setIsEditingMenu(false), setDraftLayout(null)) : startEditingMenu())}
              className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase inline-flex items-center gap-1 transition-colors ${
                isEditingMenu ? 'bg-fuchsia-600 text-white' : 'bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200'
              }`}
              title="Organizar menú con arrastrar y soltar"
            >
              <Settings2 className="w-3 h-3" /> Menú
            </button>
            <button
              type="button"
              onClick={() => setDevModalOpen(true)}
              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[10px] font-black uppercase inline-flex items-center gap-1"
              title="Abrir consola Modo Dios (sistema_config)"
            >
              <Database className="w-3 h-3" /> Modo Dios
            </button>
            <button
              type="button"
              onClick={() => {
                setIsDevMode(false);
                setIsEditingMenu(false);
                setDraftLayout(null);
                try { sessionStorage.removeItem('dev_god_mode'); } catch {}
              }}
              className="p-1 rounded-lg hover:bg-rose-500/20 text-rose-400"
              title="Salir del Modo Desarrollador"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* PANEL INLINE DE EDICIÓN DE MENÚ (igual al screenshot) */}
        {isDevMode && isEditingMenu && draftLayout && applyConfigToAseo ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-3 border-b border-white/10 space-y-2.5 bg-[#0d1424] shrink-0">
              <p className="text-[11px] leading-snug text-slate-300">
                Arrastre al borde de otra opción para ordenar.{' '}
                <strong className="text-white">Suéltela en el centro de otra</strong> para crear un{' '}
                <strong className="text-white">menú desplegable</strong> (le pedirá el nombre).{' '}
                <span className="text-slate-200">✏️ renombra. 👁️ oculta.</span>
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingLayout}
                  onClick={() => persistLayout(draftLayout)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingLayout ? 'Guardando...' : 'Guardar'}
                </button>
                <button
                  type="button"
                  onClick={() => { setIsEditingMenu(false); setDraftLayout(null); }}
                  className="py-1.5 px-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                  title="Restaurar menú original"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto py-2 px-1.5 sidebar-scroll space-y-1">
              {draftLayout.nodes.map((node, rIdx) => {
                const targetKey = node.type === 'folder' ? `f:${node.id}` : `i:${node.href}`;
                const hint = dropHint?.targetKey === targetKey ? dropHint.zone : null;
                const dropCls =
                  hint === 'top'
                    ? 'border-t-2 border-[#c8e64c]'
                    : hint === 'bottom'
                      ? 'border-b-2 border-[#c8e64c]'
                      : hint === 'center'
                        ? 'ring-2 ring-[#c8e64c] bg-[#c8e64c]/15 rounded-lg'
                        : '';

                if (node.type === 'item') {
                  const item = itemByHref.get(node.href);
                  if (!item) return null;
                  const isHidden = draftLayout.hiddenHrefs.includes(node.href);
                  const label = draftLayout.customLabels[node.href] || item.name;

                  return (
                    <div
                      key={node.href}
                      draggable
                      onDragStart={() => setDragPayload({ kind: 'root-item', href: node.href })}
                      onDragEnd={() => { setDragPayload(null); setDropHint(null); }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        const z = computeZone(e, dragPayload?.kind !== 'folder');
                        setDropHint({ targetKey, zone: z });
                      }}
                      onDragLeave={() => setDropHint(null)}
                      onDrop={(e) => handleDropOnRoot(e, rIdx)}
                      className={`flex items-center gap-1 px-1.5 py-1.5 rounded-lg hover:bg-white/5 cursor-grab active:cursor-grabbing ${dropCls} ${isHidden ? 'opacity-45' : ''}`}
                    >
                      <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <item.icon className="w-4 h-4 text-slate-300 shrink-0" />
                      <span className={`text-xs font-medium flex-1 truncate ${isHidden ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                        {label}
                      </span>
                      <button
                        type="button"
                        onClick={() => renameDraftItem(node.href, label)}
                        className="p-0.5 text-slate-400 hover:text-white"
                        title="Renombrar"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleDraftHidden(node.href)}
                        className={`p-0.5 ${isHidden ? 'text-rose-400 hover:text-rose-300' : 'text-slate-400 hover:text-white'}`}
                        title={isHidden ? 'Mostrar opción' : 'Ocultar opción'}
                      >
                        {isHidden ? <Ban className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={rIdx === 0}
                        onClick={() => moveRootNode(rIdx, -1)}
                        className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                        title="Subir"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={rIdx === draftLayout.nodes.length - 1}
                        onClick={() => moveRootNode(rIdx, 1)}
                        className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                        title="Bajar"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                }

                // Carpeta en modo edición
                return (
                  <div key={node.id} className="space-y-0.5 pt-1">
                    <div
                      draggable
                      onDragStart={() => setDragPayload({ kind: 'folder', folderId: node.id })}
                      onDragEnd={() => { setDragPayload(null); setDropHint(null); }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        const z = computeZone(e, dragPayload?.kind !== 'folder');
                        setDropHint({ targetKey, zone: z });
                      }}
                      onDragLeave={() => setDropHint(null)}
                      onDrop={(e) => handleDropOnRoot(e, rIdx)}
                      className={`flex items-center gap-1 px-1.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 cursor-grab active:cursor-grabbing ${dropCls}`}
                    >
                      <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <Folder className="w-4 h-4 text-[#c8e64c] shrink-0" />
                      <span className="text-xs font-extrabold text-[#c8e64c] flex-1 truncate">
                        {node.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => renameDraftFolder(node.id, node.name)}
                        className="p-0.5 text-slate-400 hover:text-white"
                        title="Renombrar carpeta"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDraftFolder(node.id)}
                        className="p-0.5 text-slate-400 hover:text-rose-400"
                        title="Desagrupar carpeta"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={rIdx === 0}
                        onClick={() => moveRootNode(rIdx, -1)}
                        className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                        title="Subir carpeta"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={rIdx === draftLayout.nodes.length - 1}
                        onClick={() => moveRootNode(rIdx, 1)}
                        className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                        title="Bajar carpeta"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Ítems dentro de la carpeta */}
                    <div className="pl-3 space-y-0.5">
                      {node.items.map((href, iIdx) => {
                        const item = itemByHref.get(href);
                        if (!item) return null;
                        const isHidden = draftLayout.hiddenHrefs.includes(href);
                        const label = draftLayout.customLabels[href] || item.name;
                        const subKey = `fi:${node.id}:${href}`;
                        const subHint = dropHint?.targetKey === subKey ? dropHint.zone : null;
                        const subDropCls =
                          subHint === 'top'
                            ? 'border-t-2 border-[#c8e64c]'
                            : subHint === 'bottom'
                              ? 'border-b-2 border-[#c8e64c]'
                              : '';

                        return (
                          <div
                            key={href}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setDragPayload({ kind: 'folder-item', href, folderId: node.id });
                            }}
                            onDragEnd={() => { setDragPayload(null); setDropHint(null); }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const z = computeZone(e, false);
                              setDropHint({ targetKey: subKey, zone: z });
                            }}
                            onDragLeave={() => setDropHint(null)}
                            onDrop={(e) => handleDropOnFolderItem(e, node.id, iIdx)}
                            className={`flex items-center gap-1 px-1 py-1 rounded hover:bg-white/5 cursor-grab active:cursor-grabbing ${subDropCls} ${isHidden ? 'opacity-45' : ''}`}
                          >
                            <GripVertical className="w-3 h-3 text-slate-600 shrink-0" />
                            <item.icon className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                            <span className={`text-[11px] font-medium flex-1 truncate ${isHidden ? 'line-through text-slate-400' : 'text-slate-200'}`}>
                              {label}
                            </span>
                            <button
                              type="button"
                              onClick={() => renameDraftItem(href, label)}
                              className="p-0.5 text-slate-400 hover:text-white"
                              title="Renombrar"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleDraftHidden(href)}
                              className={`p-0.5 ${isHidden ? 'text-rose-400 hover:text-rose-300' : 'text-slate-400 hover:text-white'}`}
                              title={isHidden ? 'Mostrar' : 'Ocultar'}
                            >
                              {isHidden ? <Ban className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => ejectItemFromFolder(node.id, href)}
                              className="p-0.5 text-slate-400 hover:text-[#c8e64c]"
                              title="Sacar de la carpeta"
                            >
                              <ArrowUpLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={iIdx === 0}
                              onClick={() => moveItemInFolder(node.id, iIdx, -1)}
                              className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                            >
                              <ChevronUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={iIdx === node.items.length - 1}
                              onClick={() => moveItemInFolder(node.id, iIdx, 1)}
                              className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                            >
                              <ChevronDown className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </nav>
          </div>
        ) : (
          /* MENÚ NORMAL (CON CARPETAS DESPLEGABLES Y BURBUJAS POR USUARIO) */
          <nav className="flex-1 overflow-y-auto py-4 sidebar-scroll">
            <ul className="space-y-1">
              {applyConfigToAseo
                ? effectiveLayout.nodes.map((node) => {
                    if (node.type === 'item') {
                      return renderNormalItem(node.href, false);
                    }
                    const visibleInFolder = node.items.filter((h) => {
                      if (!itemByHref.has(h)) return false;
                      if (!isDevMode && effectiveLayout.hiddenHrefs.includes(h)) return false;
                      return true;
                    });
                    if (visibleInFolder.length === 0 && !isDevMode) return null;
                    const isOpen = Boolean(openFolders[node.id]);
                    const folderUnread = visibleInFolder.reduce((acc, h) => acc + getUnreadBadgeCount(h), 0);

                    return (
                      <li key={node.id} className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => setOpenFolders((prev) => ({ ...prev, [node.id]: !isOpen }))}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-left hover:bg-white/5 text-slate-200 hover:text-[#c8e64c] transition-colors"
                        >
                          {isOpen ? (
                            <FolderOpen className="w-4 h-4 text-[#c8e64c] shrink-0" />
                          ) : (
                            <Folder className="w-4 h-4 text-[#c8e64c]/80 shrink-0" />
                          )}
                          <span className="text-xs font-extrabold tracking-wide flex-1 truncate text-[#c8e64c]">
                            {node.name}
                          </span>
                          {!isOpen && folderUnread > 0 && (
                            <span className="inline-flex items-center justify-center min-w-[18px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black animate-pulse">
                              {folderUnread > 99 ? '99+' : folderUnread}
                            </span>
                          )}
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                        </button>

                        {isOpen && (
                          <ul className="space-y-0.5 mt-0.5 border-l border-white/10 ml-5">
                            {visibleInFolder.map((h) => renderNormalItem(h, true))}
                          </ul>
                        )}
                      </li>
                    );
                  })
                : activeMenu.map((item) => renderNormalItem(item.href, false))}
            </ul>
          </nav>
        )}

        <div className="p-4 bg-[#111827] border-t border-white/10 shrink-0">
          <Link href="/" className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors">
            <Home className="w-4 h-4" /> Volver al Inicio
          </Link>
        </div>

        <style jsx global>{`
          .sidebar-scroll::-webkit-scrollbar {
            width: 8px;
          }
          .sidebar-scroll::-webkit-scrollbar-track {
            background: #0f172a;
          }
          .sidebar-scroll::-webkit-scrollbar-thumb {
            background: #475569;
            border-radius: 10px;
            border: 2px solid #0f172a;
          }
          .sidebar-scroll::-webkit-scrollbar-thumb:hover {
            background: #64748b;
          }
        `}</style>
      </aside>

      <DevModeModal
        isOpen={devModalOpen}
        isDevMode={isDevMode}
        initialSearch={devInitialSearch}
        menuItems={fullMenuAseo.map((m) => ({ name: m.name, href: m.href }))}
        menuConfig={modalCompatConfig}
        onClose={() => {
          setDevModalOpen(false);
          setDevInitialSearch('');
        }}
        onStartInlineMenuEdit={() => startEditingMenu()}
        onUnlock={() => {
          setIsDevMode(true);
          setDevModalOpen(true);
          try { sessionStorage.setItem('dev_god_mode', '1'); } catch {}
        }}
        onLock={() => {
          setIsDevMode(false);
          setIsEditingMenu(false);
          setDraftLayout(null);
          try { sessionStorage.removeItem('dev_god_mode'); } catch {}
        }}
        onSaveMenuConfig={handleSaveFromModal}
        onResetSeenNotifs={() => {
          if (!userKey) return;
          setSeenMap({});
          try { localStorage.removeItem(`sidebar_seen_notifs_${userKey}`); } catch {}
        }}
      />
    </>
  );
}
