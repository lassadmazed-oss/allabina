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

/** معرّفات صحيحة برك، وما يفوتش 50 في المرّة */
const cleanIds = (ids: unknown): number[] =>
  Array.isArray(ids) ? [...new Set(ids.filter((x): x is number => Number.isSafeInteger(x) && x > 0))].slice(0, 50) : []

/**
 * جا للصفحة متاع الإشعار (من الجرس ولّا من القائمة): الإشعار يتعلّم مقروء (29/11/2026، سيف: «تجي وتشوف… كلشي
 * تتخبّى»). إشعارات صاحب الجلسة وحدها.
 */
export async function readNotificationsAction(locale: string, ids: number[]): Promise<void> {
  const session = await requireSession(toLocale(locale))
  const list = cleanIds(ids)
  if (list.length === 0) return
  const now = new Date().toISOString()
  await sb().from('notifications').update({ read_at: now }).eq('user_id', session.userId).in('id', list).is('read_at', null)
}

/** النافذة طلعت وحدها بهاذم: ما تطلعش وحدها مرّة أخرى عليهم (يقعدو ما تقراوش، والرقم على الجرس يقعد) */
export async function markNotificationsShownAction(locale: string, ids: number[]): Promise<void> {
  const session = await requireSession(toLocale(locale))
  const list = cleanIds(ids)
  if (list.length === 0) return
  await sb().from('notifications').update({ seen_at: new Date().toISOString() }).eq('user_id', session.userId).in('id', list).is('seen_at', null)
}
