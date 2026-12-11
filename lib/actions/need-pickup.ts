'use server'

import { revalidatePath } from '@/lib/revalidate'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, str } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { pickupAmountError } from '@/lib/need-lines'
import { getFloats, getSiteOrder } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { receptionLines, reportDateOk, tunisToday } from '@/lib/sites'
import { removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * «أخذت السلعة وخلّصت من عهدتي» — الشراءات، القطعة 3ب-1 (11/12/2026، Saif: «ابدا بالقطعة 3ب متاع الشراءات»، ثمّ
 * «اي ابنيها بالاقتراحات هذي»).
 *
 * الطلبية اللي تختارت «من عهدة الشيف»: اللي خذا السلعة من الشركة وخلّصها كاش يسجّل في ضربة وحدة الكمّيات اللي خذاها،
 * المبلغ اللي خلّصو، نمرة البون (ماهيش لازمة)، وتصويرة الفاتورة ولّا البون (لازمة). record_float_pickup تسجّل
 * الاستلام والفاتورة والخلاص (يدخل للدفتر) والتصويرة، في نفس المعاملة، وتبلّغ المكتب.
 *
 * - الباب: فريق الحضيرة اللي يستلم السلعة (sites.receive + getSiteAccess().receive)، والحضيرة موش مؤرشفة.
 * - المبلغ ما يفوتش اللي قاعد في عهدتو (getFloats): يطلب عهدة قبل. والخلاص يتحسب طول؛ المكتب يلغيه بسبب.
 * - بلا SMS ولا إيميل للشركة: الفلوس وصلتها في يدها (موش recordPaymentAction اللي يبعث «دفعنالك»).
 * - المفتاح متاع النموذج (request_key): ضغطتين = خلاص واحد.
 *
 * تتنادى من components/PickupPayForm.tsx (التصويرة تتصغّر في التليفون قبل): ترجّع النتيجة وما تحوّلش.
 */
export async function payPickupFromFloatAction(form: FormData): Promise<{ ok: boolean; error?: string; short?: number }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.receive')
  const projectId = str(form, 'project_id')
  const needId = str(form, 'need_id')
  const orderId = str(form, 'order_id')
  if (!isUuid(projectId) || !isUuid(needId) || !isUuid(orderId)) return { ok: false, error: 'not_found' }

  const [access, project] = await Promise.all([getSiteAccess(session, projectId), getSiteProject(projectId)])
  if (!access?.receive || !project) return { ok: false, error: 'not_found' }
  if (project.status === 'archived') return { ok: false, error: 'order_locked' }

  // الطلبية طلبية الطلب هذا (طلب الديفي ← الطلبية)، وتتخلّص من العهدة
  const { data: link } = await sb()
    .from('purchase_orders')
    .select('id, payment_way, purchase_requests!inner(need_id)')
    .eq('id', orderId)
    .eq('project_id', projectId)
    .eq('purchase_requests.need_id', needId)
    .maybeSingle()
  if (!link) return { ok: false, error: 'not_found' }
  if (link.payment_way !== 'ahda') return { ok: false, error: 'pickup_not_ahda' }
  const order = await getSiteOrder(projectId, orderId)
  if (!order) return { ok: false, error: 'not_found' }
  if (order.status === 'received') return { ok: false, error: 'order_locked' }

  const today = tunisToday()
  const receivedOn = str(form, 'received_on') || today
  if (!reportDateOk(receivedOn, today, access.all)) return { ok: false, error: 'date_bad' }

  const lines = receptionLines(order.lines, (lineId) => {
    const raw = str(form, `qty:${lineId}`)
    return raw ? parseDecimal(raw) : undefined
  })
  if (typeof lines === 'string') return { ok: false, error: lines }

  const amount = parseDecimal(str(form, 'amount'))
  const left = (await getFloats(projectId)).get(session.userId)?.left ?? 0
  const amountError = pickupAmountError(amount, left)
  if (amountError === 'float_short') return { ok: false, error: 'float_short', short: Math.round(((amount ?? 0) - left) * 1000) / 1000 }
  if (amountError || amount === null) return { ok: false, error: 'amount_invalid' }

  const photo = form.get('photo')
  if (!(photo instanceof File) || photo.size === 0) return { ok: false, error: 'pickup_photo' }
  const stored = await storeUpload('project', photo)
  if (!stored.ok) return { ok: false, error: stored.error }

  const requestKey = str(form, 'request_key')
  const { data, error } = await sb().rpc('record_float_pickup', {
    p_project: projectId,
    p_order: order.id,
    p_received_on: receivedOn,
    p_no: str(form, 'invoice_no').slice(0, 60) || null,
    p_amount: amount,
    p_lines: lines,
    p_doc_path: stored.file.path,
    p_doc_mime: stored.file.mime,
    p_doc_size: stored.file.size,
    p_actor: session.userId,
    p_request: isUuid(requestKey) ? requestKey : null,
  })
  if (error || !data) {
    await removeStored('project', stored.file.path)
    const m = error?.message ?? ''
    if (m.includes('already recorded')) return { ok: true }
    const code =
      error?.code === '23505'
        ? 'invoice_exists'
        : m.includes('exceeds')
          ? 'delivery_exceeds'
          : m.includes('not awaiting') || m.includes('not invoiceable')
            ? 'order_locked'
            : m.includes('not paid from a float')
              ? 'pickup_not_ahda'
              : m.includes('not for this site')
                ? 'not_found'
                : 'generic'
    return { ok: false, error: code }
  }

  const result = data as { delivery_ref?: string; payment?: string }
  await audit(session, 'site.float_pickup', 'purchase_order', order.id, {
    after: { ref: order.ref, need_id: needId, delivery: result.delivery_ref ?? null, payment: result.payment ?? null, amount, received_on: receivedOn, lines },
  })
  const base = `/${locale}/admin`
  revalidatePath(`${base}/chantiers/${projectId}/besoin/${needId}`)
  revalidatePath(`${base}/chantiers/${projectId}`)
  revalidatePath(`${base}/chantiers/${projectId}/kashf`)
  revalidatePath(`${base}/commandes/${order.id}`)
  return { ok: true }
}
