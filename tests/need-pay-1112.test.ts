import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PICKUP_MAX, pickupAmountError } from '@/lib/need-lines'

// «أخذت السلعة وخلّصت من عهدتي» — الشراءات، القطعة 3ب-1 (11/12/2026، Saif: «ابدا بالقطعة 3ب متاع الشراءات»، ثمّ
// «اي ابنيها بالاقتراحات هذي»: التصويرة لازمة، ما يفوتش العهدة، يتحسب طول والمكتب يلغيه، وبلا SMS للشركة).

const read = (p: string): string => readFileSync(p, 'utf8')

describe('المبلغ اللي خلّصو من عهدتو', () => {
  it('أكثر من صفر وبالملّيم', () => {
    expect(pickupAmountError(null, 1000)).toBe('amount_invalid')
    expect(pickupAmountError(0, 1000)).toBe('amount_invalid')
    expect(pickupAmountError(-5, 1000)).toBe('amount_invalid')
    expect(pickupAmountError(10.0005, 1000)).toBe('amount_invalid')
    expect(pickupAmountError(PICKUP_MAX + 1, PICKUP_MAX * 2)).toBe('amount_invalid')
    expect(pickupAmountError(565.125, 1000)).toBeNull()
  })
  it('ما يفوتش اللي قاعد في عهدتو (بالملّيم)، والقدّ بالقدّ يتعدّى', () => {
    expect(pickupAmountError(565, 300)).toBe('float_short')
    expect(pickupAmountError(565, 565)).toBeNull()
    expect(pickupAmountError(0.3, 0.1 + 0.2)).toBeNull()
    expect(pickupAmountError(10, 0)).toBe('float_short')
  })
})

describe('الترحيلة 20270430090000', () => {
  const sql = read('supabase/migrations/20270430090000_achats_ahda.sql')
  const fn = sql.slice(sql.indexOf('create or replace function record_float_pickup'))
  it('الخلاص يعرف من عهدة شكون', () => {
    expect(sql).toContain('alter table payments add column if not exists float_user_id uuid references users (id) on delete restrict;')
  })
  it('القفل: طلبية الحضيرة، من العهدة، مفتاح مرّة وحدة، مبلغ، وتصويرة', () => {
    expect(fn).toContain("if not found or o.project_id is distinct from p_project then")
    expect(fn).toContain("if o.payment_way is distinct from 'ahda' then")
    expect(fn).toContain('exists (select 1 from payments where request_key = p_request)')
    expect(fn).toContain("raise exception 'receipt photo is required'")
  })
  it('ضربة وحدة: الاستلام ثمّ الفاتورة (نفس الكمّيات) ثمّ الخلاص كاش من العهدة ومصروفو ثمّ التصويرة', () => {
    const order = [
      'v_delivery := record_delivery(p_order, v_on, v_no, null, p_lines, p_actor);',
      'v_invoice := record_invoice(p_order, v_invoice_no, v_on, null, null, p_amount, null, p_lines, p_actor);',
      "values (v_invoice, v_on, p_amount, 'especes', v_no, null, p_actor, p_request, p_actor)",
      'insert into actual_expenses (',
      "values (o.project_id, 'facture', p_order, v_expense, v_invoice_no, p_doc_path, p_doc_mime, p_doc_size, p_actor)",
    ].map((s) => fn.indexOf(s))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // نمرة البون، ولّا مرجع الاستلام كي ما فمّاش
    expect(fn).toContain('v_invoice_no := coalesce(v_no, v_delivery_ref);')
  })
  it('الإشعار: نفس النوع «وصلت السلعة»، بالمبلغ واللي خلّص، للي يحرّر الطلبيات وللي يخلّص', () => {
    expect(fn).toContain("'staff.site_delivery',")
    expect(fn).toContain("'paid', p_amount, 'by', coalesce(v_by, ''), 'supplier', coalesce(v_supplier, '')")
    expect(fn).toContain("e.permission_code in ('purchases.order', 'expenses.pay')")
    expect(fn).toContain('and u.id is distinct from p_actor')
  })
  it('بلا نوع إشعار جديد، record_payment ما تتمسّش، والدالّة للخادم برك', () => {
    expect(sql).not.toContain('notifications_kind_check')
    expect(sql).not.toMatch(/function record_payment/)
    expect(sql.indexOf('revoke execute on all functions in schema public from public, anon, authenticated;')).toBeGreaterThan(sql.indexOf('create or replace function record_float_pickup'))
  })
})

describe('الأكشن', () => {
  const src = read('lib/actions/need-pickup.ts')
  it('فريق الحضيرة اللي يستلم، والحضيرة موش مؤرشفة', () => {
    expect(src).toContain("requireStaff(locale, 'sites.receive')")
    expect(src).toContain('if (!access?.receive || !project) return')
    expect(src).toContain("if (project.status === 'archived') return")
  })
  it('الطلبية طلبية الطلب هذا وتتخلّص من العهدة', () => {
    expect(src).toContain(".eq('purchase_requests.need_id', needId)")
    expect(src).toContain("if (link.payment_way !== 'ahda') return { ok: false, error: 'pickup_not_ahda' }")
  })
  it('العهدة تكفّي، والتصويرة لازمة؛ كي تطيح العملية التصويرة تتنحّى', () => {
    expect(src).toContain('const left = (await getFloats(projectId)).get(session.userId)?.left ?? 0')
    expect(src).toContain('pickupAmountError(amount, left)')
    expect(src).toContain("return { ok: false, error: 'pickup_photo' }")
    expect(src).toContain("await removeStored('project', stored.file.path)")
  })
  it('بلا SMS ولا إيميل للشركة: ما يمرّش بـrecordPaymentAction', () => {
    expect(src).not.toContain('notifyPartnerPayment')
    expect(src).not.toContain("rpc('record_payment'")
    expect(src).toContain("sb().rpc('record_float_pickup'")
  })
  it("ملفّ 'use server': الأكشن وحدو يتصدّر", () => {
    expect(src.match(/^export /gm)?.length).toBe(1)
  })
})

describe('العهدة والكشف', () => {
  const q = read('lib/site-day-queries.ts')
  it('getFloats وgetFloatLedger يحسبو الشركات اللي تخلّصت من العهدة', () => {
    expect(q).toContain(".not('float_user_id', 'is', null)")
    expect(q).toContain(".eq('invoices.purchase_orders.project_id', projectId)")
    expect(q).toContain('...buys.filter((b) => b.paid_by === user).map((b) => b.amount),')
    expect(q).toContain("floatBuys(projectId).eq('float_user_id', userId)")
  })
  it('الكشفين (الشيف والإدارة): الشراء مع المصاريف، والملغى ما يتحسبش', () => {
    for (const page of ['app/[locale]/admin/chantiers/[id]/kashf/page.tsx', 'app/[locale]/admin/kashf/page.tsx']) {
      const s = read(page)
      expect(s, page).toContain('spent: [...fCosts.map((c) => c.amount), ...fBuys.filter((b) => !b.cancelled).map((b) => b.amount)],')
      expect(s, page).toContain('t.chantier.needs.pay.ledgerPill')
    }
  })
})

describe('الشاشات', () => {
  it('الزرّ في البطاقة: من العهدة، الطلبية تستنّى، واللي يستلم في الحضيرة', () => {
    const page = read('app/[locale]/admin/chantiers/[id]/besoin/[need]/page.tsx')
    expect(page).toContain("order && order.paymentWay === 'ahda' && (order.status === 'sent' || order.status === 'partially_received') && access?.receive && has('sites.receive') && open")
    expect(read('components/NeedPickup.tsx')).toContain('id="pickup-pay-btn"')
  })
  it('الشاشة وحدها: نفس الباب، والمبلغ يبدا بالباقي للخلاص', () => {
    const page = read('app/[locale]/admin/chantiers/[id]/besoin/[need]/khlas/page.tsx')
    expect(page).toContain("requireStaff(locale, 'sites.receive')")
    expect(page).toContain('if (!access?.receive || !need || !project) notFound()')
    expect(page).toContain('const toPay = Math.max(0, Math.round((order.total - order.paid) * 1000) / 1000)')
  })
  it('النموذج: التصويرة تتصغّر قبل، والمبلغ بالحروف، والزرّ مسكّر كي العهدة ما تكفّيش', () => {
    const form = read('components/PickupPayForm.tsx')
    expect(form).toContain('await shrinkBatch([photo],')
    expect(form).toContain('<AmountWords amount={value} locale={locale} />')
    expect(form).toContain("disabled={busy !== '' || short > 0}")
    expect(form).toContain('data-own-size=""')
  })
  it('الطلبية: الخلاص يقول من عهدة شكون؛ والإشعار فيه شكون خلّص وقدّاش', () => {
    expect(read('lib/orders.ts')).toContain('float_user:users!payments_float_user_id_fkey(full_name)')
    expect(read('lib/notifications.ts')).toContain('text = fillText(k.site_delivery_float, { by: str(p.by) ??')
  })
})

describe('النصوص AR + FR', () => {
  const ar = read('lib/i18n/ar.ts')
  const fr = read('lib/i18n/fr.ts')
  it('كلّ مفتاح في الزوز', () => {
    for (const k of ['payBtn', 'paidFloat', 'ledgerPill', 'notTwice', 'askFloat', 'pickup_photo', 'pickup_not_ahda', 'float_short', 'float_paid', 'site_delivery_float', "'site.float_pickup'"]) {
      expect(ar, k).toContain(`${k}:`)
      expect(fr, k).toContain(`${k}:`)
    }
  })
  it('«صرف» يقول التقارير والشراءات', () => {
    expect(ar).toContain("spent: 'صرفت (التقارير والشراءات)',")
    expect(fr).toContain("spent: 'Dépensé (rapports et achats)',")
  })
  it('الفرنسي بفراغ رفيع قبل «:» و«?»', () => {
    expect(fr).toContain('Qu’avez-vous pris ?')
    expect(fr).toContain('Votre avance à ce jour :')
  })
})
