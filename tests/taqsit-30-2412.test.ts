import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FACILITE_DEFAULTS, readFacilite } from '@/lib/facilite'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'

/**
 * التقسيط: تسبقة 30 % برك في الموقع الكلّ (سيف 24/12/2026: «in the website only the offre of 30 percent only no 40 … in
 * the whole website»، ثمّ «ابدا»). الدفعات تجي من الإعداد (simulator_settings.facilite_downs)، فالترحيل يبدّلها في القاعدة
 * والكود يعرض دفعة وحدة بلا زرّ وحيد.
 */
const read = (p: string) => readFileSync(p, 'utf8')

describe('30 % برك', () => {
  it('الأصل في الكود وفي القاعدة: 30', () => {
    expect(FACILITE_DEFAULTS.downs).toEqual([30])
    const sql = read('supabase/migrations/20270517090000_taqsit_30_berk.sql')
    expect(sql).toContain("alter table simulator_settings alter column facilite_downs set default '{30}'")
    // يبدّل 30 و40 برك: كي الإدارة تكون حطّت حاجة أخرى، ما يمسّهاش
    expect(sql).toMatch(/set facilite_downs = '\{30\}'[^;]*where facilite_downs = '\{30,40\}'/)
    expect(readFacilite({ facilite_on: true, facilite_downs: [30] }).downs).toEqual([30])
  })

  it('الجملة: «تدفع 30 % في الأوّل»، بلا «ولّا»', () => {
    const ar = FACILITE_TEXTS.ar.promise([30], 18, 18, true)
    expect(ar).toBe('تدفع \u206630\u00a0%\u2069 في الأوّل، والباقي على 18 شهر، بلا زيادة.')
    expect(ar).not.toContain('ولّا')
    expect(FACILITE_TEXTS.fr.promise([30], 18, 18, true)).not.toContain(' ou ')
  })

  it('دفعة وحدة: بلا زرّ وحيد في المحاكي، وسطرها ياخذ عرض الكارطة', () => {
    expect(read('components/FacilitePanel.tsx')).toContain("settings.downs.length > 1 && chips('down', settings.downs")
    const css = read('styles/taqsit.css')
    expect(css).toContain(':where(.ds) .tq-plans li:only-child { grid-column: 1 / -1; grid-template-columns: 1fr 1fr;')
  })
})
