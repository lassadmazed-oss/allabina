import 'server-only'
import { cache } from 'react'
import { getWorkerLedgers, getWorkerList } from '@/lib/site-day-queries'
import { addDays, payableOf, weekEndOf, workerWeek } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { versionTotals } from '@/lib/calc'
import { loadVersion } from '@/lib/estimates'
import { unconfirmedCount } from '@/lib/price-status'
import { FOLLOW_STAGES, NEAR_STAGES, OPEN_STAGES, monthStartOf } from '@/lib/esp-admin'

/**
 * باك-أوفيس الإدارة كيما «استوديو التصميم» (07/12/2026، A1–A7): القراءات اللي زادت. كلّها قراية برك — ما تبدّل حتّى
 * حساب (الديفي، الخلاص، العهدة تقعد في دوالها: workerWeek، payableOf…).
 */

// ─────────────────────────────────────────── A2 · الشركاء للمتابعة

/** الشركاء اللي جا وقت متابعتهم: الخطوة الجاية اليوم ولّا فاتت، في مرحلة مفتوحة */
export const countProspectsDue = cache(async (today: string): Promise<number> => {
  const { count } = await sb()
    .from('partner_prospects')
    .select('id', { count: 'exact', head: true })
    .in('status', [...OPEN_STAGES])
    .lte('next_step_on', today)
  return count ?? 0
})

/** «شركاء في المتابعة» (بعد «جديد») و«قريب التفعيل» (الدعوة والمراجعة) */
export async function prospectsFollow(): Promise<{ follow: number; near: number }> {
  const [{ count: follow }, { count: near }] = await Promise.all([
    sb().from('partner_prospects').select('id', { count: 'exact', head: true }).in('status', [...FOLLOW_STAGES]),
    sb().from('partner_prospects').select('id', { count: 'exact', head: true }).in('status', [...NEAR_STAGES]),
  ])
  return { follow: follow ?? 0, near: near ?? 0 }
}

/** الباك المعروض على الشريك المحتمل (A2): العمود زاد في الهجرة 20270403090000، برّا Prospect باش ما نبدّلوش قراءتها */
export async function offeredPackOf(prospectId: string): Promise<string | null> {
  const { data } = await sb().from('partner_prospects').select('offered_pack').eq('id', prospectId).maybeSingle()
  return (data?.offered_pack as string | null) ?? null
}

export type DueProspect = { id: string; ref: string; company_name: string; status: string; next_step: string | null; next_step_on: string; owner_id: string | null; owner: string | null }

/** سطور الشركاء في «جدول مهام اليوم»: متاعي كان عندي، وإلّا الكلّ (المدير) */
export async function dueProspects(today: string, me: string): Promise<DueProspect[]> {
  const { data } = await sb()
    .from('partner_prospects')
    .select('id, ref, company_name, status, next_step, next_step_on, owner_id, owner:users!partner_prospects_owner_id_fkey(full_name)')
    .in('status', [...OPEN_STAGES])
    .lte('next_step_on', today)
    .order('next_step_on')
    .order('ref')
    .limit(200)
  const rows = ((data ?? []) as unknown as (Omit<DueProspect, 'owner'> & { owner: { full_name: string } | null })[]).map((r) => ({ ...r, owner: r.owner?.full_name ?? null }))
  const mine = rows.filter((r) => r.owner_id === me)
  return mine.length > 0 ? mine : rows
}

// ─────────────────────────────────────────── A1 · خلاص السبت

export type PayReady = { id: string; ref: string; name: string; workers: number; saturday: string }

/**
 * الورشات الجاهزة لخلاص السبت: خدّامة عندهم باقي يتخلّص على سبت هالجمعة (ولّا السبت اللي فات ما تخلّصش).
 * نفس حساب شاشة الخلاص (workerWeek / payableOf)، على عشرة ورشات على الأكثر.
 */
export async function payReadySites(sites: readonly { id: string; ref: string; name: string }[], today: string): Promise<PayReady[]> {
  const current = weekEndOf(today)
  const last = addDays(current, -7)
  const out = await Promise.all(
    sites.slice(0, 10).map(async (s) => {
      const [workers, ledger] = await Promise.all([getWorkerList(s.id), getWorkerLedgers(s.id)])
      const count = (saturday: string) =>
        workers.filter((w) => {
          const week = workerWeek(
            ledger.attendance.filter((l) => l.worker_id === w.id),
            ledger.payments.filter((p) => p.worker_id === w.id),
            saturday
          )
          return payableOf(week) > 0
        }).length
      const lastOpen = count(last)
      const saturday = lastOpen > 0 ? last : current
      const n = lastOpen > 0 ? lastOpen : count(current)
      return { ...s, workers: n, saturday }
    })
  )
  return out.filter((s) => s.workers > 0)
}

// ─────────────────────────────────────────── A3 · ملخّص الحريف

export type FileSummary = {
  /** القطع اللي اختارها الحريف من الكاتالوج (لوحتو المربوطة بمطلب المشروع) — null = ما يشوفش الحرفاء */
  choices: number | null
  /** آخر ديفي مصادق عليه (وإلّا آخر إصدار) بمجاميعو — نفس الحساب متاع صفحة الديفي (versionTotals)، بلا تبديل */
  devis: { id: string; ref: string; version_no: number; status: string; ht: number; vat: number; ttc: number; margin: number; partial: boolean } | null
}

export async function fileSummary(projectId: string, can: { clients: boolean; estimates: boolean }): Promise<FileSummary> {
  const [choices, latest] = await Promise.all([
    can.clients
      ? sb()
          .from('housing_requests')
          .select('id')
          .eq('project_id', projectId)
          .then(async ({ data }) => {
            const ids = (data ?? []).map((r) => r.id as string)
            if (ids.length === 0) return 0
            // the newest set sent per request (09/12/2026: a set sent again keeps the older ones as history; a cart he
            // still fills is not the team's)
            const { data: boards } = await sb().from('client_projects').select('id, request_id').in('request_id', ids).eq('status', 'sent').order('sent_at', { ascending: false })
            const newest = new Map<string, string>()
            for (const b of (boards ?? []) as { id: string; request_id: string }[]) if (!newest.has(b.request_id)) newest.set(b.request_id, b.id)
            const boardIds = [...newest.values()]
            if (boardIds.length === 0) return 0
            const { count } = await sb().from('client_project_choices').select('article_id', { count: 'exact', head: true }).in('project_id', boardIds)
            return count ?? 0
          })
      : Promise.resolve(null),
    can.estimates
      ? sb()
          .from('estimate_version_overview')
          .select('id, ref, version_no, status')
          .eq('project_id', projectId)
          .neq('status', 'archived')
          .order('created_at', { ascending: false })
          .limit(20)
          .then(({ data }) => {
            const rows = (data ?? []) as { id: string; ref: string; version_no: number; status: string }[]
            return rows.find((r) => r.status === 'validated') ?? rows[0] ?? null
          })
      : Promise.resolve(null),
  ])
  if (!latest) return { choices, devis: null }
  const loaded = await loadVersion(latest.id)
  if (!loaded) return { choices, devis: null }
  const totals = versionTotals(loaded.items, loaded.version)
  const open = unconfirmedCount(loaded.items)
  return {
    choices,
    devis: { ...latest, ht: totals.ht, vat: totals.vat, ttc: totals.ttc, margin: totals.margin, partial: open.provisional + open.missing > 0 },
  }
}

// ─────────────────────────────────────────── A4 · تقرير الجمعة ومحضر التسليم

export type ApprovedReport = { id: string; ref: string; report_date: string; photos: number }

/** آخر تقرير مصادق عليه في الورشة (اللي يشوفو الحريف)، وعدد تصاويرو */
export async function lastApprovedReport(projectId: string): Promise<ApprovedReport | null> {
  const { data } = await sb().from('site_reports').select('id, ref, report_date').eq('project_id', projectId).eq('status', 'validated').order('report_date', { ascending: false }).limit(1).maybeSingle()
  if (!data) return null
  const { count } = await sb().from('site_media').select('id', { count: 'exact', head: true }).eq('report_id', data.id).eq('kind', 'photo').is('discarded_at', null)
  return { ...(data as { id: string; ref: string; report_date: string }), photos: count ?? 0 }
}

export type Handover = {
  id: string
  project_id: string
  handed_on: string
  client_name: string
  team_present: string | null
  reserves: string | null
  keys_handed: boolean
  note: string | null
  created_at: string
  author: string | null
}

export async function getHandover(projectId: string): Promise<Handover | null> {
  const { data } = await sb()
    .from('site_handovers')
    .select('id, project_id, handed_on, client_name, team_present, reserves, keys_handed, note, created_at, author:users!site_handovers_created_by_fkey(full_name)')
    .eq('project_id', projectId)
    .maybeSingle()
  if (!data) return null
  const row = data as unknown as Omit<Handover, 'author'> & { author: { full_name: string } | null }
  return { ...row, author: row.author?.full_name ?? null }
}

// ─────────────────────────────────────────── A7 · المالية والباقات

export type FinanceKpis = {
  monthExpenses: number | null
  monthRevenue: number | null
  ads: { active: number; total: number; test: number } | null
}

const millimes = (v: unknown) => Math.round(Number(v ?? 0) * 1000)

/**
 * بطاقات المؤشّرات: كلّ وحدة بصلاحيتها (الشركاء ← المداخيل والإشهار، الميزانية ← المصاريف). فواتير الباكات للقبض
 * تتحسب في صفحة المالية نفسها (invoiceTotals، كيما صفحة الفواتير).
 */
export async function financeKpis(can: { partners: boolean; budgets: boolean }, today: string): Promise<FinanceKpis> {
  const month = monthStartOf(today)
  const [expenses, revenue, ads] = await Promise.all([
    // «مصاريف الورشات»: سطور المشاريع وحدها — المصاريف العامّة (بلا مشروع) ما تتحسبش هنا (كيما «المصاريف الحقيقية»)
    can.budgets ? sb().from('actual_expenses').select('amount').is('cancelled_at', null).not('project_id', 'is', null).gte('expense_date', month).lte('expense_date', today).limit(10000) : Promise.resolve(null),
    can.partners ? sb().from('pack_invoices').select('amount_ttc').eq('status', 'paid').gte('paid_on', month).lte('paid_on', today).limit(5000) : Promise.resolve(null),
    can.partners ? sb().from('ads').select('is_active, is_test, starts_on, ends_on').limit(2000) : Promise.resolve(null),
  ])
  const sum = (rows: { data: Record<string, unknown>[] | null } | null, key: string) => (rows ? (rows.data ?? []).reduce((s, r) => s + millimes(r[key]), 0) / 1000 : null)
  const adRows = ads ? ((ads.data ?? []) as { is_active: boolean; is_test: boolean; starts_on: string | null; ends_on: string | null }[]) : null
  const live = adRows?.filter((a) => a.is_active && (!a.starts_on || a.starts_on <= today) && (!a.ends_on || a.ends_on >= today)) ?? []
  return {
    monthExpenses: sum(expenses, 'amount'),
    monthRevenue: sum(revenue, 'amount_ttc'),
    ads: adRows ? { active: live.length, total: adRows.length, test: live.filter((a) => a.is_test).length } : null,
  }
}

/** الإعلانات الشغّالة في كلّ مساحة (للجدول الواحد) */
export async function liveAdsBySpace(today: string): Promise<Map<string, number>> {
  const { data } = await sb().from('ads').select('space_code, is_active, starts_on, ends_on').eq('is_active', true).limit(2000)
  const out = new Map<string, number>()
  for (const a of (data ?? []) as { space_code: string; starts_on: string | null; ends_on: string | null }[]) {
    if ((a.starts_on && a.starts_on > today) || (a.ends_on && a.ends_on < today)) continue
    out.set(a.space_code, (out.get(a.space_code) ?? 0) + 1)
  }
  return out
}

/** عدد أعضاء الفريق النشطين */
export async function countActiveStaff(): Promise<number> {
  const { count } = await sb().from('users').select('id', { count: 'exact', head: true }).eq('kind', 'staff').eq('status', 'active')
  return count ?? 0
}
