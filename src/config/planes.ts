export type CicloPago = 'mensual' | 'anual'

export interface PlanCatalogo {
  codigo: string
  nombreKey: string
  descripcionKey: string
  usuariosKey: string
  precioMensual: number | null
  precioAnual: number | null
  codigoLicenciaMensual?: string
  codigoLicenciaAnual?: string
  destacado?: boolean
  gratuito?: boolean
  empresarial?: boolean
  featuresKeys: string[]
}

const FEATURES_GRATIS = [
  'landing.pricing.features.reports',
  'landing.pricing.features.tickets',
  'landing.pricing.features.analytics',
  'landing.pricing.features.aiRecommendation',
  'landing.pricing.features.updates',
]

const FEATURES_PAGADOS = [
  'landing.pricing.features.reports',
  'landing.pricing.features.tickets',
  'landing.pricing.features.analytics',
  'landing.pricing.features.aiRecommendation',
  'landing.pricing.features.support',
  'landing.pricing.features.onboarding',
  'landing.pricing.features.updates',
]

export const PLANES: PlanCatalogo[] = [
  {
    codigo: 'gratis',
    nombreKey: 'landing.pricing.plans.free.name',
    descripcionKey: 'landing.pricing.plans.free.description',
    usuariosKey: 'landing.pricing.plans.free.users',
    precioMensual: 0,
    precioAnual: 0,
    codigoLicenciaMensual: 'trial',
    codigoLicenciaAnual: 'trial',
    gratuito: true,
    featuresKeys: FEATURES_GRATIS,
  },
  {
    codigo: 'usuarios_5',
    nombreKey: 'landing.pricing.plans.plan5.name',
    descripcionKey: 'landing.pricing.plans.plan5.description',
    usuariosKey: 'landing.pricing.plans.plan5.users',
    precioMensual: 849,
    precioAnual: 9339,
    codigoLicenciaMensual: 'usuarios_5_mensual',
    codigoLicenciaAnual: 'usuarios_5_anual',
    featuresKeys: FEATURES_PAGADOS,
  },
  {
    codigo: 'usuarios_10',
    nombreKey: 'landing.pricing.plans.plan10.name',
    descripcionKey: 'landing.pricing.plans.plan10.description',
    usuariosKey: 'landing.pricing.plans.plan10.users',
    precioMensual: 1499,
    precioAnual: 16489,
    codigoLicenciaMensual: 'usuarios_10_mensual',
    codigoLicenciaAnual: 'usuarios_10_anual',
    destacado: true,
    featuresKeys: FEATURES_PAGADOS,
  },
  {
    codigo: 'usuarios_30',
    nombreKey: 'landing.pricing.plans.plan30.name',
    descripcionKey: 'landing.pricing.plans.plan30.description',
    usuariosKey: 'landing.pricing.plans.plan30.users',
    precioMensual: 4050,
    precioAnual: 44550,
    codigoLicenciaMensual: 'usuarios_30_mensual',
    codigoLicenciaAnual: 'usuarios_30_anual',
    featuresKeys: FEATURES_PAGADOS,
  },
  {
    codigo: 'empresarial',
    nombreKey: 'landing.pricing.plans.enterprise.name',
    descripcionKey: 'landing.pricing.plans.enterprise.description',
    usuariosKey: 'landing.pricing.plans.enterprise.users',
    precioMensual: null,
    precioAnual: null,
    empresarial: true,
    featuresKeys: FEATURES_PAGADOS,
  },
]

export const PLAN_POR_CODIGO = new Map(PLANES.map(plan => [plan.codigo, plan]))
