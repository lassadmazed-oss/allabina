import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PHOTOS, photoFile } from '@/components/ds/v4/photos'
import { isPublicPath } from '@/lib/public-paths'
import { PLAN_WORK_KINDS, WORK_KINDS } from '@/lib/work-kinds'
import { START_PATH, projectTypes } from '@/app/[locale]/projets/types'

/**
 * «كلّ أنواع المشاريع» (/projets، 08/12/2026): الصفحة اللي تعوّض قسم «مشاريعكم» في الصفحة الأولى. السبعة أنواع متاع
 * «ابدأ مشروعك»، كلّ واحد بتصويرتو، أيقونتو، وصفو، شنوّة فيه، ورابط «ابدأ من هنا» متاعو — بالعربي وبالفرنسي.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const ARABIC = /[؀-ۿ]/

describe('/projets: كلّ أنواع المشاريع', () => {
  it('السبعة أنواع، المحسوبة قبل ثمّ اللي على البلان', () => {
    for (const locale of ['ar', 'fr'] as const) {
      const types = projectTypes(locale)
      expect(types.map((x) => x.key)).toEqual([...WORK_KINDS, ...PLAN_WORK_KINDS])
      expect(types.filter((x) => x.calc).map((x) => x.key)).toEqual([...WORK_KINDS])
    }
  })

  it('كلّ نوع عندو اسم، وصف، ونقاط — بالعربي وبالفرنسي', () => {
    for (const x of projectTypes('ar')) {
      expect(x.title, x.key).toMatch(ARABIC)
      expect(x.body, x.key).toMatch(ARABIC)
      expect(x.points.length, x.key).toBeGreaterThanOrEqual(2)
      for (const p of x.points) expect(p, x.key).toMatch(ARABIC)
    }
    for (const x of projectTypes('fr')) {
      expect(x.title, x.key).not.toMatch(ARABIC)
      expect(x.body, x.key).not.toMatch(ARABIC)
      expect(x.points.length, x.key).toBeGreaterThanOrEqual(2)
      for (const p of x.points) expect(p, x.key).not.toMatch(ARABIC)
    }
  })

  it('كلّ نوع يبدا من بلاصتو (نفس روابط الصفحة الأولى و«ابدأ مشروعك»)', () => {
    expect(START_PATH).toEqual({
      construction: '/simulateur?kind=construction',
      cloture: '/simulateur?kind=cloture',
      amenagement: '/simulateur?kind=amenagement',
      immeuble: '/commencer?type=immeuble',
      usine: '/commencer?type=usine',
      extension: '/commencer?type=extension',
      existant: '/commencer?type=existant',
    })
    // كلّ رابط يمشي لصفحة موجودة
    for (const path of Object.values(START_PATH)) {
      const route = path.split('?')[0]
      expect(existsSync(`app/[locale]${route}/page.tsx`), route).toBe(true)
    }
  })

  it('التصاور والأيقونات موجودين', () => {
    for (const x of projectTypes('ar')) {
      for (const w of PHOTOS[x.photo].widths) expect(existsSync(`public${photoFile(x.photo, w, 'webp')}`), `${x.photo}-${w}`).toBe(true)
      expect(existsSync(`public/ds/icons/ai/${x.icon}.webp`), x.icon).toBe(true)
    }
    for (const icon of ['stopwatch', 'blueprint', 'compass', 'headset']) expect(existsSync(`public/ds/icons/ai/${icon}.webp`), icon).toBe(true)
  })

  it('الصفحة تعرض كلّ الأنواع ورابط كلّ واحد، والبطاقة الثامنة لـ«ابدأ مشروعك»', () => {
    const page = read('app/[locale]/projets/page.tsx')
    expect(page).toContain('projectTypes(locale)')
    expect(page).toContain('types.map(')
    expect(page).toContain('href={`/${locale}${x.path}`}')
    expect(page).toContain('href={`/${locale}/commencer`}')
    expect(page).toContain("L('ابدأ من هنا', 'Commencer ici')")
    // نفس الصفحات العمومية: الرأس، الوصف للبحث
    expect(page).toContain('<PublicHeader')
    expect(page).toContain("pageSeo(locale, '/projets'")
    expect(page).toContain('description:')
  })

  it('صفحة عمومية: الأسفل يبان، وهي في خريطة الموقع', () => {
    expect(isPublicPath('/ar/projets')).toBe(true)
    expect(isPublicPath('/fr/projets')).toBe(true)
    expect(read('app/sitemap.ts')).toContain("entries('/projets'")
  })
})
