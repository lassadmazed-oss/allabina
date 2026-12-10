import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { phoneAlias } from '@/lib/citizens'
import { openWith, sealWith } from '@/lib/meta-core'
import { sb } from '@/lib/supabase'

/**
 * «الإعدادات» متاع الحريف (صاحب المشروع، 08/12/2026: «the settings page where he can change password or delete account,
 * can change phone number of course + SMS verification, cleanly») — اللي يلزم الصفحة (app/[locale]/citoyen/(espace)/profil)
 * وأفعالها (lib/actions/citizen-account.ts) في الخادم.
 */

/** نفس حدود «أنشئ حسابك» (lib/actions/phone-code.ts): 8 حروف على الأقلّ، 72 على الأكثر */
export const PASSWORD_LIMITS = { min: 8, max: 72 } as const

/**
 * يتثبّت من كلمة السرّ بعميل لا يحفظ جلسة ولا يمسّ كعكات صاحب الطلب (كيما citizen-portal.ts). والخروج «local»:
 * يُنهي جلسة الفحص وحدها، لا جلسات الحريف.
 */
export async function passwordMatches(phone: string, password: string): Promise<'ok' | 'wrong' | 'busy'> {
  return loginPasswordMatches(phoneAlias(phone), password)
}

/**
 * The same check for any account, by its sign-in e-mail as the auth server holds it: a phone's alias (a client, a company
 * that signed up by phone) or a real e-mail (the team, the older partners). «حسابي» in every space (lib/actions/my-account.ts)
 */
export async function loginPasswordMatches(loginEmail: string, password: string): Promise<'ok' | 'wrong' | 'busy'> {
  if (!loginEmail || !password || password.length > 200) return 'wrong'
  const probe = createClient(process.env.SUPABASE_URL ?? '', process.env.SUPABASE_PUBLISHABLE_KEY ?? '', { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await probe.auth.signInWithPassword({ email: loginEmail, password })
  // the sign-in limit (Supabase: so many tries per 5 minutes) is not a wrong password: the client is told to wait
  if (error?.status === 429) return 'busy'
  if (error || !data.session) return 'wrong'
  await probe.auth.signOut({ scope: 'local' })
  return 'ok'
}

/** رقم مستعمل في ملفّ حريف آخر (حتّى في السلّة) ولّا في حساب آخر (فريق، شركة) */
export async function phoneTaken(phone: string, citizenId: string, userId: string): Promise<boolean> {
  const [{ data: file }, { data: account }] = await Promise.all([
    sb().from('citizens').select('id').eq('phone', phone).neq('id', citizenId).limit(1),
    sb().from('users').select('id').eq('phone', phone).neq('id', userId).limit(1),
  ])
  return (file ?? []).length > 0 || (account ?? []).length > 0
}

/** شنوّة يمنع «احذف حسابي» (القاعدة: citizen_close_blocker) — 'project' · 'shared' · ولّا لا شيء */
export type CloseBlocker = 'project' | 'shared'
export async function closeBlocker(citizenId: string): Promise<CloseBlocker | null> {
  const { data, error } = await sb().rpc('citizen_close_blocker', { p_citizen: citizenId })
  // ما نجّمناش نسألو: الأسلم إنّو ما يتحذفش وحدو
  if (error) return 'project'
  return data === 'project' || data === 'shared' ? data : null
}

/** إيميل الدخول متاع حساب تسكّر: يحرّر الرقم باش ينجم يتسجّل من جديد (نفس اللي يعملو المسح النهائي متاع الفريق) */
export const closedLogin = (userId: string): string => `deleted-${userId}@citoyen.labina.invalid`

/** «حسابك تسكّر» (/citoyen/au-revoir) يبان كان بعد الحذف مباشرة: كوكي دقيقتين، بلا أيّ معطى فيها */
export const BYE_COOKIE = 'labina-bye'
export const BYE_SECONDS = 120

/**
 * تبديل الرقم بين الخطوتين (الرقم الجديد ← الكود): معرّف طلب الكود، الملفّ، والرقم الجديد في كوكي مشفّرة (AES-256-GCM،
 * httpOnly) — لا في العنوان، لا في الصفحة. ما تنفع كان لنفس الملفّ اللي تكتبت معاه، وتتمحى كي يكمل ولّا يبطّل.
 */
const COOKIE = 'labina-phone-change'
const TTL_SECONDS = 15 * 60
const rawKey = (): string => (process.env.DOOR_COOKIE_SECRET ?? process.env.SUPABASE_SECRET_KEY ?? '').trim()
const secret = (): string => {
  const key = rawKey()
  if (!key) throw new Error('DOOR_COOKIE_SECRET or SUPABASE_SECRET_KEY is required')
  return `phone-change:${key}`
}

export type PhoneChange = { codeId: string; citizenId: string; phone: string }

export async function keepPhoneChange(value: PhoneChange): Promise<void> {
  ;(await cookies()).set(COOKIE, sealWith(secret(), JSON.stringify(value)), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: TTL_SECONDS,
  })
}

/** التبديل اللي بدا هالملفّ بالضبط، ولّا لا شيء */
export async function readPhoneChange(citizenId: string): Promise<PhoneChange | null> {
  if (!rawKey()) return null
  const raw = (await cookies()).get(COOKIE)?.value
  if (!raw) return null
  const opened = openWith(secret(), raw)
  if (!opened) return null
  try {
    const v = JSON.parse(opened) as Partial<PhoneChange>
    if (v.citizenId !== citizenId || typeof v.codeId !== 'string' || typeof v.phone !== 'string' || !/^\d{8}$/.test(v.phone)) return null
    return { codeId: v.codeId, citizenId: v.citizenId, phone: v.phone }
  } catch {
    return null
  }
}

export async function clearPhoneChange(): Promise<void> {
  ;(await cookies()).delete(COOKIE)
}
