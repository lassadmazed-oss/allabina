import 'server-only'
import { cache } from 'react'
import type { FaciliteSettings } from '@/lib/facilite'
import { publicHasiba, publicMethods, publicSimulatorConfig } from '@/lib/public-cache'
import { BLOC_RATE, ecoRates, ordinaryRates, type EcoPricing } from './rates'

/** The fast house's prices and the instalment settings as the admin set them, from the public cache (22/12/2026). */
export const ecoPricing = cache(async (): Promise<EcoPricing & { facilite: FaciliteSettings; failed: boolean }> => {
  const [hasiba, methods, config] = await Promise.all([publicHasiba(), publicMethods(), publicSimulatorConfig()])
  const { vat_rate: vat } = config.settings
  return {
    rates: ecoRates(hasiba.params, vat, methods.find((m) => m.code === 'bloc')?.discount_rate ?? BLOC_RATE),
    ordinary: ordinaryRates(hasiba.params, vat),
    vat,
    facilite: config.facilite,
    failed: !!hasiba.failed,
  }
})
