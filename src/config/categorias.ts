/**
 * Catálogo oficial de categorías de servicio/especialidad configurables por empresa.
 * Debe mantenerse sincronizado con Dependencia::CATEGORIAS_SERVICIO en el backend.
 */
export const CATEGORIAS_SERVICIO: readonly string[] = [
  'Eléctrico',
  'Mecánico',
  'Refrigeración',
  'Climatización',
  'Programado PLC',
  'Electrónico',
  'Control',
  'Instrumentista',
  'Electromecánico',
  'Albañil',
  'Redes',
  'Sistemas computacionales',
  'Desarrollo de software',
  'Fontanero',
  'Pailero',
  'Soldador',
  'Tubero',
  'Segurista',
  'Seguridad Patrimonial',
  'Afanador',
  'Pintor',
  'Tablarroquero',
  'Jardinero',
  'Ingeniería y Diseño',
] as const

export const ROL_TECNICO = 3
export const ROL_AUXILIAR = 5

export function esRolOperativo(rol: unknown): boolean {
  const n = Number(rol)
  return n === ROL_TECNICO || n === ROL_AUXILIAR
}

