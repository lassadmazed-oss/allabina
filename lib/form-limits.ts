import 'server-only'
import { createHash } from 'node:crypto'
import { headers } from 'next/headers'
import { FORM_LIMITS, slotAnswer, slotOnError, type LimitedForm, type SlotAnswer } from '@/lib/form-limit-rules'
import { sb } from '@/lib/supabase'

/**
 * حدود الفورمات العمومية — الخادم (حماية الفورمات من السبام، 24/11/2026). الحدود في
 * lib/form-limit-rules.ts، والعدّ والكتابة في نفس اللحظة في القاعدة (take_form_slot).
 */

/** بصمة قيمة (عنوان الشبكة، معرّف الدخول): للحدّ، لا للتعرّف — القيمة نفسها لا تُخزَّن */
export const keyHash = (value: string): string => createHash('sha256').update(`${value}:${process.env.SUPABASE_SECRET_KEY ?? ''}`).digest('hex')

/** بصمة عنوان الشبكة اللي جا منّو الطلب (Vercel يكتب x-vercel-forwarded-for / x-real-ip بنفسه)، ولّا لا شيء */
export async function clientIpHash(): Promise<string | null> {
  const h = await headers()
  const raw = h.get('x-vercel-forwarded-for') ?? h.get('x-real-ip') ?? h.get('x-forwarded-for') ?? ''
  const ip = raw.split(',')[0]?.trim()
  return ip ? keyHash(ip) : null
}

/**
 * يحجز مرّة لفورم. `key`: بصمة تتعدّ (افتراضاً عنوان الشبكة). القاعدة تطيح ولّا ما تجاوبش: يتقبل —
 * الحماية ما تحبسش حريف حقيقي، والحدود القديمة (بالرقم) تبقى تخدم. إلّا الفورمات اللي تبعث إيميل
 * (FAIL_CLOSED_FORMS، أوديت 06/12/2026): «busy».
 */
export async function takeFormSlot(form: LimitedForm, key?: string | null): Promise<SlotAnswer> {
  const limit = FORM_LIMITS[form]
  const keyHashValue = key === undefined ? await clientIpHash() : key
  try {
    const { data, error } = await sb().rpc('take_form_slot', {
      p_form: form,
      p_key_hash: keyHashValue,
      p_window_minutes: limit.windowMinutes,
      p_per_key: limit.perKey,
      p_per_day: limit.perDay,
    })
    return error ? slotOnError(form) : slotAnswer(data)
  } catch {
    return slotOnError(form)
  }
}
