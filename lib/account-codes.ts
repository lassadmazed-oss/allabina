import 'server-only'
import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { sb } from '@/lib/supabase'

/**
 * رموز التفعيل والاسترجاع — البديل المجّاني عن رمز SMS.
 *
 * المواطن الذي نسي كلمته (أو فتحت له الإدارة ملفّاً بلا حساب) يتّصل به عون
 * على رقمه المسجَّل، يتثبّت منه، ثمّ يولّد له رمزاً من ثمانية أرقام يمليه
 * عليه. بالرمز يختار المواطن كلمة سرّ جديدة — والعون لا يعرفها أبداً.
 *
 * الرمز نفسه لا يُخزَّن: بصمته فقط. أجله يوم، يُستعمل مرّة، وخمس محاولات
 * خاطئة تُبطله.
 */

export const CODE_TTL_HOURS = 24
export const CODE_MAX_ATTEMPTS = 5

const hashOf = (citizenId: string, code: string): string => createHash('sha256').update(`${citizenId}:${code}`).digest('hex')

const sameHash = (a: string, b: string): boolean => {
  const x = Buffer.from(a, 'hex')
  const y = Buffer.from(b, 'hex')
  return x.length === y.length && timingSafeEqual(x, y)
}

/** يولّد رمزاً لمواطن ويُبطل رموزه السابقة. يرجع الرمز مرّة واحدة: للعون يمليه. */
export async function issueCode(citizenId: string, purpose: 'activation' | 'reset', actorId: string): Promise<{ code: string; expiresAt: string } | null> {
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + CODE_TTL_HOURS * 3600_000).toISOString()

  // رمز جديد يُبطل كلّ ما قبله
  await sb().from('account_codes').update({ used_at: now.toISOString() }).eq('citizen_id', citizenId).is('used_at', null)

  const { error } = await sb()
    .from('account_codes')
    .insert({ citizen_id: citizenId, purpose, code_hash: hashOf(citizenId, code), expires_at: expiresAt, created_by: actorId })
  if (error) return null
  return { code, expiresAt }
}

/**
 * يتثبّت من رمز ويستهلكه. نفس الجواب («غير صالح») لرقم غير معروف، لرمز
 * خاطئ، لرمز منتهٍ، ولرمز استُنفدت محاولاته: الصفحة لا تقول أيّها.
 */
export async function consumeCode(citizenId: string, code: string): Promise<{ ok: true; purpose: 'activation' | 'reset' } | { ok: false }> {
  const { data: row } = await sb()
    .from('account_codes')
    .select('id, purpose, code_hash, expires_at, attempts')
    .eq('citizen_id', citizenId)
    .is('used_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!row) return { ok: false }
  if (new Date(row.expires_at as string).getTime() < Date.now() || (row.attempts as number) >= CODE_MAX_ATTEMPTS) return { ok: false }

  if (!/^\d{8}$/.test(code) || !sameHash(row.code_hash as string, hashOf(citizenId, code))) {
    // المحاولة الخاطئة تُحسب؛ الخامسة تُبطل الرمز
    await sb()
      .from('account_codes')
      .update({ attempts: (row.attempts as number) + 1 })
      .eq('id', row.id)
    return { ok: false }
  }

  // يُستهلك مرّة واحدة: التحديث مشروط بأنّه لم يُستعمل بعد
  const { data: used } = await sb()
    .from('account_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', row.id)
    .is('used_at', null)
    .select('id')
    .maybeSingle()
  if (!used) return { ok: false }
  return { ok: true, purpose: row.purpose as 'activation' | 'reset' }
}
