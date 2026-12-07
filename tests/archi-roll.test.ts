import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { architectLogos, architectWorks, mixRoll } from '@/lib/architect-works'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import type { HouseModel } from '@/lib/model-queries'
import type { PartnerCard } from '@/lib/partner-queries'

const read = (path: string) => readFileSync(path, 'utf8')

const card = (over: Partial<PartnerCard>): PartnerCard =>
  ({
    supplier_id: 's1',
    ref: 'FRN-0025',
    company_name: 'مكتب أ (مثال)',
    company_name_fr: null,
    trade: 'architecte',
    max_photos: 8,
    logo_media_id: 'logo-1',
    specialties: ['villas'],
    cover: 'photo-1',
    ...over,
  }) as PartnerCard
const model = (id: string) => ({ id, architect_id: null }) as unknown as HouseModel

/**
 * صاحب المشروع (04/12/2026): «الاركيتكت اللي مش يهبطوا اعمالهم … باش يكونوا زاد في نماذج تعطي فكره … الاركيتكت
 * اللوغو نتاعو اسمه … في الافيش هذيك اللي تدور»، ثمّ: «صورة وحدة … نزيدو أعمال المعماريين في صفحة «النماذج» زادة».
 */
describe('أعمال المعماريين في «نماذج تعطيك فكرة»', () => {
  it('صورة وحدة لكلّ معماري ظاهر: الأولى في معرضو، وباكو يسمح بالصور', () => {
    const works = architectWorks([
      card({}),
      card({ supplier_id: 's2', cover: null }),
      card({ supplier_id: 's3', max_photos: 0 }),
      card({ supplier_id: 's4', trade: 'menuiserie' as PartnerCard['trade'] }),
      card({ supplier_id: 's5', ref: 'FRN-0026', cover: 'photo-5', logo_media_id: null }),
    ])
    expect(works.map((w) => [w.supplier_id, w.cover])).toEqual([
      ['s1', 'photo-1'],
      ['s5', 'photo-5'],
    ])
    expect(works[0]).toMatchObject({ ref: 'FRN-0025', company_name: 'مكتب أ (مثال)', logo_media_id: 'logo-1', specialties: ['villas'] })
    expect(architectLogos([card({}), card({ supplier_id: 's5', logo_media_id: null })])).toEqual(
      new Map([
        ['s1', 'logo-1'],
        ['s5', null],
      ]),
    )
  })

  it('الشريط: نموذج ثمّ عمل معماري، والزايد يكمّل في الآخر', () => {
    const works = architectWorks([card({}), card({ supplier_id: 's2', cover: 'p2' }), card({ supplier_id: 's3', cover: 'p3' })])
    const kinds = (models: HouseModel[]) => mixRoll(models, works).map((x) => (x.kind === 'model' ? x.model.id : x.work.supplier_id))
    expect(kinds([model('m1'), model('m2')])).toEqual(['m1', 's1', 'm2', 's2', 's3'])
    expect(kinds([model('m1'), model('m2'), model('m3'), model('m4')])).toEqual(['m1', 's1', 'm2', 's2', 'm3', 's3', 'm4'])
    expect(mixRoll([], [])).toEqual([])
  })

  // الصفحة الأولى ولّات index.html متاع التصميم (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): ما فيهاش شريط
  // النماذج؛ أعمال المعماريين واللوغو على تصاميمهم يقعدو في المعرض (/modeles)
  it('المعرض: المعماريين الظاهرين في «من أعمال المعماريين»، واللوغو على تصاميمهم', () => {
    const gallery = read('app/[locale]/modeles/models-list.tsx')
    expect(gallery).toContain('const works = architectWorks(architects)')
    expect(gallery).toContain("publicDirectory('architecte', undefined, undefined)")
    // التصميم (07/12/2026): «شكون رسم النماذج هاذي؟» (md-archs) بشعار كلّ معماري، والنموذج مربوط بمعماريه (a) كي يكون ظاهر
    expect(gallery).toContain('logo: w.logo_media_id')
    expect(gallery).toContain("a: arch && shown.has(arch.supplier_id) ? partnerSlug(arch.ref) : ''")
    expect(read('app/[locale]/page.tsx')).not.toContain('ModelsRoll')
    const roll = read('components/ModelsRoll.tsx')
    expect(roll).toContain('const items = mixRoll(models, works)')
    expect(roll).toContain('<ArchitectWorkCard work={x.work} locale={locale} t={t} hidden={hidden} sizes={ROLL_CARD_SIZES} />')
    expect(roll).toContain('logo={x.model.architect_id ? logos?.get(x.model.architect_id) : null}')
    // بطاقة النموذج: اللوغو كي يكون المصمّم معماري حقيقي، وإلّا «المعماري X · مثال» كيما قبل
    expect(read('components/ModelCard.tsx')).toContain('<PartnerLogo id={model.architect_id ? logo : null} name={architect ?? \'X\'} size="sm" />')
  })

  it('البطاقة: اللوغو والاسم و«معماري»، وتهزّ لـ«من أعماله» في صفحتو', () => {
    const src = read('components/ArchitectWorkCard.tsx')
    expect(src).toContain('<PartnerLogo id={work.logo_media_id} name={name} size="sm" />')
    expect(src).toContain('{p.trades.architecte}')
    expect(src).toContain('href={`/${locale}/partenaires/${partnerSlug(work.ref)}#works`}')
    expect(src).toContain('fileImage(`/api/files/partner/${work.cover}`')
    expect(src).toContain('tabIndex={hidden ? -1 : undefined}')
    expect(src).toContain("alt={hidden ? '' : `${p.works} — ${name}`}")
    // صفحة المعماري توّا architecte.html متاع التصميم (07/12/2026): «من خدمتو» بنفس المعرّف
    expect(read('components/ds/architecte/ArchitectDs.tsx')).toContain('<section className="aq-sec aq-works" id="works"')
  })

  it('صفحة «النماذج»: قسم المعماريين تحت الشبكة (md-archs)، بالعربي وبالفرنسي', () => {
    const list = read('components/ds/modeles/ModelsDs.tsx')
    expect(list).toContain('{archs.length > 0 && (')
    expect(list).toContain('<section className="md-archs" id="archi-works"')
    expect(list).toContain("href={to(`/partenaires/${a.s}#works`)}")
    expect(list.indexOf('id="archi-works"')).toBeGreaterThan(list.indexOf('id="models-list"'))
    expect(ar.models.archiWorksTitle).toBe('من أعمال المعماريين')
    expect(fr.models.archiWorksTitle).toBe('Réalisations des architectes')
    for (const d of [ar, fr]) {
      expect(d.models.archiWorksLede.length).toBeGreaterThan(20)
      expect(d.models.archiWorksSee.length).toBeGreaterThan(3)
      expect(d.app.rollPrev.length).toBeGreaterThan(3)
      expect(d.app.rollNext.length).toBeGreaterThan(3)
    }
  })
})

/** «البنير اللي يقعد يدور … ونجم زاد نمشيها انا بيدي … نوقفوا يقف، نجم ننزل على اللي عملت عليها» + «يرجع يدور بعد 4 ثواني» */
describe('الشرائط اللي تدور تتسحب باليد', () => {
  const track = read('components/LoopTrack.tsx')
  const css = read('app/globals.css')

  it('يرجع يدور بعد أربع ثواني من آخر حركة باليد، ويوقف كي الصبع ولّا الفأرة عليه', () => {
    expect(track).toContain('export const RESUME_MS = 4000')
    expect(track).toContain('if (reduce.matches || hover || hold || focus || time - touched < RESUME_MS || period <= 0 || seconds <= 0) return')
    expect(track).toContain("el.addEventListener('pointerdown', down)")
    expect(track).toContain("if (e.pointerType === 'mouse') hover = true")
    // ما يدورش خارج الشاشة
    expect(track).toContain('new IntersectionObserver(')
  })

  it('السطر يتسحب (بالصبع وبالفأرة)، والسحب ما يحلّش البطاقة', () => {
    expect(css).toMatch(/\.banner-strip \{\s+overflow-x: auto;\s+overscroll-behavior-x: contain;/)
    expect(css).not.toContain('animation: banner-roll')
    expect(track).toContain('let v = drag.from + (rtl ? dx : -dx)')
    expect(track).toContain("el.addEventListener('click', click, true)")
  })

  it('السهمين على الحاسوب برك، وكلّ ضغطة توقف على بداية بطاقة', () => {
    expect(css).toMatch(/\.roll-arrow \{\s+display: none;\s+\}\s+@media \(hover: hover\) and \(pointer: fine\)/)
    expect(track).toContain('aria-label={arrows.prev}')
    expect(track).toContain('aria-label={arrows.next}')
    expect(track).toContain('const target = k * step')
    expect(read('components/AdShowcase.tsx')).toContain('arrows={{ prev: t.app.rollPrev, next: t.app.rollNext }}')
    expect(read('components/ModelsRoll.tsx')).toContain('arrows={{ prev: t.app.rollPrev, next: t.app.rollNext }}')
  })
})
