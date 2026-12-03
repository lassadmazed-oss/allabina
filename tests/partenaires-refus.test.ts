import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270310090000_partenaires_refus.sql')
const LIST = read('app/[locale]/admin/fournisseurs/page.tsx')
const FILE = read('app/[locale]/admin/fournisseurs/[id]/page.tsx')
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

  it('خمسة تبويبات بالعدد، «للمراجعة» الأوّل، و«الكلّ» بالاسم', () => {
    expect(LIST).toContain("const TABS = ['pending', 'active', 'suspended', 'rejected', 'all'] as const")
    expect(LIST).toContain(": 'pending'")
    expect(LIST).toContain("sb().from('suppliers').select('status')")
    expect(LIST).toContain('{pq.tabs[x]}')
    expect(ar.partnerQueue.tabs.pending).toBe('للمراجعة')
    expect(fr.partnerQueue.tabs.rejected).toBe('Non retenus')
  })

  it('الطلب يبان بالباك اللي اختارو في «افتح شركتك»', () => {
    expect(LIST).toContain("{s.status === 'pending' && s.requested_pack && (")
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
