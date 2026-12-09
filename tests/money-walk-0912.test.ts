import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Money walk, end to end (manager 09/12/2026: every money path whole on :3302 — expense → analytics, request →
 * order → delivery → supplier payment, pack → invoice → paid → print, worksite advance and its return — and the
 * numbers agreeing wherever they show). Agent 4. One block per fix.
 */

const read = (p: string) => readFileSync(p, 'utf8')

describe('F1 · /admin/finances: «مصاريف الورشات (الشهر)» counts the worksites only', () => {
  it('the tile leaves out the general expenses (no project), like «المصاريف الحقيقية» under it', () => {
    const src = read('lib/esp-admin-queries.ts')
    const at = src.indexOf('export async function financeKpis(')
    const fn = src.slice(at, src.indexOf('\n}\n', at))
    expect(fn).toMatch(/from\('actual_expenses'\)[^\n]*\.is\('cancelled_at', null\)[^\n]*\.not\('project_id', 'is', null\)/)
  })
})
