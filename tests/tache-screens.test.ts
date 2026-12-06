import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { isPublicPath } from '@/lib/public-paths'
import { TACHE_DEFS, allowedTaches } from '@/lib/tache'

const read = (p: string) => readFileSync(p, 'utf8')

describe('فضاء المهمّة الواحدة (/tache — مهمّة واحدة = شاشة واحدة صافية)', () => {
  it('كلّ الـ8 شاشات موجودة ومحمية في middleware وليست عمومية', () => {
    expect(existsSync('app/[locale]/tache/layout.tsx')).toBe(true)
    expect(existsSync('app/[locale]/tache/page.tsx')).toBe(true)
    for (const def of TACHE_DEFS) {
      expect(existsSync(`app/[locale]/tache/${def.key}/page.tsx`), def.key).toBe(true)
      expect(ar.tache.cards[def.key].title, `ar.${def.key}`).toBeTruthy()
      expect(fr.tache.cards[def.key].title, `fr.${def.key}`).toBeTruthy()
    }
    expect(isPublicPath('/ar/tache')).toBe(false)
    expect(isPublicPath('/ar/tache/commercial')).toBe(false)
    expect(read('middleware.ts')).toContain('tache')
  })

  it('تصفية المهام تعيد مهمّة واحدة فقط لمن أُسندت له صلاحية واحدة', () => {
    const onlyCommercial = allowedTaches(new Set(['suppliers.read', 'suppliers.followup']))
    expect(onlyCommercial.map((d) => d.key)).toEqual(['commercial'])

    const onlyMontage = allowedTaches(new Set(['media.publish']))
    expect(onlyMontage.map((d) => d.key)).toEqual(['histoires'])

    const onlyPhoto = allowedTaches(new Set(['sites.work', 'sites.story']))
    expect(onlyPhoto.map((d) => d.key)).toEqual(['photo'])
  })
})
