import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { currentStep, planTitle, projectTypeOf, type RequestPath } from '@/lib/request-project'

/**
 * «من المطلب للديفي» (26/11/2026) — سيف بعد DEM-00005: «جيت نلوج على وين الدفي شنو مشي نعمل، ما فهمت شيء».
 * ضغطة «اعمل مشروع من المطلب»، والبطاقة اللي تقول وين وصلنا.
 */

const read = (file: string) => readFileSync(file, 'utf8')

describe('نوع المشروع من المطلب', () => {
  it('البناء حسب السكن، والباقي حسب نوع الأشغال', () => {
    expect(projectTypeOf('construction', 'maison')).toBe('maison')
    expect(projectTypeOf('construction', 'appartement')).toBe('autre')
    expect(projectTypeOf(null, 'villa')).toBe('villa')
    expect(projectTypeOf('cloture', 'maison')).toBe('cloture')
    expect(projectTypeOf('amenagement', 'autre')).toBe('amenagement')
    expect(projectTypeOf('immeuble', 'autre')).toBe('immeuble')
    expect(projectTypeOf('extension', 'maison')).toBe('extension')
    expect(projectTypeOf('existant', 'maison')).toBe('renovation')
    expect(projectTypeOf('usine', 'autre')).toBe('autre')
  })

  it('بلان باسم مولَّد من التليفون ياخو اسم مفهوم', () => {
    expect(planTitle('894036d6-1af1-47f6-ac00-9d690c90cb09', 'بلان الحريف — DEM-00005')).toBe('بلان الحريف — DEM-00005')
    expect(planTitle('  ', 'بلان الحريف')).toBe('بلان الحريف')
    expect(planTitle('Plan RDC villa', 'x')).toBe('Plan RDC villa')
  })
})

describe('وين وصل المطلب', () => {
  const base: RequestPath = { project: null, metres: { total: 0, validated: 0 }, estimate: null, offers: 0 }
  const project = { id: 'p', ref: 'PRJ-0003', name: 'Saif — DEM-00005' }

  it('بلا مشروع ← الخطوة 1؛ مشروع بلا ميتري ← 2؛ ميتري مصادَق ← 3؛ ديفي مصادَق ← 4؛ عرض ← 5', () => {
    expect(currentStep(base)).toBe(1)
    expect(currentStep({ ...base, project })).toBe(2)
    expect(currentStep({ ...base, project, metres: { total: 1, validated: 0 } })).toBe(2)
    expect(currentStep({ ...base, project, metres: { total: 1, validated: 1 } })).toBe(3)
    expect(currentStep({ ...base, project, metres: { total: 1, validated: 1 }, estimate: { id: 'v', ref: 'DEV-00002', status: 'draft' } })).toBe(3)
    expect(currentStep({ ...base, project, metres: { total: 1, validated: 1 }, estimate: { id: 'v', ref: 'DEV-00002', status: 'validated' } })).toBe(4)
    expect(currentStep({ ...base, project, metres: { total: 1, validated: 1 }, estimate: { id: 'v', ref: 'DEV-00002', status: 'validated' }, offers: 1 })).toBe(5)
  })

  it('ديفي من الاختيارات (بلا ميتري) يحسب كخطوة 3', () => {
    expect(currentStep({ ...base, project, estimate: { id: 'v', ref: 'DEV-00001', status: 'draft' } })).toBe(3)
  })
})

describe('الضغطة والبطاقة', () => {
  it('المطلب المربوط يمشي للميتري؛ ضغطتين في نفس الوقت ما يعملوش زوز مشاريع؛ البلان يتنسخ', () => {
    const action = read('lib/actions/request-project.ts')
    expect(action).toContain("if (request.project_id) redirect(`/${locale}/admin/projets/${request.project_id}?tab=etude#metres`)")
    expect(action).toContain(".is('project_id', null)")
    expect(action).toContain("await sb().from('projects').delete().eq('id', project.id)")
    expect(action).toContain(".eq('kind', 'plan')")
    // نسخة بنفس الفحص، حتّى للبلان الكبير (30/11/2026)
    expect(action).toContain("copyStored('citizen', doc.storage_path, 'project')")
    expect(action).toContain("if (!actor.permissions.has('citizens.requests')) redirect(`/${locale}/interdit`)")
  })

  it('البطاقة في صفحة المطلب، فوق المعطيات', () => {
    const page = read('app/[locale]/admin/demandes/[id]/page.tsx')
    expect(page).toContain('<RequestPathCard')
    // V4 F6.2 (4b): one rule for the card and the band's gold «اعمل المشروع»
    expect(page).toContain("const canCreate = has('projects.file') && canManage && status !== 'refused'")
    expect(page).toContain('canCreate={canCreate}')
    expect(page).toContain('const next = requestNext({ status, deleted: !!deletedAt, hasProject: !!project, canManage, canDecide, canCreate,')
    expect(page.indexOf('<RequestPathCard')).toBeLessThan(page.indexOf('{/* ── معطيات المطلب ── */}'))
  })

  it('النصوص باللغتين', () => {
    for (const d of [ar, fr]) {
      expect(d.requestPath.create).toBeTruthy()
      expect(Object.keys(d.requestPath.steps)).toEqual(['project', 'metre', 'estimate', 'offer'])
      expect(d.msg.project_from_request).toBeTruthy()
      expect(d.msg.project_from_request_no_plan).toBeTruthy()
    }
  })
})
