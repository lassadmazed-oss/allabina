import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATALOGUE_CARD_SIZES, OFFER_CARD_SIZES, fileImage } from '@/lib/file-image'

/**
 * السرعة 15 (05/12/2026، «كمّل شوف شنوّة يثقّل»):
 * - «اختار ما يدخل دارك» (/choix) في الحاسوب: البطاقة 265 بيكسل جنب عمود الترشيح، أما `card` يقول «33vw» (475 في 1440)
 *   فتتحمّل 640. الصفحة (44 صورة): 1011 ← 307 كيلو في شاشة عادية، 2268 ← 1011 في شاشة Retina.
 * - «العروض» (/offres): نفس الغلطة (317 بيكسل، موش 33vw).
 * - رابط اللغة الأخرى ما يتحضّرش وحدو في كلّ صفحة (10 كيلو وطلب للخادم)؛ NavProgress يحضّرو كي تقرب الفأرة ولّا الصبع.
 */

const read = (p: string) => readFileSync(p, 'utf8')

/** العرض اللي يحسبو المتصفّح من `sizes` في شاشة بعرض `vw` (rem = 16) */
const slot = (sizes: string, vw: number) => {
  for (const part of sizes.split(', ')) {
    const m = part.match(/^\(min-width: (\d+)px\) (.+)$/)
    if (m && vw < Number(m[1])) continue
    const expr = m ? m[2] : part
    const rem = expr.match(/^([\d.]+)rem$/)
    if (rem) return Number(rem[1]) * 16
    const calc = expr.match(/^calc\((\d+)vw - ([\d.]+)rem\)$/)
    if (calc) return (vw * Number(calc[1])) / 100 - Number(calc[2]) * 16
    const v = expr.match(/^(\d+)vw$/)
    if (v) return (vw * Number(v[1])) / 100
  }
  throw new Error(sizes)
}

/** أصغر مقاس في srcSet يغطّي العرض × كثافة الشاشة */
const pick = (srcSet: string, need: number) => {
  const widths = srcSet.split(', ').map((x) => Number(x.split(' ')[1].replace('w', '')))
  return widths.find((w) => w >= need) ?? widths.at(-1)
}

describe('«/choix»: الصورة بعرض البطاقة الحقيقي', () => {
  const img = fileImage('/api/files/partner/x', 'card', CATALOGUE_CARD_SIZES)

  it('الحاسوب 1440: البطاقة 265 بيكسل ← 320 (كانت 640)، وRetina ← 640 (كانت 960)', () => {
    expect(slot(CATALOGUE_CARD_SIZES, 1440)).toBe(272)
    expect(pick(img.srcSet!, slot(CATALOGUE_CARD_SIZES, 1440))).toBe(320)
    expect(pick(img.srcSet!, slot(CATALOGUE_CARD_SIZES, 1440) * 2)).toBe(640)
  })

  it('العرض في sizes ديما ≥ البطاقة الحقيقية (ما تتحمّلش أصغر من اللازم)', () => {
    // الحاوية 72rem (1120 داخلها)، عمود 17rem + 1.25rem، والشبكة بفراغ 1rem
    const real = (vw: number) => {
      const box = Math.min(vw, 1152) - 32
      if (vw >= 1280) return (box - 272 - 20 - 32) / 3
      if (vw >= 1024) return (box - 272 - 20 - 16) / 2
      if (vw >= 640) return (box - 16) / 2
      return box
    }
    for (const vw of [360, 412, 639, 640, 768, 1023, 1024, 1152, 1279, 1280, 1440, 1920]) expect(slot(CATALOGUE_CARD_SIZES, vw), String(vw)).toBeGreaterThanOrEqual(real(vw) - 0.5)
  })

  it('التليفون ما تبدّلش: 412 بـ2.625 ياخو 960 كيما قبل', () => {
    expect(pick(img.srcSet!, slot(CATALOGUE_CARD_SIZES, 412) * 2.625)).toBe(960)
  })

  it('الصفحة تستعمل الـsizes الجديدة', () => {
    expect(read('app/[locale]/choix/choix-view.tsx')).toContain("'card', CATALOGUE_CARD_SIZES)} alt={a.name}")
  })
})

describe('«/offres»', () => {
  // بلبنات التصميم (الدفعة 6، 07/12/2026): حاوية 1240 بحواشي 28 (18 في التليفون)، ثلاثة من 1000 بفراغ 18، زوز من 641 بفراغ 16
  it('ثلاثة في سطر 1240 ← 384، والعرض ≥ البطاقة', () => {
    expect(slot(OFFER_CARD_SIZES, 1440)).toBe(384)
    const real = (vw: number) => {
      if (vw <= 640) return vw - 36
      const box = Math.min(vw, 1240) - 56
      if (vw >= 1000) return (box - 36) / 3
      return (box - 16) / 2
    }
    for (const vw of [360, 375, 640, 641, 900, 999, 1000, 1024, 1295, 1296, 1440, 1920]) expect(slot(OFFER_CARD_SIZES, vw), String(vw)).toBeGreaterThanOrEqual(real(vw) - 0.5)
    expect(read('app/[locale]/offres/page.tsx')).toContain("'card', OFFER_CARD_SIZES)} alt={title}")
  })
})

describe('رابط اللغة', () => {
  it('ما يتحضّرش وحدو؛ NavProgress يحضّر كلّ رابط داخلي كي تقرب الفأرة ولّا الصبع', () => {
    expect(read('components/LangLink.tsx')).toContain('prefetch={false}')
    const nav = read('components/NavProgress.tsx')
    expect(nav).toContain("document.addEventListener('pointerover', onOver")
    expect(nav).toContain('router.prefetch(href, { kind: PrefetchKind.FULL })')
  })
})
