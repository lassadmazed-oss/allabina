import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (p: string) => readFileSync(p, 'utf8')
const ACTION = read('lib/actions/company-link.ts')
const WIZARD = read('components/CompanyWizard.tsx')
const PAGE = read('app/[locale]/fournisseur/inscription/page.tsx')

/** الشركاء على طريقة مزاد، الجزء السادس — صاحب المشروع، 03/12/2026 («Ouvrir mon agence»: الشعار والغلاف في الخطوة الأولى) */
describe('«افتح شركتك»: الشعار وصورة الغلاف', () => {
  // من 07/12/2026: الغلاف والشعار يتزادو على معاينة الصفحة في الخطوة الأخيرة («هكّا تبان صفحتك»)
  it('الغلاف والشعار على معاينة الصفحة، اختياريين، والغلاف يتخبّى كان صور «بلا باك» صفر', () => {
    expect(WIZARD).toContain('<div id="cw-media"')
    expect(WIZARD).toContain('{coverAllowed ? (')
    expect(WIZARD).toContain('<input id="cw-cover" type="file" accept={PHOTO_ACCEPT}')
    expect(WIZARD).toContain('<input id="cw-logo" type="file" accept={PHOTO_ACCEPT}')
    expect(WIZARD).toContain("const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'")
    // الخانات بلا اسم: الأصل الكبير ما يتبعثش، الصورة المصغّرة تتزاد وقت البعث
    expect(WIZARD).not.toMatch(/name="(logo|cover)"/)
    expect(WIZARD).toContain("if (logo) form.set('logo', logo.file)")
    expect(WIZARD).toContain("if (cover && coverAllowed) form.set('cover', cover.file)")
    expect(WIZARD).toContain('<form id="company-wizard" action={submit}')
    expect(PAGE).toContain('coverAllowed: photoAllowance(null, settings.free_photos) > 0,')
  })

  it('الصورة تتصغّر في الهاتف، الشعار الصغير يقعد كيف ما هو، والزوز تحت سقف الاستضافة', () => {
    expect(WIZARD).toContain("const file = which === 'logo' && raw.size <= LOGO_AS_IS_BYTES ? raw : await shrink(raw, which === 'logo' ? 800 : 1600, 0.8)")
    expect(WIZARD).toContain('if (file.size + (other?.file.size ?? 0) > MAX_BATCH_BYTES) {')
    // حارس الحجم العامّ ما يحسبهمش (يتصغّرو وحدهم)
    expect(WIZARD).toContain('const ownSize = { [OWN_SIZE_ATTRIBUTE]: \'\' }')
    // الصورة مازالت تتصغّر: «افتح شركتك» يستنّى
    expect(WIZARD).toContain('if (preparing) return')
  })

  it('غلطة من الخادم ترجّع للخطوة اللي فيها الخانة (الصورة للأخيرة، الشركة والفروع للثانية)', () => {
    expect(WIZARD).toContain("const STEP_OF_ERROR: Record<string, Step> = { company_required: 2, your_name_required: 2, email_invalid: 2, branch_label: 3, file_type: 3, file_too_big: 3 }")
    expect(ACTION).toContain("'email_invalid' | 'file_type' | 'file_too_big' |")
  })

  it('الخادم: يفحص ويخزّن قبل الشركة، ويمحي الصور كان الشركة ما تعملتش', () => {
    const store = ACTION.indexOf("const stored = await storeUpload('partner', file)")
    const insert = ACTION.indexOf(".from('suppliers')\n    .insert(")
    expect(store).toBeGreaterThan(0)
    expect(store).toBeLessThan(insert)
    expect(ACTION).toContain("['cover', photoAllowance(null, settings.free_photos) > 0 ? fileOf(form, 'cover') : null]")
    expect(ACTION.match(/await dropPhotos\(\)/g)).toHaveLength(4)
  })

  it('الشعار = شعار «صفحتي للعموم»، والغلاف = أوّل صورة من أعمالو', () => {
    expect(ACTION).toContain('is_logo: true, sort: 0 }]')
    expect(ACTION).toContain('is_logo: false, sort: 0 }]')
    expect(ACTION).toContain("await sb().from('partner_media').insert(media)")
    expect(ACTION).toContain("else if (photos.logo) await audit(session, 'partner.logo', 'supplier', supplier.id as string)")
  })

  it('الكلام بالزوز', () => {
    for (const k of ['logo', 'cover', 'mediaHint', 'removePhoto', 'preparing'] as const) {
      expect(ar.proSpace[k], k).toBeTruthy()
      expect(fr.proSpace[k], k).toBeTruthy()
    }
    expect(ar.proSpace.mediaHint).toContain(ar.nav.vitrine)
    expect(fr.proSpace.mediaHint).toContain(fr.nav.vitrine)
  })
})
