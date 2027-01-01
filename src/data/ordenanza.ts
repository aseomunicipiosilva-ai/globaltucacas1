import {
  ACTIVIDADES_COMERCIALES_2026,
  ACTIVIDADES_COMERCIALES_2027,
  CUTOVER_ENERO_2027_UTC_MS,
} from '@/lib/ajusteTarifarioEnero2027';

export const ordenanzaData = {
  clasificaciones: ['Residencial', 'Comercial/Institucional', 'Mixto', 'Industrial', 'Otros'],
  tiposResidenciales: [
    { label: 'Tipo I: Viviendas en zonas populares', factor: 0.50 },
    { label: 'Tipo II: Apartamentos', factor: 3.00 },
    { label: 'Tipo III: Casas', factor: 2.50 },
    { label: 'Tipo IV: Penthouse, Town House, Quintas, Villas', factor: 5.00 }
  ],
  nivelesMetraje: [
    '0 - 50 m²',
    '51 - 100 m²',
    '101 - 200 m²',
    'Mayor a 201 m²'
  ],
  get actividadesComerciales() {
    return Date.now() >= CUTOVER_ENERO_2027_UTC_MS
      ? ACTIVIDADES_COMERCIALES_2027
      : ACTIVIDADES_COMERCIALES_2026;
  },
  actividadesIndustriales: [
    { label: 'Trituradora de materiales', factores: [10, 15, 20, 25] },
    { label: 'Fábrica de botones', factores: [30, 50, 70, 90] },
    { label: 'Fábrica de calzado', factores: [30, 50, 70, 90] },
    { label: 'Fábrica de cartón', factores: [30, 50, 70, 90] },
    { label: 'Fábrica de cerámica', factores: [30, 50, 70, 90] },
    { label: 'Fábrica de hielo', factores: [30, 50, 70, 90] },
    { label: 'Fábrica de lámparas', factores: [30, 50, 70, 90] },
    { label: 'Fábrica de persianas', factores: [30, 50, 70, 90] },
    { label: 'Fábrica de tapas', factores: [30, 50, 70, 90] },
    { label: 'Industria alimenticia', factores: [100, 200, 300, 400] },
    { label: 'Industria Cervecera', factores: [80, 160, 210, 300] },
    { label: 'Industria del calzado', factores: [30, 50, 70, 90] },
    { label: 'Industria del mueble', factores: [30, 50, 70, 90] },
    { label: 'Industria del plástico', factores: [30, 50, 70, 90] },
    { label: 'Industria metalúrgica', factores: [30, 50, 70, 90] },
    { label: 'Industria química', factores: [30, 50, 70, 90] },
    { label: 'Industria textil', factores: [30, 50, 70, 90] },
    { label: 'Fábrica de ropa', factores: [30, 50, 70, 90] },
    { label: 'Suministros industriales', factores: [10, 15, 20, 25] }
  ],
  // =====================================================================
  // SERVICIOS ESPECIALES / EXTRAORDINARIOS / INSPECCIONES / VISTO BUENO
  // Arts. 43-58 de la Ordenanza de Aseo Urbano y Domiciliario
  // =====================================================================
  serviciosExtraordinarios: [
    // Tabla 3 — Servicios de Recolección Especial
    // Camión: tipo | Distancia: menor/mayor a 20 Km | Tarifa en TCMV
    { camion: '350', label: 'Camión 350 (< 20 Km)', distancia: 'menor', tcmv: 30 },
    { camion: '350', label: 'Camión 350 (> 20 Km)', distancia: 'mayor', tcmv: 40 },
    { camion: '600', label: 'Camión 600 (< 20 Km)', distancia: 'menor', tcmv: 50 },
    { camion: '600', label: 'Camión 600 (> 20 Km)', distancia: 'mayor', tcmv: 60 },
    { camion: '750', label: 'Camión 750 / Volteo (< 20 Km)', distancia: 'menor', tcmv: 70 },
    { camion: '750', label: 'Camión 750 / Volteo (> 20 Km)', distancia: 'mayor', tcmv: 80 }
  ],
  serviciosEspeciales: [
    // Tabla 4 — Servicios Especiales (tarifa base en TCMV; el funcionario puede ajustar)
    { codigo: 'SE-01', label: 'Limpieza de terreno vacío (por m²)', tcmvBase: 0.5, unidad: 'm²' },
    { codigo: 'SE-02', label: 'Recolección de desechos sólidos en playas', tcmvBase: 20, unidad: 'evento' },
    { codigo: 'SE-03', label: 'Limpieza post-evento o festejo público', tcmvBase: 50, unidad: 'evento' },
    { codigo: 'SE-04', label: 'Recolección industrial / empresarial (mensual)', tcmvBase: 100, unidad: 'mes' },
    { codigo: 'SE-05', label: 'Servicio de barrido especial de vías', tcmvBase: 30, unidad: 'jornada' },
    { codigo: 'SE-06', label: 'Desechos hospitalarios / biomédicos (mensual)', tcmvBase: 150, unidad: 'mes' },
    { codigo: 'SE-07', label: 'Recolección de residuos de poda y jardinería', tcmvBase: 25, unidad: 'viaje' },
    { codigo: 'SE-09', label: 'Permiso de Tala de Árbol (por árbol)', tcmvBase: 5, unidad: 'árbol' },
    { codigo: 'SE-10', label: 'Permiso de Poda de Árbol / Raíces (por árbol)', tcmvBase: 3, unidad: 'árbol' },
    { codigo: 'SE-11', label: 'Limpieza de quebradas / cauces (por m lineal)', tcmvBase: 1, unidad: 'm lineal' },
    { codigo: 'SE-12', label: 'Disposición especial de escombros (por m³)', tcmvBase: 8, unidad: 'm³' },
    { codigo: 'SE-08', label: 'Otro servicio especial (tarifa libre)', tcmvBase: 0, unidad: 'libre' }
  ],
  inspeccionesTecnicas: [
    // Tabla 5 — Inspecciones y Certificaciones Ambientales
    { codigo: 'IT-01', label: 'Inspección técnica general de establecimiento', tcmv: 3 },
    { codigo: 'IT-02', label: 'Inspección de manejo de desechos peligrosos', tcmv: 5 },
    { codigo: 'IT-03', label: 'Inspección de actividad industrial', tcmv: 8 },
    { codigo: 'IT-04', label: 'Inspección de construcción o demolición', tcmv: 4 },
    { codigo: 'IT-05', label: 'Inspección post-sanción / re-inspección', tcmv: 2 }
  ],
  vistoBueno: [
    // Tabla 6 — Visto Bueno Ambiental (por m² del inmueble)
    { codigo: 'VB-01', label: 'Nueva Actividad Económica (por m²)', tcmvPorM2: 0.5 },
    { codigo: 'VB-02', label: 'Renovación de Actividad Económica (por m²)', tcmvPorM2: 0.3 },
    { codigo: 'VB-03', label: 'Proyecto de Construcción (por m²)', tcmvPorM2: 0.8 },
    { codigo: 'VB-04', label: 'Modificación / Ampliación (por m²)', tcmvPorM2: 0.4 }
  ]
};

// =====================================================================
// TARIFAS Y ALÍCUOTAS OFICIALES MUNICIPIO SILVA (HACIENDA Y CATASTRO)
// Expresadas en TCMMV (Tipo de Cambio de Mayor Valor - Euro BCV)
// Conforme a la Ley Orgánica de Coordinación y Armonización Tributaria
// =====================================================================
export const tarifasHaciendaCatastro = {
  // Tasas Administrativas y Trámites de Hacienda Municipal (en TCMMV)
  hacienda: {
    solvenciaMunicipal: { tcmmv: 0.10, label: 'Certificado de Solvencia Municipal' },
    tramiteLicenciaNueva: { tcmmv: 0.50, label: 'Trámite de Licencia de Actividades Económicas (Nueva)' },
    renovacionLicencia: { tcmmv: 0.25, label: 'Renovación Anual de Patente / Licencia' },
    propagandaPublicidadBase: { tcmmv: 0.20, label: 'Tasa por Propaganda y Publicidad Comercial' },
    tasaAdministrativaFiscal: { tcmmv: 0.08, label: 'Tasa Administrativa y Verificación Fiscal' },
    // Mínimos tributarios mensuales ISAE según sector (en TCMMV)
    minimosTributariosISAE: {
      comercioGeneral: 0.30,
      comercioAlimentosSalud: 0.20,
      licoresBaresDiscotecas: 0.80,
      hotelesTurismo: 0.60,
      marinasNautica: 1.00,
      industriaManufactura: 0.50
    },
    // Alícuotas de Actividades Económicas (% sobre Ingresos Brutos)
    alicuotasISAE: [
      { sector: 'Comercio al por menor de alimentos y víveres', alicuota: 1.25, minimoTcmmv: 0.20 },
      { sector: 'Farmacias y expendio de medicinas', alicuota: 1.00, minimoTcmmv: 0.20 },
      { sector: 'Restaurantes, cafetines y comida rápida', alicuota: 2.00, minimoTcmmv: 0.35 },
      { sector: 'Hoteles, posadas y alojamiento turístico', alicuota: 2.50, minimoTcmmv: 0.60 },
      { sector: 'Marinas deportivas, varaderos y náutica', alicuota: 3.00, minimoTcmmv: 1.00 },
      { sector: 'Licores al detal, bodegones y discotecas', alicuota: 3.50, minimoTcmmv: 0.80 },
      { sector: 'Ferreterías y materiales de construcción', alicuota: 1.80, minimoTcmmv: 0.40 },
      { sector: 'Talleres mecánicos y servicios automotrices', alicuota: 1.50, minimoTcmmv: 0.30 },
      { sector: 'Industria, manufactura y empaque', alicuota: 1.75, minimoTcmmv: 0.50 },
      { sector: 'Otras actividades comerciales y de servicios', alicuota: 2.00, minimoTcmmv: 0.30 }
    ]
  },

  // Tasas de Catastro y Avalúo Inmobiliario (Derecho de Frente en TCMMV)
  catastro: {
    cedulaCatastral: { tcmmv: 0.15, label: 'Emisión / Actualización de Cédula Catastral' },
    fichaMensura: { tcmmv: 0.25, label: 'Ficha y Levantamiento de Mensura Técnica' },
    certificadoAvaluo: { tcmmv: 0.20, label: 'Certificado de Avalúo Inmobiliario Oficial' },
    inspeccionInmueble: { tcmmv: 0.15, label: 'Inspección Ocular y Constatación de Parcela' },
    solvenciaCatastral: { tcmmv: 0.10, label: 'Solvencia Catastral para Trámites Notariales' },
    // Derecho de frente base trimestral según tipo de inmueble (en TCMMV)
    derechoFrenteTrimestralBase: {
      residencialPopular: 0.15,
      residencialCasaApto: 0.30,
      residencialQuintaTownhouse: 0.50,
      comercialPequeno: 0.60,
      comercialMedianoGrande: 1.20,
      industrial: 1.50
    }
  }
};
