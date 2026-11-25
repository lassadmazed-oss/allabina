import 'server-only'
import { siteUrl, sendEmail, type SendOutcome } from '@/lib/emails'
import type { EmailLocale } from '@/lib/email-templates'
import { weeklyNotice, type WeeklyNumbers } from '@/lib/weekly-email'
import { getPartnerActivity } from '@/lib/mission-queries'
import { activeReason } from '@/lib/missions'
import { categoryCoverage } from '@/lib/opening'
import { getOpeningPartners, getOpeningSettings } from '@/lib/opening-queries'
import { getLinkedPartners, getProspects, getReportLogs } from '@/lib/prospect-queries'
import { weekBounds, weekReport } from '@/lib/prospect-report'
import { activationOf, weekStart, type ActivationItem } from '@/lib/prospects'
import { SUPPLIER_CATEGORIES } from '@/lib/partners'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * تقرير الجمعة بالإيميل (الـCRM، الدفعة الخامسة، 25/11/2026). الخطّة: «من الجمعة الأولى، التقرير اللي يهمّك هو: قدّاش
 * اتصلنا، قدّاش فعّلنا، وين وقفوا الباقي، وشنوّة مازال ناقص باش نخدموا أول مشروع.» وصاحب المشروع، لمن يتبعث: «للمدير
 * العامّ» — الحسابات المقبولة اللي عندها دور «مدير عامّ للمنصّة».
 *
 * نفس أرقام صفحة التقرير (lib/prospect-report.ts)، في رسالة «notify.team» (نفس قالب الإشعارات للفريق): لا نوع إيميل
 * جديد. رسالة وحدة لكلّ مدير في الأسبوع (dedupe)، والبعث باليد من الصفحة ما يحسبش منها.
 */


/** الأرقام متاع الأسبوع من الاثنين حتّى اليوم */
export async function weeklyNumbers(today = tunisToday()): Promise<WeeklyNumbers> {
  const monday = weekStart(today)
  const { from, to } = weekBounds(monday)
  const [prospects, logs, settings, partners] = await Promise.all([getProspects(), getReportLogs(from, to), getOpeningSettings(), getOpeningPartners()])
  const linked = prospects.filter((x) => x.supplier_id && x.status !== 'active' && x.status !== 'refused').map((x) => ({ id: x.id, supplier_id: x.supplier_id as string }))
  const activeLinked = prospects.filter((x) => x.status === 'active' && x.supplier_id)
  const [linkedPartners, activity] = await Promise.all([getLinkedPartners(linked), getPartnerActivity(activeLinked.map((x) => x.supplier_id as string))])
  const activation = new Map<string, ActivationItem[]>([...linkedPartners].map(([id, p]) => [id, activationOf(p)]))
  const report = weekReport({ prospects, logs, activation, categories: SUPPLIER_CATEGORIES, today })
  const basic = settings.basic_categories
  return {
    monday,
    today,
    contacts: report.contacts,
    reached: report.reached,
    meetings: report.meetings,
    activated: report.activated,
    refused: report.refused,
    // نفس العدّ متاع «جاهزية الفتح»: كلّ الشركاء المسجّلين اللي يعدّيو شروط التفعيل، موش مراحل الـCRM برك
    activeSuppliers: partners.filter((p) => p.activated && p.trade !== 'banque' && p.trade !== 'architecte' && p.trade !== 'architecteinterieur').length,
    activeArchitects: partners.filter((p) => p.activated && (p.trade === 'architecte' || p.trade === 'architecteinterieur')).length,
    active: activeLinked.filter((x) => activeReason(x.trade, activity.get(x.supplier_id as string) ?? { quotes: 0, missions: 0 })).length,
    referrals: prospects.filter((x) => x.referred_by && x.created_at >= `${from}T00:00:00` && x.created_at < `${to}T00:00:00`).length,
    stalled: report.stalled.length,
    overdue: report.overdue,
    shortCategories: basic.length === 0 ? null : categoryCoverage(basic, partners, null).filter((c) => !c.ok).map((c) => c.trade),
  }
}

/** «للمدير العامّ»: الحسابات المقبولة اللي عندها دور «مدير عامّ للمنصّة»، بإيميلها ولغتها */
export async function generalManagers(): Promise<{ id: string; email: string | null; full_name: string; locale: string | null }[]> {
  // ثلاث قراءات بسيطة (user_roles فيها أكثر من رابط لـusers: الربط المتداخل يتلخبط)
  const { data: role } = await sb().from('roles').select('id').eq('code', 'super_admin').maybeSingle()
  if (!role) return []
  const { data: links } = await sb().from('user_roles').select('user_id').eq('role_id', role.id)
  const ids = [...new Set(((links ?? []) as { user_id: string }[]).map((l) => l.user_id))]
  if (ids.length === 0) return []
  const { data } = await sb().from('users').select('id, email, full_name, locale').in('id', ids).eq('kind', 'staff').eq('status', 'active')
  return (data ?? []) as { id: string; email: string | null; full_name: string; locale: string | null }[]
}

/**
 * يبعث التقرير لكلّ مدير عامّ. `manual`: من زرّ الصفحة — مفتاح وحدو، باش ما يمنعش رسالة الجمعة.
 * يرجع قدّاش رسالة بكلّ نتيجة (sent، skipped كي الإيميل موش مهيّأ، no_address…).
 */
export async function sendWeeklyReport(opts: { manual?: { actorId: string } } = {}): Promise<Record<SendOutcome, number>> {
  const numbers = await weeklyNumbers()
  const managers = await generalManagers()
  const out: Record<SendOutcome, number> = { sent: 0, skipped: 0, failed: 0, duplicate: 0, no_address: 0 }
  const stamp = new Date().toISOString().slice(0, 16)
  for (const m of managers) {
    const locale: EmailLocale = m.locale === 'fr' ? 'fr' : 'ar'
    const outcome = await sendEmail({
      kind: 'notify.team',
      to: m.email,
      toName: m.full_name,
      locale,
      data: { company: '', notice: weeklyNotice(numbers, locale, siteUrl()) },
      dedupeKey: opts.manual ? `weekly-report:manual:${numbers.monday}:${m.id}:${stamp}` : `weekly-report:${numbers.monday}:${m.id}`,
      actorId: opts.manual?.actorId ?? null,
    })
    out[outcome]++
  }
  return out
}
