'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { requireSession } from '@/lib/auth'
import { str } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * «علّمها مقروءة» من الجرس أو النافذة، في أيّ فضاء. صاحب الإشعارات هو صاحب الجلسة دائماً،
 * والرجوع لصفحة داخل نفس اللغة وحدها (لا عنوان خارجي).
 */
export async function markMyNotificationsReadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSession(locale)
  await sb().from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', session.userId).is('read_at', null)

  const back = str(form, 'back')
  const safe = back.startsWith(`/${locale}/`) && !back.includes('//') && !back.includes('\\') ? back : `/${locale}`
  revalidatePath(safe.split('?')[0])
  redirect(safe)
}
