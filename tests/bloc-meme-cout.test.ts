import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_METHOD, isFaster, isHighlighted, isSameCost } from '@/lib/construction'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * البناء بالبلوك: نفس الكلفة، أسرع — صاحب المشروع (05/12/2026): «دونك فرد فيهم هو البناء التقليدي، اما هو اسرع …
 * نحي لي الاشغال الكبرى اقل ب 15%، خليه لي فرد تكلفه اما اسرع وبرا».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const migration = read('supabase/migrations/20270319090000_bloc_meme_cout.sql')
const seed = read('supabase/migrations/20261125090000_methodes_construction.sql')

const method = (code: string, discount_rate: number, time_note_ar: string | null = null) => ({ code, discount_rate, duration_gain_rate: null, time_note_ar, time_note_fr: null })

describe('القاعدة: البلوك نسبتو صفر', () => {
  it('الترحيل يرجّع نسبة البلوك صفر، للبلوك برك', () => {
    expect(migration).toMatch(/update construction_methods set\s+discount_rate = 0,/)
    expect(migration.trim().endsWith("where code = 'bloc';")).toBe(true)
    expect(migration).not.toMatch(/duration_gain_rate/)
  })

  it('جملة «الكلفة أقلّ» في «كيفاش تخدم» تتبدّل — والجملة القديمة موجودة كيما هي في البذرة', () => {
    for (const [before, after] of [
      ['الإنجاز أسرع، والكلفة أقلّ.', 'الإنجاز أسرع، بنفس كلفة البناء التقليدي.'],
      ['L’exécution est plus rapide et le coût plus bas.', 'L’exécution est plus rapide, pour le même coût que la construction traditionnelle.'],
    ]) {
      expect(seed, before).toContain(before)
      expect(migration).toContain(`'${before}', '${after}'`)
    }
  })
})

describe('العرض: «نفس الكلفة · أسرع»', () => {
  const traditional = method(DEFAULT_METHOD, 0)
  const bloc = method('bloc', 0, 'إنجاز أسرع')

  it('البلوك نفس الكلفة وأسرع ويتبرز؛ التقليدي المرجع', () => {
    expect([isSameCost(bloc), isFaster(bloc), isHighlighted(bloc)]).toEqual([true, true, true])
    expect([isSameCost(traditional), isFaster(traditional), isHighlighted(traditional)]).toEqual([false, false, false])
  })

  it('كي ترجع نسبة في اللوحة: موش «نفس الكلفة»', () => {
    expect(isSameCost(method('bloc', 10))).toBe(false)
    expect(isHighlighted(method('bloc', 10))).toBe(true)
  })

  it('النصوص الثابتة ما تقولش «نفس الكلفة» ولا «أقلّ كلفة» (البلوك أغلى بـ5 % من 22/12/2026)، تحكي على السرعة، ونسبة السوم تجي من القاعدة', () => {
    expect(ar.build.sameCost).toBe('نفس الكلفة')
    expect(fr.build.sameCost).toBe('Même coût')
    for (const text of [ar.build.lede, ar.build.homeLede, ar.seo.pages['/methodes']]) {
      expect(text).not.toMatch(/نفس الكلفة|أقلّ كلفة|أرخص|%/)
      expect(text).toMatch(/أسرع برشا.*بين 60 و90 يوم/)
    }
    for (const text of [fr.build.lede, fr.build.homeLede, fr.seo.pages['/methodes']]) {
      expect(text).not.toMatch(/même coût|moins cher|%/i)
      expect(text).toMatch(/beaucoup plus (rapide|vite).*60 à 90 jours/i)
    }
    expect(read('public/llms.txt')).toContain('(block is much faster: a semi-finished house in 60 to 90 days)')
  })

  it('الصفحات: «نفس الكلفة» في كلّ بطاقة، المرجع بالرمز موش بالنسبة، وجملة النسبة كي فمّا نسبة برك', () => {
    // الصفحة الأولى ما عادش فيها بطاقات الطرق (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): البطاقات في /methodes
    // 17/12/2026: الصفحة الأولى تقرا الطرق لـ«احسب دارك» (الحاسبة الحيّة)، أمّا بطاقات الطرق تقعد في /methodes
    expect(read('app/[locale]/page.tsx')).not.toContain('isSameCost(')
    for (const page of ['app/[locale]/methodes/page.tsx', 'app/[locale]/methodes/[code]/page.tsx']) {
      expect(read(page), page).toContain('isSameCost(')
    }
    // the simulator takes the shared badge (manager 09/12/2026): «نفس الكلفة» lives in wayBadge
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('badge: wayBadge(x, t.build),')
    expect(read('lib/ds/build-way.ts')).toContain('isSameCost(m)')
    const methods = read('app/[locale]/methodes/page.tsx')
    expect(methods).toContain('{x.code === DEFAULT_METHOD && <p')
    expect(methods).not.toContain('x.discount_rate === 0')
    expect(methods).toContain('{discounted && <p')
    expect(read('app/[locale]/client/(espace)/projet/page.tsx')).toContain('{methods.some((m) => m.discount_rate !== 0) && <span')
    expect(read('app/[locale]/methodes/[code]/page.tsx')).toContain('{method.discount_rate !== 0 && <p')
  })
})
