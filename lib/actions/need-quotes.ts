'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, str, withFlash } from '@/lib/form'
import { priceRequestItems } from '@/lib/gestion'
import { toLocale } from '@/lib/i18n'
import { QUOTE_MAX_SUPPLIERS, isCollectMode, isPaymentWay, pickedSuppliers } from '@/lib/need-lines'
import { NOT_SELLERS, isQuoteOpen, needLines, needRequester } from '@/lib/need-sourcing-queries'
import { needLink } from '@/lib/notifications'
import { notifyUser } from '@/lib/notify-user'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * «اطلب ديفي» من طلب الشيف — القطعة 2 من الشراءات من الحضيرة (11/12/2026، Saif: «الدوفي نطلبوه من برشا شركات …
 * تظهر لنا اقرب شركه للشانتي»، ثمّ «اي ابنيها بالاقتراحات هذي»).
 *
 * ضغطة وحدة: مطلب شراء (DA) مربوط بطلب الشيف، بنفس السطور (المكتوب باليد يمشي كيما هو)، للشركات المختارة (حتّى 10)،
 * ويتبعث. البعث هو اللي يخلّي الشركات اللي عندها فضاء يجيها «rfq» (إشعار + إيميل، purchase_request_status_notify).
 * الطلب اللي يستنّى يتوافق عليه زادة: كي نطلبو ديفي معناها باش نشريو — لذا اللي يبعث لازم ينجم يوافق (purchases.needs).
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/

export async function askNeedQuotesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.request')
  const needId = str(form, 'need_id')
  if (!isUuid(needId)) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))

  const { data: need } = await sb().from('site_needs').select('id, ref, project_id, status').eq('id', needId).maybeSingle()
  if (!need) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = `/${locale}/admin/chantiers/${need.project_id}/besoin/${need.id}`
  const back = (kind: 'ok' | 'err', code: string): string => `${withFlash(page, kind, code)}#qui-vend`

  if (need.status === 'refused') redirect(back('err', 'need_decided'))
  if (need.status === 'sent' && !actor.permissions.has('purchases.needs')) redirect(back('err', 'need_quote_rights'))

  const { data: project } = await sb().from('projects').select('id, status, governorate_code').eq('id', need.project_id).maybeSingle()
  if (!project || project.status === 'archived') redirect(back('err', 'project_required'))

  // طلب ديفي واحد يخدم لكلّ طلب: الثاني كان الأوّل تلغى ولّا ترفض
  const { data: previous } = await sb().from('purchase_requests').select('id, status').eq('need_id', need.id)
  if ((previous ?? []).some((r) => isQuoteOpen(r.status as string))) redirect(back('err', 'need_quote_open'))

  const lines = await needLines(need.id)
  if (lines.length === 0) redirect(back('err', 'need_quote_no_lines'))

  const picked = pickedSuppliers(form.getAll('suppliers').map(String), isUuid)
  if (picked.length === 0) redirect(back('err', 'need_quote_suppliers'))
  if (picked.length > QUOTE_MAX_SUPPLIERS) redirect(back('err', 'need_quote_many'))
  // نفس الشركات اللي تطلع في «شكون يبيع؟»: خدّامة، موش في السلّة، موش مكتب هندسة ولا بنك
  const { data: okSuppliers } = await sb()
    .from('suppliers')
    .select('id')
    .in('id', picked)
    .eq('status', 'active')
    .is('deleted_at', null)
    .not('trade', 'in', NOT_SELLERS)
  const suppliers = (okSuppliers ?? []).map((s) => s.id as string)
  if (suppliers.length !== picked.length) redirect(back('err', 'need_quote_suppliers'))

  const neededBy = str(form, 'needed_by')
  if (neededBy && (!DATE.test(neededBy) || neededBy < tunisToday())) redirect(back('err', 'date_bad'))

  // الوحدة لازمة في المطلب: وحدة السطر، ولّا وحدة السلعة، ولّا «قطعة»
  const materialIds = [...new Set(lines.flatMap((l) => (l.material_id ? [l.material_id] : [])))]
  const { data: mats } = materialIds.length > 0 ? await sb().from('materials').select('id, unit_code').in('id', materialIds) : { data: [] as { id: string; unit_code: string }[] }
  const unitOf = new Map((mats ?? []).map((m) => [m.id as string, m.unit_code as string]))
  const reason = `${need.ref} — ${lines.map((l) => l.label).join('، ')}`.slice(0, 500)

  const { data: request, error } = await sb()
    .from('purchase_requests')
    .insert({ project_id: need.project_id, need_id: need.id, reason, needed_by: neededBy || null, created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !request) redirect(back('err', 'generic'))

  // السطور والشركات تتكتب والمطلب مسودّة؛ كان حاجة طاحت، المسودّة تتنحّى وما يتبعث شيء
  const undo = async (): Promise<never> => {
    await sb().from('purchase_requests').delete().eq('id', request.id).eq('status', 'draft')
    redirect(back('err', 'generic'))
  }
  const { data: items, error: itemsError } = await sb()
    .from('purchase_request_items')
    .insert(
      lines.map((l) => ({
        request_id: request.id,
        material_id: l.material_id,
        label: l.material_id ? null : l.label,
        unit_code: l.unit_code ?? (l.material_id ? unitOf.get(l.material_id) : null) ?? 'U',
        quantity: l.quantity,
      }))
    )
    .select('id, material_id, unit_code, quantity')
  if (itemsError || !items) await undo()
  const { error: suppliersError } = await sb()
    .from('purchase_request_suppliers')
    .insert(suppliers.map((supplier_id) => ({ request_id: request.id, supplier_id })))
  if (suppliersError) await undo()

  // الطلب اللي يستنّى يتوافق عليه (صاحبو يجيه «وافقو على طلبك» من الـtrigger متاع site_needs)
  let approved = false
  if (need.status === 'sent') {
    const { data: done } = await sb()
      .from('site_needs')
      .update({ status: 'approved', decided_by: actor.userId, decided_at: new Date().toISOString(), decision_note: null })
      .eq('id', need.id)
      .eq('status', 'sent')
      .select('id')
      .maybeSingle()
    approved = !!done
  }

  // البعث: الكلفة التقديرية بالمرجعي (المكتوب باليد ما يتحسبش) كيما «ابعث» في صفحة المطلب
  const estimate = await priceRequestItems(
    (items ?? []).map((i) => ({ id: i.id as string, material_id: i.material_id as string | null, unit_code: i.unit_code as string, quantity: Number(i.quantity) })),
    (project.governorate_code as string | null) ?? ''
  )
  const { error: sendError } = await sb()
    .from('purchase_requests')
    .update({ status: 'submitted', estimated_amount: estimate.amount, submitted_at: new Date().toISOString() })
    .eq('id', request.id)
    .eq('status', 'draft')
  if (sendError) await undo()

  if (approved) await audit(actor, 'site.need_approve', 'project', need.project_id as string, { after: { ref: need.ref }, note: request.ref as string })
  await audit(actor, 'purchase.request_from_need', 'purchase_request', request.id as string, {
    after: { ref: request.ref, need: need.ref, lines: lines.length, suppliers: suppliers.length, needed_by: neededBy || null },
  })
  revalidatePath(page)
  revalidatePath(`/${locale}/admin/achats`)
  revalidatePath(`/${locale}/admin/chantiers/${need.project_id}`)
  redirect(back('ok', 'need_quotes_sent'))
}

/**
 * «اختار الشركة هذي» — القطعة 3أ (11/12/2026، Saif: «نقولوا له تمشي تاخذ من عند الشركة هذه … مش نعطيوها فلوس ولا
 * مش نخلصوهم بالفيرمون ولا بالشيك ولا بالكمبيال»، ثمّ «اي ابنيها بالاقتراحات هذي»).
 *
 * ضغطة وحدة على عرض شركة: المطلب يتصادق (كان مازال يستنّى، لازم «يصادق على الشراءات»)، الطلبية تتعمل من العرض هذا
 * (create_purchase_order: العرض يتقبل والباقي يتسكّر، كلّ شركة تتبلّغ)، السطور اللي ما عطاتش فيها سوم تتنحّى، كيفاش
 * تتخلّص وكيفاش تجي السلعة يتكتبو، والطلبية تتبعث للشركة («order_sent»). الشيف يجيه «امشي خوذ السلعة من …».
 */
export async function chooseNeedSupplierAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.order')
  const needId = str(form, 'need_id')
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(needId)) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))

  const { data: need } = await sb().from('site_needs').select('id, ref, project_id, status').eq('id', needId).maybeSingle()
  if (!need) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = `/${locale}/admin/chantiers/${need.project_id}/besoin/${need.id}`
  const back = (kind: 'ok' | 'err', code: string, anchor = 'qv-choose'): string => `${withFlash(page, kind, code)}#${anchor}`
  if (!isUuid(supplierId)) redirect(back('err', 'need_choose_quote'))

  const { data: project } = await sb().from('projects').select('id, status').eq('id', need.project_id).maybeSingle()
  if (!project || project.status === 'archived') redirect(back('err', 'project_required'))

  // آخر طلب ديفي على الطلب هذا: مازال يستنّى المصادقة ولّا تصادق، موش طلبية من قبل
  const { data: request } = await sb()
    .from('purchase_requests')
    .select('id, ref, status')
    .eq('need_id', need.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!request || !isQuoteOpen(request.status as string)) redirect(back('err', 'need_choose_quote'))
  if (request.status === 'ordered') redirect(back('err', 'need_choose_done'))
  if (request.status !== 'submitted' && request.status !== 'validated') redirect(back('err', 'need_choose_quote'))
  if (request.status === 'submitted' && !actor.permissions.has('purchases.validate')) redirect(back('err', 'need_choose_validate'))

  const { data: quote } = await sb().from('supplier_quotes').select('id, ref').eq('request_id', request.id).eq('supplier_id', supplierId).eq('status', 'submitted').maybeSingle()
  if (!quote) redirect(back('err', 'need_choose_quote'))

  const way = str(form, 'payment_way')
  if (!isPaymentWay(way)) redirect(back('err', 'need_pay_way'))
  const due = str(form, 'traite_due')
  if (way === 'traite' && (!DATE.test(due) || due < tunisToday())) redirect(back('err', 'need_traite_due'))
  const collect = str(form, 'collect_mode') || 'pickup'
  if (!isCollectMode(collect)) redirect(back('err', 'generic'))

  // المصادقة على المطلب في نفس الضربة (كيما «صادق على المطلب» في صفحتو)
  if (request.status === 'submitted') {
    const { data: done } = await sb()
      .from('purchase_requests')
      .update({ status: 'validated', decided_by: actor.userId, decided_at: new Date().toISOString(), decision_note: null })
      .eq('id', request.id)
      .eq('status', 'submitted')
      .select('id')
      .maybeSingle()
    if (!done) redirect(back('err', 'already_decided'))
    await audit(actor, 'purchase.request_validate', 'purchase_request', request.id as string, { before: { status: 'submitted' }, after: { status: 'validated' } })
  }

  const { data: orderId, error } = await sb().rpc('create_purchase_order', { p_request: request.id, p_supplier: supplierId, p_actor: actor.userId })
  if (error || !orderId) redirect(back('err', (error?.message ?? '').includes('supplier is not active') ? 'supplier_inactive' : 'generic'))
  const order = String(orderId)
  const orderPage = `/${locale}/admin/commandes/${order}`

  // السطر اللي الشركة ما عطاتش فيه سوم ما يدخلش: الطلبية تتبعث بالأسوام الكلّ ولّا ما تتبعثش
  await sb().from('purchase_order_items').delete().eq('order_id', order).lte('unit_price', 0)
  const { data: kept } = await sb().from('purchase_order_items').select('id').eq('order_id', order)
  if (!kept?.length) redirect(withFlash(orderPage, 'err', 'order_price_missing'))

  const { data: sent, error: sendError } = await sb()
    .from('purchase_orders')
    .update({ payment_way: way, traite_due: way === 'traite' ? due : null, collect_mode: collect, status: 'sent', sent_by: actor.userId, sent_at: new Date().toISOString() })
    .eq('id', order)
    .eq('status', 'draft')
    .select('ref')
    .maybeSingle()
  // الطلبية تعملت أمّا ما تبعثتش: تكمل من صفحتها
  if (sendError || !sent) redirect(withFlash(orderPage, 'err', 'generic'))

  await audit(actor, 'purchase.order_from_need', 'purchase_order', order, {
    after: { ref: sent.ref, need: need.ref, request: request.ref, quote: quote.ref, payment_way: way, traite_due: way === 'traite' ? due : null, collect_mode: collect },
  })

  // الشيف (صاحب الطلب): «امشي خوذ السلعة من …» ولّا «السلعة جاية من …» — نفس نوع «القرار في طلبك»
  const requester = (await needRequester(need.id as string))?.id ?? null
  if (requester && requester !== actor.userId) {
    const { data: supplier } = await sb().from('suppliers').select('company_name').eq('id', supplierId).maybeSingle()
    await notifyUser(
      requester,
      'site_need_decided',
      { ref: need.ref, status: collect === 'pickup' ? 'pickup' : 'coming', supplier: supplier?.company_name ?? '' },
      `${needLink({ id: need.id as string, project_id: need.project_id as string })}#pickup`
    )
  }

  revalidatePath(page)
  revalidatePath(orderPage)
  revalidatePath(`/${locale}/admin/achats`)
  revalidatePath(`/${locale}/admin/chantiers/${need.project_id}`)
  redirect(back('ok', 'need_supplier_chosen', 'pickup'))
}
