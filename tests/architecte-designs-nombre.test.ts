import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * سيف، 04/12/2026: «خلّي عدد النماذج في صفحة المعماريين يتبدّل من الإدارة» — اختار «تصاميمه» في صفحة كلّ معماري
 * (/partenaires/<ref>)، اللي كانت تبيّن الكلّ. توّا model_settings.architect_designs_count (0 = الكلّ كيما قبل)،
 * و«شوف الكلّ» (?tous=1) يحلّهم الكلّ كي يكون عندو أكثر.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const FILE = '20270314090000_architecte_designs_nombre.sql'
const SQL = read(`supabase/migrations/${FILE}`)
// صفحة المعماري توّا architecte.html متاع التصميم (07/12/2026): نفس القاعدة في ArchitectDs
const PAGE = read('components/ds/architecte/ArchitectDs.tsx')
const ASK = read('components/ds/architecte/ArchitectAsk.tsx')

describe('عدد التصاميم في صفحة كلّ معماري من الإدارة', () => {
  it('الترحيل: 0 = الكلّ كيما قبل، بين 0 و100؛ اللي يجيو من بعد ما يمسّوهش', () => {
    expect(SQL).toContain('add column if not exists architect_designs_count smallint not null default 0 check (architect_designs_count between 0 and 100);')
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    // رقم الترحيل = أوّل 14 حرف: ما يلزمش يتعاود
    expect(files.filter((f) => f.startsWith('20270314090000'))).toEqual([FILE])
    for (const f of files.slice(files.indexOf(FILE) + 1)) {
      expect(read(`supabase/migrations/${f}`), f).not.toMatch(/architect_designs_count/)
    }
  })

  it('صفر = الكلّ، وإلّا الأوائل بالعدد (firstModels، نفس قاعدة نماذج الصفحة الأولى)', () => {
    expect(read('lib/model-queries.ts')).toContain('export const firstModels = <T,>(models: readonly T[], count: number): T[] => (count > 0 ? models.slice(0, count) : [...models])')
  })

  it('صفحة المعماري تقصّ بالعدد، و«شوف الكلّ» يبان كي فمّا أكثر', () => {
    // الصفحة مخبّية (المرحلة 2 من الصفحات المخبّية، 04/12/2026): الباقي يتحضّر معاها، و«?tous=1» يحلّو في المتصفّح
    expect(PAGE).toContain('const shownDesigns = firstModels(allDesigns, modelSettings.architect_designs_count)')
    expect(PAGE).toContain('const moreDesigns = allDesigns.slice(shownDesigns.length)')
    expect(PAGE).toContain('{designs.slice(0, shownDesigns.length).map((d, i) => dzCard(d, i))}')
    expect(PAGE).toContain('<WhenParam name="tous" value="1">')
    expect(PAGE).toContain('<WhenParam name="tous" value="1" otherwise={seeAll}>')
    expect(PAGE).toContain('href={`${here}?tous=1#designs`}')
    // «عن هذا التصميم» (?modele=) يلقى حتّى التصميم اللي ما بانش في القائمة المقصوصة
    expect(PAGE).toContain('designs={allDesigns.map((m) => ({ slug: m.slug, title: titleOf(m) }))}')
    expect(ASK).toContain("const about = p.designs.find((d) => d.slug === params?.get('modele'))")
    expect(read('components/UrlFlash.tsx')).toContain("const slug = useSearchParams().get('modele')")
    const q = read('lib/model-queries.ts')
    expect(q).toContain('export const ARCHITECT_DESIGNS_MAX = 100')
    expect(q).toContain('architect_designs_count: Number(data.architect_designs_count ?? 0)')
    expect(q).toContain('architects_count: 3, architect_designs_count: 0 }')
  })

  it('الإدارة تكتبو مع بقيّة الأعداد', () => {
    expect(read('app/[locale]/admin/modeles/page.tsx')).toContain('<input id="ms-architect-designs" name="architect_designs_count"')
    const action = read('lib/actions/models.ts')
    expect(action).toContain('const designs = designsRaw !== null && designsRaw <= ARCHITECT_DESIGNS_MAX ? designsRaw : null')
    expect(action).toContain('architect_designs_count: designs, updated_by: actor.userId')
    expect(action).toContain('designs === null)')
    expect(action).toContain('architect_designs_count: designs } })')
    for (const k of ['architectDesignsCount', 'architectDesignsCountHint'] as const) {
      expect(ar.models[k], k).toBeTruthy()
      expect(fr.models[k], k).toBeTruthy()
    }
  })
})
