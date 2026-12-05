import 'server-only'
import { cache } from 'react'
import { LBINA_DEFAULTS, normalizeLbina, type LbinaParams } from '@/lib/lbina'
import { sb } from '@/lib/supabase'

/**
 * إعداد برنامج «لبنة بلبنة» من القاعدة (lbina_settings، صفّ واحد): مفتاحو، وأرقامو ونصوصو اللي تتبدّل من الإدارة
 * (/admin/lbina). بلا صفّ (قاعدة قبل الترحيل): البرنامج مسكّر وأرقام ملفّو تقعد للعرض في الإدارة برك.
 */
export type LbinaConfig = {
  enabled: boolean
  params: LbinaParams
  updatedAt: string | null
  /** القاعدة ما جاوبتش: الإدارة ما تكتب شيء فوقها، والزائر ما يتحفظلوش */
  failed?: boolean
}

/** كي القراءة تفشل: الصفحة تتعرض بأرقام ملفّو للطلب هذا برك (ما يتحفظش) */
export const LBINA_FALLBACK: LbinaConfig = { enabled: false, params: LBINA_DEFAULTS, updatedAt: null, failed: true }

/** ترمي كي القاعدة ما تجاوبش — باش الفشل ما يتحفظش (lib/public-cache.ts) وما يتكتبش فوقو (lib/actions/lbina.ts) */
export async function loadLbina(): Promise<LbinaConfig> {
  const { data, error } = await sb().from('lbina_settings').select('enabled, params, updated_at').eq('id', true).maybeSingle()
  if (error) throw new Error(`lbina_settings: ${error.code ?? 'read failed'}`)
  if (!data) return { enabled: false, params: LBINA_DEFAULTS, updatedAt: null }
  return { enabled: !!data.enabled, params: normalizeLbina(data.params), updatedAt: (data.updated_at as string | null) ?? null }
}

export async function readLbina(): Promise<LbinaConfig> {
  try {
    return await loadLbina()
  } catch {
    return LBINA_FALLBACK
  }
}

// للزوّار: publicLbina في lib/public-cache.ts (محفوظ، ويتفرّغ كي الإدارة تسجّل — revalidatePublic)

/** للإدارة ولاستمارة الطلب: ديما آخر حالة */
export const getLbinaFresh = cache(readLbina)
