import 'server-only'
import { cookies } from 'next/headers'
import { openWith, sealWith } from '@/lib/meta-core'

/**
 * «أنشئ حسابك» على طريقة مزاد (03/12/2026): كلمة السرّ والولاية يتكتبو قبل الكود، ويتسجّلو على الحساب بعد ما
 * يثبت الرقم. بين الزوز يقعدو في كوكي مشفّرة (AES-256-GCM، httpOnly، ربع ساعة) مربوطة بطلب الكود — لا في
 * القاعدة، لا في عنوان، لا في السجلّ. تتمحى كي تتقرا، وما تنفع كان للطلب اللي تكتبت معاه.
 */

const COOKIE = 'labina-door'
const TTL_SECONDS = 15 * 60
const rawKey = (): string => (process.env.DOOR_COOKIE_SECRET ?? process.env.SUPABASE_SECRET_KEY ?? '').trim()
const secret = (): string => {
  const key = rawKey()
  if (!key) throw new Error('DOOR_COOKIE_SECRET or SUPABASE_SECRET_KEY is required')
  return `door-signup:${key}`
}

export type DoorSignup = { codeId: string; password: string; governorate: string | null }

export async function keepDoorSignup(value: DoorSignup): Promise<void> {
  ;(await cookies()).set(COOKIE, sealWith(secret(), JSON.stringify(value)), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: TTL_SECONDS,
  })
}

/** المعطيات متاع هذا الطلب بالضبط، ولّا لا شيء */
export async function readDoorSignup(codeId: string): Promise<DoorSignup | null> {
  if (!rawKey()) return null
  const raw = (await cookies()).get(COOKIE)?.value
  if (!raw) return null
  const opened = openWith(secret(), raw)
  if (!opened) return null
  try {
    const v = JSON.parse(opened) as Partial<DoorSignup>
    if (v.codeId !== codeId || typeof v.password !== 'string' || v.password.length < 8) return null
    return { codeId: v.codeId, password: v.password, governorate: typeof v.governorate === 'string' && v.governorate ? v.governorate : null }
  } catch {
    return null
  }
}

export async function clearDoorSignup(): Promise<void> {
  ;(await cookies()).delete(COOKIE)
}
