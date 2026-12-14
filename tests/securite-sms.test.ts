import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * السيكيوريتي قبل فتح الـSMS (24/11/2026، «إيه، ابدا بالزوز متاع الـSMS»):
 *   1. المحاولات والحدود تُعدّ في القاعدة في نفس اللحظة اللي تُكتب فيها — طلبات في نفس الثانية ما تتعدّاش.
 *   2. حساب تفتح بكلمة سرّ برقم موش متاعك: أوّل ما يدخل صاحب الرقم بالكود، الحساب يرجعلو هو وحدو.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20261224090000_securite_sms.sql')
const CODES = read('lib/phone-codes.ts')
const ACCOUNT = read('lib/account-codes.ts')
const LOGIN = read('lib/phone-login.ts')
const ACTIONS = read('lib/actions/phone-code.ts')
const PORTAL = read('lib/actions/citizen-portal.ts')
const slice = (src: string, from: string, to?: string) => src.slice(src.indexOf(from), to ? src.indexOf(to, src.indexOf(from) + from.length) : undefined)

describe('1. العدّ والكتابة في نفس اللحظة', () => {
  it('المحاولة على كود SMS تُحسب قبل المقارنة، في طلب واحد', () => {
    const verify = slice(CODES, 'export async function verifyCode(')
    expect(verify.indexOf("sb().rpc('claim_phone_code_attempt'")).toBeGreaterThan(-1)
    expect(verify.indexOf("sb().rpc('claim_phone_code_attempt'")).toBeLessThan(verify.indexOf('sameHash('))
    // ما عادش قراءة ثمّ كتابة للعدد
    expect(CODES).not.toMatch(/attempts:\s*pending\.attempts\s*\+\s*1/)
    const claim = slice(SQL, 'create or replace function claim_phone_code_attempt(', '$$;')
    expect(claim).toContain('update phone_codes set attempts = attempts + 1')
    expect(claim).toContain('attempts < p_max')
    expect(claim).toContain('returning code_hash')
  })

  it('رموز الاسترجاع (حريف، شريك، فريق): نفس القاعدة', () => {
    expect(ACCOUNT).not.toMatch(/attempts:\s*\(row\.attempts as number\)\s*\+\s*1/)
    expect(slice(ACCOUNT, 'export async function consumeCode(', 'export async function')).toContain('await claimAttempt({ citizenId })')
    expect(slice(ACCOUNT, 'export async function checkUserCode(', 'export async function')).toContain('await claimAttempt({ userId })')
    for (const name of ['consumeCode', 'checkUserCode']) {
      const body = slice(ACCOUNT, `export async function ${name}(`, 'export async function')
      expect(body.indexOf('await claimAttempt('), name).toBeLessThan(body.indexOf('sameHash('))
    }
    const claim = slice(SQL, 'create or replace function claim_account_code_attempt(', '$$;')
    expect(claim).toContain('update account_codes c set attempts = c.attempts + 1')
    expect(claim).toContain('and c.used_at is null and c.expires_at > now() and c.attempts < p_max')
    // آخر رمز، للحريف أو للحساب، كيما قبل
    expect(claim).toContain('order by a.created_at desc')
  })

  it('حجز الكود: قفل، ثمّ العدّ، ثمّ الكتابة — في نفس الطلب، والرسالة تخرج من بعد', () => {
    const reserve = slice(SQL, 'create or replace function reserve_phone_code(', 'end $$;')
    const lock = reserve.indexOf("perform pg_advisory_xact_lock(hashtext('phone_codes.reserve'));")
    expect(lock).toBeGreaterThan(-1)
    expect(lock).toBeLessThan(reserve.indexOf('select max(created_at)'))
    expect(reserve.indexOf("return 'code_cap'")).toBeLessThan(reserve.indexOf('insert into phone_codes'))
    // القفل يتحلّ مع آخر الطلب (xact): موش وقت ما تخرج الرسالة
    expect(reserve).not.toMatch(/pg_advisory_lock\(/)
    const request = slice(CODES, 'export async function requestCode(', 'export type PendingCode')
    expect(request.indexOf("sb().rpc('reserve_phone_code'")).toBeLessThan(request.indexOf('sendViaWinSms('))
    // ما عادش العدّ في السيرفر ثمّ الكتابة في طلب آخر
    expect(request).not.toContain(".from('phone_codes').insert(")
    expect(request).not.toContain('Promise.all(')
    expect(request).toContain("if (refusal !== null) return { ok: false, error: isCodeRefusal(refusal) ? refusal : 'code_send_failed' }")
  })

  it('الدوالّ للخادم وحده', () => {
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
    expect(SQL).toContain('grant execute on all functions in schema public to service_role;')
    expect(SQL).not.toMatch(/security definer/i)
  })
})

describe('2. الحساب يرجع لصاحب الرقم', () => {
  it('الرقم يثبت بالكود، ورقم تبدّل يرجع موش ثابت', () => {
    expect(SQL).toContain('alter table citizens add column if not exists phone_verified_at timestamptz;')
    expect(SQL).toContain('if new.phone is distinct from old.phone then\n    new.phone_verified_at := null;')
    expect(SQL).toContain('create trigger citizens_phone_changed_trg before update of phone on citizens')
    // حساب جديد بالكود، وملفّ الإدارة يتربط بالكود: الرقم ثابت من أوّل لحظة
    // an e-mailed code (14/12/2026) proves only the mailbox: the phone stays unproven
    expect(LOGIN).toContain("created_by: userId, phone_verified_at: proof === 'sms' ? new Date().toISOString() : null })")
    expect(LOGIN).toContain('.update({ user_id: userId, phone_verified_at: new Date().toISOString() })')
  })

  it('أوّل كود على حساب موجود: كلمة السرّ، الأجهزة، الرموز، والإيميل — قبل ما تتحلّ الجلسة', () => {
    const back = slice(LOGIN, 'async function takeBack(', 'export async function signInByPhone(')
    expect(back).toContain("sb().auth.admin.updateUserById(userId, { password: randomBytes(32).toString('base64url') })")
    expect(back).toContain("sb().from('citizen_devices').delete().eq('citizen_id', citizenId)")
    expect(back).toContain('await cancelCodes(citizenId)')
    expect(back).toContain('...(emailRemoved ? { email: null } : {})')
    expect(back).toContain('phone_verified_at: new Date().toISOString()')
    // السجلّ بلا الإيميل نفسه
    expect(back).toContain('email_removed: emailRemoved')
    expect(back).not.toMatch(/email:\s*before/)
    const sign = slice(LOGIN, 'export async function signInByPhone(')
    expect(sign).toContain('if (!existing?.phone_verified_at && citizenId) {')
    expect(sign.indexOf('await takeBack(userId, citizenId)')).toBeLessThan(sign.indexOf('generateLink('))
    // خطأ في الرجوع: ما فمّاش دخول
    expect(sign).toContain("if (!back.ok) return { ok: false, error: 'generic' }")
  })

  it('يتقالو إنّو الإيميل تنحّى، بالعربي والفرنسي', () => {
    expect(ACTIONS).toContain("login.emailRemoved ? 'welcome_email_removed'")
    for (const dict of [ar, fr]) expect((dict.msg as Record<string, string>).welcome_email_removed).toBeTruthy()
    // الإيميل بعد الكود (28/11/2026): الرسالة تبان فوق شاشة الإيميل، فيكتبو غادي من جديد
    expect(ar.msg.welcome_email_removed).toContain('اكتبو من جديد')
    expect(fr.msg.welcome_email_removed).toContain('saisissez-le à nouveau')
  })

  it('والكود محلول: ما يتفتحش حساب بكلمة سرّ — لا من الصفحة، لا من طلب مباشر', () => {
    const signup = slice(PORTAL, 'export async function citizenSignupAction(', 'export async function')
    expect(signup.indexOf('if (await codeFlow()) {')).toBeGreaterThan(-1)
    expect(signup.indexOf('if (await codeFlow()) {')).toBeLessThan(signup.indexOf('createCitizenUser('))
    expect(signup).toContain("redirect(clientDoor(locale, asked !== '' && citizenNext(asked, locale) === asked ? asked : '', true))")
  })
})
