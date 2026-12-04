import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * السرعة 13 (05/12/2026، «كمّل شوف شنوّة يثقّل»):
 * - الأشرطة اللي تدور كانت تزيد نسختها الثانية أوّل ما تتحلّ الصفحة، حتّى الشريط المخبّي (واجهة الحاسوب في التليفون)
 *   وحتّى اللي مازال بعيد لتحت: في الصفحة الأولى في التليفون 892 عنصر من 2827. توّا تتزاد كي يقرب الشريط من الشاشة.
 * - الحاسوب: «الدار» (1800 لعرض 1120، 210 KB) و«من نحن؟» (1300 لعرض 528، 88 KB) عندهم نسخة أصغر في srcSet.
 */

const read = (p: string) => readFileSync(p, 'utf8')

describe('LoopTrack: النسخة الثانية كي يقرب الشريط برك', () => {
  const track = read('components/LoopTrack.tsx')

  it('IntersectionObserver بهامش NEAR، موش نسخة أوّل ما تتحلّ', () => {
    expect(track).toContain("const NEAR = '300px 0px'")
    expect(track).toContain('rootMargin: NEAR')
    expect(track).not.toContain('useEffect(() => setCopy(true), [])')
  })

  it('ينسخ مرّة وحدة ويقطع المراقبة', () => {
    const block = track.slice(track.indexOf('const near = new IntersectionObserver'), track.indexOf('near.observe(el)'))
    expect(block).toContain('if (!entry?.isIntersecting) return')
    expect(block).toContain('setCopy(true)')
    expect(block).toContain('near.disconnect()')
    expect(track).toContain('return () => near.disconnect()')
  })
})

describe('HomeDesk: نسخة أصغر للصورتين الكبار', () => {
  const desk = read('components/HomeDesk.tsx')

  it('srcSet وsizes للدار (البطاقة العريضة) ولـ«من نحن؟»', () => {
    expect(desk).toContain("const HOUSE_SRCSET = '/accueil/maison-1200.webp 1200w, /accueil/maison.webp 1800w'")
    expect(desk).toContain("const ABOUT_SRCSET = '/accueil/apropos-700.webp 700w, /accueil/apropos.webp 1300w'")
    expect(desk).toContain('srcSet={ABOUT_SRCSET} sizes={ABOUT_SIZES}')
    expect(desk).toContain('srcSet: HOUSE_SRCSET, sizes: HOUSE_SIZES')
    expect(desk).toContain('<img src={c.image} srcSet={c.srcSet} sizes={c.sizes}')
  })

  it('الملفّات الصغيرة موجودة وأخفّ من النصّ متاع الكبيرة', () => {
    for (const [small, big] of [
      ['public/accueil/maison-1200.webp', 'public/accueil/maison.webp'],
      ['public/accueil/apropos-700.webp', 'public/accueil/apropos.webp'],
    ]) {
      expect(existsSync(small)).toBe(true)
      expect(statSync(small).size).toBeLessThan(statSync(big).size / 2)
    }
  })
})
