import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OPEN_PROJECT_STATUSES, PROJECT_STATUSES, isProjectStatus } from '@/lib/estimate-rules'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { fileStep, type FileFacts } from '@/lib/project-file'

/**
 * سيف، 30/11/2026: «صلّح المشروع يولّي «مقبول» بعد القبول زادة».
 * الحريف يقبل العرض ← المطلب «مقبول» (20270216090000) والمشروع زادة «مقبول».
 * «مقبول» = العقد والتسبقة مازالو؛ «جارٍ» يقعد «الأشغال بدات».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const TYPE = read('supabase/migrations/20270217090000_mashrou3_maqboul_type.sql')
const SQL = read('supabase/migrations/20270217091000_mashrou3_maqboul.sql')
const code = (s: string) => s.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')

describe('حالة المشروع «مقبول»', () => {
  it('القيمة تتزاد وحدها في ترحيل، قبل «جارٍ»', () => {
    expect(code(TYPE).trim()).toBe("alter type project_status add value if not exists 'accepted' before 'active';")
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files.indexOf('20270217090000_mashrou3_maqboul_type.sql')).toBe(files.indexOf('20270217091000_mashrou3_maqboul.sql') - 1)
    // الترحيلات اللي جاو من بعد (المنشورات، 30/11/2026) ما يمسّوش النوع: «مقبول» تتزاد مرّة وحدة
    const later = files.slice(files.indexOf('20270217091000_mashrou3_maqboul.sql') + 1)
    for (const f of later) expect(readFileSync(`supabase/migrations/${f}`, 'utf8'), f).not.toMatch(/alter type project_status/)
  })

  it('القبول يحطّ المشروع «مقبول» كي يكون «قيد الدراسة» برك', () => {
    expect(SQL).toContain("update projects set status = 'accepted' where id = v_project and status = 'study';")
    // نفس المشغّل: المطلب «مقبول»، والسلّة ما تتمسّش، ومشكل ما يوقفش القبول
    expect(SQL).toContain("perform advance_housing_request(r.id, 'accepted_conditional', new.sent_by, false);")
    expect(SQL).toContain('if not found or r.deleted_at is not null then')
    expect(SQL).toContain('exception when others then')
  })

  it('مبلغ العقد يقعد كيما كان: عرض أكبر من صفر، عقد فارغ وما تمضاش', () => {
    expect(SQL).toContain('if new.amount_ht > 0 then')
    expect(SQL).toContain('and contract_amount is null')
    expect(SQL).toContain('and contract_signed_on is null;')
    expect(SQL).toContain('contract_offer_id = new.id')
  })

  it('مرّة وحدة: «قيد الدراسة» بعرض مقبول ← «مقبول»، بلا مطالب السلّة', () => {
    const fix = SQL.slice(SQL.indexOf('update projects p'))
    expect(fix).toContain("where p.status = 'study'")
    expect(fix).toContain("where o.status = 'accepted'")
    expect(fix).toContain('r.deleted_at is null')
    expect(SQL.trim().endsWith('grant execute on all functions in schema public to service_role;')).toBe(true)
  })

  it('القائمة والفلتر واللون والكلمة', () => {
    expect([...PROJECT_STATUSES]).toEqual(['study', 'accepted', 'active', 'done', 'archived'])
    expect([...OPEN_PROJECT_STATUSES]).toEqual(['study', 'accepted', 'active'])
    expect(isProjectStatus('accepted')).toBe(true)
    expect(ar.projects.status.accepted).toBe('مقبول')
    expect(fr.projects.status.accepted).toBe('Accepté')
    expect(read('lib/status-tones.ts')).toContain("accepted: 'gold'") // the tones moved there with the admin search (10/12/2026)
  })

  it('العدّادات تحسب «مقبول» مع المشاريع المفتوحة', () => {
    // V4 (agent 3): the folded numbers of «اليوم» are read in components/admin/today/queries.ts
    expect(read('components/admin/today/queries.ts')).toContain("count('projects', (q) => q.in('status', [...OPEN_PROJECT_STATUSES]))")
    // «اليوم» (A1، 07/12/2026): «ملفّات تستنّى ديفي» تُحسب من الملفّات الكلّ غير المؤرشفة — «مقبول» معاهم
    expect(read('lib/today-queue.ts')).toContain(".neq('status', 'archived')")
    expect(read('lib/today-queue.ts')).toContain('projects.filter((p) => awaitsDevis(steps.get(p.id)?.next ?? null)).length')
    expect(read('lib/gestion.ts')).toContain(".in('status', [...OPEN_PROJECT_STATUSES])")
  })

  it('ملفّ المشروع: «مقبول» بعرض مقبول ← مرحلة العقد', () => {
    const facts: FileFacts = {
      status: 'accepted',
      createdAt: '2026-11-20T09:00:00Z',
      contractSignedOn: null,
      contractPriced: false,
      installments: 0,
      requests: [],
      metres: [],
      versions: [{ id: 'v1', status: 'validated', created_at: '2026-11-22T09:00:00Z', submitted_at: null, decided_at: '2026-11-23T09:00:00Z' }],
      unconfirmed: 0,
      offers: [{ version_id: 'v1', status: 'accepted', sent_at: '2026-11-24T10:00:00Z', responded_at: '2026-11-25T11:00:00Z' }],
      reports: [],
      receivedOn: null,
    }
    expect(fileStep(facts)).toMatchObject({ stage: 'contrat', next: 'contract_sign', who: 'office' })
  })
})
