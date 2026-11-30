import 'server-only'
import { cache } from 'react'
import { DEVIS_VAT_RATE } from '@/lib/bordereau'
import { sb } from '@/lib/supabase'

/**
 * نسبة الأداء متاع الإدارة (estimate_settings.vat_rate، «إعدادات الديفي»)؛ 19 كي الإعداد غايب. نفس النسبة للديفي الجديد،
 * للمحاكي، وللعقد كي يتكتب باليد (30/11/2026، سيف: «خلّي الأداء الافتراضي متاع العقد يتبدّل من الإدارة»).
 */
export const getVatRate = cache(async (): Promise<number> => {
  const { data } = await sb().from('estimate_settings').select('vat_rate').eq('id', true).maybeSingle()
  const v = Number(data?.vat_rate)
  return data && Number.isFinite(v) ? v : DEVIS_VAT_RATE
})
