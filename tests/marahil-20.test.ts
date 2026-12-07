import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import LBINA from '@/lib/lbina-defaults.json'

/**
 * المراحل العشرين كيما «استوديو التصميم» (07/12/2026، كلمتو: «20 مرحلة كيما الاقتراح»). الشريط متاع الحريف والورشة
 * وتقرير الجمعة يقراو `project_phases`: الترحيلة تخلّيها عشرين، والرموز القديمة تقعد (عليها مراجع في جداول برشا).
 */
const sql = readFileSync('supabase/migrations/20270405090000_marahil_20.sql', 'utf8')
const rows = [...sql.matchAll(/^\s+\('([a-z-]+)',\s+'([^']+)',\s+'([^']+)',\s+(\d+)\)/gm)].map((m) => ({ code: m[1], ar: m[2], fr: m[3], sort: Number(m[4]) }))
const OLD = ['etudes', 'autorisations', 'preparation', 'fondations', 'gros-oeuvre', 'second-oeuvre', 'finitions', 'reception']

describe('عشرين مرحلة', () => {
  it('عشرين سطر، مرتّبين من 1 لـ20، بلا رمز معاود', () => {
    expect(rows).toHaveLength(20)
    expect(rows.map((r) => r.sort)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(new Set(rows.map((r) => r.code)).size).toBe(20)
  })

  it('الرموز الثمانية القديمة تقعد، في نفس ترتيبها، و«reception» هي الأخيرة (التسليم)', () => {
    expect(rows.map((r) => r.code).filter((c) => OLD.includes(c))).toEqual(OLD)
    expect(rows[19].code).toBe('reception')
    expect(rows[7]).toMatchObject({ code: 'gros-oeuvre', ar: 'صبّان الدالّة' })
  })

  it('نفس العشرين متاع «لبنة بلبنة»: نفس العدد، و«صبّان الدالّة» هي الثامنة', () => {
    expect(LBINA.stages).toHaveLength(rows.length)
    expect(readFileSync('lib/ds/brique-design.ts', 'utf8')).toContain("t: 'صبّان الدالّة'")
  })

  it('تتعاود بلا ضرر، وما تمسح شيء', () => {
    expect(sql).toContain('on conflict (code) do update set name_ar = excluded.name_ar, name_fr = excluded.name_fr, sort = excluded.sort')
    expect(sql).not.toMatch(/\bdelete\b|\bdrop\b|\btruncate\b/i)
  })

  it('الصفحات تقرا المراحل من القاعدة، موش عدد مكتوب', () => {
    expect(readFileSync('lib/site-queries.ts', 'utf8')).toContain("sb().from('project_phases').select('code, name_ar, name_fr').order('sort')")
  })
})
