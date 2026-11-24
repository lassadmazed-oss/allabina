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

/**
 * يولّد رمزاً لمواطن ويُبطل رموزه السابقة. يرجع الرمز مرّة واحدة: للعون يمليه، أو للإيميل يحمله.
 * `actorId` فارغ: الحريف طلبه لإيميله المسجّل (23/11/2026). `ttlMinutes`: يوم للعون، ساعة للإيميل.
 * `sentTo`: الإيميل اللي باش يمشيلو الرمز — يُحفظ مع الرمز، وهو وحدو اللي يتسجّل في الملفّ كي يُستعمل
 * (السيكيوريتي، 24/11/2026). رمز يمليه العون بالتليفون: بلاش.
 */
export async function issueCode(citizenId: string, purpose: 'activation' | 'reset', actorId: string | null, ttlMinutes: number = CODE_TTL_HOURS * 60, sentTo: string | null = null): Promise<{ code: string; expiresAt: string } | null> {
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000).toISOString()

  // رمز جديد يُبطل كلّ ما قبله
  await sb().from('account_codes').update({ used_at: now.toISOString() }).eq('citizen_id', citizenId).is('used_at', null)

  const { error } = await sb()
    .from('account_codes')
    .insert({ citizen_id: citizenId, purpose, code_hash: hashOf(citizenId, code), expires_at: expiresAt, created_by: actorId, sent_to: sentTo })
  if (error) return null
  return { code, expiresAt }
}

/** يُبطل ما لم يُستعمل من رموز مواطن: رمزٌ وُلّد لإيميل لم يخرج لا يبقى صالحاً */
export async function cancelCodes(citizenId: string): Promise<void> {
  await sb().from('account_codes').update({ used_at: new Date().toISOString() }).eq('citizen_id', citizenId).is('used_at', null)
}

/**
 * يتثبّت من رمز ويستهلكه. نفس الجواب («غير صالح») لرقم غير معروف، لرمز
 * خاطئ، لرمز منتهٍ، ولرمز استُنفدت محاولاته: الصفحة لا تقول أيّها.
 */
export async function consumeCode(citizenId: string, code: string): Promise<{ ok: true; purpose: 'activation' | 'reset'; sentTo: string | null } | { ok: false }> {
  const { data: row } = await sb()
    .from('account_codes')
    .select('id, purpose, code_hash, expires_at, attempts, sent_to')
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
  return { ok: true, purpose: row.purpose as 'activation' | 'reset', sentTo: (row.sent_to as string | null) ?? null }
}

// ───────────────────────────────────────────────── حسابات الشركاء والفريق (23/11/2026)
//
// «إيه، زيدهم»: الشريك وعضو الفريق يدخلو بإيميلهم، والرمز يمشيلهم على إيميل الدخول نفسه. نفس القواعد
// (بصمة فقط، مرّة واحدة، خمس محاولات)، ورمز جديد يُبطل ما قبله. البصمة مفصولة عن بصمة الحريف ببادئة.

const userHashOf = (userId: string, code: string): string => createHash('sha256').update(`user:${userId}:${code}`).digest('hex')

/** رمز لحساب شريك أو عضو فريق، صالح `ttlMinutes`. يرجع الرمز مرّة واحدة: للإيميل يحمله */
export async function issueUserCode(userId: string, ttlMinutes: number): Promise<{ code: string; expiresAt: string } | null> {
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000).toISOString()
  await sb().from('account_codes').update({ used_at: now.toISOString() }).eq('user_id', userId).is('used_at', null)
  const { error } = await sb().from('account_codes').insert({ user_id: userId, purpose: 'reset', code_hash: userHashOf(userId, code), expires_at: expiresAt, created_by: null })
  if (error) return null
  return { code, expiresAt }
}

/** يُبطل ما لم يُستعمل: رمزٌ وُلّد لإيميل لم يخرج لا يبقى صالحاً */
export async function cancelUserCodes(userId: string): Promise<void> {
  await sb().from('account_codes').update({ used_at: new Date().toISOString() }).eq('user_id', userId).is('used_at', null)
}

/** كم رمزاً تولّد لهذا الحساب في الساعة الأخيرة، ووقتاش آخرهم — حدّ على الإعادة */
export async function recentUserCodes(userId: string): Promise<{ count: number; last: string | null }> {
  const since = new Date(Date.now() - 60 * 60_000).toISOString()
  const { data } = await sb().from('account_codes').select('created_at').eq('user_id', userId).gte('created_at', since).order('created_at', { ascending: false })
  const rows = (data ?? []) as { created_at: string }[]
  return { count: rows.length, last: rows[0]?.created_at ?? null }
}

/**
 * يتثبّت من رمز حساب **بلا ما يستهلكه** (المحاولة الخاطئة تُحسب). يرجع معرّف السطر، يُستهلك بـ
 * `spendUserCode` بعد ما تتقبل كلمة السرّ الجديدة — رمز صحيح وكلمة قصيرة: الرمز يبقى صالح.
 */
export async function checkUserCode(userId: string, code: string): Promise<string | null> {
  const { data: row } = await sb()
    .from('account_codes')
    .select('id, code_hash, expires_at, attempts')
    .eq('user_id', userId)
    .is('used_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!row) return null
  if (new Date(row.expires_at as string).getTime() < Date.now() || (row.attempts as number) >= CODE_MAX_ATTEMPTS) return null
  if (!/^\d{8}$/.test(code) || !sameHash(row.code_hash as string, userHashOf(userId, code))) {
    await sb()
      .from('account_codes')
      .update({ attempts: (row.attempts as number) + 1 })
      .eq('id', row.id)
    return null
  }
  return row.id as string
}

/** يستهلك رمز حساب مرّة واحدة: التحديث مشروط بأنّه لم يُستعمل بعد */
export async function spendUserCode(rowId: string): Promise<boolean> {
  const { data: used } = await sb()
    .from('account_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', rowId)
    .is('used_at', null)
    .select('id')
    .maybeSingle()
  return Boolean(used)
}
