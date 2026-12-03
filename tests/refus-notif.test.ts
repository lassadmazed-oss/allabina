import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, partnerRejectedPayload } from '@/lib/notifications'

/**
 * «اعمل إشعار للشريك كي يترفض طلبو» (03/12/2026): كي الفريق يرفض طلب شركة (رفض بالسبب، الجزء 4 من مزاد)،
 * الشريك يلقى في الجرس «طلب شركتك ترفض — الشركة: «السبب»» ويحلّ فضاءو (فيه «صلّح وعاود ابعث»).
 */

const row = (payload: Record<string, string | null>) => ({ id: 1, kind: 'partner_status', request_id: null, payload, link: '/fournisseur', read_at: null, created_at: '2026-12-03T15:00:00Z' })
const ACTION = readFileSync('lib/actions/suppliers.ts', 'utf8')
const reject = ACTION.slice(ACTION.indexOf('export async function rejectSupplierAction'), ACTION.indexOf('export async function verifySupplierAction'))
const TRIGGER = readFileSync('supabase/migrations/20270201090000_notifs_partenaires.sql', 'utf8')

describe('الجملة في الجرس', () => {
  it('بالعربي: الرفض، اسم الشركة والسبب', () => {
    const line = notificationLine(row(partnerRejectedPayload('FRN-0048', 'مواد الساحل', 'الصور ما تبانش، زيد صورة واضحة')), ar, 'ar')
    expect(line.text).toBe('طلب شركتك ترفض — مواد الساحل: «الصور ما تبانش، زيد صورة واضحة»')
  })

  it('بالفرنسي', () => {
    const line = notificationLine(row(partnerRejectedPayload('FRN-0048', 'Matériaux du Sahel', 'Photos illisibles')), fr, 'fr')
    expect(line.text).toBe('La demande de votre entreprise est refusée — Matériaux du Sahel: «Photos illisibles»')
  })

  it('بلا اسم ولا سبب ما تطيحش', () => {
    expect(notificationLine(row({ ref: 'FRN-0048', status: 'rejected', name: null, note: '' }), ar, 'ar').text).toBe('طلب شركتك ترفض')
  })

  it('التفعيل كيف قبل، بلا سبب', () => {
    expect(notificationLine(row({ ref: 'FRN-0048', status: 'active', note: 'ما يتكتبش' }), ar, 'ar').text).toBe('حسابك تفعّل')
  })

  it('السبب مقصوص 160 حرف', () => {
    expect(partnerRejectedPayload('FRN-1', 'X', `  ${'ب'.repeat(300)}  `).note).toHaveLength(160)
  })
})

describe('الإرسال', () => {
  it('بعد ما الطلب يترفض فعلاً (كان «يستنّى»)، للحساب متاع الشركة، يحلّ فضاءو', () => {
    expect(reject).toContain(".eq('status', 'pending')")
    expect(reject).toContain("select('id, ref, company_name, user_id')")
    expect(reject).toMatch(/if \(done\.user_id\) \{\s*await notifyUser\(done\.user_id as string, 'partner_status', partnerRejectedPayload\(/)
    expect(reject).toContain("'/fournisseur')")
    expect(reject.indexOf('notifyUser(')).toBeGreaterThan(reject.indexOf("if (!done)"))
  })

  it('التريغر ما يبعثش هو زادة على «rejected» (ما يتعاودش)', () => {
    expect(TRIGGER).toContain("new.status in ('active', 'suspended')")
  })
})
