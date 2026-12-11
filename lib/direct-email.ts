import 'server-only'
import { displayPhone } from '@/lib/citizens'
import type { DirectTarget } from '@/lib/direct-email-data'
import type { EmailLocale } from '@/lib/email-templates'
import { siteUrl } from '@/lib/emails'
import { formatDate, ltr } from '@/lib/format'
import { getDict } from '@/lib/i18n'
import { getPacks, getRunningPack } from '@/lib/partner-queries'
import { isTrade } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'

/**
 * الإيميل المكتوب باليد من الإدارة (21/11/2026). القاعدة متاعو: «BEFORE SENDING ANYTHING MAKE SURE TO SEND A
 * RECAP ALWAYS TO THE PERSON WITH ALL THE DETAILS» — تحت رسالة الفريق يتزاد وحدو ملخّص ملفّو، بلغتو.
 *
 * الملخّص يتحسب هنا من القاعدة (لا من النموذج): ما يكتبو الفريق هو الموضوع والرسالة برك.
 */

const row = (label: string, value: string | null | undefined): [string, string][] => (value ? [[label, value]] : [])

export async function clientTarget(citizenId: string): Promise<DirectTarget | null> {
  const { data: c } = await sb().from('citizens').select('id, ref, full_name, phone, email, governorate_code, users!citizens_user_id_fkey(locale)').eq('id', citizenId).maybeSingle()
  if (!c) return null
  const locale: EmailLocale = (c.users as { locale?: string } | null)?.locale === 'fr' ? 'fr' : 'ar'
  const t = getDict(locale)
  const m = t.mailbox
  const [governorates, { data: last }] = await Promise.all([
    getGovernorates(),
    sb().from('housing_requests').select('ref, housing_type, work_kind, linear_meters, space_kind, status').eq('citizen_id', citizenId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  const gov = governorates.find((g) => g.code === c.governorate_code)
  const recap: [string, string][] = [
    ...row(m.recapName, c.full_name as string),
    ...row(m.recapRef, c.ref ? ltr(String(c.ref)) : null),
    ...row(m.recapPhone, c.phone ? ltr(displayPhone(String(c.phone))) : null),
    ...row(m.recapGovernorate, gov ? (locale === 'fr' ? gov.name_fr : gov.name_ar) : null),
  ]
  if (last) {
    recap.push(
      ...row(m.recapRequest, last.ref ? ltr(String(last.ref)) : null),
      ...row(m.recapWork, workLabel({ work_kind: last.work_kind ?? 'construction', housing_type: last.housing_type, linear_meters: last.linear_meters, space_kind: last.space_kind }, t)),
      ...row(m.recapStatus, (t.requests.status as Record<string, string>)[last.status] ?? null)
    )
  }
  return {
    audience: 'client',
    id: c.id as string,
    name: c.full_name as string,
    email: (c.email as string | null) || null,
    locale,
    recap,
    link: [m.openClient, `${siteUrl()}/${locale}/citoyen`],
  }
}

export async function partnerTarget(supplierId: string): Promise<DirectTarget | null> {
  const { data } = await sb().from('suppliers').select('id, ref, company_name, trade, email, phone, users!suppliers_user_id_fkey(email, locale)').eq('id', supplierId).maybeSingle()
  if (!data) return null
  const s = data as unknown as { id: string; ref: string; company_name: string; trade: string | null; email: string | null; phone: string | null; users: { email: string | null; locale: string | null } | null }
  const locale: EmailLocale = s.users?.locale === 'fr' ? 'fr' : 'ar'
  const t = getDict(locale)
  const m = t.mailbox
  const [running, packs] = await Promise.all([getRunningPack(supplierId), getPacks(false)])
  const pack = running ? packs.find((p) => p.code === running.pack_code) : undefined
  return {
    audience: 'partner',
    id: s.id,
    name: s.company_name,
    email: s.email || s.users?.email || null,
    locale,
    recap: [
      ...row(m.recapCompany, s.company_name),
      ...row(m.recapRef, s.ref ? ltr(s.ref) : null),
      ...row(m.recapTrade, s.trade && isTrade(s.trade) ? t.partners.trades[s.trade] : null),
      ...row(m.recapPhone, s.phone ? ltr(displayPhone(s.phone)) : null),
      ...row(m.recapPack, pack ? (locale === 'fr' ? pack.name_fr : pack.name_ar) : null),
      ...row(m.recapEnds, running?.ends_on ? formatDate(running.ends_on) : null),
    ],
    // فضاء الشريك نفسو (12/12/2026؛ قبل: صفحة الدخول) — اللي موش داخل يتبعث للدخول وحدو
    link: [m.openPartner, `${siteUrl()}/${locale}/fournisseur`],
  }
}
