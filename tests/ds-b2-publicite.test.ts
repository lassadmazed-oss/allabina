import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * «أعلن معنا» = publicite.html متاع التصميم (07/12/2026، الدفعة 2، «use every design I made exactly… a full remake»):
 * نفس الأقسام بنفس الترتيب والكلاسات والحركة، والمعطيات من القاعدة، والطلب يمشي لـsubmitAdRequestAction.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const PAGE = read('app/[locale]/publicite/page.tsx')
const LIVE = read('components/ds/publicite/PubLive.tsx')
const CSS = read('styles/ds-b2/publicite.css')

describe('«أعلن معنا» كيما التصميم', () => {
  it('الغلاف والـCSS متاع التصميم، والأقسام الثلاثة بترتيبها', () => {
    expect(PAGE).toContain('<div className="ds ds-c-publicite">')
    expect(PAGE).toContain("import '@/styles/ds/publicite.css'")
    expect(PAGE).toContain("import '@/styles/ds-b2/publicite.css'")
    expect(PAGE).toContain('<main id="main" className="pb">')
    const order = ['<section className="pb-hero"', '<section className="pb-wall"', '<section className="pb-req" id="demande"'].map((s) => PAGE.indexOf(s))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // الرأس غامق كيما body.hdr-solid في التصميم
    expect(PAGE).toContain('<PublicHeader locale={locale} t={t} path="/publicite" overlay solid />')
  })

  it('صفحة مخبّية: ما تقراش الجلسة ولا العنوان في الخادم', () => {
    expect(PAGE).toContain('export const revalidate = 300')
    expect(PAGE).not.toMatch(/getSession|next\/headers|cookies\(\)|searchParams/)
    // `?envoye=1` و`?err=` في المتصفّح، تحت Suspense
    expect(PAGE).toContain('<Suspense fallback={null}>')
    expect(LIVE).toContain("const sent = params.get('envoye') === '1'")
    expect(LIVE).toContain("const err = params.get('err')")
  })

  it('المعطيات من القاعدة: الإعلانات الظاهرة في «الواجهة الكبيرة» والمساحات وأسوامها', () => {
    expect(PAGE).toContain('const [spaces, shown] = await Promise.all([publicAdSpaces(), publicAds()])')
    expect(PAGE).toContain("const ads = shown.filter((x) => x.space_code === 'vitrine')")
    expect(PAGE).toContain('const slides = ads.slice(0, 6)')
    expect(PAGE).toContain('sizedFile(`/api/files/ad/${id}`, 640)')
    // ولا صورة من الموقع الحيّ (التصميم كان يجيبهم من www.allabina.site)
    expect(PAGE).not.toContain('www.allabina.site/api/files')
    // إعلان التجربة بعلامتو، في المتصفّح الصغير وفي الشريط
    expect(PAGE).toContain('{x.is_test ? testMark : x.advertiser_name}')
    expect(PAGE).toContain('{x.is_test && <span className="pb-ad-tag">{testMark}</span>}')
    // الإعلان الحقيقي يفتح رابطو؛ اللي برّا الموقع في تبويب آخر وبعلامة «مدفوع»
    expect(PAGE).toContain('const link = x.is_test ? null : adHref(x, locale)')
    expect(PAGE).toContain("{ target: '_blank', rel: 'noopener sponsored' }")
    // السوم كي الإدارة تكتبو برك، وحروفو تحتو
    expect(PAGE).toContain('{s.monthly_price > 0 ? (')
    expect(PAGE.split('<AmountWords ').length - 1).toBe(PAGE.split('formatMoney(').length - 1)
    // التليفون والإيميل من هويّة الشركة، موش مكتوبين باليد
    expect(PAGE).not.toMatch(/98 ?124 ?111|tel:\+216\d/)
    expect(PAGE).toContain('href={companyPhoneHref()}')
    expect(PAGE).toContain('href={`mailto:${COMPANY.email}`}')
  })

  it('الفورم يمشي للخادم بأسامي الخانات اللي يستنّاها، والروبوت والـTurnstile', () => {
    expect(PAGE).toContain('<form className="pb-form" data-ad-form action={submitAdRequestAction} noValidate aria-labelledby="pb-req-t">')
    for (const name of ['locale', 'company_url', 'full_name', 'phone', 'company', 'space_code', 'message']) expect(PAGE).toContain(`name="${name}"`)
    expect(PAGE).toContain('<Turnstile />')
    // المساحات من القاعدة في «البلاصة»، و«احجز بلاصتك» يختار الواجهة كي تكون موجودة
    expect(PAGE).toContain('<input type="radio" name="space_code" value={s.code} />')
    expect(PAGE).toContain("data-pick-space={vitrine ? 'vitrine' : undefined}")
    // «تمّ» بعد `?envoye=1#recu`
    expect(PAGE).toContain('<div className="pb-done" id="recu" data-done hidden role="status" tabIndex={-1}>')
  })

  it('الحركة كيما publicite.js، والإرسال الحقيقي ما يتوقفش كان كي الإسم والرقم غالطين', () => {
    expect(LIVE).toContain("if (show && !reduce && slides.length > 1)")
    expect(LIVE).toContain('timer = window.setInterval(go, 3500)')
    expect(LIVE).toContain("stepsBox?.style.setProperty('--fill', n === 0 ? '0' : n === 1 ? '.13' : '.25')")
    // نفس شرط الخادم (normalizePhone): رقم تونسي بـ8 أرقام
    expect(LIVE).toContain("const okPhone = () => /^[2-9]\\d{7}$/.test(phone.value.replace(/\\D/g, ''))")
    expect(LIVE).toContain('const okName = () => nameIn.value.trim().length >= 2')
    const submit = LIVE.slice(LIVE.indexOf("on(form, 'submit'"), LIVE.indexOf("on($('[data-again]')"))
    expect(submit.split('e.preventDefault()').length - 1).toBe(1)
    expect(submit.indexOf('e.preventDefault()')).toBeLessThan(submit.indexOf('if (bad.length)') + 40)
    // «شكراً فلان» بعد ما الخادم يرجّع: الإسم يتنظّف قبل ما يتكتب
    expect(LIVE).toContain("doneT.innerHTML = esc(thanks).replace('{name}', esc(who.name))")
    expect(LIVE).toContain('sessionStorage.removeItem(KEY)')
    // «طلب آخر» يرجّع العنوان بلا `?envoye=1`
    expect(LIVE).toContain("window.history.replaceState(window.history.state, '', `${window.location.pathname}#demande`)")
  })

  it('الفرنسي كالمراية، و44 px للصبع', () => {
    // الأسهم في الفرنسي: قاعدة وحدة للموقع الكلّ (styles/ds-extra.css)، بلا قلب ثاني في الصفحة (يتقلبو مرّتين)
    expect(read('styles/ds-extra.css')).toContain("[dir='ltr'] :where(.ds) :not(.arrow-swap) > svg:has(> use[href$='#i-arrow']) { scale: -1 1; }")
    expect(CSS).not.toMatch(/\[dir='ltr'\][^{]*(arrow-swap|i-arrow|\.i)[^{]*\{ (scale|transform: (scaleX|translateX))/)
    expect(CSS).toContain("[dir='ltr'] :where(.ds-c-publicite) .pb-win { transform: rotateY(-9deg) rotateX(4deg); }")
    expect(CSS).toMatch(/@media \(pointer: coarse\) \{[^}]*\.pb-choice span/)
    // كلّ قاعدة زدناها في نطاق الصفحة
    for (const line of CSS.split('\n').filter((l) => l.includes('{') && !l.trim().startsWith('@') && !l.trim().startsWith('/*'))) expect(line, line).toContain(':where(.ds-c-publicite)')
  })
})
