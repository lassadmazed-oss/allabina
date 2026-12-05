import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * أوّل شاشة والقائمة بعد التقرير الخارجي — سيف (29/11/2026): «تحب تبني، تكمّل ولا تجدّد؟»، والقائمة خمسة أبواب.
 * جملة الفريق تقعد جملتو، والسؤال فوقها. الشركاء هوما الكاتالوج («الكاتالوج يبقى ظاهر في القائمة»)، والاختيارات
 * تقعد داخل «ابدأ مشروعك» (مسار واحد، 21/11/2026).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const HOME = read('app/[locale]/page.tsx')
const HEADER = read('components/PublicHeader.tsx')

describe('أوّل شاشة', () => {
  it('السؤال فوق جملة الفريق، والجملة ما تبدّلتش', () => {
    expect(HOME.indexOf('id="hero-question"')).toBeLessThan(HOME.indexOf('<span className="hero-hl">{a.heroTitleHl}</span>'))
    expect(ar.accueil.heroQuestion).toBe('تحبّ تبني، تكمّل ولا تجدّد؟')
    expect(fr.accueil.heroQuestion).toBeTruthy()
  })
})

describe('القائمة: خمسة أبواب، والباقي في «اكتشف»', () => {
  it('على الحاسوب: ابدأ مشروعك، الشركاء، قصص النجاح، كيف تشتغل، من نحن — ثمّ «اكتشف»', () => {
    const nav = HEADER.slice(HEADER.indexOf('<nav className="flex flex-wrap items-center gap-x-4 gap-y-2">'), HEADER.indexOf('</nav>'))
    const order = ["to('/commencer')", "to('/partenaires')", "to('/realisations')", "to('/comment-ca-marche')", "to('/presentation')", 'id="nav-discover"']
    for (let i = 1; i < order.length; i++) expect(nav.indexOf(order[i - 1]), order[i]).toBeLessThan(nav.indexOf(order[i]))
    const discover = nav.slice(nav.indexOf('id="nav-discover"'))
    for (const path of ['/modeles', '/architectes', '/methodes', '/financement']) expect(discover, path).toContain(`to('${path}')`)
  })

  it('في الورقة (الهاتف): نفس الخمسة في المجموعة الأولى، والباقي في «اكتشف»', () => {
    const groups = HEADER.slice(HEADER.indexOf('const groups:'), HEADER.indexOf("const link = '"))
    const first = groups.slice(groups.indexOf('title: a.groupBuild'), groups.indexOf('title: a.groupDiscover'))
    expect([...first.matchAll(/to\('(\/[a-z/-]+)'\)/g)].map((x) => x[1])).toEqual(['/commencer', '/partenaires', '/realisations', '/comment-ca-marche', '/presentation'])
    const second = groups.slice(groups.indexOf('title: a.groupDiscover'), groups.indexOf('title: a.groupPros'))
    for (const path of ['/modeles', '/architectes', '/methodes', '/financement']) expect(second, path).toContain(`to('${path}')`)
  })
})
