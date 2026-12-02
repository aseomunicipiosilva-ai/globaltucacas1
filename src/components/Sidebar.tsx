'use client';
import { useState, useEffect, useCallback } from 'react';
import { Home, Radio, Search, FileText, FlaskConical, Wrench, UserPlus, Users, FileSpreadsheet, History, Award, Clock, Building2, AlertTriangle, Handshake, LayoutDashboard, Mail, User, PieChart, Truck, Inbox, Calculator, Briefcase, Landmark, BookOpen, Car, Map, Bus, TreePine, ShieldAlert, DollarSign, Wallet, FileCheck, Package, ShoppingCart, Target, BarChart3, ClipboardCheck, Smartphone, Compass } from 'lucide-react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

interface NotifInfo {
  count: number;
  signature: string;
}

interface SeenRecord {
  seenCount: number;
  signature: string;
}

const toIsoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function Sidebar() {
  const pathname = usePathname();
  const isAdminPath = pathname.startsWith('/admin') || pathname.startsWith('/audit');

  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isCajero, setIsCajero] = useState(false);
  const [userKey, setUserKey] = useState<string>('');
  const [notifMap, setNotifMap] = useState<Record<string, NotifInfo>>({});
  const [seenMap, setSeenMap] = useState<Record<string, SeenRecord>>({});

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

      if (userData.rol === 'Administrador' || userData.rol === 'SuperAdmin' || user === 'Administrador' || user === 'dzara') {
        setIsSuperAdmin(true);
      }
      if (userData.rol === 'Cajero' || userData.rol === 'Taquilla' || (userData.rol && userData.rol.includes('Taquilla')) || (userData.rol && userData.rol.includes('Cajero')) || (userData.rol && userData.rol.includes('Operador'))) {
        setIsCajero(true);
      }
    } catch {}
  }, []);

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
        supabase.from('servicios_especiales').select('id, tipo, estado, codigo').eq('estado', 'Pendiente').order('id', { ascending: false }).limit(100),
      ]);

      const next: Record<string, NotifInfo> = {};

      // 1. Jornadas de Campo: alerta HOY y MAÑANA si tienen actividad y faltan analistas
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

      // 2. Pre-registros WEB pendientes
      const preCount = preRegRes.count || 0;
      const preTopId = preRegRes.data?.[0]?.id ?? '';
      next['/admin/pre-registros'] = {
        count: preCount,
        signature: `${preCount}:${preTopId}`,
      };

      // 3. Conciliación Bancaria (pagos Por Verificar)
      const pagosCount = pagosRes.count || 0;
      const pagosTopId = pagosRes.data?.[0]?.id ?? '';
      next['/admin/caja/conciliacion'] = {
        count: pagosCount,
        signature: `${pagosCount}:${pagosTopId}`,
      };

      // 4. Buzón de Solicitudes (reclamos Pendiente)
      const recCount = reclamosRes.count || 0;
      const recTopId = reclamosRes.data?.[0]?.id ?? '';
      next['/admin/buzon'] = {
        count: recCount,
        signature: `${recCount}:${recTopId}`,
      };

      // 5. Servicios Especiales y Extraordinarios pendientes (excluyendo registros internos CALL-/VJ-)
      const servList = ((servRes.data as any[]) || []).filter((s) => {
        const cod = String(s.codigo || '').toUpperCase();
        return !cod.startsWith('CALL-') && !cod.startsWith('VJ-');
      });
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

  // Al entrar a una ruta, marcar automáticamente como vista para el usuario conectado
  useEffect(() => {
    if (!userKey) return;
    Object.keys(notifMap).forEach((href) => {
      const baseHref = href.split('?')[0];
      if (pathname === href || pathname === baseHref) {
        markRouteSeen(href);
      }
    });
  }, [pathname, userKey, notifMap, markRouteSeen]);

  const getUnreadBadgeCount = (href: string): number => {
    const info = notifMap[href];
    if (!info || info.count <= 0) return 0;
    const baseHref = href.split('?')[0];
    if (pathname === href || pathname === baseHref) return 0;
    const seen = seenMap[href];
    if (seen && seen.signature === info.signature) return 0;
    return info.count;
  };

  if (!isAdminPath) {
    return null;
  }

  const isRecaudacion = pathname.startsWith('/admin/recaudacion');
  const isAdministracion = pathname.startsWith('/admin/administracion');

  let baseMenuAseo = [
    { icon: Home, name: 'Inicio Aseo', href: '/admin' },
    ...(isSuperAdmin ? [{ icon: PieChart, name: 'Administrativo', href: '/admin/administrativo' }] : []),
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
  ];

  if (isCajero) {
    const permitidos = [
      '/admin',
      '/admin/tarifas',
      '/admin/censo',
      '/admin/contribuyentes',
      '/admin/condominios-cob',
      '/admin/caja',
      '/admin/estado-cuenta',
      '/admin/certificados',
      '/admin/historial-documentos',
      '/admin/buzon',
      '/admin/denuncias',
      '/admin/rutas',
      '/admin/servicios-especiales?tab=especial',
      '/admin/servicios-especiales?tab=extraordinario',
      '/admin/reportes',
      '/admin/correos',
      '/cobro-movil',
      '/admin/plan-accion'
    ];
    baseMenuAseo = baseMenuAseo.filter(item => permitidos.some(p => item.href.startsWith(p.split('?')[0])));
  }

  const menuAseo = baseMenuAseo;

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

  let activeMenu = menuAseo;
  let title = 'Aseo Urbano';

  if (isRecaudacion) {
    activeMenu = menuRecaudacion;
    title = 'Hacienda Municipal';
  } else if (isAdministracion) {
    activeMenu = menuAdministracion;
    title = 'Administración Interna';
  }

  return (
    <aside className="w-64 bg-[#111827] h-screen text-slate-300 flex flex-col fixed left-0 top-0 z-50">
      <div className="flex items-center justify-center border-b border-white/10 bg-[#111827] px-4 py-4">
        <img
          src="/logos/logo_global_rec.png"
          alt="Global Rec"
          className="w-40 max-w-full h-auto object-contain"
          style={{ filter: 'brightness(0) invert(1)' }}
        />
      </div>
      <div className="p-4 bg-[#111827] border-b border-white/10 text-sm text-[#c8e64c] text-center uppercase tracking-wider font-semibold">
        {title}
      </div>
      <nav className="flex-1 overflow-y-auto py-4 sidebar-scroll">
        <ul className="space-y-1">
          {activeMenu.map((item) => {
            const unread = getUnreadBadgeCount(item.href);
            return (
              <li key={item.name}>
                <Link
                  href={item.href}
                  onClick={() => markRouteSeen(item.href)}
                  className={`flex items-center gap-3 px-4 py-2 hover:bg-white/5 hover:text-[#c8e64c] transition-colors ${pathname === item.href ? 'bg-white/10 text-[#c8e64c] border-l-4 border-[#c8e64c]' : ''}`}
                >
                  <item.icon className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-medium flex-1 truncate">{item.name}</span>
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
          })}
        </ul>
      </nav>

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
  );
}
