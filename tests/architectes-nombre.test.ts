import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * سيف، 04/12/2026: «خلّي عدد المعماريين في الصفحة الأولى يتبدّل من الإدارة» — سطر «اختر معماريك» تحت البلوك الذهبي
 * كان 3 مكتوب في الكود. توّا model_settings.architects_count، في نفس بطاقة «العدد في الصفحات العمومية».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270312090000_architectes_nombre.sql')

describe('عدد المعماريين في الصفحة الأولى من الإدارة', () => {
  it('الترحيل: 3 كيما قبل، بين 0 و12؛ اللي يجيو من بعد ما يمسّوهش', () => {
    expect(SQL).toContain('add column if not exists architects_count smallint not null default 3 check (architects_count between 0 and 12);')
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files).toContain('20270312090000_architectes_nombre.sql')
    // رقم الترحيل = أوّل 14 حرف: ما يلزمش يتعاود
    expect(files.filter((f) => f.startsWith('20270312090000'))).toEqual(['20270312090000_architectes_nombre.sql'])
    for (const f of files.slice(files.indexOf('20270312090000_architectes_nombre.sql') + 1)) {
      expect(read(`supabase/migrations/${f}`), f).not.toMatch(/architects_count/)
    }
  })

  it('السطر يقصّ بالعدد؛ صفر = البلوك الذهبي برك', () => {
    const page = read('app/[locale]/page.tsx')
    expect(page).toContain('const homeArchitects = architects.slice(0, modelSettings.architects_count)')
    expect(page).toContain('{homeArchitects.length > 0 && (')
    expect(page).toContain('{homeArchitects.map((x) => (')
    expect(page).not.toContain('architects.slice(0, 3)')
    // البلوك وزرّ «كلّ المعماريين» برّا الشرط: يقعدو حتّى كي العدد صفر
    const section = page.slice(page.indexOf('<section id="architects"'), page.indexOf('{homeArchitects.length > 0 && ('))
    expect(section).toContain('{t.archi.all}')
    const q = read('lib/model-queries.ts')
    expect(q).toContain('export const ARCHITECTS_MAX = 12')
    expect(q).toContain('architects_count: Number(data.architects_count ?? 3)')
    expect(q).toMatch(/partners_count: 12, architects_count: 3(, architect_designs_count: 0)? \}/)
  })

  it('الإدارة تكتبو مع بقيّة الأعداد', () => {
    expect(read('app/[locale]/admin/modeles/page.tsx')).toContain('<input id="ms-architects" name="architects_count"')
    const action = read('lib/actions/models.ts')
    expect(action).toContain('const architects = architectsRaw !== null && architectsRaw <= ARCHITECTS_MAX ? architectsRaw : null')
    expect(action).toMatch(/architects_count: architects, (architect_designs_count: designs, )?updated_by: actor\.userId/)
    expect(action).toMatch(/architects === null( \|\| designs === null)?\)/)
    expect(action).toMatch(/partners_count: partners, architects_count: architects(, architect_designs_count: designs)? \} \}\)/)
    for (const k of ['architectsCount', 'architectsCountHint'] as const) {
      expect(ar.models[k], k).toBeTruthy()
      expect(fr.models[k], k).toBeTruthy()
    }
  })
})
