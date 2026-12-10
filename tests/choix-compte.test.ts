import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { SMS_DEFAULTS } from '@/lib/sms'

/**
 * «الاختيار زادة يطلب الاسم والرقم قبل» — صاحب المشروع، 23/11/2026، بعد ما نُشر الدخول بكود SMS وسُئل:
 * «الاختيار من الكاتالوج يبقى بلا حساب، ولّا يطلب الاسم والرقم قبل؟». يعكس «الاختيار بلا حساب» (نفس
 * اليوم) بكلمته — بإعداد تفتحه الإدارة (مفتاح التقدير نفسه منذ 24/11): مسكّراً، كلّ شيء كما كان
 * (tests/visitor-basket.test.ts).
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
// the door (gateDoor, lib/actions/basket.ts, 09/12/2026): the same for the form and for the button that stays on the page
const GATE = 'return clientDoor(locale, citizenNext(back, locale) === back ? back : `/${locale}/citoyen/projet`, (await codeFlow()) !== null)'
const CALL = 'const door = await gateDoor(back, locale)'

/**
 * «اربطو بمفتاح التقدير» — صاحب المشروع، 24/11/2026، جواباً على «يبقى مفتاح ثالث وحدو ولّا نربطو بمفتاح
 * التقدير؟». الاختيار دخل بمفتاح وحده (gate_choices) ثمّ صار يتبع مفتاح «الاسم والرقم قبل التقدير»:
 * مفتاح واحد يفتح الاثنين. العمود باقٍ في القاعدة (الترحيل لا يُمحى، والنسخة السابقة تقرؤه) بلا قارئ.
 */
describe('مفتاح واحد مع التقدير', () => {
  it('الإعدادات الناقصة مسكّرة، ولا حقل ثالث يُقرأ أو يُكتب', () => {
    expect(SMS_DEFAULTS.gate_estimate).toBe(false)
    expect('gate_choices' in SMS_DEFAULTS).toBe(false)
    expect(read('lib/phone-codes.ts')).toContain(".select('enabled, gate_estimate, sender, code_ttl_minutes, per_phone_hour, per_phone_day, per_ip_hour, daily_cap')")
    for (const source of [BASKET, PROJECT, ACTIONS, ADMIN, read('lib/phone-codes.ts'), read('app/[locale]/choix/choix-view.tsx'), read('app/[locale]/choix/[ref]/page.tsx')]) expect(source).not.toMatch(/gate_choices|gateChoices/)
  })

  it('شاشة «الرسائل القصيرة»: مربّعان لا ثلاثة، وكلمة المفتاح تذكر الاختيار', () => {
    expect(ADMIN).toContain('<input id="sms-gate" type="checkbox" name="gate_estimate" defaultChecked={settings.gate_estimate}')
    expect(ADMIN.match(/type="checkbox"/g)).toHaveLength(2)
    expect(ar.sms.gate).toBe('الاسم والرقم قبل التقدير وقبل الاختيار')
    expect(ar.sms.gateHint).toContain('«زيد لمشروعي»')
    expect(fr.sms.gate).toContain('avant de choisir')
  })

  it('العمود القديم باقٍ في ترحيله (لا يُمحى ترحيل طُبّق على الإنتاج)', () => {
    expect(SQL).toContain('alter table sms_settings add column if not exists gate_choices boolean not null default false;')
  })
})

describe('«زيد لمشروعي» للزائر: القطعة تُحفظ، ثمّ الباب', () => {
  it('بعد فحص القطعة في الكاتالوج وحفظها، وقبل «حُفظ اختيارك»', () => {
    expect(BASKET).toContain('if (!(await getSmsSettings()).gate_estimate) return null')
    expect(BASKET).toContain(GATE)
    expect(PICK).toContain(CALL)
    // checked in the catalogue and saved (lib/pick.ts) before the door, «حُفظ اختيارك» after it
    const core = read('lib/pick.ts')
    const visitor = core.slice(core.indexOf('export async function pickForVisitor'))
    expect(visitor.indexOf('getCatalogueByIds([articleId])')).toBeLessThan(visitor.indexOf('await writeBasket(ids)'))
    expect(PICK.indexOf('await pickForVisitor(articleId)')).toBeLessThan(PICK.indexOf(CALL))
    expect(PICK.indexOf(CALL)).toBeLessThan(PICK.indexOf("redirect(withFlash(back, 'ok', 'choice_saved'))"))
    // the button that stays on the page: the door after the pick, for a visitor only (opened in the site's sheet)
    expect(BASKET).toContain("const door = !citizenId && on ? await gateDoor(safeBack(String(input.back ?? ''), locale), locale) : null")
  })

  it('الحريف يختار في لوحته بلا باب، والإدارة والشريك يُرَدّان قبله', () => {
    expect(PICK.indexOf("if (session?.citizenId) return chooseArticleAction(form)")).toBeGreaterThan(-1)
    expect(PICK.indexOf("if (session?.citizenId) return chooseArticleAction(form)")).toBeLessThan(PICK.indexOf(CALL))
    expect(PICK.indexOf('choice_client_only')).toBeLessThan(PICK.indexOf(CALL))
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
    expect(PROJECT).toContain('const needAccount = !session && (await getSmsSettings()).gate_estimate')
    expect(PROJECT).toContain(door)
    expect(PROJECT.indexOf(door)).toBeLessThan(PROJECT.indexOf('const board = await getVisitorBoard()'))
    // الحريف الداخل يمشي للوحته قبل كلّ هذا
    expect(PROJECT.indexOf("if (session?.citizenId) redirect(`/${locale}/citoyen/projet`)")).toBeGreaterThan(-1)
    expect(PROJECT.indexOf("if (session?.citizenId) redirect(`/${locale}/citoyen/projet`)")).toBeLessThan(PROJECT.indexOf(door))
  })

  it('بلا قطع: الصفحة تبقى، وكلمتها تقول متى نطلبو الاسم والرقم', () => {
    expect(PROJECT).toContain('{needAccount ? b.ledeAccount : b.lede}')
  })
})

describe('الباب يعرض ما اختاره، وبعد الكود يُقال له أين صار', () => {
  it('فوق نموذج الاسم والرقم، في البابين (الكود وكلمة السرّ)', () => {
    const door = read('app/[locale]/citoyen/entrer/page.tsx')
    expect(door).toContain('<PendingPicks locale={locale} t={t} />')
    expect(door.indexOf('<PendingPicks')).toBeLessThan(door.indexOf('<SignupFormDs locale={locale} next={next} governorates={govs} company={company} />'))
    const signup = read('app/[locale]/citoyen/inscription/page.tsx')
    expect(signup.indexOf('<PendingPicks locale={locale} t={t} />')).toBeGreaterThan(-1)
    expect(signup.indexOf('<PendingPicks')).toBeLessThan(signup.indexOf('<SignupPassFormDs'))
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
    expect(verify).toContain("adopted > 0 ? 'welcome_choices' : 'welcome'")
  })

  it('صفحة القطعة تقول للزائر قبل ما يضغط', () => {
    const article = read('app/[locale]/choix/[ref]/page.tsx')
    // الإعدادات تتقرا مع القطعة في رحلة وحدة (السرعة، 25/11/2026)، من الحافظة (الصفحة مخبّية، 04/12/2026)
    expect(article).toContain('publicAllChoiceCategories(), getSmsSettings()])')
    expect(article).toContain('gate={sms.gate_estimate}')
    // الزائر يتعرف في المتصفّح (components/ds/choix/ArticleAdd.tsx، 07/12/2026)
    const picks = read('components/ds/choix/ArticleAdd.tsx')
    expect(picks).toContain('needAccount: !user && gate')
    expect(picks).toContain('{needAccount ? labels.needAccountNote : labels.noAccountNote}')
    // وما ضغط عليه ثمّ رجع بلا ما يكتب اسمه: يستنّى، ولا يُسمّى «في مشروعك» — في صفحة القطعة وفي القائمة
    // the button is the catalogue's own since 09/12/2026 (PickToggle, no reload): it gets needAccount and says it there
    expect(picks).toContain('needAccount={needAccount} texts={texts} big id="article-add"')
    expect(read('components/ds/choix/PickToggle.tsx')).toContain('(needAccount ? texts.pendingPick : texts.inProject)')
    expect(article).toContain('pendingPick: t.basket.pendingPick')
    const list = read('app/[locale]/choix/choix-view.tsx')
    expect(list).toContain('const needAccount = !session && sms.gate_estimate')
    expect(list).toContain('needAccount={needAccount} texts={pickTexts}')
    // the words in one place for the list and the article's page (components/ds/choix/pick-texts.ts, 09/12/2026)
    expect(list).toContain('pickTextsOf(t, locale)')
    expect(read('components/ds/choix/pick-texts.ts')).toContain('pendingPick: t.basket.pendingPick,')
    expect(read('components/ds/choix/PickToggle.tsx')).toContain('(needAccount ? texts.pendingPick : texts.inProject)')
  })
})

describe('الكلمات بالعربي والفرنسي', () => {
  it('نفس المفاتيح، ولا واحدة فارغة', () => {
    for (const dict of [ar, fr]) {
      for (const key of ['gate', 'gateHint', 'picksTitle', 'picksBody', 'picksMore'] as const) expect(dict.sms[key], key).toBeTruthy()
      for (const key of ['needAccountNote', 'ledeAccount', 'pendingPick'] as const) expect(dict.basket[key], key).toBeTruthy()
      expect((dict.msg as Record<string, string>).welcome_choices).toBeTruthy()
    }
    expect(Object.keys(fr.basket).sort()).toEqual(Object.keys(ar.basket).sort())
  })
})
