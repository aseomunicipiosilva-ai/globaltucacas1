export type SectorContribuyente = 'Comercial' | 'Residencial' | 'Industrial';

const INDUSTRIAL_KEYWORDS = [
  'industrial',
  'industria ',
  'fábrica',
  'fabrica',
  'concretera',
  'embotelladora',
  'suministros industriales',
  'trituradora',
  'aserradero',
  'tornería',
  'torneria',
  'rectificadora',
];

const RESIDENCIAL_KEYWORDS = [
  'condominio residencial',
  'tipo i:',
  'tipo ii:',
  'tipo iii:',
  'tipo iv:',
  'residencial',
  'vivienda',
];

/**
 * Clasifica un pago o contribuyente en Comercial, Residencial o Industrial
 * usando los metadatos del padrón de contribuyentes/inmuebles.
 */
export function clasificarSectorContribuyente(
  identidad: string | undefined,
  contribuyentes: any[],
  contribNombre?: string
): SectorContribuyente {
  const clean = (s: any) => String(s || '').replace(/[-.\s]/g, '').toUpperCase();
  const idClean = clean(identidad);
  const found = contribuyentes.find((c: any) => {
    const cid = clean(c.identidad || c.Identidad);
    return idClean && cid === idClean;
  });

  const clasif = String(found?.Clasificacion || found?.clasificacion || '').toLowerCase();
  const tipo = String(found?.Tipo || found?.tipo || found?.TipoInmueble || '').toLowerCase();
  const act = String(found?.Actividad || found?.actividad_principal || '').toLowerCase();
  const nom = String(found?.Contribuyente || found?.contribuyente || contribNombre || '').toLowerCase();

  if (
    clasif.includes('industrial') ||
    INDUSTRIAL_KEYWORDS.some((kw) => act.includes(kw))
  ) {
    return 'Industrial';
  }

  if (
    clasif === 'residencial' ||
    clasif === 'condominio' ||
    tipo === 'apartamento' ||
    tipo === 'casa' ||
    tipo === 'vivienda' ||
    tipo === 'residencial' ||
    tipo.includes('penthouse') ||
    tipo.includes('pentnhouse') ||
    RESIDENCIAL_KEYWORDS.some((kw) => act.startsWith(kw)) ||
    (nom.includes('condominio') && !nom.includes('comercial'))
  ) {
    return 'Residencial';
  }

  return 'Comercial';
}
