import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * أوّل شاشة والقائمة بعد التقرير الخارجي — سيف (29/11/2026): «تحب تبني، تكمّل ولا تجدّد؟»، والقائمة خمسة أبواب.
 * جملة الفريق تقعد جملتو، والسؤال فوقها. الشركاء هوما الكاتالوج («الكاتالوج يبقى ظاهر في القائمة»)، والاختيارات
 * تقعد داخل «ابدأ مشروعك» (مسار واحد، 21/11/2026).
 *
 * التصميم الجديد (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): نفس الأبواب في رأس التصميم — الأربعة
 * و«اكتشف» في الوسط، و«ابدأ مشروعك» الزرّ الأصفر في الطرف؛ قائمة الهاتف ستّة أسطر التصميم و«ابدأ مشروعك» تحتها.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const TOP = read('components/ds/home/HomeTop.tsx')
const HEADER = read('components/PublicHeader.tsx')

describe('أوّل شاشة', () => {
  // أمر F (07/12/2026): السؤال وجملة الفريق نزلو من الواجهة لـHomeIntro، السؤال فوق والجملة كيما هي
  it('السؤال فوق جملة الفريق، والجملة ما تبدّلتش', () => {
    const intro = TOP.slice(TOP.indexOf('export function HomeIntro'))
    expect(intro.indexOf(`'${ar.accueil.heroQuestion}'`)).toBeGreaterThan(-1)
    expect(intro.indexOf(`'${ar.accueil.heroQuestion}'`)).toBeLessThan(intro.indexOf("'العقد مع اللّبنة"))
    expect(TOP).toContain(`'${ar.accueil.heroQuestion}'`)
    expect(ar.accueil.heroQuestion).toBe('تحبّ تبني، تكمّل ولا تجدّد؟')
    expect(fr.accueil.heroQuestion).toBeTruthy()
  })
})

describe('القائمة: خمسة أبواب، والباقي في «اكتشف»', () => {
  it('على الحاسوب: الشركاء، قصص النجاح، كيف تشتغل، من نحن — ثمّ «اكتشف»، و«ابدأ مشروعك» في الطرف', () => {
    const nav = HEADER.slice(HEADER.indexOf('<nav className="nav-links"'), HEADER.indexOf('</nav>'))
    const order = ["to('/partenaires')", "to('/realisations')", "to('/comment-ca-marche')", "to('/presentation')", 'id="dd-discover"']
    for (const piece of order) expect(nav.indexOf(piece), piece).toBeGreaterThan(-1)
    for (let i = 1; i < order.length; i++) expect(nav.indexOf(order[i - 1]), order[i]).toBeLessThan(nav.indexOf(order[i]))
    const discover = HEADER.slice(HEADER.indexOf('const discover:'), HEADER.indexOf('const menu:'))
    for (const path of ['/modeles', '/architectes', '/methodes', '/financement']) expect(discover, path).toContain(`to('${path}')`)
    // «ابدأ مشروعك»: الزرّ الأصفر بعد القائمة
    expect(HEADER.indexOf("<Link className=\"nav-cta magnetic\" href={to('/commencer/maison')}>")).toBeGreaterThan(HEADER.indexOf('</nav>'))
  })

  it('قائمة الهاتف: الأسطر الستّة متاع التصميم، و«ابدأ مشروعك» تحتها', () => {
    const menu = HEADER.slice(HEADER.indexOf('const menu:'), HEADER.indexOf('return ('))
    expect([...menu.matchAll(/to\('(\/[a-z/-]+)'\)/g)].map((x) => x[1])).toEqual(['/partenaires', '/realisations', '/comment-ca-marche', '/presentation', '/modeles', '/prix'])
    const sheet = HEADER.slice(HEADER.indexOf('<div className="mobile-menu"'))
    expect(sheet).toContain("<Link className=\"btn btn-primary\" href={to('/commencer/maison')}>")
  })
})
