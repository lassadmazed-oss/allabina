import 'server-only'
import { phoneAlias } from '@/lib/citizens'
import { devCodeFor, getPendingCode, requestCode, verifyCode, type CodeError } from '@/lib/phone-codes'
import { takeBack } from '@/lib/phone-login'
import { sb } from '@/lib/supabase'

/**
 * «كود SMS على نمرتي» في «نسيتها؟» (المدير، 10/12/2026). نفس قواعد باب الكود (lib/phone-login.ts → signInByPhone):
 * الكود يثبت إنّ الكاتب صاحب الرقم، فيرجّع كلمة سرّ الحساب اللي **يدخل بالرقم هذا** (إيميل دخولو الاسم المستعار متاع
 * الرقم): حريف، ولّا شركة ولّا مهندس تسجّل بالرقم. حساب يدخل بإيميل (شريك قديم، فريق جا من حساب بإيميل) ما يتحلّش
 * بكود على رقم مكتوب في ملفّو، وفريق اللّبنة ما يرجّعش كلمتو بالـSMS أبداً: بالإيميل.
 */

export type SmsAccount = { userId: string; citizenId: string; kind: 'citizen' | 'supplier'; fullName: string; phoneProven: boolean }

/** الحساب اللي يرجّع كلمتو بكود على الرقم هذا — ولّا لا شيء (رقم بلا حساب، موقوف، فريق، ولّا يدخل بإيميل) */
export async function smsResetAccount(phone: string): Promise<SmsAccount | null> {
  if (!/^\d{8}$/.test(phone)) return null
  const { data: citizen } = await sb().from('citizens').select('id, user_id, phone_verified_at').eq('phone', phone).not('user_id', 'is', null).maybeSingle()
  if (!citizen) return null
  const userId = citizen.user_id as string
  const [{ data: user }, { data: auth }] = await Promise.all([sb().from('users').select('kind, status, full_name').eq('id', userId).maybeSingle(), sb().auth.admin.getUserById(userId)])
  if (!user || user.status !== 'active' || (user.kind !== 'citizen' && user.kind !== 'supplier')) return null
  if (auth.user?.email !== phoneAlias(phone)) return null
  return { userId, citizenId: citizen.id as string, kind: user.kind, fullName: String(user.full_name ?? ''), phoneProven: Boolean(citizen.phone_verified_at) }
}

/**
 * يبعث كود على الرقم، كان متاع حساب يرجّع بيه (نفس حدود الأكواد: lib/phone-codes.ts). يرجّع معرّف طلب الكود لشاشة
 * الكود، ولّا غلطة الكود (يستنّى، برشا، السقف…)، ولّا لا شيء — رقم بلا حساب: ما تخرج حتّى رسالة.
 */
export async function sendResetSms(phone: string, locale: string): Promise<{ id: string } | { error: CodeError } | null> {
  if (!(await smsResetAccount(phone))) return null
  const sent = await requestCode({ phone, fullName: null, email: null, next: null, locale })
  return sent.ok ? { id: sent.id } : { error: sent.error }
}

/**
 * يتثبّت من كود الرسالة (يستهلكه: خمس محاولات، مرّة واحدة) ويرجّع الحساب. الرقم المكتوب لازم يكون رقم الطلب. رقم يثبت
 * لأوّل مرّة على حساب تفتح بكلمة سرّ: كلّ ما خلّاه اللي فتحو يتسكّر قبل (takeBack — الأجهزة، الرموز، والإيميل اللي ما
 * ثبتش)، كيما في الباب. `emailRemoved`: الإيميل تنحّى، ويتقالو.
 */
export async function redeemResetSms(smsId: string, phone: string, code: string): Promise<{ account: SmsAccount; emailRemoved: boolean } | null> {
  const pending = await getPendingCode(smsId)
  if (!pending || pending.used_at || pending.phone !== phone) return null
  const account = await smsResetAccount(phone)
  if (!account) return null
  if (!(await verifyCode(smsId, code))) return null
  if (account.phoneProven) return { account, emailRemoved: false }
  const back = await takeBack(account.userId, account.citizenId)
  return back.ok ? { account, emailRemoved: back.emailRemoved } : null
}

/** جهاز التطوير وحده: الكود يبان على الشاشة (ما تخرج حتّى رسالة) */
export async function devResetSmsCode(smsId: string): Promise<string | null> {
  const pending = await getPendingCode(smsId)
  return pending ? devCodeFor(pending) : null
}
