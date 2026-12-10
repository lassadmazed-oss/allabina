import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * سيف، 03/12/2026: «خلّي عدد قصص النجاح في الصفحة الأولى يتبدّل من الإدارة» — كانت 3 مكتوبة في الكود. توّا
 * model_settings.stories_count، في نفس بطاقة «العدد في الصفحات العمومية» (نماذج المساكن).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270308090000_histoires_nombre.sql')

describe('عدد قصص النجاح في الصفحة الأولى من الإدارة', () => {
  it('الترحيل: 3 كيما قبل، بين 0 و12؛ اللي يجيو من بعد ما يمسّوهش', () => {
    expect(SQL).toContain('add column if not exists stories_count smallint not null default 3 check (stories_count between 0 and 12);')
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files).toContain('20270308090000_histoires_nombre.sql')
    for (const f of files.slice(files.indexOf('20270308090000_histoires_nombre.sql') + 1)) {
      expect(read(`supabase/migrations/${f}`), f).not.toMatch(/stories_count/)
    }
  })

  // «قصص النجاح» خرجت من الصفحة الأولى 06/12/2026، ورجعت 10/12/2026 (صاحب المشروع عبر المدير) تحت «شركاؤنا»: العدد من
  // الإدارة كيما قبل، 6 على الأكثر في الصفحة الأولى (lib/ds/home-stories.ts، tests/home-nijah.test.ts)
  it('الإعداد يقعد محفوظ (حتّى 12)، والصفحة الأولى تقراه (6 على الأكثر)', () => {
    const home = read('app/[locale]/page.tsx')
    expect(home).toContain('const storyLimit = homeStoriesLimit(modelSettings.stories_count)')
    expect(home).toContain('await publicStories(60)')
    const q = read('lib/model-queries.ts')
    expect(q).toContain('export const STORIES_MAX = 12')
    expect(q).toContain('stories_count: Number(data.stories_count ?? 3)')
  })

  it('الإدارة تكتبو مع بقيّة الأعداد', () => {
    expect(read('app/[locale]/admin/modeles/page.tsx')).toContain('<input id="ms-stories" name="stories_count"')
    const action = read('lib/actions/models.ts')
    expect(action).toContain('const stories = storiesRaw !== null && storiesRaw <= STORIES_MAX ? storiesRaw : null')
    expect(action).toMatch(/ideas_count: ideas, stories_count: stories, (partners_count: partners, )?(architects_count: architects, )?(architect_designs_count: designs, )?updated_by: actor.userId/)
    for (const k of ['storiesCount', 'storiesCountHint'] as const) {
      expect(ar.models[k], k).toBeTruthy()
      expect(fr.models[k], k).toBeTruthy()
    }
  })
})
