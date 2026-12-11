import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fitsTable } from '@/lib/estimate-rules'
import { getDict } from '@/lib/i18n'

/**
 * صاحب المشروع، 29/11/2026، على شاشة الديفي القديمة: «ما تبدل حتى شيء في الانترفاس نتاع الدوفيات».
 * الديفي اللي مازال يتحضّر يتحلّ في جدول «حضّر الديفي»؛ الشاشة المفصّلة تقعد بالرابط (ما تنحّاتش).
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270211090000_devis_jadwal.sql')
const DEVIS = read('app/[locale]/admin/devis/[id]/page.tsx')
const WORKING = read('lib/metre-working.ts')
const ACTIONS = read('lib/actions/metres.ts')
const PAGE = read('app/[locale]/admin/metres/[id]/page.tsx')

const line = (over: Partial<{ work_item_id: string | null; sale_rate: number | null; materials: unknown[]; equipment_quantity: number | null; transport_cost: number }> = {}) => ({
  work_item_id: 'w1',
  sale_rate: null,
  materials: [],
  equipment_quantity: null,
  transport_cost: 0,
  ...over,
})

describe('الديفي يتحلّ في الجدول', () => {
  it('إصدار فارغ ولّا بنود مكتبة بسيطة ← الجدول؛ سطر بسوم بيع (تشطيب) ← الجدول زادة', () => {
    expect(fitsTable([])).toBe(true)
    expect(fitsTable([line(), line({ work_item_id: 'w2', sale_rate: 25 })])).toBe(true)
    expect(fitsTable([line({ work_item_id: null, sale_rate: 45 })])).toBe(true)
  })
  it('ديفي قديم مفصّل (موادّ، معدّات، نقل، ولّا سطر حرّ بلا سوم بيع) ← الشاشة المفصّلة', () => {
    expect(fitsTable([line({ materials: [{}] })])).toBe(false)
    expect(fitsTable([line({ equipment_quantity: 2 })])).toBe(false)
    expect(fitsTable([line({ transport_cost: 50 })])).toBe(false)
    expect(fitsTable([line({ work_item_id: null })])).toBe(false)
  })
  it('شاشة الديفي: الإصدار اللي يتكتب يمشي للجدول، و«?vue=detail» يحلّ القديمة', () => {
    // V4 speed (agent 3): the working sheet is looked up with the quote, in parallel, and the catalogue is not read when it redirects
    expect(DEVIS).toContain("const detail = sp.vue === 'detail'")
    // Agent 1 (11/12): the working sheet starts with the quote, before the session; still not read with «?vue=detail»
    expect(DEVIS).toContain('const workingRead = started(valid && !detail ? workingMetreOf(id) : Promise.resolve(null))')
    expect(DEVIS).toContain('const metreRead = Promise.all([loadedRead, workingRead]).then(')
    expect(DEVIS).toContain('if (!l || detail || !isEditable(l.version.status)) return null')
    expect(DEVIS).toContain('canOpen && fitsTable(l.items) ? await openWorkingMetre(')
    expect(DEVIS).toContain('const editorRead = Promise.all([loadedRead, metreRead]).then(([l, metre]) => !metre && editableOf(l))')
    expect(DEVIS).toContain('if (metreId) redirect(`/${locale}/admin/metres/${metreId}')
  })
  it('ميتري الخدمة: واحد لكلّ إصدار يتكتب، يبدا بسطور الإصدار والتشطيبات اللي خرجت قبل', () => {
    expect(SQL).toContain('alter table metres add column if not exists version_id uuid references estimate_versions (id) on delete set null')
    expect(SQL).toContain("create unique index if not exists metres_version_draft_idx on metres (version_id) where version_id is not null and status = 'draft'")
    expect(WORKING).toContain('const already = await workingMetreOf(input.versionId)')
    expect(WORKING).toContain("version_id: input.versionId")
    expect(WORKING).toContain("upsert(rows, { onConflict: 'metre_id,article_id' })")
  })
  it('«ابعث للمصادقة» يعمّر نفس الإصدار (موش ديفي جديد)، ما دام يتكتب', () => {
    const make = ACTIONS.slice(ACTIONS.indexOf('async function createDevisFromMetre('))
    expect(make).toContain('if (metre.version_id) {')
    expect(make).toContain("redirect(withFlash(page, 'err', 'devis_not_editable'))")
    expect(make).toContain(".from('estimate_items').delete().eq('version_id', metre.version_id)")
    expect(make).toContain("if (fromStatus === 'draft') await sb().rpc('set_estimate_status'")
  })
  it('الجدول: «نسخة» متاع الإصدار، ورابط الشاشة المفصّلة', () => {
    expect(PAGE).toContain("sb().from('estimate_versions').select('id, version_no, status').eq('id', metre.version_id).maybeSingle()")
    expect(PAGE).toContain('id="metre-devis-detail"')
    expect(PAGE).toContain('?vue=detail')
  })
  it('النصوص', () => {
    expect(getDict('ar').metres.table.detailView).toContain('المفصّلة')
    expect((getDict('ar').err as Record<string, string>).devis_not_editable).toBeTruthy()
    expect((getDict('fr').err as Record<string, string>).devis_not_editable).toBeTruthy()
  })
})
