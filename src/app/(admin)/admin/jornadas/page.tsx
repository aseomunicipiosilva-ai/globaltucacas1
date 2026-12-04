'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  Users,
  Target,
  FileDown,
  RefreshCw,
  Loader2,
  BellRing,
  AlertTriangle,
  CheckCircle2,
  UserPlus,
  X,
  Save,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Copy,
  Check,
  Plus,
  Trash2,
  Search,
  Clock,
  MapPin,
  Camera,
  Image as ImageIcon
} from 'lucide-react';
import jsPDF from 'jspdf';
import ExcelJS from 'exceljs';
import { logos } from '@/lib/logosBase64';
import { supabase } from '@/lib/supabase';

type TipoActividadJornada = '' | 'OFICINA' | 'VISITAS' | 'CENSO' | 'TAQUILLA MÓVIL' | 'OTROS';

interface FotoReporte {
  id: string;
  dataUrl: string;
  contribuyente?: string;
  pie?: string;
}

interface ReporteJornada {
  horario: string;
  zonaEjecutada: string;
  equipoParticipante: string;
  isma: string;
  resumen: string;
  usuariosVisitados: string[];
  observacionesCierre: string;
  fotos?: FotoReporte[];
}

const comprimirImagenFile = (file: File, maxDim = 1100, quality = 0.76): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Formato de imagen no válido'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(String(reader.result || ''));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });

interface DiaJornada {
  fecha: string; // YYYY-MM-DD
  tipoActividad?: TipoActividadJornada;
  actividadPersonalizada?: string;
  sector?: string;
  actividad: string;
  analistas: string[]; // lista de nombres/usuarios asignados
  metaComercios?: number;
  notas?: string;
  reporte?: ReporteJornada;
}

const TIPOS_ACTIVIDAD: { id: Exclude<TipoActividadJornada, ''>; label: string; badgeCls: string }[] = [
  { id: 'OFICINA', label: 'Oficina', badgeCls: 'bg-slate-100 text-slate-700 border-slate-300' },
  { id: 'VISITAS', label: 'Visitas', badgeCls: 'bg-blue-100 text-blue-800 border-blue-300' },
  { id: 'CENSO', label: 'Censo', badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { id: 'TAQUILLA MÓVIL', label: 'Taquilla Móvil', badgeCls: 'bg-purple-100 text-purple-800 border-purple-300' },
  { id: 'OTROS', label: 'Otros', badgeCls: 'bg-amber-100 text-amber-800 border-amber-300' },
];

const inferTipoActividad = (d?: DiaJornada): TipoActividadJornada => {
  if (!d) return '';
  if (d.tipoActividad) return d.tipoActividad;
  const txt = (d.actividad || '').toUpperCase();
  if (!txt) return '';
  if (txt.includes('TAQUILLA')) return 'TAQUILLA MÓVIL';
  if (txt.includes('CENSO')) return 'CENSO';
  if (txt.includes('OFICINA')) return 'OFICINA';
  return 'VISITAS';
};

interface Trabajador {
  id: string | number;
  nombre: string;
  usuario: string;
  rol: string;
}

const CONFIG_ID = 'jornadas_campo_cronograma';

const MESES_ES = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
];

const DIAS_HEADER = ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES'];

// Cronograma precargado de Diciembre 2026 según planificación oficial
const SEED_DICIEMBRE_2026: Record<string, DiaJornada> = {
  // Semana 1 (01/12 al 04/12 — 01/12/2026 es Martes)
  '2026-12-01': { fecha: '2026-12-01', actividad: 'OFICINA/PUNTO INFORMATIVO', analistas: [], metaComercios: 0 },
  '2026-12-02': { fecha: '2026-12-02', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-03': { fecha: '2026-12-03', actividad: 'CASCO CENTRAL', analistas: [], metaComercios: 40 },
  '2026-12-04': { fecha: '2026-12-04', actividad: 'CENSO BOCA DE AROA', analistas: [], metaComercios: 50 },
  // Semana 2 (07/12 al 11/12)
  '2026-12-07': { fecha: '2026-12-07', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-08': { fecha: '2026-12-08', actividad: 'OFICINA/PUNTO INFORMATIVO', analistas: [], metaComercios: 0 },
  '2026-12-09': { fecha: '2026-12-09', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-10': { fecha: '2026-12-10', actividad: 'AV HUGO CHAVEZ / AV LIBERTADOR', analistas: [], metaComercios: 45 },
  '2026-12-11': { fecha: '2026-12-11', actividad: 'CENSO BOCA DE AROA', analistas: [], metaComercios: 50 },
  // Semana 3 (14/12 al 18/12)
  '2026-12-14': { fecha: '2026-12-14', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-15': { fecha: '2026-12-15', actividad: 'MORON CORO', analistas: [], metaComercios: 40 },
  '2026-12-16': { fecha: '2026-12-16', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-17': { fecha: '2026-12-17', actividad: 'CASCO CENTRAL', analistas: [], metaComercios: 40 },
  '2026-12-18': { fecha: '2026-12-18', actividad: 'BOCA DE AROA', analistas: [], metaComercios: 45 },
  // Semana 4 (21/12 al 25/12)
  '2026-12-21': { fecha: '2026-12-21', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-22': { fecha: '2026-12-22', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-23': { fecha: '2026-12-23', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-24': { fecha: '2026-12-24', actividad: '', analistas: [], metaComercios: 0 },
  '2026-12-25': { fecha: '2026-12-25', actividad: '', analistas: [], metaComercios: 0 },
  // Semana 5 (28/12 al 31/12)
  '2026-12-28': { fecha: '2026-12-28', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-29': { fecha: '2026-12-29', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-30': { fecha: '2026-12-30', actividad: 'OFICINA', analistas: [], metaComercios: 0 },
  '2026-12-31': { fecha: '2026-12-31', actividad: '', analistas: [], metaComercios: 0 },
};

const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fmtDDMM = (iso: string) => {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
};

const DIAS_SEMANA_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES_TITULO_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const fmtFechaLargaEs = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  const diaNom = DIAS_SEMANA_ES[dt.getDay()] || '';
  const mesNom = MESES_TITULO_ES[m - 1] || '';
  return `${diaNom} ${String(d).padStart(2, '0')} de ${mesNom} de ${y}`;
};

const formatearListaNombres = (nombres: string[]) => {
  const clean = nombres.map((n) => n.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  return `${clean.slice(0, -1).join(', ')} y ${clean[clean.length - 1]}`;
};

const construirTextoReporte = (fecha: string, rep: ReporteJornada) => {
  const lineas: string[] = [];
  lineas.push(`Reporte de Jornada ${fmtFechaLargaEs(fecha)}`);
  lineas.push('');
  if (rep.horario.trim()) lineas.push(`Hora de inicio: ${rep.horario.trim()}`);
  if (rep.zonaEjecutada.trim()) lineas.push(`Zona ejecutada: ${rep.zonaEjecutada.trim()}`);
  if (rep.equipoParticipante.trim()) lineas.push(`Equipo Participante: ${rep.equipoParticipante.trim()}`);
  if (rep.isma.trim()) lineas.push(`Isma: ${rep.isma.trim()}`);
  if (rep.resumen.trim()) {
    lineas.push(rep.resumen.trim());
  }
  const visitados = (rep.usuariosVisitados || []).map((u) => u.trim()).filter(Boolean);
  if (visitados.length > 0) {
    lineas.push(`Durante el recorrido se visitaron un total de (${visitados.length}) usuarios:`);
    lineas.push('');
    visitados.forEach((u) => {
      lineas.push(`-${u}`);
    });
  }
  if (rep.observacionesCierre.trim()) {
    lineas.push('');
    lineas.push(rep.observacionesCierre.trim());
  }
  return lineas.join('\n');
};

const descargarReportePDF = (fecha: string, rep: ReporteJornada) => {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentW = pageW - marginX * 2;
  let y = 14;

  const checkPage = (needed = 12) => {
    if (y + needed > pageH - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // Encabezado oficial verde + logo ISMA
  doc.setFillColor(0, 122, 0);
  doc.rect(0, 0, pageW, 30, 'F');
  try {
    doc.addImage(logos.isma, 'PNG', marginX, 4, 34, 21);
  } catch {}

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('REPORTE DE JORNADA DE CAMPO', pageW - marginX, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(fmtFechaLargaEs(fecha), pageW - marginX, 21, { align: 'right' });
  doc.setFontSize(8);
  doc.text('Global Green — Dirección de Operaciones / ISMA Municipio Silva', pageW - marginX, 26.5, { align: 'right' });

  y = 38;

  // Bloque de datos generales
  const metaItems: [string, string][] = [
    ['Hora de inicio / Horario:', rep.horario.trim() || 'No especificado'],
    ['Zona ejecutada:', rep.zonaEjecutada.trim() || 'No especificada'],
    ['Equipo Participante:', rep.equipoParticipante.trim() || 'No especificado'],
    ['ISMA:', rep.isma.trim() || 'N/A'],
  ];

  // Calcular alto de caja de metadatos
  doc.setFontSize(9.5);
  let boxH = 6;
  const wrappedMeta = metaItems.map(([lbl, val]) => {
    const lines = doc.splitTextToSize(val, contentW - 44);
    boxH += Math.max(1, lines.length) * 5 + 1.5;
    return { lbl, lines };
  });

  doc.setFillColor(244, 249, 244);
  doc.setDrawColor(190, 220, 190);
  doc.roundedRect(marginX, y, contentW, boxH, 2.5, 2.5, 'FD');

  let my = y + 6;
  wrappedMeta.forEach(({ lbl, lines }) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 95, 0);
    doc.text(lbl, marginX + 4, my);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(lines, marginX + 46, my);
    my += Math.max(1, lines.length) * 5 + 1.5;
  });

  y += boxH + 8;

  // Resumen de la jornada
  if (rep.resumen.trim()) {
    checkPage(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 100, 0);
    doc.text('RESUMEN DEL DESPLIEGUE', marginX, y);
    y += 2;
    doc.setDrawColor(0, 122, 0);
    doc.setLineWidth(0.4);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    const resLines = doc.splitTextToSize(rep.resumen.trim(), contentW);
    resLines.forEach((ln: string) => {
      checkPage(6);
      doc.text(ln, marginX, y);
      y += 5.2;
    });
    y += 4;
  }

  // Usuarios / Comercios visitados
  const visitados = (rep.usuariosVisitados || []).map((u) => u.trim()).filter(Boolean);
  checkPage(18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(0, 100, 0);
  doc.text(`USUARIOS / COMERCIOS VISITADOS (${visitados.length})`, marginX, y);
  y += 2;
  doc.setDrawColor(0, 122, 0);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, marginX + contentW, y);
  y += 6;

  if (visitados.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No se registraron usuarios visitados en esta jornada.', marginX, y);
    y += 7;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    visitados.forEach((u, idx) => {
      const itemLines = doc.splitTextToSize(`${idx + 1}. ${u}`, contentW - 6);
      const rowH = Math.max(1, itemLines.length) * 4.8 + 1.8;
      checkPage(rowH + 2);
      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y - 3.6, contentW, rowH, 'F');
      }
      doc.text(itemLines, marginX + 3, y);
      y += rowH;
    });
    y += 4;
  }

  // Observaciones / Cierre
  if (rep.observacionesCierre.trim()) {
    checkPage(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 100, 0);
    doc.text('CONCLUSIONES / OBSERVACIONES', marginX, y);
    y += 2;
    doc.setDrawColor(0, 122, 0);
    doc.setLineWidth(0.4);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    const obsLines = doc.splitTextToSize(rep.observacionesCierre.trim(), contentW);
    obsLines.forEach((ln: string) => {
      checkPage(6);
      doc.text(ln, marginX, y);
      y += 5.2;
    });
    y += 6;
  }

  // Registro Fotográfico (si se cargaron fotos)
  const fotos = (rep.fotos || []).filter((f) => f && f.dataUrl);
  if (fotos.length > 0) {
    checkPage(78);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 100, 0);
    doc.text(`REGISTRO FOTOGRÁFICO DE LA JORNADA (${fotos.length})`, marginX, y);
    y += 2;
    doc.setDrawColor(0, 122, 0);
    doc.setLineWidth(0.4);
    doc.line(marginX, y, marginX + contentW, y);
    y += 6;

    const gapX = 6;
    const colW = (contentW - gapX) / 2;
    const imgBoxH = 54;
    const captionH = 9;
    const cardH = imgBoxH + captionH + 4;

    for (let i = 0; i < fotos.length; i += 2) {
      checkPage(cardH + 4);
      const pair = fotos.slice(i, i + 2);
      pair.forEach((foto, colIdx) => {
        const x = marginX + colIdx * (colW + gapX);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
        doc.roundedRect(x, y, colW, cardH, 2, 2, 'FD');

        try {
          const props = doc.getImageProperties(foto.dataUrl);
          const maxW = colW - 4;
          const maxH = imgBoxH - 2;
          const ratio = props.width && props.height ? props.width / props.height : 4 / 3;
          let drawW = maxW;
          let drawH = drawW / ratio;
          if (drawH > maxH) {
            drawH = maxH;
            drawW = drawH * ratio;
          }
          const ix = x + (colW - drawW) / 2;
          const iy = y + 2 + (maxH - drawH) / 2;
          const fmt = foto.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(foto.dataUrl, fmt, ix, iy, drawW, drawH);
        } catch {}

        const contribTxt = (foto.contribuyente || '').trim();
        const pieTxt = (foto.pie || '').trim();
        if (contribTxt) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(15, 23, 42);
          const cLines = doc.splitTextToSize(contribTxt, colW - 6).slice(0, 1);
          doc.text(cLines, x + colW / 2, y + imgBoxH + 4.3, { align: 'center' });
          if (pieTxt) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.2);
            doc.setTextColor(71, 85, 105);
            const pLines = doc.splitTextToSize(pieTxt, colW - 6).slice(0, 1);
            doc.text(pLines, x + colW / 2, y + imgBoxH + 8.1, { align: 'center' });
          }
        } else {
          const fallbackTxt = pieTxt || `Foto ${i + colIdx + 1}`;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.8);
          doc.setTextColor(71, 85, 105);
          const capLines = doc.splitTextToSize(fallbackTxt, colW - 6).slice(0, 2);
          doc.text(capLines, x + colW / 2, y + imgBoxH + 5, { align: 'center' });
        }
      });
      y += cardH + 4;
    }
    y += 2;
  }

  // Firma única centrada al pie
  checkPage(26);
  y = Math.max(y + 10, pageH - 34);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(pageW / 2 - 42, y, pageW / 2 + 42, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text('Coordinación Global Green', pageW / 2, y + 5, { align: 'center' });

  doc.save(`Reporte_Jornada_${fecha}.pdf`);
};

// Construye las semanas de un mes dado (Lunes-Viernes + opcional Sábado y/o Domingo)
function buildSemanasDelMes(year: number, monthIdx: number, incluirSabado: boolean, incluirDomingo: boolean) {
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const cols: { dow: number; label: string }[] = [
    { dow: 1, label: 'LUNES' },
    { dow: 2, label: 'MARTES' },
    { dow: 3, label: 'MIÉRCOLES' },
    { dow: 4, label: 'JUEVES' },
    { dow: 5, label: 'VIERNES' },
  ];
  if (incluirSabado) cols.push({ dow: 6, label: 'SÁBADO' });
  if (incluirDomingo) cols.push({ dow: 0, label: 'DOMINGO' });

  const weeks: { label: string; days: (string | null)[] }[] = [];
  let currentWeek: (string | null)[] = cols.map(() => null);
  let hasAnyDay = false;

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthIdx, day);
    const dow = dt.getDay(); // 0=Dom, 1=Lun .. 6=Sab
    // Nueva semana cada Lunes si ya veníamos acumulando días
    if (dow === 1 && hasAnyDay) {
      weeks.push({ label: '', days: currentWeek });
      currentWeek = cols.map(() => null);
      hasAnyDay = false;
    }
    const colIdx = cols.findIndex((c) => c.dow === dow);
    if (colIdx !== -1) {
      currentWeek[colIdx] = toIso(dt);
      hasAnyDay = true;
    }
  }
  if (hasAnyDay) {
    weeks.push({ label: '', days: currentWeek });
  }

  return {
    headers: cols.map((c) => c.label),
    weeks: weeks.map((w, idx) => {
      const valid = w.days.filter(Boolean) as string[];
      const first = valid[0] ? fmtDDMM(valid[0]) : '';
      const last = valid[valid.length - 1] ? fmtDDMM(valid[valid.length - 1]) : '';
      const rango = first && last && first !== last ? `DEL ${first} AL ${last}` : first;
      return {
        label: `SEMANA ${idx + 1} ${rango}`,
        days: w.days
      };
    })
  };
}

export default function JornadasPage() {
  const hoyDate = useMemo(() => new Date(), []);
  const hoyStr = useMemo(() => toIso(hoyDate), [hoyDate]);
  const mananaStr = useMemo(() => {
    const t = new Date(hoyDate);
    t.setDate(t.getDate() + 1);
    return toIso(t);
  }, [hoyDate]);

  const [selectedYear, setSelectedYear] = useState<number>(hoyDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(hoyDate.getMonth()); // 0..11
  const [incluirSabado, setIncluirSabado] = useState<boolean>(false);
  const [incluirDomingo, setIncluirDomingo] = useState<boolean>(false);

  // Mapa fecha (YYYY-MM-DD) -> DiaJornada
  const [diasMap, setDiasMap] = useState<Record<string, DiaJornada>>({});
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  // Modal de edición / asignación de analistas para un día específico
  const [editingFecha, setEditingFecha] = useState<string | null>(null);
  const [editTipoActividad, setEditTipoActividad] = useState<TipoActividadJornada>('');
  const [editActividadOtros, setEditActividadOtros] = useState('');
  const [editSector, setEditSector] = useState('');
  const [editAnalistas, setEditAnalistas] = useState<string[]>([]);
  const [editMeta, setEditMeta] = useState<number>(0);
  const [editNotas, setEditNotas] = useState('');

  // Modal de Reporte de Jornada (informe descargable PDF / TXT / WhatsApp)
  const [reporteFecha, setReporteFecha] = useState<string | null>(null);
  const [repHorario, setRepHorario] = useState('');
  const [repZona, setRepZona] = useState('');
  const [repEquipo, setRepEquipo] = useState('');
  const [repIsma, setRepIsma] = useState('');
  const [repResumen, setRepResumen] = useState('');
  const [repVisitados, setRepVisitados] = useState<string[]>([]);
  const [repCierre, setRepCierre] = useState('');
  const [repFotos, setRepFotos] = useState<FotoReporte[]>([]);
  const [cargandoFotos, setCargandoFotos] = useState(false);
  const [nuevoUsuarioTxt, setNuevoUsuarioTxt] = useState('');
  const [busquedaContrib, setBusquedaContrib] = useState('');
  const [resultadosContrib, setResultadosContrib] = useState<{ id: string | number; contribuyente: string; identidad: string; sector?: string }[]>([]);
  const [buscandoContrib, setBuscandoContrib] = useState(false);
  const [copiadoOk, setCopiadoOk] = useState(false);

  const cargarTodo = useCallback(async () => {
    setIsLoading(true);
    try {
      const [cfgRes, trabRes] = await Promise.all([
        supabase.from('sistema_config').select('valor').eq('id', CONFIG_ID).maybeSingle(),
        supabase.from('trabajadores').select('id, nombre, usuario, rol, estado').eq('estado', 'Activo').order('nombre', { ascending: true })
      ]);

      let loadedMap: Record<string, DiaJornada> = {};
      if (cfgRes.data?.valor) {
        try {
          const parsed = typeof cfgRes.data.valor === 'string' ? JSON.parse(cfgRes.data.valor) : cfgRes.data.valor;
          if (parsed && typeof parsed === 'object') loadedMap = parsed;
        } catch {}
      }

      // Si no hay registros de diciembre 2026 aún, precargar el cronograma oficial de diciembre
      const tieneDic2026 = Object.keys(loadedMap).some((k) => k.startsWith('2026-12-'));
      if (!tieneDic2026) {
        loadedMap = { ...SEED_DICIEMBRE_2026, ...loadedMap };
      }

      setDiasMap(loadedMap);

      if (trabRes.data) {
        const list = (trabRes.data as Trabajador[]).filter(
          (t) => t.usuario && !['super', 'catastro', 'hacienda', 'ricardo'].includes(t.usuario.toLowerCase())
        );
        setTrabajadores(list);
      }
    } catch (err) {
      console.error('Error cargando jornadas de campo:', err);
      setDiasMap({ ...SEED_DICIEMBRE_2026 });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const persistirMapa = async (nuevoMapa: Record<string, DiaJornada>) => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('sistema_config')
        .upsert({ id: CONFIG_ID, valor: JSON.stringify(nuevoMapa) });
      if (error) throw error;
      setSaveMsg('Cronograma y analistas guardados correctamente.');
      setTimeout(() => setSaveMsg(''), 3500);
    } catch (err: any) {
      alert('Error guardando cronograma: ' + (err.message || 'Error'));
    } finally {
      setIsSaving(false);
    }
  };

  const abrirEditorDia = (fecha: string) => {
    const existing = diasMap[fecha];
    const tipoInf = inferTipoActividad(existing);
    setEditingFecha(fecha);
    setEditTipoActividad(tipoInf);
    setEditActividadOtros(existing?.actividadPersonalizada || '');
    const secInicial = existing?.sector !== undefined
      ? existing.sector
      : (existing?.actividad || '')
          .replace(/^(OFICINA|VISITAS|CENSO|TAQUILLA M[OÓ]VIL)\s*[—\-:]?\s*/i, '')
          .trim();
    setEditSector(secInicial);
    setEditAnalistas(Array.isArray(existing?.analistas) ? [...existing.analistas] : []);
    setEditMeta(Number(existing?.metaComercios || 0));
    setEditNotas(existing?.notas || '');
  };

  const guardarDia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFecha) return;
    const tipoClean = editTipoActividad;
    const otrosClean = tipoClean === 'OTROS' ? editActividadOtros.trim().toUpperCase() : '';
    const secClean = editSector.trim().toUpperCase();
    const etiquetaActividad = tipoClean === 'OTROS' ? (otrosClean || 'OTROS') : tipoClean;
    const actividadTexto = etiquetaActividad
      ? (secClean ? `${etiquetaActividad} — ${secClean}` : etiquetaActividad)
      : secClean;

    const nextMap: Record<string, DiaJornada> = {
      ...diasMap,
      [editingFecha]: {
        fecha: editingFecha,
        tipoActividad: tipoClean,
        actividadPersonalizada: otrosClean,
        sector: secClean,
        actividad: actividadTexto,
        analistas: editAnalistas,
        metaComercios: Number(editMeta) || 0,
        notas: editNotas.trim(),
        reporte: diasMap[editingFecha]?.reporte
      }
    };
    setDiasMap(nextMap);
    setEditingFecha(null);
    await persistirMapa(nextMap);
  };

  const eliminarJornadaDia = async (fecha: string) => {
    const dia = diasMap[fecha];
    const desc = dia?.sector || dia?.actividad || fecha;
    if (!confirm(`¿Seguro que deseas eliminar la jornada del ${fmtDDMM(fecha)} (${desc})?`)) return;
    const nextMap: Record<string, DiaJornada> = {
      ...diasMap,
      [fecha]: {
        fecha,
        tipoActividad: '',
        actividadPersonalizada: '',
        sector: '',
        actividad: '',
        analistas: [],
        metaComercios: 0,
        notas: '',
      },
    };
    setDiasMap(nextMap);
    if (editingFecha === fecha) setEditingFecha(null);
    if (reporteFecha === fecha) setReporteFecha(null);
    await persistirMapa(nextMap);
  };

  const abrirReporteDia = (fecha: string) => {
    const dia = diasMap[fecha];
    const rep = dia?.reporte;
    setReporteFecha(fecha);
    setRepHorario(rep?.horario || '8:00 AM / 12:00 PM');
    setRepZona(rep?.zonaEjecutada || dia?.sector || dia?.actividad || '');
    setRepEquipo(rep?.equipoParticipante || formatearListaNombres(dia?.analistas || []));
    setRepIsma(rep?.isma || '');
    setRepResumen(
      rep?.resumen ||
        `Durante el día de hoy se realizó una jornada de campo en ${dia?.sector || dia?.actividad || 'el sector asignado'}, la cual tuvo por objetivo visitas de cobro de morosos y actualización de datos.`
    );
    setRepVisitados(Array.isArray(rep?.usuariosVisitados) ? [...rep.usuariosVisitados] : []);
    setRepCierre(rep?.observacionesCierre || '');
    const inlineFotos = Array.isArray(rep?.fotos) ? [...rep.fotos] : [];
    setRepFotos(inlineFotos);
    setNuevoUsuarioTxt('');
    setBusquedaContrib('');
    setResultadosContrib([]);
    setCopiadoOk(false);

    // Cargar fotos guardadas de forma independiente para esta fecha (soporta lotes sin timeout)
    (async () => {
      setCargandoFotos(true);
      try {
        const { data: idxRow } = await supabase
          .from('sistema_config')
          .select('valor')
          .eq('id', `jornada_fotos_${fecha}`)
          .maybeSingle();
        if (idxRow?.valor) {
          const parsed = typeof idxRow.valor === 'string' ? JSON.parse(idxRow.valor) : idxRow.valor;
          if (Array.isArray(parsed)) {
            setRepFotos(parsed);
          } else if (parsed && typeof parsed.chunks === 'number' && parsed.chunks > 0) {
            const chunkIds = Array.from({ length: parsed.chunks }, (_, i) => `jornada_fotos_${fecha}_p${i}`);
            const { data: chunkRows } = await supabase
              .from('sistema_config')
              .select('id, valor')
              .in('id', chunkIds);
            const byId = new Map<string, FotoReporte[]>();
            (chunkRows || []).forEach((r: any) => {
              try {
                const arr = typeof r.valor === 'string' ? JSON.parse(r.valor) : r.valor;
                if (Array.isArray(arr)) byId.set(r.id, arr);
              } catch {}
            });
            const allFotos: FotoReporte[] = [];
            chunkIds.forEach((cid) => {
              const arr = byId.get(cid);
              if (arr) allFotos.push(...arr);
            });
            setRepFotos(allFotos);
          }
        }
      } catch (err) {
        console.error('Error cargando fotos de la jornada:', err);
      } finally {
        setCargandoFotos(false);
      }
    })();
  };

  // Búsqueda rápida de contribuyentes en BD para agregarlos al reporte con 1 clic
  useEffect(() => {
    if (!reporteFecha) return;
    const q = busquedaContrib.trim();
    if (q.length < 2) {
      setResultadosContrib([]);
      return;
    }
    const timer = setTimeout(async () => {
      setBuscandoContrib(true);
      try {
        const { data } = await supabase
          .from('inmuebles')
          .select('id, contribuyente, identidad, sector')
          .or(`contribuyente.ilike.%${q}%,identidad.ilike.%${q}%`)
          .limit(20);
        const vistos = new Set<string>();
        const unicos = ((data as any[]) || []).filter((row) => {
          const k = `${String(row.identidad || '').trim().toUpperCase()}|${String(row.contribuyente || '').trim().toUpperCase()}`;
          if (!row.contribuyente || vistos.has(k)) return false;
          vistos.add(k);
          return true;
        }).slice(0, 10);
        setResultadosContrib(unicos);
      } catch {
        setResultadosContrib([]);
      } finally {
        setBuscandoContrib(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [busquedaContrib, reporteFecha]);

  const agregarUsuarioAReporte = (nombre: string) => {
    const lineas = nombre
      .split(/\r?\n/)
      .map((l) => l.replace(/^[\-\*\u2022\d\.\)\s]+/, '').trim())
      .filter(Boolean);
    if (lineas.length === 0) return;
    setRepVisitados((prev) => {
      const next = [...prev];
      lineas.forEach((item) => {
        if (!next.some((x) => x.toLowerCase() === item.toLowerCase())) {
          next.push(item);
        }
      });
      return next;
    });
  };

  const handleSubirFotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setCargandoFotos(true);
    try {
      const nuevas: FotoReporte[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        // Compresión optimizada (720px / 0.62 JPEG ≈ 25-40KB por foto, nítida en PDF y ultrarrápida en BD)
        const dataUrl = await comprimirImagenFile(file, 720, 0.62);
        nuevas.push({
          id: `foto_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          pie: '',
        });
      }
      if (nuevas.length > 0) {
        setRepFotos((prev) => [...prev, ...nuevas]);
      }
    } catch (err) {
      console.error('Error procesando fotos:', err);
      alert('No se pudieron cargar algunas imágenes. Intenta con fotos JPG o PNG.');
    } finally {
      setCargandoFotos(false);
      e.target.value = '';
    }
  };

  const construirObjetoReporteActual = (): ReporteJornada => ({
    horario: repHorario.trim(),
    zonaEjecutada: repZona.trim(),
    equipoParticipante: repEquipo.trim(),
    isma: repIsma.trim(),
    resumen: repResumen.trim(),
    usuariosVisitados: repVisitados.map((u) => u.trim()).filter(Boolean),
    observacionesCierre: repCierre.trim(),
    fotos: repFotos,
  });

  // Guarda las fotos de una fecha en lotes pequeños (3 fotos por registro) para evitar statement timeout
  const persistirFotosFecha = async (fecha: string, fotos: FotoReporte[]) => {
    const CHUNK = 3;
    const chunks: FotoReporte[][] = [];
    for (let i = 0; i < fotos.length; i += CHUNK) {
      chunks.push(fotos.slice(i, i + CHUNK));
    }
    for (let i = 0; i < chunks.length; i++) {
      const { error } = await supabase
        .from('sistema_config')
        .upsert(
          { id: `jornada_fotos_${fecha}_p${i}`, valor: JSON.stringify(chunks[i]) },
          { onConflict: 'id' }
        );
      if (error) throw error;
    }
    const { error: idxErr } = await supabase
      .from('sistema_config')
      .upsert(
        { id: `jornada_fotos_${fecha}`, valor: JSON.stringify({ chunks: chunks.length, total: fotos.length }) },
        { onConflict: 'id' }
      );
    if (idxErr) throw idxErr;
  };

  const guardarReporteDia = async (cerrarDespues = false) => {
    if (!reporteFecha) return null;
    const repObj = construirObjetoReporteActual();
    const { fotos: _omitFotos, ...repSinFotos } = repObj;
    const existing = diasMap[reporteFecha];

    // Limpiar también cualquier foto inline vieja en otros días del mapa para mantener el cronograma ultraliviano
    const cleanMap: Record<string, DiaJornada> = {};
    Object.entries(diasMap).forEach(([k, v]) => {
      if (v?.reporte?.fotos && v.reporte.fotos.length > 0) {
        const { fotos: _f, ...restRep } = v.reporte;
        cleanMap[k] = { ...v, reporte: restRep };
      } else {
        cleanMap[k] = v;
      }
    });

    const nextMap: Record<string, DiaJornada> = {
      ...cleanMap,
      [reporteFecha]: {
        fecha: reporteFecha,
        tipoActividad: existing?.tipoActividad || (repObj.zonaEjecutada ? 'VISITAS' : ''),
        sector: existing?.sector || repObj.zonaEjecutada.toUpperCase(),
        actividad: existing?.actividad || repObj.zonaEjecutada.toUpperCase() || 'VISITAS',
        analistas: existing?.analistas || [],
        metaComercios: existing?.metaComercios || 0,
        notas: existing?.notas || '',
        reporte: repSinFotos,
      },
    };
    setDiasMap(nextMap);

    // 1. Guardar cronograma liviano (sin base64)
    await persistirMapa(nextMap);

    // 2. Guardar fotos por separado en lotes pequeños
    if (repFotos.length > 0 || existing?.reporte) {
      try {
        await persistirFotosFecha(reporteFecha, repFotos);
      } catch (err: any) {
        console.error('Error guardando fotos:', err);
        alert('El texto del informe se guardó, pero hubo un error guardando las fotos en la nube: ' + (err.message || err));
      }
    }

    if (cerrarDespues) setReporteFecha(null);
    return repObj;
  };

  const handleDescargarPDF = async () => {
    if (!reporteFecha) return;
    const repObj = construirObjetoReporteActual();
    // Descargar el PDF primero o tras guardar sin bloquear por errores de red
    try {
      await guardarReporteDia(false);
    } catch {}
    descargarReportePDF(reporteFecha, repObj);
  };

  const handleDescargarTXT = async () => {
    if (!reporteFecha) return;
    const repObj = (await guardarReporteDia(false)) || construirObjetoReporteActual();
    const texto = construirTextoReporte(reporteFecha, repObj);
    const blob = new Blob([texto], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reporte_Jornada_${reporteFecha}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopiarTexto = async () => {
    if (!reporteFecha) return;
    const repObj = construirObjetoReporteActual();
    const texto = construirTextoReporte(reporteFecha, repObj);
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoOk(true);
      setTimeout(() => setCopiadoOk(false), 2500);
    } catch {
      alert('No se pudo copiar al portapapeles.');
    }
  };

  const toggleAnalistaModal = (nombre: string) => {
    setEditAnalistas((prev) =>
      prev.includes(nombre) ? prev.filter((x) => x !== nombre) : [...prev, nombre]
    );
  };

  const { headers: diasHeaderActivos, weeks: semanas } = useMemo(
    () => buildSemanasDelMes(selectedYear, selectedMonth, incluirSabado, incluirDomingo),
    [selectedYear, selectedMonth, incluirSabado, incluirDomingo]
  );
  const mesPrefix = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-`;

  // Alertas automáticas: 1 día antes (MAÑANA) y HOY si tienen jornada programada SIN analistas asignados
  const alertaManana = useMemo(() => {
    const d = diasMap[mananaStr];
    if (d && d.actividad && d.actividad.trim() !== '' && (!d.analistas || d.analistas.length === 0)) {
      return d;
    }
    return null;
  }, [diasMap, mananaStr]);

  const alertaHoy = useMemo(() => {
    const d = diasMap[hoyStr];
    if (d && d.actividad && d.actividad.trim() !== '' && (!d.analistas || d.analistas.length === 0)) {
      return d;
    }
    return null;
  }, [diasMap, hoyStr]);

  // Notificación del navegador (1 día antes) si el usuario concede permisos
  useEffect(() => {
    if (!alertaManana || typeof window === 'undefined' || !('Notification' in window)) return;
    const notifKey = `jornada_notif_${alertaManana.fecha}`;
    if (sessionStorage.getItem(notifKey)) return;

    if (Notification.permission === 'granted') {
      new Notification('⚠️ Jornada de Campo mañana sin analista', {
        body: `Mañana (${fmtDDMM(alertaManana.fecha)}) toca "${alertaManana.actividad}" y aún faltan analistas por asignar.`
      });
      sessionStorage.setItem(notifKey, '1');
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          new Notification('⚠️ Jornada de Campo mañana sin analista', {
            body: `Mañana (${fmtDDMM(alertaManana.fecha)}) toca "${alertaManana.actividad}" y aún faltan analistas por asignar.`
          });
          sessionStorage.setItem(notifKey, '1');
        }
      }).catch(() => {});
    }
  }, [alertaManana]);

  // Estadísticas del mes seleccionado
  const diasDelMesConActividad = useMemo(() => {
    return Object.values(diasMap).filter((d) => d.fecha.startsWith(mesPrefix) && d.actividad.trim() !== '');
  }, [diasMap, mesPrefix]);

  const diasSinAnalistaMes = useMemo(
    () => diasDelMesConActividad.filter((d) => !d.analistas || d.analistas.length === 0),
    [diasDelMesConActividad]
  );

  const diasConAnalistaMes = useMemo(
    () => diasDelMesConActividad.filter((d) => d.analistas && d.analistas.length > 0),
    [diasDelMesConActividad]
  );

  const cambiarMes = (delta: number) => {
    const dt = new Date(selectedYear, selectedMonth + delta, 1);
    setSelectedYear(dt.getFullYear());
    setSelectedMonth(dt.getMonth());
  };

  const exportarExcel = async () => {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Global Rec — Global Green';
    wb.created = new Date();

    const numCols = Math.max(1, diasHeaderActivos.length);
    const colLetter = (n: number) => {
      let s = '';
      let x = n;
      while (x > 0) {
        const m = (x - 1) % 26;
        s = String.fromCharCode(65 + m) + s;
        x = Math.floor((x - 1) / 26);
      }
      return s;
    };

    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };

    const actPalette: Record<string, { fill: string; titleColor: string }> = {
      OFICINA: { fill: 'FFF1F5F9', titleColor: 'FF334155' },
      VISITAS: { fill: 'FFEFF6FF', titleColor: 'FF1E40AF' },
      CENSO: { fill: 'FFECFDF5', titleColor: 'FF065F46' },
      'TAQUILLA MÓVIL': { fill: 'FFFAF5FF', titleColor: 'FF6B21A8' },
      OTROS: { fill: 'FFFFFBEB', titleColor: 'FF92400E' },
    };

    let logoId: number | null = null;
    try {
      if (logos.isma) {
        logoId = wb.addImage({ base64: logos.isma, extension: 'png' });
      }
    } catch {}

    // ════════════════════════════════════════════════════════════════
    // HOJA 1: CALENDARIO MENSUAL VISUAL (LISTO PARA IMPRIMIR)
    // ════════════════════════════════════════════════════════════════
    const wsCal = wb.addWorksheet('Calendario Mensual', {
      views: [{ showGridLines: false }],
      pageSetup: {
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.15, footer: 0.15 },
      },
    });

    wsCal.columns = diasHeaderActivos.map(() => ({ width: numCols >= 6 ? 24 : 28 }));
    const lastColCal = colLetter(numCols);

    // Banner institucional
    wsCal.mergeCells(`A1:${lastColCal}1`);
    wsCal.getRow(1).height = 30;
    const titleCell = wsCal.getCell('A1');
    titleCell.value = `CRONOGRAMA MENSUAL DE JORNADAS DE CAMPO (CENSO) — ${MESES_ES[selectedMonth]} ${selectedYear}`;
    titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF007A00' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

    wsCal.mergeCells(`A2:${lastColCal}2`);
    wsCal.getRow(2).height = 20;
    const subCell = wsCal.getCell('A2');
    subCell.value = `Global Green / ISMA Municipio Silva   |   Jornadas Programadas: ${diasDelMesConActividad.length}   |   Con Analista: ${diasConAnalistaMes.length}   |   Sin Analista: ${diasSinAnalistaMes.length}`;
    subCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF065F46' } };
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
    subCell.alignment = { vertical: 'middle', horizontal: 'center' };
    subCell.border = { bottom: { style: 'medium', color: { argb: 'FF007A00' } } };

    if (logoId !== null) {
      wsCal.addImage(logoId, {
        tl: { col: 0.08, row: 0.08 },
        ext: { width: 88, height: 52 },
      });
    }

    wsCal.getRow(3).height = 8;

    let rIdx = 4;
    semanas.forEach((sem) => {
      // Franja verde oscura de semana
      wsCal.mergeCells(`A${rIdx}:${lastColCal}${rIdx}`);
      wsCal.getRow(rIdx).height = 20;
      const semCell = wsCal.getCell(`A${rIdx}`);
      semCell.value = sem.label;
      semCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      semCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF006600' } };
      semCell.alignment = { vertical: 'middle', horizontal: 'center' };
      rIdx++;

      // Sub-encabezado de días
      const headRow = wsCal.getRow(rIdx);
      headRow.height = 19;
      sem.days.forEach((iso, cIdx) => {
        const cell = headRow.getCell(cIdx + 1);
        const isHoy = iso === hoyStr;
        cell.value = iso
          ? `${diasHeaderActivos[cIdx]}  ${fmtDDMM(iso)}${isHoy ? ' (HOY)' : ''}`
          : diasHeaderActivos[cIdx];
        cell.font = {
          name: 'Calibri',
          size: 9,
          bold: true,
          color: { argb: isHoy ? 'FF065F46' : iso ? 'FF334155' : 'FF94A3B8' },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isHoy ? 'FFD1FAE5' : iso ? 'FFF1F5F9' : 'FFF8FAFC' },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = thinBorder;
      });
      rIdx++;

      // Cuerpo de cada día
      const bodyRow = wsCal.getRow(rIdx);
      bodyRow.height = 72;
      sem.days.forEach((iso, cIdx) => {
        const cell = bodyRow.getCell(cIdx + 1);
        cell.border = thinBorder;
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

        if (!iso) {
          cell.value = '';
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          return;
        }

        const d = diasMap[iso];
        const hasAct = !!(d && ((d.sector || d.actividad || '').trim() !== '' || d.tipoActividad));
        if (!hasAct) {
          cell.value = '— Sin programar —';
          cell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF94A3B8' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
          return;
        }

        const tipo = inferTipoActividad(d);
        const tipoLabel = (tipo === 'OTROS' && d?.actividadPersonalizada ? d.actividadPersonalizada : tipo).toUpperCase();
        const pal = actPalette[tipo] || actPalette.OTROS;
        const sectorTxt = (d?.sector || d?.actividad || '').trim().toUpperCase();
        const analistas = d?.analistas || [];
        const visCount = d?.reporte?.usuariosVisitados?.length || 0;

        const richText: ExcelJS.RichText[] = [];
        if (tipoLabel) {
          richText.push({
            text: `[${tipoLabel}]\n`,
            font: { name: 'Calibri', size: 8.5, bold: true, color: { argb: pal.titleColor } },
          });
        }
        if (sectorTxt) {
          richText.push({
            text: `${sectorTxt}\n`,
            font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } },
          });
        }
        if (analistas.length > 0) {
          richText.push({
            text: analistas.join(' · '),
            font: { name: 'Calibri', size: 8.5, bold: false, color: { argb: 'FF065F46' } },
          });
        } else {
          richText.push({
            text: '⚠ Sin analista asignado',
            font: { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFB45309' } },
          });
        }
        if (visCount > 0) {
          richText.push({
            text: `\n✓ Informe: ${visCount} visitados`,
            font: { name: 'Calibri', size: 8, bold: true, color: { argb: 'FF059669' } },
          });
        }

        cell.value = { richText };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pal.fill } };
      });
      rIdx++;

      // Espacio entre semanas
      wsCal.getRow(rIdx).height = 6;
      rIdx++;
    });

    // Pie de página en Hoja 1
    wsCal.mergeCells(`A${rIdx}:${lastColCal}${rIdx}`);
    const footCal = wsCal.getCell(`A${rIdx}`);
    footCal.value = `Global Rec — Cronograma Oficial de Jornadas de Campo (${MESES_ES[selectedMonth]} ${selectedYear})  |  Generado el ${new Date().toLocaleDateString('es-VE')}`;
    footCal.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF64748B' } };
    footCal.alignment = { horizontal: 'center', vertical: 'middle' };

    // ════════════════════════════════════════════════════════════════
    // HOJA 2: DETALLE OPERATIVO TABULAR (CON AUTOFILTRO Y TOTALES)
    // ════════════════════════════════════════════════════════════════
    const wsDet = wb.addWorksheet('Detalle Operativo', {
      views: [{ state: 'frozen', ySplit: 4 }],
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    wsDet.columns = [
      { width: 26 }, // A: Semana
      { width: 13 }, // B: Fecha
      { width: 13 }, // C: Día
      { width: 18 }, // D: Actividad
      { width: 32 }, // E: Sector / Lugar
      { width: 34 }, // F: Analistas Asignados
      { width: 15 }, // G: Estado
      { width: 16 }, // H: Visitados (Informe)
      { width: 32 }, // I: Notas
    ];

    wsDet.mergeCells('A1:I1');
    wsDet.getRow(1).height = 28;
    const dTitle = wsDet.getCell('A1');
    dTitle.value = `DETALLE OPERATIVO DE JORNADAS DE CAMPO — ${MESES_ES[selectedMonth]} ${selectedYear}`;
    dTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    dTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF007A00' } };
    dTitle.alignment = { vertical: 'middle', horizontal: 'center' };

    wsDet.mergeCells('A2:I2');
    wsDet.getRow(2).height = 19;
    const dSub = wsDet.getCell('A2');
    dSub.value = `Global Green / ISMA Municipio Silva  |  Generado el ${new Date().toLocaleDateString('es-VE')}`;
    dSub.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF065F46' } };
    dSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
    dSub.alignment = { vertical: 'middle', horizontal: 'center' };

    if (logoId !== null) {
      wsDet.addImage(logoId, {
        tl: { col: 0.08, row: 0.06 },
        ext: { width: 78, height: 46 },
      });
    }

    wsDet.getRow(3).height = 8;

    const detHeaders = [
      'Semana', 'Fecha', 'Día', 'Tipo Actividad', 'Sector / Lugar',
      'Analistas Asignados', 'Estado Equipo', 'Visitados (Inf.)', 'Notas',
    ];
    const hRow = wsDet.getRow(4);
    hRow.height = 22;
    detHeaders.forEach((h, idx) => {
      const c = hRow.getCell(idx + 1);
      c.value = h;
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C3A' } };
      c.alignment = { vertical: 'middle', horizontal: 'center' };
      c.border = thinBorder;
    });

    let dr = 5;
    let totalVisitados = 0;
    let totalProgramadas = 0;
    semanas.forEach((sem) => {
      sem.days.forEach((iso, idx) => {
        if (!iso) return;
        const d = diasMap[iso];
        const tipo = inferTipoActividad(d);
        const tipoTxt = tipo === 'OTROS' && d?.actividadPersonalizada ? d.actividadPersonalizada : (tipo || '—');
        const sectorTxt = (d?.sector || d?.actividad || '').trim();
        const hasAct = !!(sectorTxt || tipo);
        if (hasAct) totalProgramadas++;
        const analistas = d?.analistas || [];
        const estado = !hasAct ? 'LIBRE' : analistas.length > 0 ? 'ASIGNADO' : 'SIN ASIGNAR';
        const vis = d?.reporte?.usuariosVisitados?.length || 0;
        totalVisitados += vis;

        const row = wsDet.getRow(dr);
        row.height = 21;
        const vals = [
          sem.label,
          iso,
          diasHeaderActivos[idx] || '',
          tipoTxt,
          sectorTxt || '—',
          analistas.length > 0 ? analistas.join(', ') : (hasAct ? 'SIN ASIGNAR' : '—'),
          estado,
          vis,
          d?.notas || '',
        ];
        const zebra = dr % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF';
        vals.forEach((v, cIdx) => {
          const cell = row.getCell(cIdx + 1);
          cell.value = v;
          cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF1E293B' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
          cell.border = thinBorder;
          cell.alignment = {
            vertical: 'middle',
            horizontal: cIdx === 1 || cIdx === 2 || cIdx === 3 || cIdx === 6 || cIdx === 7 ? 'center' : 'left',
            wrapText: true,
          };
          if (cIdx === 4 && hasAct) {
            cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
          }
          if (cIdx === 6) {
            if (estado === 'ASIGNADO') {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
              cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF065F46' } };
            } else if (estado === 'SIN ASIGNAR') {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
              cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFB45309' } };
            } else {
              cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF94A3B8' } };
            }
          }
          if (cIdx === 7 && vis > 0) {
            cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF059669' } };
          }
        });
        dr++;
      });
    });

    // Fila de totales
    const totRow = wsDet.getRow(dr);
    totRow.height = 23;
    wsDet.mergeCells(`A${dr}:F${dr}`);
    const tLbl = totRow.getCell(1);
    tLbl.value = `TOTALES DEL MES (${totalProgramadas} jornadas programadas)`;
    tLbl.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F4C3A' } };
    tLbl.alignment = { vertical: 'middle', horizontal: 'right' };

    const tEst = totRow.getCell(7);
    tEst.value = `${diasConAnalistaMes.length}/${diasDelMesConActividad.length} asig.`;
    tEst.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F4C3A' } };
    tEst.alignment = { vertical: 'middle', horizontal: 'center' };

    const tVis = totRow.getCell(8);
    tVis.value = totalVisitados;
    tVis.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F4C3A' } };
    tVis.alignment = { vertical: 'middle', horizontal: 'center' };

    for (let c = 1; c <= 9; c++) {
      const cell = totRow.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF007A00' } },
        bottom: { style: 'medium', color: { argb: 'FF007A00' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }

    wsDet.autoFilter = { from: 'A4', to: `I${dr - 1}` };

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cronograma_Jornadas_${MESES_ES[selectedMonth]}_${selectedYear}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportarCalendarioPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();  // 279.4
    const pageH = doc.internal.pageSize.getHeight(); // 215.9
    const marginX = 8;
    const contentW = pageW - marginX * 2;

    // ── CABECERA INSTITUCIONAL ──
    doc.setFillColor(0, 122, 0);
    doc.rect(0, 0, pageW, 22, 'F');
    try {
      doc.addImage(logos.isma, 'PNG', marginX, 2.8, 26, 16.4);
    } catch {}

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.text(`CRONOGRAMA MENSUAL DE JORNADAS DE CAMPO — ${MESES_ES[selectedMonth]} ${selectedYear}`, pageW - marginX, 9.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(220, 252, 231);
    doc.text(
      `Global Green / ISMA Municipio Silva   |   Jornadas: ${diasDelMesConActividad.length}   |   Con Analista: ${diasConAnalistaMes.length}   |   Sin Analista: ${diasSinAnalistaMes.length}`,
      pageW - marginX,
      16.5,
      { align: 'right' }
    );

    // ── CUADRÍCULA COMPLETA DEL CALENDARIO ──
    const topY = 25;
    const bottomY = pageH - 8;
    const availH = bottomY - topY;
    const numWeeks = Math.max(1, semanas.length);
    const weekGap = 2;
    const weekTotalH = (availH - weekGap * (numWeeks - 1)) / numWeeks;
    const weekHeaderH = 5.2;
    const dayHeadH = 4.8;
    const cellBodyH = Math.max(14, weekTotalH - weekHeaderH - dayHeadH);

    const numCols = Math.max(1, diasHeaderActivos.length);
    const colW = contentW / numCols;

    const badgeColors: Record<string, { bg: [number, number, number]; fg: [number, number, number] }> = {
      OFICINA: { bg: [226, 232, 240], fg: [51, 65, 85] },
      VISITAS: { bg: [219, 234, 254], fg: [30, 64, 175] },
      CENSO: { bg: [209, 250, 229], fg: [6, 95, 70] },
      'TAQUILLA MÓVIL': { bg: [243, 232, 255], fg: [107, 33, 168] },
      OTROS: { bg: [254, 243, 199], fg: [146, 64, 14] },
    };

    let y = topY;
    semanas.forEach((sem) => {
      // Franja de semana
      doc.setFillColor(0, 102, 0);
      doc.rect(marginX, y, contentW, weekHeaderH, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(255, 255, 255);
      doc.text(sem.label, pageW / 2, y + 3.6, { align: 'center' });

      const rowY = y + weekHeaderH;

      sem.days.forEach((iso, cIdx) => {
        const cx = marginX + cIdx * colW;
        const d = iso ? diasMap[iso] : undefined;
        const isHoy = iso === hoyStr;

        // Fondo de celda
        if (!iso) {
          doc.setFillColor(248, 250, 252);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
        doc.rect(cx, rowY, colW, dayHeadH + cellBodyH, 'FD');

        // Sub-encabezado del día
        if (isHoy) {
          doc.setFillColor(209, 250, 229);
        } else if (!iso) {
          doc.setFillColor(241, 245, 249);
        } else {
          doc.setFillColor(248, 250, 252);
        }
        doc.rect(cx, rowY, colW, dayHeadH, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.6);
        doc.setTextColor(isHoy ? 6 : 51, isHoy ? 95 : 65, isHoy ? 70 : 85);
        const dayTitle = iso
          ? `${diasHeaderActivos[cIdx]}  ${fmtDDMM(iso)}${isHoy ? ' (HOY)' : ''}`
          : diasHeaderActivos[cIdx];
        doc.text(dayTitle, cx + colW / 2, rowY + 3.4, { align: 'center' });

        if (!iso) return;

        const hasAct = !!(d && ((d.sector || d.actividad || '').trim() !== '' || d.tipoActividad));
        if (!hasAct) {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(6.2);
          doc.setTextColor(148, 163, 184);
          doc.text('— Sin programar —', cx + colW / 2, rowY + dayHeadH + cellBodyH / 2 + 1, { align: 'center' });
          return;
        }

        let cy = rowY + dayHeadH + 2.2;
        const tipo = inferTipoActividad(d);
        const tipoLabel = (tipo === 'OTROS' && d?.actividadPersonalizada ? d.actividadPersonalizada : tipo).toUpperCase();

        // Badge de tipo actividad
        if (tipoLabel) {
          const style = badgeColors[tipo] || badgeColors.OTROS;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.8);
          const lblTrim = tipoLabel.length > 22 ? tipoLabel.slice(0, 21) + '.' : tipoLabel;
          const tw = Math.min(colW - 4, doc.getTextWidth(lblTrim) + 4);
          doc.setFillColor(style.bg[0], style.bg[1], style.bg[2]);
          doc.roundedRect(cx + (colW - tw) / 2, cy - 0.8, tw, 3.6, 1, 1, 'F');
          doc.setTextColor(style.fg[0], style.fg[1], style.fg[2]);
          doc.text(lblTrim, cx + colW / 2, cy + 1.8, { align: 'center' });
          cy += 5.2;
        }

        // Sector / Lugar
        const sectorTxt = (d?.sector || d?.actividad || '').trim().toUpperCase();
        if (sectorTxt) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(numCols >= 6 ? 6.2 : 6.9);
          doc.setTextColor(15, 23, 42);
          const secLines = doc.splitTextToSize(sectorTxt, colW - 3.5).slice(0, 2);
          doc.text(secLines, cx + colW / 2, cy + 1.2, { align: 'center' });
          cy += secLines.length * 3.1 + 1.2;
        }

        // Analistas asignados
        const analistas = d?.analistas || [];
        const maxBottom = rowY + dayHeadH + cellBodyH - 1.5;
        if (cy < maxBottom - 2) {
          if (analistas.length > 0) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(numCols >= 6 ? 5.6 : 6.1);
            doc.setTextColor(6, 95, 70);
            const anTxt = analistas.join(' · ');
            const anLines = doc.splitTextToSize(anTxt, colW - 3.5).slice(0, 3);
            doc.text(anLines, cx + colW / 2, cy + 1.1, { align: 'center' });
            cy += anLines.length * 2.6 + 0.8;
          } else {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.7);
            const warnW = Math.min(colW - 6, 20);
            doc.setFillColor(254, 243, 199);
            doc.roundedRect(cx + (colW - warnW) / 2, cy - 0.6, warnW, 3.3, 1, 1, 'F');
            doc.setTextColor(180, 83, 9);
            doc.text('Sin analista', cx + colW / 2, cy + 1.7, { align: 'center' });
            cy += 4.2;
          }
        }

        // Indicador de informe cargado
        const visCount = d?.reporte?.usuariosVisitados?.length || 0;
        if (visCount > 0 && rowY + dayHeadH + cellBodyH - cy >= 2.2) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.5);
          doc.setTextColor(5, 150, 105);
          doc.text(`Informe (${visCount} vis.)`, cx + colW / 2, rowY + dayHeadH + cellBodyH - 1.3, { align: 'center' });
        }
      });

      y += weekTotalH + weekGap;
    });

    // Pie de página
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    const hoyFmt = new Date().toLocaleDateString('es-VE');
    doc.text(
      `Global Rec — Cronograma Mensual de Jornadas de Campo (${MESES_ES[selectedMonth]} ${selectedYear})  |  Generado el ${hoyFmt}`,
      pageW / 2,
      pageH - 3.5,
      { align: 'center' }
    );

    doc.save(`Calendario_Jornadas_${MESES_ES[selectedMonth]}_${selectedYear}.pdf`);
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto p-4 sm:p-6 relative">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-800 uppercase tracking-wide">
              Jornadas de Campo (Censo)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Cronograma mensual por semanas, asignación de analistas y alertas automáticas
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {saveMsg && (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> {saveMsg}
            </span>
          )}
          <div className="flex items-center bg-white border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() => cambiarMes(-1)}
              className="px-2.5 py-2 hover:bg-slate-100 text-slate-600"
              title="Mes anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1.5 text-xs font-black text-slate-800 uppercase min-w-[145px] text-center">
              {MESES_ES[selectedMonth]} {selectedYear}
            </span>
            <button
              type="button"
              onClick={() => cambiarMes(1)}
              className="px-2.5 py-2 hover:bg-slate-100 text-slate-600"
              title="Mes siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={exportarCalendarioPDF}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
            title="Descargar calendario completo del mes en PDF"
          >
            <FileText className="w-4 h-4" /> Exportar PDF
          </button>

          <button
            type="button"
            onClick={exportarExcel}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
            title="Descargar cronograma en formato Excel (.xlsx)"
          >
            <FileDown className="w-4 h-4" /> Exportar Excel
          </button>

          <button
            type="button"
            onClick={cargarTodo}
            disabled={isLoading}
            className="p-2 bg-white border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refrescar"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* NOTIFICACIÓN AUTOMÁTICA 1 DÍA ANTES (MAÑANA) SI FALTAN ANALISTAS */}
      {alertaManana && (
        <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 animate-pulse">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black uppercase text-amber-900 tracking-wide">
                Aviso 1 día antes — Falta asignar analista para MAÑANA ({fmtDDMM(alertaManana.fecha)})
              </div>
              <p className="text-sm text-amber-800 mt-0.5">
                La jornada de mañana es <strong>{alertaManana.actividad}</strong> y todavía no tiene ningún analista asignado.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => abrirEditorDia(alertaManana.fecha)}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0"
          >
            <UserPlus className="w-4 h-4" /> Asignar Analista Ahora
          </button>
        </div>
      )}

      {/* ALERTA PARA HOY SI FALTA ANALISTA */}
      {alertaHoy && (
        <div className="bg-rose-50 border-2 border-rose-400 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black uppercase text-rose-900 tracking-wide">
                Jornada de HOY ({fmtDDMM(alertaHoy.fecha)}) sin analista asignado
              </div>
              <p className="text-sm text-rose-800 mt-0.5">
                Actividad programada hoy: <strong>{alertaHoy.actividad}</strong>. Asigna el equipo responsable.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => abrirEditorDia(alertaHoy.fecha)}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0"
          >
            <UserPlus className="w-4 h-4" /> Asignar Analista Hoy
          </button>
        </div>
      )}

      {/* TARJETAS RESUMEN */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 flex items-center gap-4">
          <div className="bg-emerald-100 p-3 rounded-xl text-emerald-700">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Jornadas Programadas ({MESES_ES[selectedMonth]})</p>
            <p className="text-2xl font-black text-slate-800">{diasDelMesConActividad.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 flex items-center gap-4">
          <div className={`p-3 rounded-xl ${diasSinAnalistaMes.length > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Días Sin Analista Asignado</p>
            <p className={`text-2xl font-black ${diasSinAnalistaMes.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {diasSinAnalistaMes.length}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 flex items-center gap-4">
          <div className="bg-blue-100 p-3 rounded-xl text-blue-700">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Días con Analista Asignado</p>
            <p className="text-2xl font-black text-emerald-700">{diasConAnalistaMes.length}</p>
          </div>
        </div>
      </div>

      {/* CRONOGRAMA MENSUAL POR SEMANAS (ESTILO TABLA VERDE OFICIAL) */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-300 overflow-hidden">
        {/* Encabezado verde principal del Mes + checks Sábado / Domingo */}
        <div className="bg-[#007a00] text-white py-3 px-4 border-b border-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="hidden sm:block w-48" />
          <div className="font-black tracking-widest text-base sm:text-lg uppercase text-center flex-1">
            {MESES_ES[selectedMonth]} {selectedYear}
          </div>
          <div className="flex items-center gap-3 text-xs font-bold bg-black/20 px-3 py-1.5 rounded-xl border border-white/20">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={incluirSabado}
                onChange={(e) => setIncluirSabado(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-emerald-400"
              />
              Sábado
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={incluirDomingo}
                onChange={(e) => setIncluirDomingo(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-emerald-400"
              />
              Domingo
            </label>
          </div>
        </div>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
            <p className="text-sm">Cargando cronograma...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[820px]">
              <tbody>
                {semanas.map((sem, sIdx) => (
                  <React.Fragment key={sIdx}>
                    {/* Franja verde de la Semana */}
                    <tr>
                      <td
                        colSpan={diasHeaderActivos.length}
                        className="bg-[#007a00] text-white text-center font-black text-xs sm:text-sm py-2 px-4 uppercase tracking-wide border-y border-emerald-900"
                      >
                        {sem.label}
                      </td>
                    </tr>
                    {/* Encabezado días activos */}
                    <tr className="bg-slate-50 border-b border-slate-300">
                      {diasHeaderActivos.map((diaNombre, dIdx) => {
                        const iso = sem.days[dIdx];
                        const isHoy = iso === hoyStr;
                        const isManana = iso === mananaStr;
                        return (
                          <th
                            key={diaNombre}
                            className={`py-2 px-2 text-center text-xs font-black border-r last:border-r-0 border-slate-300 ${
                              isHoy
                                ? 'bg-emerald-100 text-emerald-900'
                                : isManana
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'text-slate-800'
                            }`}
                          >
                            {diaNombre}
                            {iso && (
                              <span className="ml-1.5 text-[10px] font-mono font-bold opacity-75">
                                ({fmtDDMM(iso)})
                              </span>
                            )}
                            {isHoy && <span className="ml-1 text-[9px] bg-emerald-700 text-white px-1.5 py-0.5 rounded">HOY</span>}
                            {isManana && <span className="ml-1 text-[9px] bg-amber-600 text-white px-1.5 py-0.5 rounded">MAÑANA</span>}
                          </th>
                        );
                      })}
                    </tr>
                    {/* Celdas de Actividades y Analistas */}
                    <tr className="border-b border-slate-300">
                      {sem.days.map((iso, dIdx) => {
                        if (!iso) {
                          return (
                            <td
                              key={dIdx}
                              style={{ width: `${100 / diasHeaderActivos.length}%` }}
                              className="p-3 bg-slate-100/70 border-r last:border-r-0 border-slate-300 align-top"
                            />
                          );
                        }
                        const dia = diasMap[iso];
                        const actividad = dia?.actividad?.trim() || '';
                        const analistas = dia?.analistas || [];
                        const faltaAnalista = actividad !== '' && analistas.length === 0;
                        const isAlertaUrgente = faltaAnalista && (iso === mananaStr || iso === hoyStr);

                        return (
                          <td
                            key={iso}
                            onClick={() => abrirEditorDia(iso)}
                            style={{ width: `${100 / diasHeaderActivos.length}%` }}
                            className={`p-3 border-r last:border-r-0 border-slate-300 align-top cursor-pointer transition-colors group ${
                              isAlertaUrgente
                                ? 'bg-amber-50/90 hover:bg-amber-100/80'
                                : actividad
                                  ? 'bg-white hover:bg-emerald-50/50'
                                  : 'bg-slate-50/40 hover:bg-slate-100/70'
                            }`}
                            title="Haz clic para editar actividad o asignar analistas"
                          >
                            <div className="min-h-[78px] flex flex-col justify-between gap-2">
                              <div className="text-center space-y-1">
                                {actividad ? (
                                  <>
                                    {(() => {
                                      const tAct = inferTipoActividad(dia);
                                      const tMeta = TIPOS_ACTIVIDAD.find((x) => x.id === tAct);
                                      const badgeLabel =
                                        tAct === 'OTROS'
                                          ? (dia?.actividadPersonalizada?.trim() || 'Otros')
                                          : tMeta?.label;
                                      return tMeta ? (
                                        <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${tMeta.badgeCls}`}>
                                          {badgeLabel}
                                        </span>
                                      ) : null;
                                    })()}
                                    <div className="text-xs font-extrabold text-slate-800 leading-snug">
                                      {dia?.sector || actividad}
                                    </div>
                                  </>
                                ) : (
                                  <div className="text-[11px] text-slate-300 italic py-2 group-hover:text-slate-500">
                                    + Programar día
                                  </div>
                                )}
                              </div>

                              {actividad && (
                                <div className="pt-1.5 border-t border-slate-100 flex flex-col items-center gap-1">
                                  {analistas.length > 0 ? (
                                    <div className="flex flex-wrap justify-center gap-1">
                                      {analistas.map((an) => (
                                        <span
                                          key={an}
                                          className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold"
                                        >
                                          {an}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                        isAlertaUrgente
                                          ? 'bg-rose-100 text-rose-700 border-rose-300 animate-pulse'
                                          : 'bg-amber-100 text-amber-800 border-amber-200'
                                      }`}
                                    >
                                      <UserPlus className="w-3 h-3" /> Sin analista
                                    </span>
                                  )}
                                  <div className="mt-1 flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        abrirReporteDia(iso);
                                      }}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
                                        dia?.reporte
                                          ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                                          : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400 hover:text-emerald-700'
                                      }`}
                                      title="Redactar o descargar Reporte de Jornada (PDF / WhatsApp)"
                                    >
                                      <FileText className="w-3 h-3" />
                                      {dia?.reporte ? `Informe (${dia.reporte.usuariosVisitados?.length || 0})` : 'Informe'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        eliminarJornadaDia(iso);
                                      }}
                                      className="inline-flex items-center justify-center p-1 rounded-lg bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-300 transition-colors"
                                      title="Eliminar jornada de este día"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL PARA EDITAR DÍA Y ASIGNAR ANALISTA(S) */}
      {editingFecha && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#007a00] to-emerald-700 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <Edit3 className="w-4 h-4" /> Jornada del {editingFecha}
                </h3>
                <p className="text-xs text-emerald-100 mt-0.5">
                  Define la actividad/sector y asigna los analistas responsables
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingFecha(null)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={guardarDia} className="p-6 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-extrabold uppercase text-slate-600">
                    Actividad de la Jornada *
                  </label>
                  {editTipoActividad && (
                    <button
                      type="button"
                      onClick={() => { setEditTipoActividad(''); setEditActividadOtros(''); setEditSector(''); }}
                      className="text-[11px] font-bold text-slate-400 hover:text-rose-600"
                    >
                      Dejar día libre
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {TIPOS_ACTIVIDAD.map((t) => {
                    const active = editTipoActividad === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setEditTipoActividad(t.id)}
                        className={`py-2.5 px-2.5 rounded-xl text-xs font-black uppercase border-2 transition-all ${
                          active
                            ? 'bg-[#007a00] text-white border-[#007a00] shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
                {editTipoActividad === 'OTROS' && (
                  <div className="mt-2.5">
                    <input
                      type="text"
                      value={editActividadOtros}
                      onChange={(e) => setEditActividadOtros(e.target.value)}
                      placeholder="Escriba la actividad personalizada (ej: PUNTO INFORMATIVO, REUNIÓN...)"
                      className="w-full border border-amber-400 bg-amber-50/40 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 uppercase focus:outline-none focus:border-emerald-600"
                      autoFocus
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1.5">
                  Sector
                </label>
                <input
                  type="text"
                  value={editSector}
                  onChange={(e) => setEditSector(e.target.value)}
                  placeholder="Escriba el sector manualmente..."
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 uppercase focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-extrabold uppercase text-slate-600">
                    Asignar Analista(s) ({editAnalistas.length} seleccionados)
                  </label>
                  {editAnalistas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEditAnalistas([])}
                      className="text-[11px] font-bold text-rose-600 hover:underline"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/40">
                  {trabajadores.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400 text-center">No hay trabajadores activos registrados.</div>
                  ) : (
                    trabajadores.map((t) => {
                      const label = t.nombre || t.usuario;
                      const checked = editAnalistas.includes(label);
                      return (
                        <label
                          key={t.id}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs transition-colors ${
                            checked ? 'bg-emerald-50/80' : 'hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAnalistaModal(label)}
                              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <div>
                              <span className="font-bold text-slate-800">{label}</span>
                              <span className="text-[10px] font-mono text-slate-400 ml-1.5">@{t.usuario}</span>
                            </div>
                          </div>
                          <span className="text-[10px] text-slate-500">{t.rol}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1">
                  Notas / Observaciones (Opcional)
                </label>
                <input
                  type="text"
                  value={editNotas}
                  onChange={(e) => setEditNotas(e.target.value)}
                  placeholder="Punto de encuentro, hora..."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-700 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const f = editingFecha;
                      setEditingFecha(null);
                      if (f) abrirReporteDia(f);
                    }}
                    className="px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-extrabold hover:bg-emerald-100 inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    Informe
                  </button>
                  {editingFecha && diasMap[editingFecha]?.actividad && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => eliminarJornadaDia(editingFecha)}
                      className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-extrabold hover:bg-rose-100 inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-4 h-4" />
                      Eliminar
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingFecha(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 rounded-xl bg-[#007a00] hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Save className="w-4 h-4" />
                    {isSaving ? 'Guardando...' : 'Guardar Jornada'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE REPORTE DE JORNADA (DESCARGABLE EN PDF / TXT / WHATSAPP) */}
      {reporteFecha && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-3xl max-h-[92vh] shadow-2xl overflow-hidden flex flex-col">
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#007a00] to-emerald-700 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <FileText className="w-5 h-5" /> Reporte de Jornada — {fmtFechaLargaEs(reporteFecha)}
                </h3>
                <p className="text-xs text-emerald-100 mt-0.5">
                  Completa los datos del despliegue para guardar y descargar el informe oficial en PDF o copiar para WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReporteFecha(null)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" /> Hora de inicio / Horario
                  </label>
                  <input
                    type="text"
                    value={repHorario}
                    onChange={(e) => setRepHorario(e.target.value)}
                    placeholder="Ej: 8Am / 12Pm"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Zona ejecutada
                  </label>
                  <input
                    type="text"
                    value={repZona}
                    onChange={(e) => setRepZona(e.target.value)}
                    placeholder="Ej: Av. Hugo Chávez - Punto informativo terminal de pasajeros"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1">
                    Equipo Participante
                  </label>
                  <input
                    type="text"
                    value={repEquipo}
                    onChange={(e) => setRepEquipo(e.target.value)}
                    placeholder="Ej: Edifel Aranguren, Rosangel Puertas, Yoanna Arens y Jose Monroy"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1">
                    ISMA (Acompañamiento)
                  </label>
                  <input
                    type="text"
                    value={repIsma}
                    onChange={(e) => setRepIsma(e.target.value)}
                    placeholder="Ej: Elizabeth y Jennedier"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1">
                  Resumen / Descripción de la Jornada
                </label>
                <textarea
                  rows={3}
                  value={repResumen}
                  onChange={(e) => setRepResumen(e.target.value)}
                  placeholder="Durante el día de hoy se realizó una jornada..."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-emerald-600"
                />
              </div>

              {/* Sección de Usuarios / Comercios Visitados */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold uppercase text-slate-700">
                    Usuarios / Comercios Visitados ({repVisitados.length})
                  </label>
                  {repVisitados.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRepVisitados([])}
                      className="text-[11px] font-bold text-rose-600 hover:underline"
                    >
                      Limpiar lista
                    </button>
                  )}
                </div>

                {/* Buscador en contribuyentes registrados */}
                <div className="relative">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={busquedaContrib}
                      onChange={(e) => setBusquedaContrib(e.target.value)}
                      placeholder="Buscar contribuyente registrado por nombre o RIF para agregarlo..."
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                    {buscandoContrib && (
                      <Loader2 className="w-4 h-4 text-emerald-600 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  {resultadosContrib.length > 0 && (
                    <div className="mt-1 max-h-40 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                      {resultadosContrib.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            agregarUsuarioAReporte(c.contribuyente);
                            setBusquedaContrib('');
                            setResultadosContrib([]);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-emerald-50 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 truncate">{c.contribuyente}</div>
                            {c.sector && <div className="text-[10px] text-slate-400 truncate">{c.sector}</div>}
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 shrink-0">{c.identidad}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Entrada manual (soporta 1 o varias líneas pegadas) */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nuevoUsuarioTxt}
                    onChange={(e) => setNuevoUsuarioTxt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        agregarUsuarioAReporte(nuevoUsuarioTxt);
                        setNuevoUsuarioTxt('');
                      }
                    }}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData('text');
                      if (pasted.includes('\n')) {
                        e.preventDefault();
                        agregarUsuarioAReporte(pasted);
                        setNuevoUsuarioTxt('');
                      }
                    }}
                    placeholder="O escribir comercio manual (Enter para agregar; puedes pegar varias líneas)..."
                    className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      agregarUsuarioAReporte(nuevoUsuarioTxt);
                      setNuevoUsuarioTxt('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-4 h-4" /> Agregar
                  </button>
                </div>

                {/* Listado de visitados */}
                {repVisitados.length > 0 ? (
                  <div className="max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {repVisitados.map((u, idx) => (
                      <div key={idx} className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-700 font-medium">
                          <span className="font-mono text-slate-400 mr-2">{idx + 1}.</span>
                          {u}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRepVisitados((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                          title="Quitar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 italic text-center py-2">
                    Aún no has agregado usuarios visitados en esta jornada.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-600 mb-1">
                  Observaciones / Conclusión de Cierre
                </label>
                <textarea
                  rows={2}
                  value={repCierre}
                  onChange={(e) => setRepCierre(e.target.value)}
                  placeholder="Ej: Los 13 usuarios indicaron que pagarán parte de su deuda antes de finalizar el año 2026."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-emerald-600"
                />
              </div>

              {/* REGISTRO FOTOGRÁFICO PARA EL PDF */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-extrabold uppercase text-slate-700 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-emerald-700" />
                      Registro Fotográfico ({repFotos.length})
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Las fotos cargadas se adjuntarán automáticamente en una galería dentro del informe PDF.
                    </p>
                  </div>
                  <label className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
                    {cargandoFotos ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                    {cargandoFotos ? 'Procesando...' : 'Cargar Fotos'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={cargandoFotos}
                      onChange={handleSubirFotos}
                      className="hidden"
                    />
                  </label>
                </div>

                {repFotos.length === 0 ? (
                  <div className="text-center py-5 border-2 border-dashed border-slate-300 rounded-xl text-xs text-slate-400">
                    No hay fotos adjuntas todavía. Haz clic en <strong>Cargar Fotos</strong> para agregar evidencias de la jornada.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {repFotos.map((foto, idx) => (
                      <div key={foto.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs flex flex-col">
                        <div className="relative aspect-[4/3] bg-slate-100">
                          <img
                            src={foto.dataUrl}
                            alt={foto.pie || `Foto ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setRepFotos((prev) => prev.filter((f) => f.id !== foto.id))}
                            className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-rose-600/90 hover:bg-rose-700 text-white shadow-sm"
                            title="Eliminar foto"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold">
                            Foto {idx + 1}
                          </span>
                        </div>
                        <div className="p-2 space-y-1.5">
                          <select
                            value={foto.contribuyente || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRepFotos((prev) =>
                                prev.map((f) => (f.id === foto.id ? { ...f, contribuyente: val } : f))
                              );
                            }}
                            className="w-full text-[11px] font-bold border border-emerald-300 bg-emerald-50/40 rounded-lg px-2 py-1 text-slate-800 focus:outline-none focus:border-emerald-600"
                          >
                            <option value="">— Seleccionar contribuyente —</option>
                            {repVisitados
                              .filter(
                                (u) =>
                                  u === foto.contribuyente ||
                                  !repFotos.some((other) => other.id !== foto.id && other.contribuyente === u)
                              )
                              .map((u, uIdx) => (
                                <option key={`${u}_${uIdx}`} value={u}>
                                  {u}
                                </option>
                              ))}
                          </select>
                          <input
                            type="text"
                            value={foto.pie || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRepFotos((prev) =>
                                prev.map((f) => (f.id === foto.id ? { ...f, pie: val } : f))
                              );
                            }}
                            placeholder="Observación o nombre manual (opcional)"
                            className="w-full text-[11px] border border-slate-200 rounded-lg px-2 py-1 text-slate-700 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopiarTexto}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {copiadoOk ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copiadoOk ? 'Copiado para WhatsApp' : 'Copiar Texto'}
                </button>
                <button
                  type="button"
                  onClick={handleDescargarTXT}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <FileDown className="w-4 h-4" />
                  Descargar TXT
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => guardarReporteDia(true)}
                  className="px-4 py-2 rounded-xl border border-emerald-600 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  {isSaving ? 'Guardando...' : 'Solo Guardar'}
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleDescargarPDF}
                  className="px-5 py-2 rounded-xl bg-[#007a00] hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                >
                  <FileDown className="w-4 h-4" />
                  Guardar y Descargar PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
