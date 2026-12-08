import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270310090000_partenaires_refus.sql')
/** V4 (agent 4): the queue is now the Partners board (its rules in board.ts, the step of each company in the view) */
const LIST = read('components/admin/areas/partners/PartnersBoard.tsx')
const BOARD = read('components/admin/areas/partners/board.ts')
const FLOW = read('supabase/migrations/20270409090004_v4_4_admin_areas_partner_flow.sql')
/** V4 (agent 4): the account's page renders the partner file */
const FILE = [read('app/[locale]/admin/fournisseurs/[id]/page.tsx'), read('components/admin/areas/partners/PartnerFile.tsx'), read('components/admin/areas/partners/FileSection.tsx')].join('\n')
const ADMIN = read('lib/actions/suppliers.ts')
const PARTNER = read('lib/actions/partners.ts')
const PORTAL = read('app/[locale]/fournisseur/(portal)/layout.tsx')

/** الشركاء على طريقة مزاد، الجزء الرابع — صاحب المشروع، 03/12/2026 («Agences»: À examiner / Ouvertes / Suspendues / Non retenues / Toutes) */
describe('طابور الشركاء بتبويبات', () => {
  it('الترحيل: حالة «ما اتقبلش» وسببها (300 حرف) ونهارها', () => {
    expect(SQL).toContain("alter type supplier_status add value if not exists 'rejected';")
    expect(SQL).toContain('rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 300)')
    expect(SQL).toContain('rejected_at timestamptz')
  })

  it('التبويبات: الخمس مراحل بالعدد، والموقوف والمرفوض في «خارج المسار»', () => {
    expect(BOARD).toContain("export const BOARD_TABS = [...FLOW_STEPS, 'exits'] as const")
    expect(LIST).toContain('count: view.tabs[x]')
    expect(FLOW).toContain("when c.supplier_status = 'rejected' then 'rejected'")
    expect(FLOW).toContain("when c.supplier_status = 'suspended' then 'suspended'")
    // the old queue's words stay (the partner file still uses them)
    expect(ar.partnerQueue.tabs.pending).toBe('للمراجعة')
    expect(fr.partnerQueue.tabs.rejected).toBe('Non retenus')
  })

  it('الطلب يبان بالباك اللي اختارو في «افتح شركتك»', () => {
    expect(FLOW).toContain("when f.requested_pack is not null and f.supplier_status in ('pending', 'active') then 'pack_request'")
    expect(LIST).toContain("r.waiting === 'pack_request' && r.requested_pack ? `${f.waiting.pack_request}: ${packName(r.requested_pack)}`")
  })
})

describe('«ما تقبلش» بسبب، والشريك يعاود يبعث', () => {
  it('الرفض: مسؤول التفعيل، موش شركتو، طلب ينتظر برك، وسبب مكتوب', () => {
    const fn = ADMIN.slice(ADMIN.indexOf('export async function rejectSupplierAction('))
    expect(fn).toContain("const actor = await requireStaff(locale, 'suppliers.approve')")
    expect(fn).toContain('if (ownCompany(actor, id))')
    expect(fn).toContain("if (reason.length < 3) redirect(withFlash(`${base}/${id}#reject`, 'err', 'reject_reason_required'))")
    expect(fn).toContain(".eq('status', 'pending')")
    expect(fn).toContain("await audit(actor, 'supplier.reject'")
    expect(FILE).toContain("{canApprove && status === 'pending' && (")
  })

  it('التفعيل بعد الرفض يمحي السبب', () => {
    expect(ADMIN).toContain("before.status === 'rejected' ? { status: to, rejection_reason: null, rejected_at: null } : { status: to }")
  })

  it('الشريك يشوف السبب و«صلّحت، عاود ابعث» ← يرجع «ينتظر التفعيل»', () => {
    expect(PORTAL).toContain("{session.supplierStatus === 'rejected' && (")
    expect(PORTAL).toContain('<form action={resubmitCompanyAction}>')
    const fn = PARTNER.slice(PARTNER.indexOf('export async function resubmitCompanyAction('))
    expect(fn).toContain('const session = await requireSupplier(locale)')
    expect(fn).toContain(".update({ status: 'pending', rejection_reason: null, rejected_at: null })")
    expect(fn).toContain(".eq('status', 'rejected')")
    expect(read('lib/auth.ts')).toContain("supplierStatus: 'pending' | 'active' | 'suspended' | 'rejected' | null")
  })
})
