'use server'

import { requireSession } from '@/lib/auth'
import { cleanDisplay } from '@/lib/display'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * «العرض»: حجم الكتابة، عرض القائمة وعرض الصفحة — في حساب صاحبها (21/11/2026). تتنادى من المتصفّح كي يبدّل،
 * بلا رجوع للصفحة: التبديل يبان حالاً، وهذي تحفظو للمرّة الجاية.
 */
export async function saveDisplayAction(rawLocale: string, input: unknown): Promise<void> {
  const locale = toLocale(rawLocale)
  const session = await requireSession(locale)
  await sb().from('users').update({ display_prefs: cleanDisplay(input) }).eq('id', session.userId)
}
