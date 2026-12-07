import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { emailStep } from '@/lib/sms'

/**
 * الإيميل بعد الكود (صاحب المشروع، 28/11/2026): «اللي يحلّ الكونت على الأوّل يجيه SMS من اللبنة كود دو
 * كونفيرماسيون … من بعد المعاملة معاه الكلّ نورمالمون برميل، لذا نذكّروه انّه يحطّ الميل … نبعثولو الديفي
 * كيما ديما برميل».
 *   1. بعد الكود، من ما عندوش إيميل: أوّل شاشة تطلبو، و«من بعد» يكمّل لوين كان ماشي.
 *   2. بعد الحفظ: الإيميل اللي تسجّل فوق (من القاعدة، موش من العنوان)، و«غالط؟ بدّلو».
 *   3. التذكير في فضاء الحريف يحلّ نفس الشاشة؛ والنصوص تقول إنّ الديفي يوصل بالإيميل.
 *   4. الفريق، قبل ما يبعث العرض، يشوف وين يوصل الإيميل — ولّا تنبيه كان الحريف ما عندوش.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const ACTIONS = read('lib/actions/phone-code.ts')
const PAGE = read('app/[locale]/citoyen/entrer/email/page.tsx')
const SPACE = read('app/[locale]/citoyen/(espace)/page.tsx')
const RECAP = read('app/[locale]/admin/devis/[id]/offre/page.tsx')
const slice = (src: string, from: string, to?: string) => src.slice(src.indexOf(from), to ? src.indexOf(to, src.indexOf(from) + from.length) : undefined)

describe('emailStep: عنوان شاشة الإيميل', () => {
  it('الوجهة تمشي معها، والنتيجة بـ etape=ok', () => {
    expect(emailStep('ar', '')).toBe('/ar/citoyen/entrer/email')
    expect(emailStep('ar', '/ar/citoyen')).toBe('/ar/citoyen/entrer/email?next=%2Far%2Fcitoyen')
    expect(emailStep('fr', '/fr/simulateur?x=1', true)).toBe('/fr/citoyen/entrer/email?etape=ok&next=%2Ffr%2Fsimulateur%3Fx%3D1')
    expect(emailStep('ar', '', true)).toBe('/ar/citoyen/entrer/email?etape=ok')
  })
})

describe('1. بعد الكود', () => {
  const verify = slice(ACTIONS, 'export async function verifyPhoneCodeAction(', 'function flashed(')
  it('يقرا إيميل ملفّو، وكان ما عندوش يمشي لشاشة الإيميل بنفس رسالة الترحيب', () => {
    expect(verify).toContain(".from('citizens').select('email').eq('id', login.citizenId)")
    expect(verify).toContain("if (!me?.email) redirect(withFlash(emailStep(locale, next), 'ok', welcome))")
    // اللي عندو إيميل: نفس الطريق القديم
    expect(verify).toContain('redirect(flashed(next || `/${locale}/citoyen`, welcome))')
    // السلّة والتقدير يتحفظو قبل ما يمشي لشاشة الإيميل
    expect(verify.indexOf('adoptVisitorBasket(')).toBeLessThan(verify.indexOf('emailStep('))
    expect(verify.indexOf('keepEstimate(')).toBeLessThan(verify.indexOf('emailStep('))
  })
})

describe('2. حفظ الإيميل', () => {
  const save = slice(ACTIONS, 'export async function saveDoorEmailAction(', 'function flashed(')
  it('حريف داخل حسابو برك، وإيميل صحيح واجب، ومعرّف الملفّ من الجلسة', () => {
    expect(save).toContain('await requireCitizen(locale)')
    expect(save).toContain("if (!email || !isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))")
    expect(save).toContain(".update({ email }).eq('id', session.citizenId)")
    expect(save).toContain('safeNext(str(form, \'next\'), locale)')
  })
  it('الإيميل ما يمشيش في العنوان ولا في السجلّ', () => {
    expect(save).toContain('redirect(emailStep(locale, next, true))')
    const auditCall = save.slice(save.indexOf('await audit('), save.indexOf('\n', save.indexOf('await audit(')))
    expect(auditCall).toContain('had_email')
    expect(auditCall).toContain('Boolean(before?.email)')
    expect(auditCall).not.toMatch(/[ {(]email\s*[,}]/)
  })
  it('الشاشة: النتيجة من القاعدة، «من بعد» و«غالط؟ بدّلو» و«كمّل»', () => {
    expect(PAGE).toContain('await requireCitizen(locale)')
    expect(PAGE).toContain(".from('citizens').select('email').eq('id', session.citizenId)")
    expect(PAGE).toContain("const saved = sp.etape === 'ok' && email !== null")
    for (const id of ['email-form', 'email-input', 'email-submit', 'email-later', 'email-saved', 'email-continue', 'email-change']) expect(PAGE).toContain(`id="${id}"`)
    // الوجهة ما ترجعش للشاشة هذي، وما تخرجش من فضاء الحريف
    expect(PAGE).toContain('citizenNext(asked, locale)')
    expect(PAGE).toContain('!asked.startsWith(`/${locale}/citoyen/entrer`)')
    // الرسالة فوق العنوان (AxFlash: نفس كلام Flash في شكل التصميم)
    expect(PAGE).toContain('<AxFlash ok={sp.ok} err={sp.err} t={t} />')
    expect(PAGE.indexOf('<AxFlash')).toBeLessThan(PAGE.indexOf("{nbsp(locale === 'fr', s.emailTitle)}"))
    expect(PAGE).toContain('robots: { index: false, follow: false }')
  })
})

describe('3. التذكير والنصوص', () => {
  it('التذكير في فضاء الحريف يحلّ شاشة الإيميل', () => {
    // order F (07/12): one quiet line under the home's band (components/espaces/client/ClientHome.tsx)
    expect(SPACE).toContain('addEmail={me && !me.email ? emailStep(locale, base) : null}')
    expect(read('components/espaces/client/ClientHome.tsx')).toContain('<a href={p.addEmail} id="add-email-open">')
  })
  it('النصوص تقول إنّ الديفي يوصل بالإيميل، بالعربي والفرنسي', () => {
    expect(ar.sms.emailHint).toContain('الديفي')
    expect(ar.space.addEmailBody).toContain('الديفي')
    expect(ar.sms.emailLede).toContain('بالإيميل')
    expect(fr.sms.emailHint).toContain('devis')
    expect(fr.space.addEmailBody).toContain('devis')
    for (const k of ['emailTitle', 'emailLede', 'emailSave', 'emailLater', 'emailLaterHint', 'emailSavedTitle', 'emailSavedLede', 'emailChange', 'emailContinue'] as const) {
      expect(ar.sms[k].length).toBeGreaterThan(1)
      expect(fr.sms[k].length).toBeGreaterThan(1)
    }
    expect((ar.journal.actions as Record<string, string>)['citizen.email_added']).toBeTruthy()
    expect((fr.journal.actions as Record<string, string>)['citizen.email_added']).toBeTruthy()
  })
})

describe('4. قبل ما يتبعث العرض', () => {
  it('الفريق يشوف الإيميل اللي يوصلو العرض، ولّا تنبيه برابط بطاقة الحريف', () => {
    expect(RECAP).toContain('citizens(full_name, phone, email, user_id)')
    expect(RECAP).toContain('id="offer-email"')
    expect(RECAP).toContain('id="offer-no-email"')
    expect(RECAP).toContain('/admin/citoyens/${request.citizen_id}')
    expect(ar.clientOffer.noEmail).toContain('ما عندوش إيميل')
    expect(fr.clientOffer.noEmail.length).toBeGreaterThan(10)
  })
})
