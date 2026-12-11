import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { displayPhone } from '@/lib/citizens'
import { accountSecretTopic, topicOfKind } from '@/lib/email-senders'
import { basePriceOf, emailWords, renderEmail, type EmailData } from '@/lib/email-templates'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { purgeRefusal, purgeReport } from '@/lib/partner-purge'
import { accountResetPath } from '@/lib/password-reset'

/**
 * تجربة الإيميلات على المحلّي (11–12/12/2026): خمس إصلاحات آمنة — مرسل رموز الحساب، ترحيب التسجيل بالرقم، المسح
 * النهائي اللي يتبلع، ملخّص الإيميل المباشر للشريك، والثمن و«مجّاناً» في إيميل الفاتورة.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SITE = 'https://www.allabina.site'

describe('1. رموز الحساب تخرج من مرسل الحساب، موش «عون تجاري»', () => {
  it('الشريك ← «partner.account»، الحريف ← «client.request»، الفريق ← العنوان الرئيسي', () => {
    expect(topicOfKind('notify.partner')).toBe('partner.leads') // الطلبات تقعد كيما هي
    expect(accountSecretTopic('notify.partner')).toBe('partner.account')
    expect(accountSecretTopic('notify.client')).toBe('client.request')
    expect(accountSecretTopic('notify.team')).toBeNull()
  })

  it('الاسترجاع، تأكيد الإيميل وتبديلو: الثلاثة يعطيو الموضوع', () => {
    const reset = read('lib/reset-flow.ts')
    expect(reset).toContain("topic: accountSecretTopic('notify.client'),")
    expect(reset).toContain('topic: accountSecretTopic(kind),')
    expect(read('lib/partner-confirm.ts')).toContain("topic: accountSecretTopic('notify.partner'),")
    const change = read('lib/email-change.ts')
    expect(change.match(/topic: accountSecretTopic\(emailKind\(account\)\),/g)).toHaveLength(2)
  })

  it('الرابط يحلّ شاشة الرمز اللي يتكتب فيها توّا', () => {
    expect(accountResetPath('ar', 'email')).toBe('/ar/citoyen/mot-de-passe?etape=code&via=compte')
    expect(accountResetPath('fr', 'phone')).toBe('/fr/citoyen/mot-de-passe?etape=code')
    expect(read('lib/reset-flow.ts')).toContain('link: [s.resetMailLink, `${siteUrl()}${accountResetPath(locale, via)}`],')
    // نفس الشاشة اللي الصفحة تبعث لها بعد ما يكتب إيميلو
    expect(read('lib/actions/citizen-portal.ts')).toContain('redirect(`${page}?etape=code&via=compte`)')
  })
})

describe('2. التسجيل بالرقم: الترحيب يمشي للإيميل المكتوب، بعد الردّ', () => {
  it('نفس الترحيب متاع «افتح شركتك»، والغلطة ما توقفش التسجيل', () => {
    const auth = read('lib/actions/auth.ts')
    expect(auth).toContain("import { after } from 'next/server'")
    expect(auth).toContain('after(() => emailPartnerSignup(signedUp).catch(() => undefined))')
    expect(auth).not.toContain('{ welcome: false }')
    expect(read('lib/actions/company-link.ts')).toContain('await emailPartnerSignup(supplier.id as string)')
    // بلا إيميل: حتّى شيء يخرج
    expect(read('lib/emails.ts')).toContain("if (!isEmail(to)) return { outcome: 'no_address', id: null }")
  })
})

describe('3. المسح النهائي للشركاء: كلّ شركة ما تمسحتش تتسمّى', () => {
  it('السبب من الغلطة', () => {
    expect(purgeRefusal('supplier is tied to a project or an estimate')).toBe('tied')
    expect(purgeRefusal('pack_invoices: no delete — cancel it with a reason')).toBe('invoiced')
    expect(purgeRefusal('supplier is not in the trash')).toBe('failed')
    expect(purgeRefusal(undefined)).toBe('failed')
  })

  it('حتّى وحدة ما تمسحت ← «err=partners_kept»، عمرو «ok=partners_purged»', () => {
    const none = purgeReport({ purged: [], tied: [], invoiced: ['FRN-0054'], failed: [], closed: 0 })
    expect(none.get('ok')).toBeNull()
    expect(none.get('err')).toBe('partners_kept')
    expect(none.get('invoiced')).toBe('FRN-0054')
    const some = purgeReport({ purged: ['FRN-0001'], tied: ['FRN-0002'], invoiced: [], failed: ['FRN-0003'], closed: 1 })
    expect(Object.fromEntries(some)).toEqual({ ok: 'partners_purged', del: 'FRN-0001', kept: 'FRN-0002', failed: 'FRN-0003', closed: '1' })
  })

  it('الفعل والشاشة موصولين، والنصّ بالزوز', () => {
    const action = read('lib/actions/corbeille.ts')
    expect(action).toContain('if (s) result[purgeRefusal(error?.message)].push(s.ref as string)')
    expect(action).toContain('redirect(`${trash}?${purgeReport(result).toString()}`)')
    expect(action).not.toContain("new URLSearchParams({ ok: 'partners_purged' })")
    const page = read('app/[locale]/admin/corbeille/page.tsx')
    expect(page).toContain("sp.ok === 'partners_purged' || sp.err === 'partners_kept'")
    expect(page).toContain('{xp.purgedInvoiced}')
    expect(ar.trash.partners.purgedInvoiced).toContain('ما تنجمش تفسخها نهائياً')
    expect(fr.trash.partners.purgedInvoiced).toContain('Suppression définitive impossible')
    expect(ar.trash.partners.purgedFailed && fr.trash.partners.purgedFailed && ar.trash.partners.purgedNone && fr.trash.partners.purgedNone).toBeTruthy()
  })
})

describe('4. الإيميل المباشر للشريك: التليفون مقسوم، والرابط لفضائو', () => {
  it('نفس المنسّق متاع الحريف، و/fournisseur موش /connexion', () => {
    expect(displayPhone('29770022')).toBe('29 770 022')
    const direct = read('lib/direct-email.ts')
    expect(direct).toContain('...row(m.recapPhone, s.phone ? ltr(displayPhone(s.phone)) : null),')
    expect(direct).toContain('link: [m.openPartner, `${siteUrl()}/${locale}/fournisseur`],')
    expect(direct).not.toContain('/connexion`')
  })
})

describe('5. إيميل الفاتورة: الثمن قبل التخفيض، والهدية «مجّاناً»', () => {
  const DATA: EmailData = { company: 'Dépôt Test', pack: 'الأساسي', months: 1, freeMonths: 2, invoiceRef: 'FAC-2026-00008', discount: 571.2, amountHt: 1142.4, amountVat: 217.056, amountTtc: 1359.456 }

  it('بالعربي: «الثمن» فوق «التخفيض»، المبالغ ما تبدّلتش، وما فمّاش «0,000»', () => {
    const w = emailWords('ar')
    const { text, html } = renderEmail('pack.subscribed', 'ar', DATA, SITE)
    const price = text.indexOf(`${w.basePrice}: 1 713,600`)
    expect(price).toBeGreaterThan(-1)
    expect(price).toBeLessThan(text.indexOf(`${w.discount}: 571,200`))
    expect(text).toContain('هدية أوّل اشتراك: مجّاناً')
    expect(text).not.toContain('0,000')
    expect(text).toContain(`${w.ht}: 1 142,400`)
    expect(text).toContain(`${w.ttc}: 1 359,456`)
    // الآلاف بـU+00A0 والرقم LTR في الـHTML، عمرو فراغ عادي
    expect(html).toContain('1&nbsp;713,600')
    expect(html).not.toMatch(/1 713,600/)
  })

  it('بالفرنساوي: «Prix» و«Offerts»', () => {
    const { text } = renderEmail('pack.subscribed', 'fr', DATA, SITE)
    expect(text).toContain('Prix: 1 713,600')
    expect(text).toContain('cadeau du 1er abonnement: Offerts')
  })

  it('بلا تخفيض: لا ثمن لا تخفيض (المجموع يكفي)، والثمن بالملّيم بلا كسور عائمة', () => {
    const { text } = renderEmail('pack.subscribed', 'ar', { ...DATA, discount: 0 }, SITE)
    expect(text).not.toContain(`${emailWords('ar').basePrice}:`)
    expect(basePriceOf(0.1, 0.2)).toBe(0.3)
    expect(basePriceOf(29.5, 29.5)).toBe(59)
  })
})
