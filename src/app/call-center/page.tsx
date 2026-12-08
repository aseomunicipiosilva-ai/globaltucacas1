'use client';

import { useEffect, useState, useMemo } from 'react';
import {
  Phone,
  PhoneCall,
  CheckCircle2,
  XCircle,
  Bell,
  Calendar,
  Sparkles,
  Trophy,
  Target,
  LogOut,
  RefreshCw,
  Search,
  Lock,
  Eye,
  EyeOff,
  Clock,
  MessageSquare,
  Heart,
  Flame,
  X,
  User
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';

interface MorosoItem {
  identidad: string;
  contribuyente: string;
  telefono: string;
  correo?: string;
  direccion?: string;
  sector?: string;
  clasificacion?: string;
  actividad?: string;
  cod_cont?: string;
  inmueble?: string;
  mmv_mes?: number;
  saldo_favor_bs?: number;
  recibosPendientes: number;
  deudaTotal: number;
  mesMasAntiguo: string;
  recibos?: { referencia: string; emision: string; estado: string; monto: number }[];
}

interface LlamadaItem {
  id: any;
  fecha: string;
  created_at: string;
  identidad: string;
  contribuyente: string;
  monto: number;
  estado: string;
  creado_por: string;
  notasParsed: {
    contacto_efectivo?: boolean;
    logro_pago?: boolean;
    telefono?: string;
    monto_compromiso?: number;
    fecha_compromiso?: string | null;
    fecha_proximo_contacto?: string | null;
    motivo_no_pago?: string;
    metodo_pago?: string;
    observaciones?: string;
    analista?: string;
  };
}

const MENSAJES_APOYO = [
  'Cada llamada te acerca a tu meta del mes. ¡Tu constancia hace la diferencia!',
  '¡Excelente energía! Un buen seguimiento hoy se convierte en un cobro exitoso mañana.',
  '¡Tú puedes lograrlo! Mantén el enfoque en tus compromisos agendados y verás los resultados.',
  'Cada conversación suma. ¡Sigue adelante, estás haciendo un gran trabajo por el Municipio Silva!',
];

const MENSAJES_FELICITACION = [
  '¡FELICITACIONES! 🎉 ¡Excelente gestión de cobranza! Cada cobro logrado fortalece el servicio municipal.',
  '¡BRILLANTE TRABAJO! 🏆 ¡Cobro concretado con éxito! Sigue con ese ritmo imparable.',
  '¡ASÍ SE HACE! 🌟 ¡Otro contribuyente al día gracias a tu dedicación! Estás cada vez más cerca de tu meta.',
];

const MOTIVOS_RAPIDOS = [
  'No contestó la llamada',
  'Teléfono apagado / fuera de servicio',
  'Prometió pagar en quincena',
  'Solicita revisar monto o convenio',
  'Pidió que le devuelvan la llamada',
  'Número equivocado / sin respuesta',
];

const fmtBs = (n: number) =>
  'Bs. ' + (Number(n) || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const getWhatsAppUrl = (telefono?: string, contribuyente?: string, deudaTotal?: number, recibosPendientes?: number) => {
  if (!telefono || telefono === '—') return '';
  let digits = telefono.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = '58' + digits.slice(1);
  else if (!digits.startsWith('58')) digits = '58' + digits;

  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  const cantTxt = recibosPendientes && recibosPendientes > 0
    ? `${recibosPendientes} recibo(s) pendiente(s) por un total de ${fmtBs(deudaTotal || 0)}`
    : `un saldo pendiente de ${fmtBs(deudaTotal || 0)}`;

  const texto =
    `${saludo}, estimado(a) ${contribuyente || 'contribuyente'}. Reciba un cordial saludo de parte de la Alcaldía del Municipio Silva — ISMA (Servicio de Aseo Urbano).\n\n` +
    `Nos comunicamos muy respetuosamente para recordarle que su cuenta presenta ${cantTxt}. ` +
    `Agradecemos enormemente su colaboración para ponerse al día a través de nuestras oficinas de recaudación o mediante el portal web, ya que su pago contribuye directamente a mantener limpio y en mejores condiciones nuestro municipio.\n\n` +
    `Quedamos a su entera disposición para cualquier consulta o apoyo que necesite. ¡Muchas gracias y que tenga un excelente día!`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(texto)}`;
};

const normUser = (s: string) => (s || '').replace(/^[A-Z]-/, '').trim().toLowerCase();

export default function CallCenterOperadorPage() {
  // Autenticación del operador
  const [isAuth, setIsAuth] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginUser, setLoginUser] = useState('');
  const [loginClave, setLoginClave] = useState('');
  const [showClave, setShowClave] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [operador, setOperador] = useState<{ usuario: string; nombre: string; rol: string } | null>(null);

  // Datos del operador
  const [loadingData, setLoadingData] = useState(false);
  const [misMorosos, setMisMorosos] = useState<MorosoItem[]>([]);
  const [misLlamadas, setMisLlamadas] = useState<LlamadaItem[]>([]);
  const [recaudadoMesBs, setRecaudadoMesBs] = useState(0);
  const [usuariosPagaronMes, setUsuariosPagaronMes] = useState(0);
  const [metaLlamadasDiarias, setMetaLlamadasDiarias] = useState(30);
  const [metaCobranzaMensual, setMetaCobranzaMensual] = useState(0);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'cartera' | 'recordatorios' | 'historial'>('cartera');

  // Modal de registro de llamada
  const [callTarget, setCallTarget] = useState<MorosoItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<MorosoItem | null>(null);
  const [contactoEfectivo, setContactoEfectivo] = useState(true);
  const [pagoLogrado, setPagoLogrado] = useState<'si' | 'no'>('si');
  const [metodoPagoCall, setMetodoPagoCall] = useState<'Transferencia' | 'Pago por Débito' | 'Transferencia Web'>('Transferencia');
  const [mesesAPagar, setMesesAPagar] = useState<number>(1);
  const [montoPagado, setMontoPagado] = useState('');
  const [notaMotivo, setNotaMotivo] = useState('');
  const [fechaVolverLlamar, setFechaVolverLlamar] = useState('');
  const [savingCall, setSavingCall] = useState(false);

  // Celebración / Felicitaciones al lograr cobro
  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);

  const todayStr = new Date().toISOString().split('T')[0];
  const monthPrefix = todayStr.slice(0, 7); // YYYY-MM

  // 1. Verificar sesión guardada
  useEffect(() => {
    try {
      const saved = localStorage.getItem('call_center_op_auth');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.usuario) {
          setOperador(parsed);
          setIsAuth(true);
        }
      }
    } catch { }
    setAuthLoading(false);
  }, []);

  // 2. Login contra trabajadores
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const uClean = loginUser.trim();
      const cClean = loginClave.trim();

      // Acceso Maestro (David Zara)
      if (uClean.toLowerCase() === 'dzara' && (cClean === 'dzara' || cClean === 'andministrador' || cClean === 'Omar..')) {
        const opData = { usuario: 'dzara', nombre: 'David Zara (Master)', rol: 'Administrador' };
        localStorage.setItem('call_center_op_auth', JSON.stringify(opData));
        setOperador(opData);
        setIsAuth(true);
        setIsLoggingIn(false);
        return;
      }

      const { data: rows } = await supabase
        .from('trabajadores')
        .select('id, nombre, usuario, clave, rol, estado')
        .ilike('usuario', uClean);

      const match = (rows || []).find(
        (t: any) => (t.usuario || '').trim().toLowerCase() === uClean.toLowerCase() && String(t.clave || '').trim() === cClean
      );

      if (!match) {
        setLoginError('Usuario o contraseña incorrectos.');
        setIsLoggingIn(false);
        return;
      }
      if (match.estado !== 'Activo') {
        setLoginError('Tu usuario se encuentra suspendido o inactivo.');
        setIsLoggingIn(false);
        return;
      }

      const opData = { usuario: match.usuario, nombre: match.nombre || match.usuario, rol: match.rol || 'Analista' };
      localStorage.setItem('call_center_op_auth', JSON.stringify(opData));
      setOperador(opData);
      setIsAuth(true);
    } catch {
      setLoginError('Error de conexión. Intente nuevamente.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('call_center_op_auth');
    setOperador(null);
    setIsAuth(false);
    setLoginClave('');
  };

  // 3. Cargar cartera asignada, metas, llamadas propias y recaudación del mes
  const cargarDatosOperador = async (op: { usuario: string; nombre: string }) => {
    setLoadingData(true);
    try {
      const uNorm = normUser(op.usuario);

      const fetchAll = async (table: string, cols: string, filterFn?: (q: any) => any, chunkSize = 1000) => {
        let all: any[] = [];
        let from = 0;
        while (true) {
          let data: any[] | null = null;
          let lastErr: any = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            let q = supabase.from(table).select(cols).range(from, from + chunkSize - 1);
            if (filterFn) q = filterFn(q);
            const res = await q;
            if (!res.error) {
              data = res.data;
              lastErr = null;
              break;
            }
            lastErr = res.error;
            await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
          }
          if (lastErr || !data || data.length === 0) break;
          all = all.concat(data);
          if (data.length < chunkSize) break;
          from += chunkSize;
        }
        return all;
      };

      const fetchPagosMes = async () => {
        const colsJson = 'id, identidad, monto, estado, created_at, monto_conciliado:detalles->>monto_conciliado, fecha_transaccion:detalles->>fecha_transaccion';
        let rows = await fetchAll(
          'pagos_reportados',
          colsJson,
          (q) => q.in('estado', ['Aprobado', 'Con Diferencia', 'Rechazado']).gte('created_at', `${monthPrefix}-01T00:00:00Z`).order('created_at', { ascending: false }),
          250
        );
        if (rows.length === 0) {
          rows = await fetchAll(
            'pagos_reportados',
            'id, identidad, monto, estado, created_at',
            (q) => q.in('estado', ['Aprobado', 'Con Diferencia', 'Rechazado']).gte('created_at', `${monthPrefix}-01T00:00:00Z`).order('created_at', { ascending: false }),
            250
          );
        }
        return rows.map((p: any) => ({
          ...p,
          detalles: {
            monto_conciliado: p.monto_conciliado,
            fecha_transaccion: p.fecha_transaccion,
          },
        }));
      };

      const [cfgRes, callsRows, facsPend, inmsAll, pagosMes, trabRes, bcvCfgRes, ajustesRes] = await Promise.all([
        supabase.from('sistema_config').select('valor').eq('id', 'call_center_config').maybeSingle(),
        fetchAll(
          'servicios_especiales',
          '*',
          (q) => q.ilike('referencia', 'CALL-%').ilike('creado_por', `%${op.usuario}%`).order('created_at', { ascending: false }),
          1000
        ),
        fetchAll('facturas', 'referencia, identidad, contribuyente, monto, emision, estado', (q) => q.in('estado', ['Pendiente', 'Abonado', 'Por Verificar'])),
        fetchAll('inmuebles', 'identidad, contribuyente, telefono, correo_electronico, direccion, sector, clasificacion, actividad_principal, cod_cont, inmueble, mmv_mes, cant_inmuebles, saldo_favor_bs, estado'),
        fetchPagosMes(),
        supabase.from('trabajadores').select('usuario, permisos').ilike('usuario', op.usuario).maybeSingle(),
        supabase.from('sistema_config').select('valor').eq('id', 'tasa_bcv_semanal').maybeSingle(),
        supabase.from('sistema_config').select('valor').eq('id', 'facturas_ajustes').maybeSingle(),
      ]);
      const callsAll = { data: callsRows };

      // Obtener tasa BCV vigente (misma tasa que usa Estado de Cuenta y Caja)
      let tasaBcvActual = parseFloat(String(bcvCfgRes.data?.valor || '0')) || 0;
      try {
        const bcvResp = await fetch('/api/bcv');
        if (bcvResp.ok) {
          const bcvJson = await bcvResp.json();
          if (bcvJson?.tcmmv && Number(bcvJson.tcmmv) > 0) tasaBcvActual = Number(bcvJson.tcmmv);
        }
      } catch { }

      let facturasAjustes: Record<string, any> = {};
      if (ajustesRes.data?.valor) {
        try {
          facturasAjustes = typeof ajustesRes.data.valor === 'string' ? JSON.parse(ajustesRes.data.valor) : ajustesRes.data.valor;
        } catch { }
      }

      // Parsear metas y asignaciones (conectado con las metas asignadas por el supervisor en Call Center y fallback a Trabajadores)
      let metas: Record<string, { llamadasDiarias: number; cobranzaBs: number }> = {};
      let asignaciones: Record<string, string> = {};
      if (cfgRes.data?.valor) {
        try {
          const parsed = typeof cfgRes.data.valor === 'string' ? JSON.parse(cfgRes.data.valor) : cfgRes.data.valor;
          metas = parsed?.metas || {};
          asignaciones = parsed?.asignaciones || {};
        } catch { }
      }

      const miMetaKey = Object.keys(metas).find((k) => normUser(k) === uNorm);
      const metaLlam = miMetaKey ? (metas[miMetaKey]?.llamadasDiarias ?? 30) : 30;
      const metaSupervisorBs = miMetaKey ? (metas[miMetaKey]?.cobranzaBs ?? 0) : 0;
      const metaTrabajadorBs = Number((trabRes.data?.permisos as any)?.meta_mensual || 0);
      setMetaLlamadasDiarias(metaLlam);
      setMetaCobranzaMensual(metaSupervisorBs > 0 ? metaSupervisorBs : metaTrabajadorBs);

      // Identidades asignadas a este operador
      const misIdsSet = new Set<string>();
      Object.entries(asignaciones).forEach(([id, userAsig]) => {
        if (normUser(userAsig) === uNorm) {
          misIdsSet.add(id.trim().toUpperCase());
        }
      });

      // Mapa completo de datos de inmuebles por identidad
      const inmInfoMap: Record<string, any> = {};
      const inmsById: Record<string, any[]> = {};
      inmsAll.forEach((i: any) => {
        if (i.estado === 'Eliminado') return;
        const k = (i.identidad || '').trim().toUpperCase();
        if (!k) return;
        if (!inmsById[k]) inmsById[k] = [];
        inmsById[k].push(i);
        const cant = parseFloat(i.cant_inmuebles || '1') || 1;
        const mmvUnit = parseFloat(i.mmv_mes || '0') || 0;
        const mmvEff = mmvUnit > 0 ? cant * mmvUnit : 0;
        if (!inmInfoMap[k]) {
          inmInfoMap[k] = { ...i, _mmvTotal: mmvEff, _saldoTotal: parseFloat(i.saldo_favor_bs || '0') || 0 };
        } else {
          inmInfoMap[k]._mmvTotal += mmvEff;
          inmInfoMap[k]._saldoTotal += parseFloat(i.saldo_favor_bs || '0') || 0;
          if (!inmInfoMap[k].telefono && i.telefono) inmInfoMap[k].telefono = i.telefono;
          if (!inmInfoMap[k].correo_electronico && i.correo_electronico) inmInfoMap[k].correo_electronico = i.correo_electronico;
        }
      });

      // Armar lista de morosos asignados a este operador con TODOS los datos del contribuyente (monto actualizado a tasa BCV vigente)
      const morMap: Record<string, MorosoItem> = {};
      facsPend.forEach((f: any) => {
        const k = (f.identidad || '').trim().toUpperCase();
        if (!k || !misIdsSet.has(k)) return;
        const info = inmInfoMap[k] || {};
        const userInms = inmsById[k] || [];

        let m = parseFloat(String(f.monto || '0').replace(/[^0-9.]/g, '')) || 0;
        const ajuste = facturasAjustes[f.referencia];
        if (ajuste) {
          if (ajuste.mmv_mes && ajuste.mmv_mes > 0 && tasaBcvActual > 0) {
            m = parseFloat((ajuste.mmv_mes * tasaBcvActual).toFixed(2));
          } else if (ajuste.monto) {
            m = parseFloat(ajuste.monto) || m;
          }
        } else if (String(f.referencia || '').startsWith('CM-') && f.estado !== 'Abonado' && tasaBcvActual > 0 && userInms.length > 0) {
          const refNorm = String(f.referencia || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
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
            const cant = parseFloat(inm.cant_inmuebles || '1') || 1;
            const mmv = parseFloat(inm.mmv_mes || '0') || 0;
            if (mmv > 0) monthlyMMV += cant * mmv;
          });
          if (monthlyMMV > 0) {
            m = parseFloat((monthlyMMV * tasaBcvActual).toFixed(2));
          }
        }

        if (!morMap[k]) {
          morMap[k] = {
            identidad: (f.identidad || '').trim(),
            contribuyente: (f.contribuyente || info.contribuyente || '').trim() || 'Sin nombre',
            telefono: info.telefono || '—',
            correo: info.correo_electronico || '—',
            direccion: info.direccion || '—',
            sector: info.sector || '—',
            clasificacion: info.clasificacion || '—',
            actividad: info.actividad_principal || '—',
            cod_cont: info.cod_cont || '—',
            inmueble: info.inmueble || '—',
            mmv_mes: info._mmvTotal || 0,
            saldo_favor_bs: info._saldoTotal || 0,
            recibosPendientes: 0,
            deudaTotal: 0,
            mesMasAntiguo: f.emision || '',
            recibos: [],
          };
        }
        morMap[k].recibosPendientes += 1;
        morMap[k].deudaTotal += m;
        morMap[k].recibos?.push({
          referencia: f.referencia || '—',
          emision: f.emision || '—',
          estado: f.estado || 'Pendiente',
          monto: m,
        });
        if (f.emision && (!morMap[k].mesMasAntiguo || f.emision < morMap[k].mesMasAntiguo)) {
          morMap[k].mesMasAntiguo = f.emision;
        }
      });
      // Descontar saldo a favor igual que el Estado de Cuenta PDF
      Object.values(morMap).forEach((mor) => {
        if ((mor.saldo_favor_bs || 0) > 0) {
          mor.deudaTotal = Math.max(0, parseFloat((mor.deudaTotal - (mor.saldo_favor_bs || 0)).toFixed(2)));
        }
      });
      setMisMorosos(Object.values(morMap).sort((a, b) => b.deudaTotal - a.deudaTotal));

      // Filtrar SOLO las llamadas de este operador
      const propias: LlamadaItem[] = (callsAll.data || [])
        .filter((l: any) => normUser(l.creado_por || '') === uNorm)
        .map((l: any) => {
          let notasParsed: any = {};
          try { notasParsed = typeof l.notas === 'string' ? JSON.parse(l.notas) : (l.notas || {}); } catch { }
          return { ...l, notasParsed };
        });
      setMisLlamadas(propias);

      // Calcular recaudación real del mes:
      // REGLA ESTRICTA: Un pago se suma a la meta SI Y SOLO SI existe una llamada registrada por este operador
      // a ese contribuyente, y el pago se realizó el mismo día o después de registrada la llamada.
      const primeraLlamadaPorId: Record<string, string> = {};
      propias.forEach((l) => {
        const k = (l.identidad || '').trim().toUpperCase();
        const fLlam = (l.fecha || (l.created_at ? l.created_at.split('T')[0] : '')).slice(0, 10);
        if (k && fLlam) {
          if (!primeraLlamadaPorId[k] || fLlam < primeraLlamadaPorId[k]) {
            primeraLlamadaPorId[k] = fLlam;
          }
        }
      });

      let recMes = 0;
      const idsYaContadosEnPagos = new Set<string>();
      pagosMes.forEach((p: any) => {
        if (p.estado === 'Rechazado') return;
        const pId = (p.identidad || '').trim().toUpperCase();
        const fechaLlamada = primeraLlamadaPorId[pId];
        if (!fechaLlamada) return; // Sin llamada registrada por este operador -> NO suma a su meta

        let det: any = {};
        try { det = typeof p.detalles === 'string' ? JSON.parse(p.detalles) : (p.detalles || {}); } catch { }
        const fechaPago = (det.fecha_transaccion || p.created_at || '').toString().slice(0, 10);
        if (fechaPago && fechaPago < fechaLlamada) return; // Pago fue ANTES de la llamada -> NO suma

        // Solo suman pagos conciliados y aprobados (Aprobado / Con Diferencia)
        const mConc = parseFloat(det.monto_conciliado);
        recMes += !isNaN(mConc) && mConc > 0 ? mConc : (parseFloat(p.monto || '0') || 0);
        idsYaContadosEnPagos.add(pId);
      });

      setUsuariosPagaronMes(idsYaContadosEnPagos.size);
      setRecaudadoMesBs(recMes);
    } catch (err) {
      console.error('Error cargando datos del operador Call Center:', err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (isAuth && operador) {
      cargarDatosOperador(operador);
    }
  }, [isAuth, operador]);

  // Última llamada por contribuyente
  const ultimaLlamadaPorId = useMemo(() => {
    const map: Record<string, LlamadaItem> = {};
    misLlamadas.forEach((l) => {
      const k = (l.identidad || '').trim().toUpperCase();
      if (k && !map[k]) map[k] = l; // misLlamadas viene ordenado desc
    });
    return map;
  }, [misLlamadas]);

  // Recordatorios activos (fecha_proximo_contacto <= hoy y su última llamada NO fue pago concretado)
  const recordatoriosHoy = useMemo(() => {
    const list: { llamada: LlamadaItem; moroso?: MorosoItem; vencido: boolean }[] = [];
    Object.entries(ultimaLlamadaPorId).forEach(([k, l]) => {
      const prox = l.notasParsed.fecha_proximo_contacto || l.notasParsed.fecha_compromiso;
      if (prox && !l.notasParsed.logro_pago && prox <= todayStr) {
        const mor = misMorosos.find((m) => m.identidad.trim().toUpperCase() === k);
        list.push({ llamada: l, moroso: mor, vencido: prox < todayStr });
      }
    });
    return list.sort((a, b) => (a.llamada.notasParsed.fecha_proximo_contacto || '').localeCompare(b.llamada.notasParsed.fecha_proximo_contacto || ''));
  }, [ultimaLlamadaPorId, misMorosos, todayStr]);

  // Próximas llamadas agendadas (incluyendo futuras)
  const llamadasAgendadas = useMemo(() => {
    const list: { llamada: LlamadaItem; moroso?: MorosoItem; fecha: string }[] = [];
    Object.entries(ultimaLlamadaPorId).forEach(([k, l]) => {
      const prox = l.notasParsed.fecha_proximo_contacto || l.notasParsed.fecha_compromiso;
      if (prox && !l.notasParsed.logro_pago) {
        const mor = misMorosos.find((m) => m.identidad.trim().toUpperCase() === k);
        list.push({ llamada: l, moroso: mor, fecha: prox });
      }
    });
    return list.sort((a, b) => a.fecha.localeCompare(b.fecha));
  }, [ultimaLlamadaPorId, misMorosos]);

  // Estadísticas del operador
  const llamadasHoy = misLlamadas.filter((l) => l.fecha === todayStr || (l.created_at && l.created_at.startsWith(todayStr)));
  const llamadasMes = misLlamadas.filter((l) => (l.fecha || l.created_at || '').startsWith(monthPrefix));
  const cobrosLogradosMes = llamadasMes.filter((l) => l.notasParsed.logro_pago === true).length;

  const pctUsuariosMeta = metaLlamadasDiarias > 0 ? Math.min(100, Math.round((usuariosPagaronMes / metaLlamadasDiarias) * 100)) : 0;
  const pctMetaMes = metaCobranzaMensual > 0 ? Math.min(100, Math.round((recaudadoMesBs / metaCobranzaMensual) * 100)) : 0;

  // Mensaje de apoyo dinámico
  const mensajeMotivacional = useMemo(() => {
    if (pctMetaMes >= 100 || pctUsuariosMeta >= 100) return '🏆 ¡META MENSUAL CUMPLIDA AL 100%! Eres un ejemplo de compromiso y excelencia. ¡Felicitaciones!';
    if (pctMetaMes >= 75 || pctUsuariosMeta >= 75) return '🚀 ¡Estás muy cerca de tu meta! Un último impulso y la superas este mes.';
    return MENSAJES_APOYO[new Date().getDate() % MENSAJES_APOYO.length];
  }, [pctMetaMes, pctUsuariosMeta]);

  const calcularMontoPorMeses = (m: MorosoItem, cantMeses: number) => {
    const recs = [...(m.recibos || [])].sort((a, b) => (a.emision || '').localeCompare(b.emision || ''));
    if (recs.length === 0) return m.deudaTotal;
    return recs.slice(0, cantMeses).reduce((s, r) => s + (Number(r.monto) || 0), 0);
  };

  const abrirModalLlamada = (m: MorosoItem) => {
    setCallTarget(m);
    setContactoEfectivo(true);
    setPagoLogrado('si');
    setMetodoPagoCall('Transferencia');
    const maxMeses = Math.max(1, m.recibosPendientes || 1);
    setMesesAPagar(maxMeses);
    setMontoPagado(calcularMontoPorMeses(m, maxMeses).toFixed(2));
    setNotaMotivo('');
    // Sugerir mañana por defecto si elige "no pagó"
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    setFechaVolverLlamar(tomorrow);
  };

  const handleRegistrarGestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operador || !callTarget) return;

    const esPago = pagoLogrado === 'si';
    if (!esPago && !notaMotivo.trim()) {
      alert('Por favor ingresa una nota indicando el motivo por el cual el contribuyente no pagó.');
      return;
    }
    if (!esPago && !fechaVolverLlamar) {
      alert('Por favor selecciona una fecha para volver a llamar al contribuyente.');
      return;
    }

    setSavingCall(true);
    try {
      const refCall = `CALL-${Date.now().toString().slice(-6)}`;
      const montoPorMeses = parseFloat(montoPagado) || calcularMontoPorMeses(callTarget, mesesAPagar);

      const obsFinal = esPago
        ? `[${metodoPagoCall} • ${mesesAPagar} mes(es)] ${notaMotivo.trim() || 'Contribuyente confirmó y realizó el pago.'}`
        : `[Compromiso: ${mesesAPagar} mes(es) • ${fmtBs(montoPorMeses)}] ${notaMotivo.trim()}`;

      const payloadNotas = {
        subtipo: 'gestion_telefonica',
        contacto_efectivo: esPago ? true : contactoEfectivo,
        logro_pago: esPago,
        metodo_pago: esPago ? metodoPagoCall : '',
        meses_a_pagar: mesesAPagar,
        telefono: callTarget.telefono === '—' ? '' : callTarget.telefono,
        monto_compromiso: montoPorMeses,
        fecha_compromiso: !esPago ? fechaVolverLlamar : null,
        fecha_proximo_contacto: !esPago ? fechaVolverLlamar : null,
        motivo_no_pago: !esPago ? notaMotivo.trim() : '',
        observaciones: obsFinal,
        analista: operador.usuario,
      };

      const { error } = await supabase.from('servicios_especiales').insert({
        tipo: 'especial',
        identidad: callTarget.identidad,
        contribuyente: callTarget.contribuyente,
        descripcion: esPago
          ? `Call Center (${operador.usuario}): PAGÓ (${metodoPagoCall}, ${mesesAPagar} mes/es) — ${notaMotivo.trim() || 'Cobro confirmado'}`
          : `Call Center (${operador.usuario}): NO PAGÓ (${mesesAPagar} mes/es) — Motivo: ${notaMotivo.trim()} | Volver a llamar: ${fechaVolverLlamar}`,
        monto: esPago ? montoPorMeses : 0,
        fecha: todayStr,
        notas: JSON.stringify(payloadNotas),
        estado: esPago ? 'Pagado' : 'Pendiente',
        referencia: refCall,
        creado_por: operador.usuario,
        origen: 'funcionario',
      });

      if (error) throw error;

      logAudit('Registro de Llamada Call Center', {
        analista: operador.usuario,
        contribuyente: callTarget.contribuyente,
        identidad: callTarget.identidad,
        logro_pago: esPago,
        fecha_proximo_contacto: !esPago ? fechaVolverLlamar : null,
        referencia: refCall,
      }, 'CALL_CENTER');

      setCallTarget(null);
      await cargarDatosOperador(operador);

      if (esPago) {
        const msg = MENSAJES_FELICITACION[Math.floor(Math.random() * MENSAJES_FELICITACION.length)];
        setCelebrationMsg(msg);
      }
    } catch (err: any) {
      alert('Error al registrar la llamada: ' + (err.message || 'Intente de nuevo'));
    } finally {
      setSavingCall(false);
    }
  };

  const morososFiltrados = useMemo(() => {
    if (!search.trim()) return misMorosos;
    const q = search.trim().toLowerCase();
    return misMorosos.filter(
      (m) =>
        m.contribuyente.toLowerCase().includes(q) ||
        m.identidad.toLowerCase().includes(q) ||
        m.telefono.toLowerCase().includes(q)
    );
  }, [misMorosos, search]);

  // ── PANTALLA DE CARGA ──
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">
        <RefreshCw className="w-6 h-6 animate-spin text-purple-400" />
      </div>
    );
  }

  // ── PANTALLA DE LOGIN DEL OPERADOR DE CALL CENTER ──
  if (!isAuth || !operador) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-purple-950/60 to-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/90 border border-purple-500/30 rounded-3xl p-8 shadow-2xl backdrop-blur">
          <div className="text-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-purple-600/30">
              <PhoneCall className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-black text-white">Call Center ISMA</h1>
            <p className="text-xs text-purple-200 mt-1">
              Portal del Operador de Cobranza • Alcaldía del Municipio Silva
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold text-center">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Usuario</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="Ingresa tu usuario"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-purple-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Contraseña</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type={showClave ? 'text' : 'password'}
                  value={loginClave}
                  onChange={(e) => setLoginClave(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-purple-500"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowClave(!showClave)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                >
                  {showClave ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-sm shadow-lg shadow-purple-600/30 transition-all disabled:opacity-50"
            >
              {isLoggingIn ? 'Verificando...' : 'Ingresar a Call Center'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ── DASHBOARD EXCLUSIVO DEL OPERADOR DE CALL CENTER ──
  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      {/* Cabecera */}
      <header className="bg-gradient-to-r from-slate-900 via-purple-950 to-indigo-950 text-white shadow-lg sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/40 flex items-center justify-center">
              <PhoneCall className="w-5 h-5 text-purple-300" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black leading-tight">Call Center • {operador.nombre}</h1>
              <p className="text-[11px] text-purple-300 font-mono">@{operador.usuario} • Alcaldía del Municipio Silva</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {recordatoriosHoy.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('recordatorios')}
                className="relative px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 animate-pulse"
              >
                <Bell className="w-4 h-4" />
                {recordatoriosHoy.length} Recordatorio{recordatoriosHoy.length > 1 ? 's' : ''}
              </button>
            )}
            <button
              type="button"
              onClick={() => cargarDatosOperador(operador)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              title="Actualizar"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Salir
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {/* BANNER MOTIVACIONAL DE APOYO */}
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white rounded-2xl p-4 shadow-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              {pctMetaMes >= 100 ? <Trophy className="w-6 h-6 text-amber-300" /> : <Sparkles className="w-6 h-6 text-amber-300" />}
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold leading-snug">{mensajeMotivacional}</p>
            </div>
          </div>
          <Heart className="w-6 h-6 text-pink-200 hidden sm:block shrink-0" />
        </div>

        {/* ALERTA DE RECORDATORIOS DE LLAMADAS DE HOY / VENCIDAS */}
        {recordatoriosHoy.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-900 font-black text-sm">
                <Bell className="w-5 h-5 text-amber-600" />
                ¡Tienes {recordatoriosHoy.length} llamada(s) de seguimiento programada(s) para HOY o vencidas!
              </div>
              <button
                type="button"
                onClick={() => setTab('recordatorios')}
                className="text-xs font-bold text-amber-800 underline hover:text-amber-950"
              >
                Ver todas
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {recordatoriosHoy.slice(0, 4).map(({ llamada, moroso, vencido }) => (
                <div
                  key={llamada.id}
                  className="bg-white border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${vencido ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                        {vencido ? 'VENCIDA' : 'HOY'} • {llamada.notasParsed.fecha_proximo_contacto}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-800 truncate mt-1">{llamada.contribuyente}</p>
                    <p className="text-[11px] text-slate-500 truncate">Motivo anterior: {llamada.notasParsed.observaciones}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      abrirModalLlamada(
                        moroso || {
                          identidad: llamada.identidad,
                          contribuyente: llamada.contribuyente,
                          telefono: llamada.notasParsed.telefono || '—',
                          recibosPendientes: 1,
                          deudaTotal: 0,
                          mesMasAntiguo: '',
                        }
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shrink-0 inline-flex items-center gap-1"
                  >
                    <Phone className="w-3.5 h-3.5" /> Llamar
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TARJETAS DE METAS DEL MES (USUARIOS QUE PAGARON + MONTO RECAUDADO) Y LLAMADAS REALIZADAS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Meta Mensual de Cobranza (Bs.) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
              <span className="flex items-center gap-1.5"><Trophy className="w-4 h-4 text-emerald-600" /> Meta Recaudación (Mes)</span>
              <span className="text-emerald-700 font-black">{pctMetaMes}%</span>
            </div>
            <div className="text-2xl font-black text-emerald-700 font-mono">{fmtBs(recaudadoMesBs)}</div>
            <div className="text-[11px] text-slate-500">
              Meta en Bs.: <strong className="text-slate-800">{metaCobranzaMensual > 0 ? fmtBs(metaCobranzaMensual) : 'Sin monto fijado'}</strong>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all" style={{ width: `${pctMetaMes}%` }} />
            </div>
          </div>

          {/* Meta Mensual de Usuarios que Pagaron */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
              <span className="flex items-center gap-1.5"><Flame className="w-4 h-4 text-purple-600" /> Meta Usuarios que Pagaron</span>
              <span className="text-purple-700 font-black">{pctUsuariosMeta}%</span>
            </div>
            <div className="text-2xl font-black text-slate-800 font-mono">
              {usuariosPagaronMes} <span className="text-sm font-semibold text-slate-400">/ {metaLlamadasDiarias} usuarios</span>
            </div>
            <div className="text-[11px] text-slate-500">
              Llamadas realizadas este mes: <strong className="text-purple-700">{llamadasMes.length}</strong> (hoy: {llamadasHoy.length})
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-purple-600 to-indigo-500 rounded-full transition-all" style={{ width: `${pctUsuariosMeta}%` }} />
            </div>
          </div>

          {/* Cartera Asignada y Llamadas Realizadas */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
              <span className="flex items-center gap-1.5"><Target className="w-4 h-4 text-rose-600" /> Cartera y Llamadas</span>
            </div>
            <div className="text-2xl font-black text-rose-700 font-mono">{misMorosos.length} <span className="text-sm font-semibold text-slate-400">por llamar</span></div>
            <div className="text-[11px] text-slate-500">
              Deuda por recuperar:{' '}
              <strong className="text-rose-700">
                {fmtBs(misMorosos.reduce((s, m) => s + m.deudaTotal, 0))}
              </strong>
            </div>
            <div className="text-[11px] text-amber-700 font-semibold">
              Seguimientos agendados: {llamadasAgendadas.length}
            </div>
          </div>
        </div>

        {/* PESTAÑAS */}
        <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-2xl p-2 shadow-xs">
          <button
            type="button"
            onClick={() => setTab('cartera')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${tab === 'cartera' ? 'bg-purple-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
          >
            <Target className="w-4 h-4" /> Usuarios por Llamar ({misMorosos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('recordatorios')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${tab === 'recordatorios' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
          >
            <Bell className="w-4 h-4" /> Recordatorios y Agenda ({llamadasAgendadas.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('historial')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${tab === 'historial' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
          >
            <Clock className="w-4 h-4" /> Mis Llamadas Registradas ({misLlamadas.length})
          </button>
        </div>

        {/* TAB 1: MI CARTERA DE USUARIOS POR LLAMAR */}
        {tab === 'cartera' && (
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Buscar contribuyente por nombre, RIF/Cédula o teléfono..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-purple-500"
                />
              </div>
              <span className="text-xs text-slate-500 font-semibold">
                {morososFiltrados.length} contribuyente(s) asignado(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 uppercase font-extrabold text-[10px]">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-3">Contribuyente / RIF</th>
                    <th className="py-3 px-3">Teléfono</th>
                    <th className="py-3 px-3 text-center">Recibos</th>
                    <th className="py-3 px-3 text-right">Monto que Debe</th>
                    <th className="py-3 px-3">Última Gestión</th>
                    <th className="py-3 px-4 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingData ? (
                    <tr><td colSpan={7} className="py-10 text-center text-slate-400">Cargando tu cartera asignada...</td></tr>
                  ) : morososFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        Aún no tienes contribuyentes morosos asignados por tu supervisor.
                      </td>
                    </tr>
                  ) : (
                    morososFiltrados.map((m, i) => {
                      const ult = ultimaLlamadaPorId[m.identidad.trim().toUpperCase()];
                      const tienePorVerificar = (m.recibos || []).some((r) => r.estado === 'Por Verificar');
                      return (
                        <tr key={m.identidad} className="hover:bg-purple-50/30 transition-colors">
                          <td className="py-3 px-4 font-mono text-slate-400">{i + 1}</td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-800">{m.contribuyente}</div>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="text-[10px] font-mono text-slate-500">{m.identidad}</span>
                              {tienePorVerificar && (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                  Pago Web / Por Verificar
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono whitespace-nowrap">
                            {m.telefono !== '—' ? (
                              <a href={`tel:${m.telefono}`} className="text-blue-700 font-bold hover:underline">
                                {m.telefono}
                              </a>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                              {m.recibosPendientes}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-black text-rose-700 whitespace-nowrap">
                            {fmtBs(m.deudaTotal)}
                          </td>
                          <td className="py-3 px-3 max-w-[200px]">
                            {ult ? (
                              <div>
                                <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${ult.notasParsed.logro_pago
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                                  }`}>
                                  {ult.notasParsed.logro_pago ? 'Pagó' : `Volver a llamar: ${ult.notasParsed.fecha_proximo_contacto || '—'}`}
                                </span>
                                <p className="text-[10px] text-slate-500 truncate mt-0.5" title={ult.notasParsed.observaciones}>
                                  {ult.notasParsed.observaciones}
                                </p>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">Sin llamadas aún</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailTarget(m)}
                                className="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                                title="Ver ficha y todos los datos del contribuyente"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => abrirModalLlamada(m)}
                                className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs"
                              >
                                <Phone className="w-3.5 h-3.5" /> Llamar / Registrar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: AGENDA Y RECORDATORIOS */}
        {tab === 'recordatorios' && (
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 bg-amber-50/70">
              <h2 className="text-sm font-black text-amber-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-amber-600" />
                Agenda de Recordatorios y Seguimientos Programados
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {llamadasAgendadas.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No tienes llamadas de seguimiento agendadas por el momento.
                </div>
              ) : (
                llamadasAgendadas.map(({ llamada, moroso, fecha }) => {
                  const esHoy = fecha === todayStr;
                  const vencida = fecha < todayStr;
                  return (
                    <div key={llamada.id} className={`p-4 flex flex-wrap items-center justify-between gap-3 ${vencida ? 'bg-rose-50/40' : esHoy ? 'bg-amber-50/50' : ''}`}>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${vencida ? 'bg-rose-100 text-rose-800' : esHoy ? 'bg-amber-200 text-amber-900' : 'bg-blue-100 text-blue-800'
                            }`}>
                            {vencida ? 'VENCIDA' : esHoy ? 'RECORDATORIO HOY' : 'PROGRAMADA'} • {fecha}
                          </span>
                          <span className="font-bold text-sm text-slate-800">{llamada.contribuyente}</span>
                          <span className="text-xs font-mono text-slate-500">({llamada.identidad})</span>
                        </div>
                        <p className="text-xs text-slate-600 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span><strong>Motivo / Nota:</strong> {llamada.notasParsed.observaciones}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          abrirModalLlamada(
                            moroso || {
                              identidad: llamada.identidad,
                              contribuyente: llamada.contribuyente,
                              telefono: llamada.notasParsed.telefono || '—',
                              recibosPendientes: 1,
                              deudaTotal: 0,
                              mesMasAntiguo: '',
                            }
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5" /> Realizar Llamada
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: HISTORIAL PERSONAL DE MIS LLAMADAS */}
        {tab === 'historial' && (
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-extrabold text-[10px]">
                    <th className="py-3 px-4">Fecha</th>
                    <th className="py-3 px-3">Contribuyente</th>
                    <th className="py-3 px-3">Resultado</th>
                    <th className="py-3 px-3">Próxima Llamada</th>
                    <th className="py-3 px-4">Nota / Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {misLlamadas.length === 0 ? (
                    <tr><td colSpan={5} className="py-10 text-center text-slate-400">Aún no has registrado llamadas.</td></tr>
                  ) : (
                    misLlamadas.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">{l.fecha}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-800">{l.contribuyente}</div>
                          <div className="text-[10px] font-mono text-slate-500">{l.identidad}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {l.notasParsed.logro_pago ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              <CheckCircle2 className="w-3 h-3" /> Pagó{l.notasParsed.metodo_pago ? ` • ${l.notasParsed.metodo_pago}` : ''} ({fmtBs(l.monto)})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                              <XCircle className="w-3 h-3" /> No pagó
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {l.notasParsed.fecha_proximo_contacto || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{l.notasParsed.observaciones || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* MODAL DE REGISTRO DE LLAMADA */}
      {callTarget && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-purple-800 to-indigo-800 text-white flex items-center justify-between">
              <div>
                <h2 className="text-base font-black flex items-center gap-2">
                  <PhoneCall className="w-5 h-5 text-emerald-300" /> Registrar Resultado de Llamada
                </h2>
                <p className="text-xs text-purple-200 mt-0.5">
                  {callTarget.contribuyente} ({callTarget.identidad}) • Deuda: <strong>{fmtBs(callTarget.deudaTotal)}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setCallTarget(null)} className="p-1 rounded-lg hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Opciones destacadas en alto: WhatsApp Grande y Llamada Telefónica */}
            {callTarget.telefono && callTarget.telefono !== '—' && (
              <div className="px-6 py-4 bg-gradient-to-r from-emerald-50 to-teal-50 border-b border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold uppercase text-emerald-900">Contactar ahora al contribuyente</span>
                  <span className="font-mono font-black text-emerald-800">{callTarget.telefono}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={getWhatsAppUrl(callTarget.telefono, callTarget.contribuyente, callTarget.deudaTotal, callTarget.recibosPendientes)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-600/25 transition-all"
                  >
                    <MessageSquare className="w-5 h-5" /> WhatsApp (Mensaje / Llamar)
                  </a>
                  <a
                    href={`tel:${callTarget.telefono}`}
                    className="w-full py-3.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-blue-600/25 transition-all"
                  >
                    <Phone className="w-5 h-5" /> Llamada Telefónica
                  </a>
                </div>
              </div>
            )}

            {/* Indicador de % de Metas dentro del modal */}
            <div className="px-6 py-2.5 bg-purple-50 border-b border-purple-200/80 grid grid-cols-2 gap-3 text-[11px]">
              <div>
                <div className="flex items-center justify-between font-bold text-emerald-800 mb-1">
                  <span>Meta del Mes (Cobranza)</span>
                  <span className="font-mono font-black">{pctMetaMes}%</span>
                </div>
                <div className="w-full bg-emerald-200/70 rounded-full h-1.5 overflow-hidden">
                  <div className="h-full bg-emerald-600 rounded-full transition-all" style={{ width: `${pctMetaMes}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between font-bold text-purple-800 mb-1">
                  <span>Usuarios Pagaron ({usuariosPagaronMes}/{metaLlamadasDiarias})</span>
                  <span className="font-mono font-black">{pctUsuariosMeta}%</span>
                </div>
                <div className="w-full bg-purple-200/70 rounded-full h-1.5 overflow-hidden">
                  <div className="h-full bg-purple-600 rounded-full transition-all" style={{ width: `${pctUsuariosMeta}%` }} />
                </div>
              </div>
            </div>

            <form onSubmit={handleRegistrarGestion} className="p-6 space-y-4">
              {/* Selector de cuántos meses va a pagar el contribuyente */}
              {callTarget.recibosPendientes > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-slate-700 uppercase">¿Cuántos meses va a pagar?</span>
                    <span className="font-mono font-black text-emerald-700">
                      {fmtBs(parseFloat(montoPagado) || calcularMontoPorMeses(callTarget, mesesAPagar))}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from({ length: Math.min(callTarget.recibosPendientes, 12) }, (_, idx) => idx + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setMesesAPagar(n);
                          setMontoPagado(calcularMontoPorMeses(callTarget, n).toFixed(2));
                        }}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                          mesesAPagar === n
                            ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {n === callTarget.recibosPendientes ? `Todos (${n})` : `${n} ${n === 1 ? 'mes' : 'meses'}`}
                      </button>
                    ))}
                    {callTarget.recibosPendientes > 12 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMesesAPagar(callTarget.recibosPendientes);
                          setMontoPagado(calcularMontoPorMeses(callTarget, callTarget.recibosPendientes).toFixed(2));
                        }}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                          mesesAPagar === callTarget.recibosPendientes
                            ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Todos ({callTarget.recibosPendientes})
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Este monto ({mesesAPagar} {mesesAPagar === 1 ? 'mes' : 'meses'}) es el que se acreditará a tu meta cuando el contribuyente realice el pago.
                  </p>
                </div>
              )}

              {/* Pregunta principal: ¿Pagó o No pagó? */}
              <div>
                <label className="block text-xs font-extrabold text-slate-700 uppercase mb-2">
                  ¿Logró que el contribuyente pagara? *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPagoLogrado('si')}
                    className={`p-3.5 rounded-2xl border-2 font-black text-xs flex flex-col items-center gap-1 transition-all ${pagoLogrado === 'si'
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                  >
                    <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                    SÍ, PAGÓ
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagoLogrado('no')}
                    className={`p-3.5 rounded-2xl border-2 font-black text-xs flex flex-col items-center gap-1 transition-all ${pagoLogrado === 'no'
                      ? 'border-amber-500 bg-amber-50 text-amber-900 shadow-sm'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                  >
                    <XCircle className="w-6 h-6 text-amber-600" />
                    NO PAGÓ (AGENDAR)
                  </button>
                </div>
              </div>

              {pagoLogrado === 'si' ? (
                <div className="space-y-3 bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4">
                  <div>
                    <label className="block text-xs font-bold text-emerald-900 mb-1.5">¿Cómo realizó el pago? *</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['Transferencia', 'Pago por Débito', 'Transferencia Web'] as const).map((met) => (
                        <button
                          key={met}
                          type="button"
                          onClick={() => setMetodoPagoCall(met)}
                          className={`py-2 px-2 rounded-xl border-2 text-[11px] font-black transition-all ${
                            metodoPagoCall === met
                              ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                              : 'border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-50'
                          }`}
                        >
                          {met}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-emerald-900 mb-1">Monto Pagado / Cobrado (Bs.)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={montoPagado}
                      onChange={(e) => setMontoPagado(e.target.value)}
                      className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-sm font-mono font-bold text-emerald-800 outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-emerald-900 mb-1">Nota opcional (ej. referencia o método)</label>
                    <input
                      type="text"
                      value={notaMotivo}
                      onChange={(e) => setNotaMotivo(e.target.value)}
                      placeholder="Ej. Pagó por transferencia Banesco / Punto de Venta"
                      className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-xs outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3 bg-amber-50/70 border border-amber-200 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900">¿Logró hablar con el contribuyente?</span>
                    <div className="flex items-center gap-2 text-xs">
                      <label className="inline-flex items-center gap-1 cursor-pointer font-semibold">
                        <input type="radio" checked={contactoEfectivo} onChange={() => setContactoEfectivo(true)} /> Sí atendió
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer font-semibold">
                        <input type="radio" checked={!contactoEfectivo} onChange={() => setContactoEfectivo(false)} /> No contestó
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-amber-900 mb-1">Motivo por el cual no pagó *</label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {MOTIVOS_RAPIDOS.map((mot) => (
                        <button
                          key={mot}
                          type="button"
                          onClick={() => setNotaMotivo(mot)}
                          className="text-[10px] px-2 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-semibold"
                        >
                          {mot}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={3}
                      value={notaMotivo}
                      onChange={(e) => setNotaMotivo(e.target.value)}
                      placeholder="Escribe detalladamente el motivo expresado por el contribuyente..."
                      className="w-full bg-white border border-amber-300 rounded-xl p-2.5 text-xs outline-none focus:border-amber-600"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-amber-900 mb-1">
                      Fecha para volver a llamar (activar recordatorio) *
                    </label>
                    <input
                      type="date"
                      min={todayStr}
                      value={fechaVolverLlamar}
                      onChange={(e) => setFechaVolverLlamar(e.target.value)}
                      className="w-full bg-white border border-amber-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-amber-600"
                      required
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCallTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCall}
                  className={`px-5 py-2 rounded-xl text-white text-xs font-black shadow-sm disabled:opacity-50 ${pagoLogrado === 'si' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-purple-600 hover:bg-purple-700'
                    }`}
                >
                  {savingCall ? 'Guardando...' : pagoLogrado === 'si' ? 'Confirmar Pago Logrado 🎉' : 'Guardar Nota y Recordatorio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE FICHA COMPLETA DEL CONTRIBUYENTE (OJITO) */}
      {detailTarget && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-50" onClick={() => setDetailTarget(null)}>
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-black flex items-center gap-2">
                  <Eye className="w-5 h-5 text-sky-300" /> Ficha del Contribuyente
                </h2>
                <p className="text-xs text-sky-200 mt-0.5 font-mono">
                  {detailTarget.identidad} • Cód: {detailTarget.cod_cont || '—'} • Inmueble: {detailTarget.inmueble || '—'}
                </p>
              </div>
              <button type="button" onClick={() => setDetailTarget(null)} className="p-1.5 rounded-lg hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Acciones destacadas en alto: Botón grande de WhatsApp y Llamada */}
              {detailTarget.telefono && detailTarget.telefono !== '—' && (
                <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border-2 border-emerald-300 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase text-emerald-900">Contacto Directo con el Contribuyente</span>
                    <span className="font-mono font-black text-emerald-800 text-sm">{detailTarget.telefono}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <a
                      href={getWhatsAppUrl(detailTarget.telefono, detailTarget.contribuyente, detailTarget.deudaTotal, detailTarget.recibosPendientes)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-600/25 transition-all"
                    >
                      <MessageSquare className="w-5 h-5" /> Enviar Cobro por WhatsApp
                    </a>
                    <a
                      href={`tel:${detailTarget.telefono}`}
                      className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-blue-600/25 transition-all"
                    >
                      <Phone className="w-5 h-5" /> Llamar por Teléfono
                    </a>
                  </div>
                </div>
              )}

              {/* Datos principales */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Contribuyente / Razón Social</span>
                  <span className="text-sm font-black text-slate-800">{detailTarget.contribuyente}</span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Teléfono</span>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-sm font-mono font-bold text-slate-800">{detailTarget.telefono || '—'}</span>
                    {detailTarget.telefono && detailTarget.telefono !== '—' && (
                      <div className="flex items-center gap-1.5">
                        <a href={`tel:${detailTarget.telefono}`} className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px] hover:bg-blue-200">
                          Llamar
                        </a>
                        <a
                          href={getWhatsAppUrl(detailTarget.telefono, detailTarget.contribuyente, detailTarget.deudaTotal)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10px] hover:bg-emerald-700 inline-flex items-center gap-1"
                        >
                          <MessageSquare className="w-3 h-3" /> WhatsApp
                        </a>
                      </div>
                    )}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Correo Electrónico</span>
                  <span className="text-xs font-semibold text-slate-800 break-all">{detailTarget.correo || '—'}</span>
                </div>
                <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Dirección / Sector</span>
                  <span className="text-xs font-medium text-slate-700">
                    {detailTarget.direccion || '—'}
                    {detailTarget.sector && detailTarget.sector !== '—' ? ` (Sector: ${detailTarget.sector})` : ''}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Clasificación / Actividad</span>
                  <span className="font-bold text-slate-800 block">{detailTarget.clasificacion || '—'}</span>
                  <span className="text-[11px] text-slate-500">{detailTarget.actividad || '—'}</span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Tarifa Mensual</span>
                    <span className="text-sm font-mono font-black text-slate-800">{detailTarget.mmv_mes || 0} MMV</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase text-emerald-600 block">Saldo a Favor</span>
                    <span className="text-sm font-mono font-black text-emerald-700">{fmtBs(detailTarget.saldo_favor_bs || 0)}</span>
                  </div>
                </div>
              </div>

              {/* Desglose de recibos pendientes */}
              <div className="border border-rose-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
                  <span className="font-black text-rose-900">
                    Recibos Pendientes ({detailTarget.recibosPendientes})
                  </span>
                  <span className="font-mono font-black text-rose-700 text-sm">
                    Total Deuda: {fmtBs(detailTarget.deudaTotal)}
                  </span>
                </div>
                <div className="max-h-48 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Referencia</th>
                        <th className="py-2 px-3">Emisión</th>
                        <th className="py-2 px-3">Estado</th>
                        <th className="py-2 px-3 text-right">Monto (Bs.)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(detailTarget.recibos || []).map((r, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-mono font-bold text-slate-700">{r.referencia}</td>
                          <td className="py-2 px-3 font-mono text-slate-500">{r.emision}</td>
                          <td className="py-2 px-3">
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">{r.estado}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">{fmtBs(r.monto)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailTarget;
                  setDetailTarget(null);
                  abrirModalLlamada(target);
                }}
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
              >
                <Phone className="w-3.5 h-3.5" /> Registrar Llamada
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE FELICITACIONES AL LOGRAR UN COBRO */}
      {celebrationMsg && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-2xl border-4 border-emerald-400 space-y-4">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center mx-auto shadow-lg">
              <Trophy className="w-10 h-10" />
            </div>
            <h3 className="text-xl font-black text-emerald-800">¡Cobro Registrado con Éxito!</h3>
            <p className="text-sm text-slate-600 font-medium leading-relaxed">{celebrationMsg}</p>
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 space-y-2 text-left text-xs">
              <div>
                <div className="flex items-center justify-between font-bold text-emerald-900 mb-1">
                  <span>Progreso Meta del Mes</span>
                  <span className="font-mono font-black text-sm">{pctMetaMes}%</span>
                </div>
                <div className="w-full bg-emerald-200 rounded-full h-2 overflow-hidden">
                  <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pctMetaMes}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between font-bold text-purple-900 mb-1">
                  <span>Meta Usuarios que Pagaron ({usuariosPagaronMes}/{metaLlamadasDiarias})</span>
                  <span className="font-mono font-black text-sm">{pctUsuariosMeta}%</span>
                </div>
                <div className="w-full bg-purple-200 rounded-full h-2 overflow-hidden">
                  <div className="h-full bg-purple-600 rounded-full" style={{ width: `${pctUsuariosMeta}%` }} />
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCelebrationMsg(null)}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md"
            >
              ¡Seguir sumando! 🚀
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
