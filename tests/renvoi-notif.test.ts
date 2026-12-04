import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, partnerResubmittedPayload } from '@/lib/notifications'

/**
 * «اعمل إشعار للفريق كي الشريك يعاود يبعث» (04/12/2026): الشريك المرفوض يضغط «صلّحت، عاود ابعث» ← اللي يقبلو
 * الشركاء يلقاو في الجرس «شريك صلّح وعاود بعث طلبو: الشركة» ويحلّ ملفّ الشركة في الإدارة.
 */

const row = (payload: Record<string, string | number | null>) => ({ id: 1, kind: 'staff.partner_signup', request_id: null, payload, link: '/admin/fournisseurs/x', read_at: null, created_at: '2026-12-04T10:00:00Z' })
const ACTION = readFileSync('lib/actions/partners.ts', 'utf8')
const resubmit = ACTION.slice(ACTION.indexOf('export async function resubmitCompanyAction'))
const ROUTES = readFileSync('supabase/migrations/20270107090000_droits_fins.sql', 'utf8')

describe('الجملة في جرس الفريق', () => {
  it('بالعربي: صلّح وعاود بعث، واسم الشركة', () => {
    const line = notificationLine(row(partnerResubmittedPayload('FRN-0050', 'مواد الساحل')), ar, 'ar')
    expect(line.text).toBe('شريك صلّح وعاود بعث طلبو: مواد الساحل')
  })

  it('بالفرنسي', () => {
    expect(notificationLine(row(partnerResubmittedPayload('FRN-0050', 'Matériaux du Sahel')), fr, 'fr').text).toBe('Un partenaire a corrigé et renvoyé sa demande: Matériaux du Sahel')
  })

  it('التسجيل الجديد كيف قبل', () => {
    expect(notificationLine(row({ ref: 'FRN-0050', name: 'مواد الساحل' }), ar, 'ar').text).toBe('شريك جديد سجّل: مواد الساحل')
  })
})

describe('الإرسال', () => {
  it('بعد ما الطلب يرجع «يستنّى» فعلاً، للّي يقبلو الشركاء، موش للّي بعث، ويحلّ ملفّ الشركة', () => {
    expect(resubmit).toContain(".eq('status', 'rejected')")
    expect(resubmit).toContain("select('id, ref, company_name')")
    expect(resubmit).toMatch(/notifyStaffExcept\('suppliers\.approve', 'staff\.partner_signup', partnerResubmittedPayload\(/)
    expect(resubmit).toContain('`/admin/fournisseurs/${session.supplierId}`, session.userId)')
    expect(resubmit.indexOf('notifyStaffExcept(')).toBeGreaterThan(resubmit.indexOf('if (error || !done)'))
  })

  it('طريق النوع في القاعدة: اللي عندهم «قبول الشركاء»', () => {
    expect(ROUTES).toContain("('staff.partner_signup', 'suppliers.approve')")
  })
})
