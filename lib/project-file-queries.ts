import 'server-only'
import { currentVersion, fileStep, type FileFacts, type FileStep } from '@/lib/project-file'
import { sb } from '@/lib/supabase'

/**
 * معطيات ملفّ المشروع (26/11/2026) لمشروع واحد ولّا لقائمة: كلّ جدول بقراءة وحدة لكلّ المشاريع
 * (`in project_id`)، ثمّ fileStep الصافية تقول وين وصل كلّ واحد. ما يرجّع حتّى مبلغ: المرحلة والخطوة
 * الجاية وتاريخها برك — كلّ خانة تقرا أرقامها بصلاحيتها.
 */

/** `contract_priced`: مبلغ العقد مكتوب ولّا لا — المبلغ نفسو ما يدخلش هنا */
export type FileProject = { id: string; status: string; created_at: string; contract_signed_on: string | null; contract_priced: boolean }

type Rows<T> = { data: T[] | null }

export async function getFileFacts(projects: readonly FileProject[]): Promise<Map<string, FileFacts>> {
  const ids = projects.map((p) => p.id)
  const out = new Map<string, FileFacts>()
  if (ids.length === 0) return out

  // العروض مع البقيّة، بالمشروع عبر الإصدار والديفي (السرعة، 04/12/2026: كانت تستنّى قائمة الإصدارات — رحلة زايدة)
  const [requests, metres, versions, installments, waitingReports, reception, offerRows] = (await Promise.all([
    sb().from('housing_requests').select('project_id, created_at').in('project_id', ids),
    sb().from('metres').select('id, project_id, status, created_at, validated_at').in('project_id', ids),
    sb().from('estimate_version_overview').select('id, project_id, status, created_at, submitted_at, decided_at').in('project_id', ids),
    sb().from('project_installments').select('project_id').in('project_id', ids),
    sb().from('site_reports').select('project_id, status, report_date, submitted_at').in('project_id', ids).eq('status', 'submitted'),
    sb().from('project_phase_progress').select('project_id, actual_date').in('project_id', ids).eq('phase_code', 'reception').not('actual_date', 'is', null),
    sb()
      .from('client_offers')
      .select('version_id, status, sent_at, responded_at, estimate_versions!inner(cost_estimates!inner(project_id))')
      .in('estimate_versions.cost_estimates.project_id', ids),
  ])) as [
    Rows<{ project_id: string; created_at: string }>,
    Rows<{ id: string; project_id: string; status: string; created_at: string; validated_at: string | null }>,
    Rows<{ id: string; project_id: string; status: string; created_at: string; submitted_at: string | null; decided_at: string | null }>,
    Rows<{ project_id: string }>,
    Rows<{ project_id: string; status: string; report_date: string; submitted_at: string | null }>,
    Rows<{ project_id: string; actual_date: string }>,
    Rows<{ version_id: string; status: string; sent_at: string; responded_at: string | null }>,
  ]

  const versionRows = versions.data ?? []
  // نفس الشكل اللي كان (بلا الربط): الإصدار يقول لأيّ مشروع
  const offers = (offerRows.data ?? []).map(({ version_id, status, sent_at, responded_at }) => ({ version_id, status, sent_at, responded_at }))

  const by = <T extends { project_id: string }>(rows: readonly T[] | null, id: string) => (rows ?? []).filter((r) => r.project_id === id)
  const projectOf = new Map(versionRows.map((v) => [v.id, v.project_id]))

  for (const p of projects) {
    out.set(p.id, {
      status: p.status,
      createdAt: p.created_at,
      contractSignedOn: p.contract_signed_on,
      contractPriced: p.contract_priced,
      installments: by(installments.data, p.id).length,
      requests: by(requests.data, p.id),
      metres: by(metres.data, p.id),
      versions: by(versionRows, p.id),
      unconfirmed: 0,
      offers: offers.filter((o) => projectOf.get(o.version_id) === p.id),
      reports: by(waitingReports.data, p.id),
      receivedOn: by(reception.data, p.id)[0]?.actual_date ?? null,
    })
  }

  // الأسطر اللي تمنع البعث: في الإصدار الحالي برك، وكي يكون الديفي هو الخطوة (نفس estimate_unconfirmed_lines)
  const pricing = [...out.entries()]
    .map(([id, f]) => ({ id, f, step: fileStep(f), version: currentVersion(f) }))
    .filter((x) => x.step.stage === 'devis' && x.version && x.version.status !== 'refused')
  const active = [...out.entries()].filter(([, f]) => f.status === 'active' && f.reports.length === 0)
  const [counts, lastReports] = await Promise.all([
    Promise.all(pricing.map((x) => sb().rpc('estimate_unconfirmed_lines', { p_version: x.version!.id }))),
    // آخر تقرير يومي للحظيرة الجارية (تاريخ «من وقتاش» في الرأس)
    Promise.all(active.map(([id]) => sb().from('site_reports').select('status, report_date, submitted_at').eq('project_id', id).order('report_date', { ascending: false }).limit(1))),
  ])
  pricing.forEach((x, i) => {
    const n = Number(counts[i].data ?? 0)
    out.set(x.id, { ...x.f, unconfirmed: Number.isFinite(n) ? n : 0 })
  })
  active.forEach(([id, f], i) => {
    const rows = (lastReports[i].data ?? []) as FileFacts['reports'][number][]
    out.set(id, { ...f, reports: rows })
  })
  return out
}

/** وين وصل كلّ مشروع: المرحلة والخطوة الجاية */
export async function getFileSteps(projects: readonly FileProject[]): Promise<Map<string, FileStep>> {
  const facts = await getFileFacts(projects)
  return new Map([...facts.entries()].map(([id, f]) => [id, fileStep(f)]))
}
