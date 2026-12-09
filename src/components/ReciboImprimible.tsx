'use client';
import React from 'react';
import { formatBs } from '@/lib/formatCurrency';

interface ReciboProps {
  reciboNo: string;
  controlWeb?: string;
  fechaEmision: string;
  codContribuyente: string;
  razonSocial: string;
  domicilioFiscal: string;
  rifCi: string;
  caja: string;
  conceptos: {
    descripcion: string;
    precioUnit: number;
    total: number;
  }[];
  subTotal: number;
  exento: number;
  iva: number;
  total: number;
  formaPago: string;
  banco: string;
  referencia: string;
  esAbono?: boolean;
  montoCancelado?: number;
  montoPendiente?: number;
  saldoFavorGenerado?: number;
  tasaBcv?: number;
  historialPagos?: {
    formaPago: string;
    banco: string;
    referencia: string;
    monto: number;
    fecha: string;
  }[];
}

function normalizarFormaPago(fp: string): 'PUNTO_VENTA' | 'TRANSFERENCIA' | 'EFECTIVO' | 'OTRO' {
  const v = (fp || '').toLowerCase().trim();
  if (v.includes('debito') || v.includes('punto')) return 'PUNTO_VENTA';
  if (v.includes('transfer')) return 'TRANSFERENCIA';
  if (v.includes('efectivo') || v.includes('cash')) return 'EFECTIVO';
  return 'OTRO';
}

const cleanDirRecibo = (raw?: string) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  // Evitar repetir "| Exacta: ..." si el texto después de "| Exacta:" es idéntico al anterior
  const idx = s.indexOf('| Exacta:');
  if (idx > 0) {
    const a = s.slice(0, idx).trim();
    const b = s.slice(idx + 9).trim();
    if (a.toUpperCase() === b.toUpperCase()) return a;
  }
  return s;
};

/**
 * Resuelve el inmueble/cuenta contrato y su dirección exacta a partir de las referencias
 * de facturas (ej. CM-I-000536-06-2025, CM-N-97456-09-2026) para un contribuyente.
 */
export function resolverInmuebleYDireccionPorReferencias(
  inmuebles: any[],
  identidad: string,
  refs: string[] = [],
  fallbackDir = 'TUCACAS, MUNICIPIO SILVA, FALCÓN'
): { inmuebleMatch: any | null; codContribuyente: string; domicilioFiscal: string } {
  const norm = (s: any) => String(s || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const idNorm = norm(identidad);
  const misInms = (inmuebles || []).filter((i: any) =>
    norm(i.identidad || i.Identidad) === idNorm && i.estado !== 'Eliminado'
  );

  if (misInms.length === 0) {
    return {
      inmuebleMatch: null,
      codContribuyente: identidad || '',
      domicilioFiscal: fallbackDir.toUpperCase(),
    };
  }

  const matchedInms: any[] = [];
  const seenIds = new Set<string>();

  for (const ref of refs || []) {
    const m = String(ref || '').trim().match(/^CM-(.+?)-\d{2}-\d{4}$/i);
    if (!m) continue;
    const refCodeNorm = norm(m[1]);
    if (!refCodeNorm) continue;

    // 1. Coincidencia exacta por inmueble o cod_cont
    let hit = misInms.find((inm: any) => {
      const inmNorm = norm(inm.inmueble || inm.Inmueble);
      const codNorm = norm(inm.cod_cont || inm.CodCont);
      return (inmNorm && inmNorm !== 'PRINCIPAL' && inmNorm === refCodeNorm) || (codNorm && codNorm === refCodeNorm);
    });
    // 2. Coincidencia parcial (ej. CM-C-000227-Inmueble2-12-2026)
    if (!hit) {
      hit = misInms.find((inm: any) => {
        const inmNorm = norm(inm.inmueble || inm.Inmueble);
        const codNorm = norm(inm.cod_cont || inm.CodCont);
        return (inmNorm && inmNorm.length > 2 && inmNorm !== 'PRINCIPAL' && refCodeNorm.includes(inmNorm)) ||
               (codNorm && codNorm.length > 2 && refCodeNorm.includes(codNorm));
      });
    }

    if (hit) {
      const hitKey = String(hit.id ?? hit.cod_cont ?? hit.inmueble ?? hit.direccion ?? '');
      if (!seenIds.has(hitKey)) {
        seenIds.add(hitKey);
        matchedInms.push(hit);
      }
    }
  }

  const primary = matchedInms[0] || misInms[0];
  const dirsUnicas = Array.from(
    new Set(
      (matchedInms.length > 0 ? matchedInms : [primary])
        .map((i: any) => cleanDirRecibo(i.direccion))
        .filter(Boolean)
        .map((d) => d.toUpperCase())
    )
  );

  const codsUnicos = Array.from(
    new Set(
      (matchedInms.length > 0 ? matchedInms : [primary])
        .map((i: any) => String(i.cod_cont || '').trim())
        .filter(Boolean)
    )
  );

  return {
    inmuebleMatch: primary,
    codContribuyente: codsUnicos.length > 0 ? codsUnicos.join(' / ') : (primary?.cod_cont || identidad || ''),
    domicilioFiscal: dirsUnicas.length > 0 ? dirsUnicas.join(' / ') : fallbackDir.toUpperCase(),
  };
}

// Hoja Letter Portrait: 216mm x 279mm
// Márgenes 5mm → área útil: 206mm x 269mm
// Media hoja (superior): 206mm x 134mm
const HALF_WIDTH = '206mm';
const HALF_HEIGHT = '134mm';

export function ReciboImprimible({ data }: { data: ReciboProps }) {
  const fpNorm = normalizarFormaPago(data.formaPago);
  let totalPagado = data.total;
  if (data.montoCancelado !== undefined && data.montoCancelado > 0) {
    totalPagado = data.montoCancelado;
  } else if (data.esAbono && data.montoCancelado !== undefined) {
    totalPagado = data.montoCancelado;
  }

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: Letter portrait;
            margin: 5mm;
          }
          body * { visibility: hidden !important; }
          .recibo-print-area, .recibo-print-area * { visibility: visible !important; }
          .recibo-print-area {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            max-width: 206mm !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
          }
          .recibo-preview-wrapper {
            display: none !important;
          }
        }

        /* Vista previa en pantalla */
        .recibo-preview-wrapper {
          width: 100%;
          overflow-x: auto;
        }
        .recibo-sheet-preview {
          width: 560px;
          border: 2px dashed #94a3b8;
          background: #f8fafc;
          padding: 4px;
          position: relative;
        }
        .recibo-cut-line {
          position: absolute;
          left: 0; right: 0; bottom: 0;
          height: 2px;
          background: repeating-linear-gradient(to right, #64748b 0, #64748b 6px, transparent 6px, transparent 12px);
        }
        .recibo-cut-label {
          position: absolute;
          bottom: -18px;
          left: 50%;
          transform: translateX(-50%);
          font-size: 10px;
          color: #64748b;
          white-space: nowrap;
          font-family: Arial, sans-serif;
        }
        /* Ocultar el area de impresion duplicada en pantalla */
        .recibo-print-area {
          display: none;
        }
      `}</style>

      {/* Vista previa en pantalla */}
      <div className="recibo-preview-wrapper">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 11, color: '#64748b', fontFamily: 'Arial,sans-serif' }}>
            📄 Vista previa — Media hoja Letter portrait (206mm × 134mm) · La mitad inferior queda libre
          </span>
        </div>
        <div className="recibo-sheet-preview">
          <ReciboContenido data={data} fpNorm={fpNorm} totalPagado={totalPagado} />
          <div className="recibo-cut-line" />
          <div className="recibo-cut-label">✂ cortar</div>
        </div>
      </div>

      {/* Área de impresión real */}
      <div className="recibo-print-area">
        <ReciboContenido data={data} fpNorm={fpNorm} totalPagado={totalPagado} />
      </div>
    </>
  );
}

function ReciboContenido({
  data, fpNorm, totalPagado
}: {
  data: ReciboProps;
  fpNorm: string;
  totalPagado: number;
}) {
  const B = '1px solid #000';
  const cell = { padding: '2px 5px', borderRight: B, borderBottom: '1px solid #eee', fontSize: 8.5 } as React.CSSProperties;

  return (
    <div style={{
      background: '#fff', color: '#000', border: B,
      fontFamily: 'Arial, sans-serif', fontSize: 8.5,
      /* En pantalla ocupa todo el .recibo-sheet-preview;
         en impresión el wrapper ya está a 134mm */
      width: '100%',
    }}>

      {/* ── ENCABEZADO ── */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom: B, padding:'3px 6px' }}>
        <div style={{ display:'flex', alignItems:'center', gap:5 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo_alcaldia.png" alt="" style={{ width:30, height:30, objectFit:'contain' }} />
          <div>
            <div style={{ fontWeight:'bold', fontSize:8, lineHeight:1.2 }}>
              INSTITUTO SOCIALISTA MUNICIPAL PARA EL AMBIENTE (I.S.M.A)
            </div>
            <div style={{ fontSize:7, lineHeight:1.2 }}>
              AV LIBERTADOR CC GRILL NIVEL 01 OF 03 BARRIO LIBERTADOR TUCACAS FALCON 2054
            </div>
            <div style={{ fontSize:7.5, fontWeight:'bold' }}>RIF: G-200076739</div>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo_isma.png" alt="" style={{ width:60, height:22, objectFit:'contain' }} />
      </div>

      {/* ── TÍTULO ── */}
      <div style={{ textAlign:'center', fontWeight:'bold', fontSize:9.5, letterSpacing:'0.05em', borderBottom: B, padding:'2px 0' }}>
        {data.esAbono ? 'RECIBO DE ABONO / PAGO PARCIAL' : 'RECIBO DE ASEO URBANO'}
      </div>

      {/* ── DATOS CONTRIBUYENTE + Nro ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 80px', borderBottom: B }}>
        <div style={{ padding:'3px 6px', borderRight: B, lineHeight:1.55 }}>
          <div style={{ fontSize:8 }}>
            <strong>Fecha de Emisión:</strong> {data.fechaEmision}
            {data.tasaBcv ? <span style={{ color:'#b91c1c' }}> | Tasa BCV: Bs. {data.tasaBcv}</span> : ''}
          </div>
          <div style={{ fontSize:8 }}><strong>Cod.:</strong> {data.codContribuyente}</div>
          <div style={{ fontSize:8 }}><strong>Nombre:</strong> {data.razonSocial}</div>
          <div style={{ fontSize:7.5 }}><strong>Domicilio:</strong> {data.domicilioFiscal}</div>
          <div style={{ fontSize:8 }}><strong>RIF / C.I.:</strong> {data.rifCi}</div>
        </div>
        <div style={{ padding:'3px 5px', fontSize:8, lineHeight:1.7 }}>
          <div><strong>RECIBO N°</strong></div>
          <div>{data.reciboNo}</div>
          {data.controlWeb && (
            <><div style={{ marginTop:2 }}><strong>N°WEB</strong></div><div style={{ fontSize:7 }}>{data.controlWeb}</div></>
          )}
          <div style={{ marginTop:2 }}><strong>CAJERO:</strong></div>
          <div style={{ fontSize:7 }}>{data.caja}</div>
        </div>
      </div>

      {/* ── TABLA CONCEPTOS ── */}
      <table style={{ width:'100%', borderCollapse:'collapse', borderBottom: B }}>
        <thead>
          <tr style={{ borderBottom: B }}>
            <th style={{ ...cell, textAlign:'left', width:'55%', borderBottom:'none', fontWeight:'bold' }}>CONCEPTO</th>
            <th style={{ ...cell, textAlign:'right', width:'22%', borderBottom:'none', fontWeight:'bold' }}>PRECIO UNIT</th>
            <th style={{ padding:'2px 5px', textAlign:'right', width:'23%', fontWeight:'bold', fontSize:8.5 }}>TOTAL</th>
          </tr>
          <tr style={{ borderBottom: B, background:'#f1f5f9' }}>
            <td style={{ ...cell, borderBottom: B }}></td>
            <td style={{ ...cell, textAlign:'center', fontWeight:'bold', borderBottom: B }}>Bs.</td>
            <td style={{ padding:'2px 5px', textAlign:'center', fontWeight:'bold', borderBottom: B, fontSize:8.5 }}>Bs.</td>
          </tr>
        </thead>
        <tbody>
          {data.conceptos.map((c, i) => (
            <tr key={i}>
              <td style={{ ...cell, textAlign:'left', whiteSpace: 'pre-line' }}>{c.descripcion}</td>
              <td style={{ ...cell, textAlign:'right' }}>{c.precioUnit > 0 ? `Bs. ${formatBs(c.precioUnit)}` : ''}</td>
              <td style={{ padding:'2px 5px', textAlign:'right', borderBottom:'1px solid #eee', fontSize:8.5 }}>{c.total > 0 ? `Bs. ${formatBs(c.total)}` : ''}</td>
            </tr>
          ))}
          {data.saldoFavorGenerado !== undefined && data.saldoFavorGenerado > 0 && (
            <tr>
              <td style={{ ...cell, textAlign:'left' }}>Excedente (Saldo a Favor)</td>
              <td style={{ ...cell, textAlign:'right' }}>Bs. {formatBs(data.saldoFavorGenerado)}</td>
              <td style={{ padding:'2px 5px', textAlign:'right', borderBottom:'1px solid #eee', fontSize:8.5 }}>Bs. {formatBs(data.saldoFavorGenerado)}</td>
            </tr>
          )}
          <tr style={{ height:8 }}>
            <td style={{ borderRight: B }}></td>
            <td style={{ borderRight: B }}></td>
            <td></td>
          </tr>
        </tbody>
      </table>

      {/* ── ABONO ── */}
      {data.esAbono && data.montoCancelado !== undefined && data.montoPendiente !== undefined && (
        <div style={{ borderBottom: B, fontSize:8 }}>
          <div style={{ background:'#fefce8', padding:'2px 6px', fontWeight:'bold', textAlign:'center', borderBottom: B }}>
            INFORMACIÓN DE PAGO PARCIAL
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr' }}>
            <div style={{ padding:'2px 6px', borderRight: B }}><strong>Monto Cancelado:</strong></div>
            <div style={{ padding:'2px 6px', textAlign:'right', fontWeight:'bold', color:'#166534' }}>Bs. {formatBs(data.montoCancelado)}</div>
            <div style={{ padding:'2px 6px', borderRight: B, borderTop: B }}><strong>Saldo Pendiente:</strong></div>
            <div style={{ padding:'2px 6px', textAlign:'right', fontWeight:'bold', color:'#b91c1c', borderTop: B }}>Bs. {formatBs(data.montoPendiente)}</div>
          </div>
        </div>
      )}

      {/* ── PIE: FORMA DE PAGO + TOTALES ── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 110px' }}>
        <div style={{ padding:'3px 6px', borderRight: B, fontSize:8 }}>
          <div style={{ fontWeight:'bold', marginBottom:2 }}>Forma de Pago:</div>
          <div style={{ display:'flex', gap:8, marginBottom:2 }}>
            <span>PUNTO DE VENTA <strong style={{ display:'inline-block', width:12, textAlign:'center', border: B }}>{fpNorm==='PUNTO_VENTA'?'X':''}</strong></span>
            <span>TRANSFERENCIA <strong style={{ display:'inline-block', width:12, textAlign:'center', border: B }}>{fpNorm==='TRANSFERENCIA'?'X':''}</strong></span>
          </div>
          <div>
            <strong>Banco:</strong> {data.banco}&nbsp;
            <strong>Ref:</strong> {data.referencia}&nbsp;
            <strong>Monto:</strong> Bs. {formatBs(totalPagado)}
          </div>
        </div>
        <div style={{ fontSize:8 }}>
          {([['Sub-Total', data.subTotal], ['Exento', data.exento], ['Iva (16%)', data.iva]] as [string,number][]).map(([label,val]) => (
            <div key={label} style={{ display:'flex', justifyContent:'space-between', padding:'1px 5px', borderBottom:'1px solid #eee' }}>
              <span style={{ fontWeight:'bold' }}>{label}</span>
              <span>Bs. {formatBs(val)}</span>
            </div>
          ))}
          {data.saldoFavorGenerado !== undefined && data.saldoFavorGenerado > 0 && (
            <div style={{ display:'flex', justifyContent:'space-between', padding:'1px 5px', borderBottom:'1px solid #eee' }}>
              <span style={{ fontWeight:'bold' }}>Excedente (a favor)</span>
              <span>Bs. {formatBs(data.saldoFavorGenerado)}</span>
            </div>
          )}
          <div style={{ display:'flex', justifyContent:'space-between', padding:'2px 5px', background:'#f1f5f9', fontWeight:'bold', borderTop: B }}>
            <span>Total</span><span>Bs. {formatBs(data.total + (data.saldoFavorGenerado || 0))}</span>
          </div>
          {data.esAbono && data.montoCancelado !== undefined && (
            <div style={{ display:'flex', justifyContent:'space-between', padding:'2px 5px', background:'#f0fdf4', fontWeight:'bold', color:'#166534', borderTop: B }}>
              <span>Abonado</span><span>Bs. {formatBs(data.montoCancelado)}</span>
            </div>
          )}
        </div>
      </div>

      {/* ── HISTORIAL ── */}
      {data.historialPagos && data.historialPagos.length > 0 && (
        <div style={{ borderTop: B, fontSize:7.5 }}>
          <div style={{ background:'#f1f5f9', padding:'1px 6px', fontWeight:'bold', textAlign:'center', borderBottom: B }}>
            DESGLOSE DE PAGOS REALIZADOS
          </div>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ borderBottom: B }}>
                {['FECHA','MÉTODO','BANCO','REFERENCIA','MONTO'].map((h,i) => (
                  <th key={h} style={{ padding:'1px 3px', borderRight:i<4?B:'none', textAlign:i===4?'right':'left', fontWeight:'bold' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.historialPagos.map((hp,idx) => (
                <tr key={idx} style={{ borderBottom:'1px solid #eee' }}>
                  <td style={{ padding:'1px 3px', borderRight: B }}>{hp.fecha}</td>
                  <td style={{ padding:'1px 3px', borderRight: B }}>{hp.formaPago}</td>
                  <td style={{ padding:'1px 3px', borderRight: B }}>{hp.banco}</td>
                  <td style={{ padding:'1px 3px', borderRight: B }}>{hp.referencia}</td>
                  <td style={{ padding:'1px 3px', textAlign:'right', fontWeight:'bold', color:'#166534' }}>Bs. {formatBs(hp.monto)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

