'use server'

import { revalidatePath } from '@/lib/revalidate'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, str } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { officeQuoteLines, quoteDocTitle } from '@/lib/need-lines'
import { officeQuoteTarget } from '@/lib/need-sourcing-queries'
import { removeStored, storeUpload, type Stored } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * «عمّر السوم اللي عطاتهولنا الشركة» — الشراءات، القطعة 3ب-2 (11/12/2026، Saif: «ابدا بالقطعة 3ب-2 متاع الشراءات»،
 * ثمّ «اي ابنيها بالاقتراحات هذي»): اللي يبعث طلب الديفي (purchases.request) يعمّر سوم شركة كلّمها بالتليفون —
 * ما عندهاش فضاء، ولّا عندها وما ردّتش — ويدخل في المقارنة كيما عرض الشركة بالضبط (نفس submit_supplier_quote).
 *
 * - شركة ما طلبناش منها («زيد شركة»): تتزاد للطلب الأوّل (اللي عندها فضاء يجيها «rfq» كيما كلّ شركة تتزاد)؛
 * - العرض اللي عمّراتو الشركة من فضاءها ما يتبدّلش من هنا؛ اللي عمّرو المكتب يتبدّل ما دام الطلب مفتوح، وكي الشركة
 *   تردّ وحدها من بعد، ردّها يعوّضو (submit_supplier_quote تبدّل العرض اللي مازال «submitted»)؛
 * - تصويرة ولّا PDF الديفي متاعهم: ماهيش لازمة، تتحطّ وثيقة «ديفي مزوّد» على الطلب؛
 * - بلا SMS وبلا إيميل: الإشعار «وصل عرض» اللي يجي لصاحب الطلب يتقرا وحدو كي هو اللي عمّر.
 * يرجّع النتيجة (الفورم في المتصفّح يصغّر التصويرة قبل).
 */
export async function enterOfficeQuoteAction(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.request')
  const needId = str(form, 'need_id')
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(needId) || !isUuid(supplierId)) return { ok: false, error: 'not_found' }

  const { data: need } = await sb().from('site_needs').select('id, project_id').eq('id', needId).maybeSingle()
  if (!need) return { ok: false, error: 'not_found' }
  const { data: project } = await sb().from('projects').select('id, status').eq('id', need.project_id).maybeSingle()
  if (!project || project.status === 'archived') return { ok: false, error: 'quote_closed' }

  // طلب الديفي متاع الطلب هذا (الأخير)، مازال يقبل عروض، وما تعملتش منو طلبية
  const { data: request } = await sb().from('purchase_requests').select('id, ref, status').eq('need_id', need.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (!request) return { ok: false, error: 'not_found' }
  if (request.status !== 'submitted' && request.status !== 'validated') return { ok: false, error: 'quote_closed' }
  const { data: order } = await sb().from('purchase_orders').select('id').eq('request_id', request.id).neq('status', 'cancelled').limit(1).maybeSingle()
  if (order) return { ok: false, error: 'quote_closed' }

  const target = await officeQuoteTarget(request.id as string, supplierId)
  if (!target) return { ok: false, error: 'supplier_inactive' }
  if (target.quote && !target.quote.byOffice) return { ok: false, error: 'quote_by_company' }
  if (target.quote && target.quote.status !== 'submitted') return { ok: false, error: 'quote_closed' }

  const { data: items } = await sb().from('purchase_request_items').select('id').eq('request_id', request.id)
  const parsed = officeQuoteLines(form.entries(), new Set((items ?? []).map((i) => i.id as string)))
  if (parsed.error) return { ok: false, error: parsed.error }

  const daysRaw = str(form, 'delivery_days')
  if (daysRaw && (!/^\d{1,3}$/.test(daysRaw) || Number(daysRaw) > 365)) return { ok: false, error: 'days_invalid' }
  const days = daysRaw ? Number(daysRaw) : null
  const note = str(form, 'note').slice(0, 1000) || null

  // ديفي الشركة: ماهوش لازم
  const file = form.get('photo')
  let stored: Stored | null = null
  if (file instanceof File && file.size > 0) {
    const up = await storeUpload('project', file)
    if (!up.ok) return { ok: false, error: up.error }
    stored = up.file
  }
  const fail = async (code: string): Promise<{ ok: false; error: string }> => {
    if (stored) await removeStored('project', stored.path)
    return { ok: false, error: code }
  }

  // «زيد شركة»: تتزاد للطلب قبل السوم (submit_supplier_quote ما تقبلش شركة ما طلبناش منها)
  if (!target.consulted) {
    const { error } = await sb().from('purchase_request_suppliers').insert({ request_id: request.id, supplier_id: supplierId })
    if (error && error.code !== '23505') return fail(error.message.includes('closed') ? 'quote_closed' : 'generic')
  }

  const { data: quoteId, error } = await sb().rpc('submit_supplier_quote', {
    p_request: request.id,
    p_supplier: supplierId,
    p_delivery_days: days,
    p_valid_until: null,
    p_payment_terms: null,
    p_note: note,
    p_lines: parsed.lines,
    p_actor: actor.userId,
    p_response_kind: 'quote',
    p_supply_mode: 'supply_only',
  })
  if (error || !quoteId) {
    const message = error?.message ?? ''
    return fail(
      message.includes('closed') || message.includes('decided')
        ? 'quote_closed'
        : message.includes('not active')
          ? 'supplier_inactive'
          : message.includes('empty')
            ? 'quote_empty'
            : message.includes('not found')
              ? 'not_found'
              : 'generic'
    )
  }
  const { data: quote } = await sb().from('supplier_quotes').select('ref').eq('id', quoteId as string).maybeSingle()
  const quoteRef = (quote?.ref as string | undefined) ?? ''

  if (stored) {
    const { error: docError } = await sb().from('project_documents').insert({
      project_id: need.project_id,
      kind: 'devis_fournisseur',
      request_id: request.id,
      title: quoteDocTitle(quoteRef, target.supplier.name),
      storage_path: stored.path,
      mime: stored.mime,
      size_bytes: stored.size,
      uploaded_by: actor.userId,
    })
    // السوم تسجّل؛ الوثيقة برك طاحت ← تعاود (السوم يتبدّل بنفسو، والوثيقة تتزاد)
    if (docError) return fail('generic')
  }

  // «وصل عرض» (supplier_quotes_received_trg) يجي لصاحب الطلب: كي هو اللي عمّر، يتقرا وحدو
  if (quoteRef) {
    await sb()
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', actor.userId)
      .eq('kind', 'purchase_quote_received')
      .eq('payload->>ref', quoteRef)
      .is('read_at', null)
  }

  await audit(actor, 'purchase.office_quote', 'purchase_request', request.id as string, {
    after: { supplier_id: supplierId, quote: quoteRef, lines: parsed.lines.length, added: !target.consulted, document: !!stored },
  })
  revalidatePath(`/${locale}/admin/chantiers/${need.project_id}/besoin/${need.id}`)
  revalidatePath(`/${locale}/admin/achats/${request.id}`)
  return { ok: true }
}
