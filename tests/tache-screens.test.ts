import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EQUIPE } from '@/lib/i18n/esp-equipe'
import { isPublicPath } from '@/lib/public-paths'
import { TACHE_DEFS, myTaches } from '@/lib/tache'

const read = (p: string) => readFileSync(p, 'utf8')

describe('فضاء المهمّة الواحدة (/tache — مهمّة واحدة = شاشة واحدة صافية)', () => {
  it('كلّ الـ8 شاشات موجودة ومحمية في middleware وليست عمومية', () => {
    expect(existsSync('app/[locale]/tache/layout.tsx')).toBe(true)
    expect(existsSync('app/[locale]/tache/page.tsx')).toBe(true)
    for (const def of TACHE_DEFS) {
      expect(existsSync(`app/[locale]/tache/${def.key}/page.tsx`), def.key).toBe(true)
      expect(EQUIPE.ar.tasks[def.key].label, `ar.${def.key}`).toBeTruthy()
      expect(EQUIPE.fr.tasks[def.key].label, `fr.${def.key}`).toBeTruthy()
    }
    expect(isPublicPath('/ar/tache')).toBe(false)
    expect(isPublicPath('/ar/tache/commercial')).toBe(false)
    expect(read('middleware.ts')).toContain('tache')
  })

  it('الشخص يشوف المهام اللي تعطاتلو برك — موش اللي تخرج من صلاحياتو (07/12/2026)', () => {
    const staff = (permissions: string[], tasks: { task: (typeof TACHE_DEFS)[number]['key']; projectId: string | null }[] = []) => ({ kind: 'staff', permissions: new Set(permissions), tasks })
    // صلاحيات بلا مهام: حتّى شاشة
    expect(myTaches(staff(['suppliers.read', 'suppliers.followup']))).toEqual([])
    // مهمّة وحدة: شاشة وحدة
    expect(myTaches(staff([], [{ task: 'commercial', projectId: null }])).map((d) => d.key)).toEqual(['commercial'])
    // المدير: الثمانية
    expect(myTaches(staff(['users.manage'])).map((d) => d.key)).toEqual(TACHE_DEFS.map((d) => d.key))
  })
})
