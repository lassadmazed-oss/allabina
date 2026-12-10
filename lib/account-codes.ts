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
 * تُبطله — كلّ محاولة تُحسب في القاعدة قبل المقارنة.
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

type Claimed = { claimed_id: string; claimed_purpose: string; claimed_hash: string; claimed_sent_to: string | null }

/**
 * آخر رمز صالح لحريف أو لحساب، **ومحاولة تُحسب عليه قبل المقارنة** (القاعدة: claim_account_code_attempt،
 * السيكيوريتي 24/11/2026) — طلبات في نفس الثانية ما تتعدّاش الخمس محاولات. لا شيء: ما فمّاش رمز، منتهٍ،
 * ولّا استُنفدت محاولاته.
 */
async function claimAttempt(owner: { citizenId: string } | { userId: string }): Promise<Claimed | null> {
  const { data } = await sb().rpc('claim_account_code_attempt', {
    p_citizen: 'citizenId' in owner ? owner.citizenId : null,
    p_user: 'userId' in owner ? owner.userId : null,
    p_max: CODE_MAX_ATTEMPTS,
  })
  const row = Array.isArray(data) ? (data[0] as Claimed | undefined) : undefined
  return row ?? null
}

/**
 * يتثبّت من رمز مواطن بلا استهلاك (كلّ محاولة تُحسب قبل المقارنة)، ثمّ يُستهلك بـ`spendCode`
 * بعد التحقّق من شروط كلمة السرّ (مثل 12 حرفاً لعضو فريق).
 */
export async function checkCode(citizenId: string, code: string): Promise<{ ok: true; rowId: string; purpose: 'activation' | 'reset'; sentTo: string | null } | { ok: false }> {
  const row = await claimAttempt({ citizenId })
  if (!row) return { ok: false }
  if (!/^\d{8}$/.test(code) || !sameHash(row.claimed_hash, hashOf(citizenId, code))) return { ok: false }
  return { ok: true, rowId: row.claimed_id, purpose: row.claimed_purpose as 'activation' | 'reset', sentTo: row.claimed_sent_to ?? null }
}

/** يستهلك رمز مواطن مرّة واحدة: التحديث مشروط بأنّه لم يُستعمل بعد */
export async function spendCode(rowId: string): Promise<boolean> {
  const { data: used } = await sb()
    .from('account_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', rowId)
    .is('used_at', null)
    .select('id')
    .maybeSingle()
  return Boolean(used)
}

/**
 * يتثبّت من رمز ويستهلكه. نفس الجواب («غير صالح») لرقم غير معروف، لرمز
 * خاطئ، لرمز منتهٍ، ولرمز استُنفدت محاولاته: الصفحة لا تقول أيّها.
 */
export async function consumeCode(citizenId: string, code: string): Promise<{ ok: true; purpose: 'activation' | 'reset'; sentTo: string | null } | { ok: false }> {
  // كلّ محاولة تُحسب قبل المقارنة؛ الخامسة آخرهم
  const row = await claimAttempt({ citizenId })
  if (!row) return { ok: false }
  if (!/^\d{8}$/.test(code) || !sameHash(row.claimed_hash, hashOf(citizenId, code))) return { ok: false }

  // يُستهلك مرّة واحدة: التحديث مشروط بأنّه لم يُستعمل بعد
  const { data: used } = await sb()
    .from('account_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', row.claimed_id)
    .is('used_at', null)
    .select('id')
    .maybeSingle()
  if (!used) return { ok: false }
  return { ok: true, purpose: row.claimed_purpose as 'activation' | 'reset', sentTo: row.claimed_sent_to ?? null }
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
 * يتثبّت من رمز حساب **بلا ما يستهلكه** (كلّ محاولة تُحسب، قبل المقارنة). يرجع معرّف السطر، يُستهلك بـ
 * `spendUserCode` بعد ما تتقبل كلمة السرّ الجديدة — رمز صحيح وكلمة قصيرة: الرمز يبقى صالح لما بقي من محاولاته.
 */
export async function checkUserCode(userId: string, code: string): Promise<string | null> {
  const row = await claimAttempt({ userId })
  if (!row) return null
  if (!/^\d{8}$/.test(code) || !sameHash(row.claimed_hash, userHashOf(userId, code))) return null
  return row.claimed_id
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

// ───────────────────────────────────────────────── تبديل إيميل الدخول (10/12/2026)
//
// نفس رمز الحساب، أما purpose='email_change' والإيميل **الجديد** محفوظ في sent_to: الرمز يمشي للإيميل الجديد، وكي
// يتثبّت منّو نعرفو لوين نبدّلو مفتاح الدخول. رمز جديد يُبطل ما قبله (استرجاع ولّا تبديل)، فما يبقى كان واحد حيّ.

/** رمز تبديل إيميل لحساب (شريك/مهندس): purpose='email_change'، والإيميل الجديد محفوظ في sent_to. يرجع الرمز مرّة */
export async function issueUserEmailCode(userId: string, newEmail: string, ttlMinutes: number): Promise<{ code: string; expiresAt: string } | null> {
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000).toISOString()
  await sb().from('account_codes').update({ used_at: now.toISOString() }).eq('user_id', userId).is('used_at', null)
  const { error } = await sb().from('account_codes').insert({ user_id: userId, purpose: 'email_change', code_hash: userHashOf(userId, code), expires_at: expiresAt, created_by: null, sent_to: newEmail })
  if (error) return null
  return { code, expiresAt }
}

/**
 * يتثبّت من رمز تبديل الإيميل بلا استهلاك (كلّ محاولة تُحسب قبل المقارنة). purpose لازم 'email_change' وsent_to موجود:
 * رمز استرجاع ما ينفعش لتبديل الإيميل. يُستهلك بـ`spendUserCode` بعد ما يتبدّل مفتاح الدخول بنجاح.
 */
export async function checkUserEmailCode(userId: string, code: string): Promise<{ rowId: string; newEmail: string } | null> {
  const row = await claimAttempt({ userId })
  if (!row) return null
  if (row.claimed_purpose !== 'email_change' || !row.claimed_sent_to) return null
  if (!/^\d{8}$/.test(code) || !sameHash(row.claimed_hash, userHashOf(userId, code))) return null
  return { rowId: row.claimed_id, newEmail: row.claimed_sent_to }
}

/** الطلب الحيّ لتبديل الإيميل (غير مستعمل): الإيميل الجديد ومتى يفوت — لتسيير الكارت. قراءة محضة، ما تحسبش محاولة */
export async function pendingUserEmailChange(userId: string): Promise<{ newEmail: string; expiresAt: string } | null> {
  const { data } = await sb()
    .from('account_codes')
    .select('sent_to, expires_at')
    .eq('user_id', userId)
    .eq('purpose', 'email_change')
    .is('used_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const row = data as { sent_to: string | null; expires_at: string } | null
  if (!row || !row.sent_to) return null
  return { newEmail: row.sent_to, expiresAt: row.expires_at }
}
