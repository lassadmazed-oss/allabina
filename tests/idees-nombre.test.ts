import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * سيف، 30/11/2026: «خلّي عدد التصاور في الصفحة الأولى يتبدّل من الإدارة» — شريط «أفكار للديكور الداخلي»: تصاور من
 * داخل النماذج، كانت خمسة في الكود. توّا model_settings.ideas_count، في نفس بطاقة «العدد في الصفحات العمومية».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270306090000_idees_nombre.sql')

describe('عدد تصاور «أفكار للديكور» من الإدارة', () => {
  it('الترحيل: خمسة كيما قبل، بين 0 و40؛ اللي يجيو من بعد ما يمسّوهش', () => {
    expect(SQL).toContain('add column if not exists ideas_count smallint not null default 5 check (ideas_count between 0 and 40);')
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files).toContain('20270306090000_idees_nombre.sql')
    for (const f of files.slice(files.indexOf('20270306090000_idees_nombre.sql') + 1)) {
      expect(read(`supabase/migrations/${f}`), f).not.toMatch(/ideas_count/)
    }
  })

  // شريط «أفكار للديكور» خرج من الصفحة الأولى (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): التصميم ما
  // فيهوش. العدد يقعد محفوظ في الإدارة، أما الصفحة الأولى ما عادش تقراه
  it('الإعداد يقعد محفوظ، والصفحة الأولى ما عادش فيها الشريط', () => {
    const home = read('app/[locale]/page.tsx')
    expect(home).not.toContain('ideas_count')
    expect(home).not.toContain('IDEA_SLUGS')
    expect(read('lib/model-queries.ts')).toContain('ideas_count: Number(data.ideas_count ?? 5)')
  })

  it('الإدارة تكتبو مع عدد النماذج', () => {
    expect(read('app/[locale]/admin/modeles/page.tsx')).toContain('<input id="ms-ideas" name="ideas_count"')
    const action = read('lib/actions/models.ts')
    expect(action).toContain('const ideas = ideasRaw !== null && ideasRaw <= 40 ? ideasRaw : null')
    expect(action).toMatch(/ideas_count: ideas, (stories_count: stories, )?(partners_count: partners, )?(architects_count: architects, )?(architect_designs_count: designs, )?updated_by: actor.userId/)
    for (const k of ['ideasCount', 'ideasCountHint'] as const) {
      expect(ar.models[k], k).toBeTruthy()
      expect(fr.models[k], k).toBeTruthy()
    }
  })
})
