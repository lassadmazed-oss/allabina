import 'server-only'
import { topicOfKind } from '@/lib/email-senders'
import { sendEmail, siteUrl, teamAddress } from '@/lib/emails'
import { getDict, type Locale } from '@/lib/i18n'
import { buildNotice, type QueueRow } from '@/lib/notify-email-text'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

/**
 * طابور إيميلات الإشعار (الترحيل 20261215090000): القاعدة تكتب الحدث، وهنا يُبعث.
 *
 * يُنادى بعد الصفحة أو العملية (`after`) ومن الـcron اليومي. كلّ سطر يُعالَج مرّة: يُعلَّم قبل البعث،
 * فطلبان في نفس اللحظة لا يبعثان نفس الإيميل مرّتين؛ والـdedupe في `email_outbox` يحرس الباقي.
 * بلا عنوان (حريف ما ترك إيميله) ← «no_address»، والإشعار داخل المنصّة يكفي.
 * لا خطأ يرجع لمن نادى: الإيميل لا يكسر أيّ عملية.
 */
export async function flushNotificationEmails(limit = 25): Promise<number> {
  try {
    const { data } = await sb()
      .from('notification_emails')
      .select('id, audience, kind, citizen_id, supplier_id, payload, link')
      .is('processed_at', null)
      .order('created_at')
      .limit(limit)
    const rows = (data ?? []) as (QueueRow & { id: number; citizen_id: string | null; supplier_id: string | null })[]
    if (rows.length === 0) return 0
    const governorates = await getGovernorates()
    let done = 0
    for (const q of rows) {
      // نأخذ السطر قبل البعث: من سبقنا إليه لا نعيده
      const { data: claimed } = await sb().from('notification_emails').update({ processed_at: new Date().toISOString() }).eq('id', q.id).is('processed_at', null).select('id').maybeSingle()
      if (!claimed) continue
      const outcome = await deliver(q, (code, locale) => {
        const g = governorates.find((x) => x.code === code)
        return g ? (locale === 'fr' ? g.name_fr : g.name_ar) : null
      })
      await sb().from('notification_emails').update({ outcome }).eq('id', q.id)
      done++
    }
    return done
  } catch {
    return 0
  }
}

/**
 * «مطلب جديد» يتكتب في الطابور وقت الإنشاء (on_request_created)، قبل ما توصل الطوابق والميزانية والبلان والمعماري
 * ونوع الأشغال وشهر البداية (تحديثات بعد الإنشاء — V4، وجدها agent 3، 07/12/2026). وقت البعث نقراو الملخّص من المطلب
 * من جديد: الـflush يمشي في after() وفي الـcron، والتحديثات تمّت. القراءة تفشل ← نبعثو اللي في الطابور، كيما قبل.
 */
const FRESH_TEAM_KINDS = new Set(['request_new', 'complement'])
const REQUEST_LINK = /^\/admin\/demandes\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/

export async function freshPayload(q: QueueRow): Promise<Record<string, unknown>> {
  const stored = q.payload ?? {}
  if (q.audience !== 'team' || !FRESH_TEAM_KINDS.has(q.kind)) return stored
  const id = REQUEST_LINK.exec(q.link ?? '')?.[1]
  if (!id) return stored
  try {
    const { data, error } = await sb().rpc('request_digest_by_id', { p_request: id })
    return !error && data && typeof data === 'object' && !Array.isArray(data) ? { ...stored, ...(data as Record<string, unknown>) } : stored
  } catch {
    return stored
  }
}

async function deliver(
  q: QueueRow & { id: number; citizen_id: string | null; supplier_id: string | null },
  governorate: (code: string, locale: Locale) => string | null
): Promise<string> {
  let to: string | null = null
  let name: string | null = null
  let locale: Locale = 'ar'
  let supplierId: string | null = null

  if (q.audience === 'team') {
    to = await teamAddress()
  } else if (q.audience === 'citizen' && q.citizen_id) {
    const { data: c } = await sb().from('citizens').select('full_name, email, users!citizens_user_id_fkey(locale)').eq('id', q.citizen_id).maybeSingle()
    to = (c?.email as string | null) ?? null
    name = (c?.full_name as string | null) ?? null
    locale = ((c?.users as { locale?: string } | null)?.locale === 'fr' ? 'fr' : 'ar') as Locale
  } else if (q.audience === 'partner' && q.supplier_id) {
    const { data: s } = await sb().from('suppliers').select('company_name, email, users!suppliers_user_id_fkey(email, locale)').eq('id', q.supplier_id).maybeSingle()
    const user = s?.users as { email?: string; locale?: string } | null
    to = (s?.email as string | null) ?? user?.email ?? null
    name = (s?.company_name as string | null) ?? null
    locale = (user?.locale === 'fr' ? 'fr' : 'ar') as Locale
    supplierId = q.supplier_id
  }
  if (!to) return 'no_address'

  const notice = buildNotice({ ...q, payload: await freshPayload(q) }, { t: getDict(locale), locale, site: siteUrl(), governorate: (code) => governorate(code, locale), name })
  if (!notice) return 'unknown_kind'
  const kind = q.audience === 'team' ? 'notify.team' : q.audience === 'citizen' ? 'notify.client' : 'notify.partner'
  return sendEmail({
    kind,
    to,
    toName: name,
    supplierId,
    citizenId: q.audience === 'citizen' ? q.citizen_id : null,
    // للحريف: العرض يخرج من دور «العرض»، والباقي من دور «متابعة المطلب»؛ للشريك: من دور «الحرفاء»
    topic: topicOfKind(kind, q.kind),
    locale,
    data: { company: name ?? '', notice: { subject: notice.subject, intro: notice.intro, recap: notice.recap, next: notice.next, link: notice.link } },
    dedupeKey: `notify:${q.id}`,
  })
}
