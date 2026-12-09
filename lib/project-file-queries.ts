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
  if (ids.length === 0) return new Map<string, FileFacts>()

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
    Rows<FileRows['requests'][number]>,
    Rows<FileRows['metres'][number]>,
    Rows<FileRows['versions'][number]>,
    Rows<FileRows['installments'][number]>,
    Rows<FileRows['waitingReports'][number]>,
    Rows<FileRows['reception'][number]>,
    Rows<FileRows['offers'][number]>,
  ]

  // نفس الشكل اللي كان (بلا الربط): الإصدار يقول لأيّ مشروع
  const offers = (offerRows.data ?? []).map(({ version_id, status, sent_at, responded_at }) => ({ version_id, status, sent_at, responded_at }))
  return factsOf(projects, {
    requests: requests.data ?? [],
    metres: metres.data ?? [],
    versions: versions.data ?? [],
    installments: installments.data ?? [],
    waitingReports: waitingReports.data ?? [],
    reception: reception.data ?? [],
    offers,
  })
}

/** سطور الجداول متاع الملفّات، كلّ سطر بمشروعو */
type FileRows = {
  requests: readonly { project_id: string; created_at: string }[]
  metres: readonly { id: string; project_id: string; status: string; created_at: string; validated_at: string | null }[]
  versions: readonly { id: string; project_id: string; status: string; created_at: string; submitted_at: string | null; decided_at: string | null }[]
  installments: readonly { project_id: string }[]
  waitingReports: readonly { project_id: string; status: string; report_date: string; submitted_at: string | null }[]
  reception: readonly { project_id: string; actual_date: string }[]
  offers: readonly { version_id: string; status: string; sent_at: string; responded_at: string | null }[]
  /** آخر تقرير لكلّ مشروع، كي يجي مع المشاريع (FILE_EMBED)؛ وإلّا يتقرا هنا للحظيرة الجارية */
  lastReports?: ReadonlyMap<string, FileFacts['reports']>
}

/** السطور ← معطيات كلّ ملفّ، ثمّ الرحلة الثانية: الأسطر اللي تمنع البعث، وآخر تقرير للحظيرة الجارية */
async function factsOf(projects: readonly FileProject[], rows: FileRows): Promise<Map<string, FileFacts>> {
  const out = new Map<string, FileFacts>()
  const versionRows = rows.versions
  const offers = rows.offers

  const by = <T extends { project_id: string }>(list: readonly T[], id: string) => list.filter((r) => r.project_id === id)
  const projectOf = new Map(versionRows.map((v) => [v.id, v.project_id]))

  for (const p of projects) {
    out.set(p.id, {
      status: p.status,
      createdAt: p.created_at,
      contractSignedOn: p.contract_signed_on,
      contractPriced: p.contract_priced,
      installments: by(rows.installments, p.id).length,
      requests: by(rows.requests, p.id),
      metres: by(rows.metres, p.id),
      versions: by(versionRows, p.id),
      unconfirmed: 0,
      offers: offers.filter((o) => projectOf.get(o.version_id) === p.id),
      reports: by(rows.waitingReports, p.id),
      receivedOn: by(rows.reception, p.id)[0]?.actual_date ?? null,
    })
  }

  // الأسطر اللي تمنع البعث: في الإصدار الحالي برك، وكي يكون الديفي هو الخطوة (نفس estimate_unconfirmed_lines)
  const pricing = [...out.entries()]
    .map(([id, f]) => ({ id, f, step: fileStep(f), version: currentVersion(f) }))
    .filter((x) => x.step.stage === 'devis' && x.version && x.version.status !== 'refused')
  const active = [...out.entries()].filter(([, f]) => f.status === 'active' && f.reports.length === 0)
  const known = rows.lastReports
  const [counts, lastReports] = await Promise.all([
    Promise.all(pricing.map((x) => sb().rpc('estimate_unconfirmed_lines', { p_version: x.version!.id }))),
    // آخر تقرير يومي للحظيرة الجارية (تاريخ «من وقتاش» في الرأس) — كان جا مع المشاريع، ما يتقراش مرّة أخرى
    known
      ? active.map(([id]) => ({ data: known.get(id) ?? [] }))
      : Promise.all(active.map(([id]) => sb().from('site_reports').select('status, report_date, submitted_at').eq('project_id', id).order('report_date', { ascending: false }).limit(1))),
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

/**
 * «توّا» (السرعة، 09/12/2026): معطيات الملفّ تجي مع قائمة المشاريع في نفس الطلب، موش رحلة ثانية بـ`in project_id`
 * ثمّ ثالثة لآخر تقرير. نفس الجداول ونفس الشروط متاع getFileFacts؛ الإصدارات من estimate_versions عبر الديفي (نفس
 * الأعمدة متاع estimate_version_overview، بلا الحساب الثقيل متاعها). يتزاد للـselect متاع projects، مع fileEmbedFilters.
 */
export const FILE_EMBED =
  'requests:housing_requests(created_at), metres(id, status, created_at, validated_at), installments:project_installments(project_id), waiting:site_reports(status, report_date, submitted_at), last:site_reports(status, report_date, submitted_at), reception:project_phase_progress(actual_date), cost_estimates(estimate_versions(id, status, created_at, submitted_at, decided_at, client_offers(version_id, status, sent_at, responded_at)))'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PostgREST builder without generated types
type Query = any

/** شروط FILE_EMBED: التقارير اللي تستنّى المصادقة، تاريخ الاستلام، وآخر تقرير وحدو لكلّ مشروع */
export const fileEmbedFilters = (q: Query): Query =>
  q
    .eq('waiting.status', 'submitted')
    .eq('reception.phase_code', 'reception')
    .not('reception.actual_date', 'is', null)
    .order('report_date', { referencedTable: 'last', ascending: false })
    .limit(1, { referencedTable: 'last' })

type Report = { status: string; report_date: string; submitted_at: string | null }
type Version = { id: string; status: string; created_at: string; submitted_at: string | null; decided_at: string | null }
export type FileEmbed = {
  requests: { created_at: string }[] | null
  metres: { id: string; status: string; created_at: string; validated_at: string | null }[] | null
  installments: { project_id: string }[] | null
  waiting: Report[] | null
  last: Report[] | null
  reception: { actual_date: string }[] | null
  cost_estimates: { estimate_versions: (Version & { client_offers: FileRows['offers'][number][] | null })[] | null }[] | null
}

/** الخطوة الجاية متاع مشاريع مقرية بـFILE_EMBED: رحلة وحدة زايدة على الأكثر (الأسطر اللي تمنع البعث) */
export async function getFileStepsOf(projects: readonly (FileProject & FileEmbed)[]): Promise<Map<string, FileStep>> {
  const versionsOf = (p: FileProject & FileEmbed) => (p.cost_estimates ?? []).flatMap((e) => e.estimate_versions ?? [])
  const facts = await factsOf(projects, {
    requests: projects.flatMap((p) => (p.requests ?? []).map((r) => ({ project_id: p.id, created_at: r.created_at }))),
    metres: projects.flatMap((p) => (p.metres ?? []).map((m) => ({ ...m, project_id: p.id }))),
    versions: projects.flatMap((p) => versionsOf(p).map(({ id, status, created_at, submitted_at, decided_at }) => ({ id, project_id: p.id, status, created_at, submitted_at, decided_at }))),
    installments: projects.flatMap((p) => p.installments ?? []),
    waitingReports: projects.flatMap((p) => (p.waiting ?? []).map((r) => ({ ...r, project_id: p.id }))),
    reception: projects.flatMap((p) => (p.reception ?? []).map((r) => ({ ...r, project_id: p.id }))),
    offers: projects.flatMap((p) => versionsOf(p).flatMap((v) => v.client_offers ?? [])).map(({ version_id, status, sent_at, responded_at }) => ({ version_id, status, sent_at, responded_at })),
    lastReports: new Map(projects.map((p) => [p.id, p.last ?? []])),
  })
  return new Map([...facts.entries()].map(([id, f]) => [id, fileStep(f)]))
}

/** وين وصل كلّ مشروع: المرحلة والخطوة الجاية */
export async function getFileSteps(projects: readonly FileProject[]): Promise<Map<string, FileStep>> {
  const facts = await getFileFacts(projects)
  return new Map([...facts.entries()].map(([id, f]) => [id, fileStep(f)]))
}
