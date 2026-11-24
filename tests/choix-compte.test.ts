import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { SMS_DEFAULTS } from '@/lib/sms'

/**
 * «الاختيار زادة يطلب الاسم والرقم قبل» — صاحب المشروع، 23/11/2026، بعد ما نُشر الدخول بكود SMS وسُئل:
 * «الاختيار من الكاتالوج يبقى بلا حساب، ولّا يطلب الاسم والرقم قبل؟». يعكس «الاختيار بلا حساب» (نفس
 * اليوم) بكلمته — بإعداد تفتحه الإدارة: مسكّراً، كلّ شيء كما كان (tests/visitor-basket.test.ts).
 *
 * مفتوحاً: الزائر يضغط «زيد لمشروعي»، القطعة تُحفظ في متصفّحه، يمشي لباب الحريف (يعرضها له)، وبعد
 * اسمه ورقمه تدخل مشروعه. هذه الاختبارات تحرس الترتيب (الفحص، الحفظ، ثمّ الباب) وأنّ العنوان لا يحمل
 * إلّا وجهة من الموقع.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261222090000_choix_compte.sql')
const BASKET = read('lib/actions/basket.ts')
const PICK = BASKET.slice(BASKET.indexOf('export async function pickArticleAction'), BASKET.indexOf('export async function unpickArticleAction'))
const PROJECT = read('app/[locale]/projet/page.tsx')
const PICKS = read('components/PendingPicks.tsx')
const ACTIONS = read('lib/actions/phone-code.ts')
const ADMIN = read('app/[locale]/admin/sms/page.tsx')
const GATE = 'if ((await getSmsSettings()).gate_choices) redirect(clientDoor(locale, citizenNext(back, locale) === back ? back : `/${locale}/citoyen/projet`, (await codeFlow()) !== null))'

describe('إعداد ثالث عند الإدارة، مسكّر افتراضاً', () => {
  it('النشر لا يبدّل شيئاً: العمود يولد مسكّراً، والإعدادات الناقصة مسكّرة', () => {
    expect(SMS_DEFAULTS.gate_choices).toBe(false)
    expect(SQL).toContain('alter table sms_settings add column if not exists gate_choices boolean not null default false;')
    expect(read('lib/phone-codes.ts')).toContain(".select('enabled, gate_estimate, gate_choices, sender, code_ttl_minutes, per_phone_hour, per_phone_day, per_ip_hour, daily_cap')")
  })

  it('يُفتح من «الرسائل القصيرة» مع أخويه، ويُكتب في السجلّ', () => {
    expect(ADMIN).toContain('<input id="sms-gate-choices" type="checkbox" name="gate_choices" defaultChecked={settings.gate_choices}')
    const save = ACTIONS.slice(ACTIONS.indexOf('export async function saveSmsSettingsAction('))
    expect(save).toContain("gate_choices: form.get('gate_choices') === 'on',")
    expect(save).toContain('gate_choices: values.gate_choices,')
  })
})

describe('«زيد لمشروعي» للزائر: القطعة تُحفظ، ثمّ الباب', () => {
  it('بعد فحص القطعة في الكاتالوج وحفظها، وقبل «حُفظ اختيارك»', () => {
    expect(PICK).toContain(GATE)
    expect(PICK.indexOf('getCatalogueByIds([articleId])')).toBeLessThan(PICK.indexOf(GATE))
    expect(PICK.indexOf('await writeBasket(ids)')).toBeLessThan(PICK.indexOf(GATE))
    expect(PICK.indexOf(GATE)).toBeLessThan(PICK.indexOf("redirect(withFlash(back, 'ok', 'choice_saved'))"))
  })

  it('الحريف يختار في لوحته بلا باب، والإدارة والشريك يُرَدّان قبله', () => {
    expect(PICK.indexOf("if (session?.kind === 'citizen') return chooseArticleAction(form)")).toBeLessThan(PICK.indexOf(GATE))
    expect(PICK.indexOf('choice_client_only')).toBeLessThan(PICK.indexOf(GATE))
  })

  it('العنوان يحمل وجهة من الموقع وحدها: لا قطعة، لا اسم، لا رقم', () => {
    expect(GATE).not.toMatch(/article|name|phone/i)
    // الوجهة صفحة حريف أو كاتالوج (citizenNext)، وغيرها «مشروعي»
    expect(GATE).toContain('citizenNext(back, locale) === back ? back : `/${locale}/citoyen/projet`')
  })

  it('الكود مسكّر والإعداد مفتوح: نفس الباب بكلمة السرّ (clientDoor)، لا طريق مسدود', () => {
    expect(GATE).toContain('(await codeFlow()) !== null')
    expect(read('lib/sms.ts')).toContain("`/${locale}/citoyen/${withCode ? 'entrer' : 'inscription'}${next ? `?next=${encodeURIComponent(next)}` : ''}`")
  })
})

describe('«مشروعك» للزائر', () => {
  it('عنده قطع تستنّى: الباب، ومشروعه يُفتح في حسابه — قبل أيّ حساب للّوحة', () => {
    const door = 'if (needAccount && (await readBasket()).length > 0) redirect(clientDoor(locale, `/${locale}/citoyen/projet`, (await codeFlow()) !== null))'
    expect(PROJECT).toContain('const needAccount = !session && (await getSmsSettings()).gate_choices')
    expect(PROJECT).toContain(door)
    expect(PROJECT.indexOf(door)).toBeLessThan(PROJECT.indexOf('const board = await getVisitorBoard()'))
    // الحريف الداخل يمشي للوحته قبل كلّ هذا
    expect(PROJECT.indexOf("if (session?.kind === 'citizen') redirect(`/${locale}/citoyen/projet`)")).toBeLessThan(PROJECT.indexOf(door))
  })

  it('بلا قطع: الصفحة تبقى، وكلمتها تقول متى نطلبو الاسم والرقم', () => {
    expect(PROJECT).toContain('{needAccount ? b.ledeAccount : b.lede}')
  })
})

describe('الباب يعرض ما اختاره، وبعد الكود يُقال له أين صار', () => {
  it('فوق نموذج الاسم والرقم، في البابين (الكود وكلمة السرّ)', () => {
    const door = read('app/[locale]/citoyen/entrer/page.tsx')
    expect(door).toContain('<PendingPicks locale={locale} t={t} />')
    expect(door.indexOf('<PendingPicks')).toBeLessThan(door.indexOf('<PhoneDoor locale={locale} t={t} next={next} />'))
    const signup = read('app/[locale]/citoyen/inscription/page.tsx')
    expect(signup.indexOf('<PendingPicks locale={locale} t={t} />')).toBeGreaterThan(-1)
    expect(signup.indexOf('<PendingPicks')).toBeLessThan(signup.indexOf('<CitizenSignupForm'))
  })

  it('القطع من الكاتالوج المنشور اليوم، بلا ثمن ولا كتابة', () => {
    expect(PICKS).toContain('const ids = await readBasket()')
    expect(PICKS).toContain('getCatalogueByIds(ids)')
    expect(PICKS).not.toMatch(/formatMoney|\.price|writeBasket|sb\(\)/)
    expect(PICKS).not.toMatch(/^'use client'/m)
  })

  it('بعد الكود: ما اختاره يدخل مشروعه، والرسالة تقولها', () => {
    const verify = ACTIONS.slice(ACTIONS.indexOf('export async function verifyPhoneCodeAction('), ACTIONS.indexOf('function flashed('))
    expect(verify).toContain('const adopted = await adoptVisitorBasket(login.citizenId)')
    expect(verify).toContain("redirect(flashed(next || `/${locale}/citoyen`, adopted > 0 ? 'welcome_choices' : 'welcome'))")
  })

  it('صفحة القطعة تقول للزائر قبل ما يضغط', () => {
    const article = read('app/[locale]/choix/[ref]/page.tsx')
    expect(article).toContain('const needAccount = !session && (await getSmsSettings()).gate_choices')
    expect(article).toContain('{needAccount ? t.basket.needAccountNote : t.basket.noAccountNote}')
    // وما ضغط عليه ثمّ رجع بلا ما يكتب اسمه: يستنّى، ولا يُسمّى «في مشروعك» — في صفحة القطعة وفي القائمة
    expect(article).toContain('{needAccount ? t.basket.pendingPick : k.inProject}')
    const list = read('app/[locale]/choix/page.tsx')
    expect(list).toContain('const needAccount = !session && (await getSmsSettings()).gate_choices')
    expect(list).toContain('{needAccount ? t.basket.pendingPick : k.inProject}')
  })
})

describe('الكلمات بالعربي والفرنسي', () => {
  it('نفس المفاتيح، ولا واحدة فارغة', () => {
    for (const dict of [ar, fr]) {
      for (const key of ['gateChoices', 'gateChoicesHint', 'picksTitle', 'picksBody', 'picksMore'] as const) expect(dict.sms[key], key).toBeTruthy()
      for (const key of ['needAccountNote', 'ledeAccount', 'pendingPick'] as const) expect(dict.basket[key], key).toBeTruthy()
      expect((dict.msg as Record<string, string>).welcome_choices).toBeTruthy()
    }
    expect(Object.keys(fr.basket).sort()).toEqual(Object.keys(ar.basket).sort())
  })
})
