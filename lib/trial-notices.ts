import 'server-only'
import { notifyUser } from '@/lib/notify-user'
import { TRIAL_NOTICE_DAYS, TRIAL_PACKS, daysBetween, trialLastDay, trialsEnding } from '@/lib/partners'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * «التجربة 3 شهور» (Saif 14/12/2026، دليل دعوة المزوّدين: «قبل نهاية التجربة بـ15 يوم…»): كلّ نهار (cron الإيميلات)،
 * التجارب اللي توفى في الـ15 يوم الجايين: جرس للشركة («اختار باك باش صفحتك تقعد تبان») وجرس للعون المسؤول على
 * بطاقتها في «الشركاء المحتملون». مرّة لكلّ تجربة (payload.sub)، بلا SMS وبلا إيميل.
 */
export async function runTrialNotices(now: Date = new Date()): Promise<{ partners: number; agents: number }> {
  const today = tunisToday(now)
  const { data: subs } = await sb().from('partner_subscriptions').select('id, supplier_id, pack_code, status, ends_on').in('pack_code', TRIAL_PACKS).eq('status', 'active').gt('ends_on', today).limit(2000)
  const due = trialsEnding((subs ?? []) as { id: string; supplier_id: string; pack_code: string; status: string; ends_on: string }[], today, TRIAL_NOTICE_DAYS)
  if (due.length === 0) return { partners: 0, agents: 0 }

  const ids = due.map((s) => s.id)
  const supplierIds = [...new Set(due.map((s) => s.supplier_id))]
  const [{ data: sent }, { data: suppliers }, { data: cards }] = await Promise.all([
    sb().from('notifications').select('kind, payload').in('kind', ['trial_ending', 'prospect_trial_ending']).in('payload->>sub', ids),
    sb().from('suppliers').select('id, user_id, company_name').in('id', supplierIds),
    sb().from('partner_prospects').select('supplier_id, owner_id, ref').in('supplier_id', supplierIds).not('owner_id', 'is', null),
  ])
  const done = new Set(((sent ?? []) as { kind: string; payload: { sub?: string } }[]).map((n) => `${n.kind}:${n.payload?.sub ?? ''}`))
  const company = new Map(((suppliers ?? []) as { id: string; user_id: string | null; company_name: string }[]).map((s) => [s.id, s]))
  const owners = new Map(((cards ?? []) as { supplier_id: string; owner_id: string; ref: string }[]).map((c) => [c.supplier_id, c]))

  let partners = 0
  let agents = 0
  for (const sub of due) {
    const s = company.get(sub.supplier_id)
    const payload = { sub: sub.id, name: s?.company_name ?? null, days: daysBetween(today, sub.ends_on), until: trialLastDay(sub.ends_on) }
    if (s?.user_id && !done.has(`trial_ending:${sub.id}`)) {
      await notifyUser(s.user_id, 'trial_ending', payload, '/fournisseur/abonnement')
      partners++
    }
    const card = owners.get(sub.supplier_id)
    if (card && !done.has(`prospect_trial_ending:${sub.id}`)) {
      await notifyUser(card.owner_id, 'prospect_trial_ending', payload, `/admin/prospection/${encodeURIComponent(card.ref)}`)
      agents++
    }
  }
  return { partners, agents }
}
