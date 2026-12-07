import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * «ابعثلنا» من التقدير بلا كلمة سرّ (V4، صاحب المشروع 07/12/2026: «Yes, no password»).
 * القواعد اللي ما تتكسرش: الدار تتحسب في الخادم، الزائر يتحمى كيما التسجيل، رقم معروف ما يتربطش بلا كود،
 * والحساب الجديد كلمة سرّو عشوائية ما يشوفها حدّ.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const ACTIONS = read('lib/actions/send-estimate.ts')
const LIB = read('lib/estimate-send.ts')
const bodyOf = (src: string, name: string) => {
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}
const SEND = bodyOf(ACTIONS, 'sendEstimateAction')
const VERIFY = bodyOf(ACTIONS, 'verifyEstimateCodeAction')
const RESEND = bodyOf(ACTIONS, 'resendEstimateCodeAction')
const OPEN = bodyOf(LIB, 'openPasswordlessCitizen')
const CREATE = LIB.slice(LIB.indexOf('export async function createEstimateRequest('))

describe('ملفّ الأفعال', () => {
  it("'use server' وما يخرّج كان أفعال (وأنواع)", () => {
    expect(ACTIONS.startsWith("'use server'")).toBe(true)
    for (const line of ACTIONS.split('\n').filter((l) => l.startsWith('export '))) expect(line).toMatch(/^export (async function \w+Action\(|type )/)
    // المساعدين في ملفّ server-only، موش أفعال ينجّم يناديها أيّ واحد
    expect(LIB.startsWith("import 'server-only'")).toBe(true)
  })
})

describe('الورقة: الزائر', () => {
  it('الدار تتحسب من جديد قبل أيّ شيء، ومجموع من المتصفّح ما يتقراش', () => {
    expect(SEND.indexOf('await runEstimate(inputs)')).toBeGreaterThan(-1)
    expect(SEND.indexOf('await runEstimate(inputs)')).toBeLessThan(SEND.indexOf('await getSession()'))
    expect(SEND).not.toMatch(/form\.get\('total'|str\(form, 'total'/)
    expect(LIB).toContain("export const ESTIMATE_FIELDS = ['type', 'area', 'floors', 'stage', 'method'] as const")
  })

  it('بلا كلمة سرّ: ما تتقراش من الفورم أبداً', () => {
    expect(SEND).not.toContain("'password'")
    expect(VERIFY).not.toContain("'password'")
  })

  it('نفس حماية التسجيل، بنفس الترتيب: الخانة، Turnstile، حدّ الجهاز — قبل الكود ولّا الحساب', () => {
    const bot = SEND.indexOf("if (str(form, 'company_url') !== '') return { error: 'generic', values }")
    const human = SEND.indexOf('await humanCheck(form)')
    const slot = SEND.indexOf("await takeFormSlot('citizen_signup')")
    expect(bot).toBeGreaterThan(-1)
    expect(bot).toBeLessThan(human)
    expect(human).toBeLessThan(slot)
    expect(slot).toBeLessThan(SEND.indexOf('await requestCode('))
    expect(slot).toBeLessThan(SEND.indexOf('await openPasswordlessCitizen('))
  })

  it('داخل حسابو: ملفّو هو، وما يتفتح حتّى حساب', () => {
    const signedIn = SEND.slice(SEND.indexOf('if (await getSession())'), SEND.indexOf('const phone = normalizePhone'))
    expect(signedIn).toContain('const me = await requireCitizen(locale)')
    expect(signedIn).toContain('createEstimateRequest(me, me.citizenId, run,')
    expect(signedIn).not.toContain('openPasswordlessCitizen')
  })

  it('الأكواد محلولة: كود قبل أيّ حساب، والتقدير في كوكي مشفّرة مربوطة بالكود', () => {
    const code = SEND.slice(SEND.indexOf('if (await codeFlow())'))
    expect(code.indexOf('await requestCode(')).toBeLessThan(code.indexOf('await keepPendingSend('))
    expect(code.indexOf("return { step: 'code'")).toBeLessThan(code.indexOf('openPasswordlessCitizen'))
    expect(LIB).toContain('httpOnly: true')
    expect(LIB).toContain('const TTL_SECONDS = 15 * 60')
    expect(LIB).toContain('sealWith(secret(), JSON.stringify(value))')
    expect(LIB).toContain('if (v.codeId !== codeId')
  })
})

describe('الحساب بلا كلمة سرّ (الأكواد مسكّرة)', () => {
  it('رقم عندو ملفّ: «ادخل» — يتفحص قبل ما يتفتح أيّ حساب', () => {
    expect(OPEN.indexOf(".from('citizens').select('id').eq('phone', input.phone)")).toBeGreaterThan(-1)
    expect(OPEN.indexOf(".from('citizens').select('id').eq('phone', input.phone)")).toBeLessThan(OPEN.indexOf('createUser('))
    expect(OPEN).toContain("if (existing) return { ok: false, error: 'phone_known' }")
  })

  it('كلمة سرّ عشوائية ما يشوفها حدّ، والحساب يتمحى كي يطيح شيء', () => {
    expect(OPEN).toContain('password: randomBytes(32).toString(\'base64url\')')
    expect(OPEN.match(/await sb\(\)\.auth\.admin\.deleteUser\(userId\)/g)?.length).toBe(2)
    expect(OPEN).toContain("kind: 'citizen'")
    expect(OPEN).toContain('email: null')
    expect(OPEN).toContain("by: 'estimate', password: false")
  })
})

describe('الكود', () => {
  it('الكوكي تتقرا قبل الكود (ما يتحرقش الكود)، والرقم يثبت قبل الدخول', () => {
    expect(VERIFY.indexOf('await readPendingSend(codeId)')).toBeLessThan(VERIFY.indexOf('await verifyCode(codeId, code)'))
    expect(VERIFY.indexOf('await verifyCode(codeId, code)')).toBeLessThan(VERIFY.indexOf('await signInByPhone('))
    expect(VERIFY.indexOf('await signInByPhone(')).toBeLessThan(VERIFY.indexOf('await clearPendingSend()'))
    expect(VERIFY).toContain("error: login.error === 'suspended' ? 'account_suspended' : 'generic'")
  })

  it('ملفّ عندو ولاية ما يتبدّلش', () => {
    expect(VERIFY).toContain("if (!file?.governorate_code) await sb().from('citizens').update({ governorate_code: kept.governorate }).eq('id', login.citizenId)")
  })

  it('«عاود ابعث»: Turnstile قبل الكود، والتقدير يتبع الكود الجديد', () => {
    expect(RESEND.indexOf('await humanCheck(form)')).toBeLessThan(RESEND.indexOf('await requestCode('))
    expect(RESEND).toContain('await keepPendingSend({ ...kept, codeId: asked.id })')
  })
})

describe('المطلب', () => {
  it('كيما الخطوة 5: التقدير محفوظ ومربوط، الشهر، واللوحة تتجمّد — وكلّ كتابة على ملفّو هو', () => {
    expect(CREATE).toContain('await storeSimulation(citizenId, run)')
    expect(CREATE).toContain("sb().rpc('create_housing_request'")
    expect(CREATE).toContain('p_citizen: citizenId')
    expect(CREATE).toContain('parseWantedStart(input.wantedStart)')
    expect(CREATE).toContain('await sendDraftWithRequest(citizenId, requestId,')
    expect(CREATE).toContain(".eq('citizen_id', citizenId)")
    expect(CREATE).toContain("'request.deposit'")
  })

  it('بعد الإرسال: صفحة المطلب بنفس الرسالة متاع الخطوة 5', () => {
    expect(ACTIONS).toContain("withFlash(`/${locale}/citoyen/demandes/${requestId}`, 'ok', 'request_deposited')")
  })
})
