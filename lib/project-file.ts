/**
 * ملفّ المشروع الواحد (26/11/2026) — مراجعة صاحب المشروع للكرّاس: «تفتح رقم مشروع واحد وتلقى الديفي والعقد
 * والتقرير من نفس الصفحة. ما يلزمكش تعرف شكون من خمسة قوائم فيه المعلومة.» وفوق الصفحة: «المرحلة،
 * المسؤول، المطلوب الجاي وتاريخه».
 *
 * دوال صافية: من معطيات المشروع (مطالبو، ميترياتو، ديفياتو، عروضو، عقدو وتقاريرو) ← وين وصل، شنوّة
 * الخطوة الجاية، عند شكون، ومن وقتاش. التاريخ ديما تاريخ حقيقي من القاعدة، ما نخترعوش آجال.
 */

/**
 * خانات الملفّ كيما الماكيتة V3 (05/12/2026، «الملفّ كيما V3»): نظرة عامّة · الدراسة والديفي · الحضيرة · المالية.
 * كانت خمسة (المطلب · الدراسة والكمّيات · الديفي والموافقات · العقد والدفعات · الحظيرة والتسليم).
 */
export const FILE_TABS = ['resume', 'etude', 'chantier', 'finance'] as const
export type FileTab = (typeof FILE_TABS)[number]
export const isFileTab = (v: unknown): v is FileTab => typeof v === 'string' && (FILE_TABS as readonly string[]).includes(v)

/** الروابط القديمة (?tab=demande|devis|contrat، في الإشعارات والإيميلات) تحلّ الخانة اللي ولّى فيها محتواها */
export const OLD_TABS: Record<string, FileTab> = { demande: 'resume', devis: 'etude', contrat: 'finance' }
export const tabOf = (v: unknown): FileTab | null =>
  isFileTab(v) ? v : typeof v === 'string' && Object.prototype.hasOwnProperty.call(OLD_TABS, v) ? OLD_TABS[v] : null

/** المراحل: نفس الخانات، والعرض عند الحريف بين الديفي والعقد، والنهاية */
export const FILE_STAGES = ['demande', 'etude', 'devis', 'offre', 'contrat', 'chantier', 'livre', 'archive'] as const
export type FileStage = (typeof FILE_STAGES)[number]

/** الخطوة الجاية — كلّ وحدة جملة في القاموس (projectFile.next) */
export const NEXT_ACTIONS = [
  'metre_start',
  'metre_finish',
  'devis_make',
  'prices_confirm',
  'devis_submit',
  'devis_validate',
  'devis_rework',
  'offer_send',
  'client_answer',
  'offer_rework',
  'contract_sign',
  'contract_amount',
  'installments_plan',
  'site_start',
  'report_validate',
  'site_follow',
] as const
export type NextAction = (typeof NEXT_ACTIONS)[number]

/** عند شكون الخطوة: المسؤول التقني متاع المشروع، المالية، اللي يصادق، الإدارة، الحريف، ولّا رئيس الحظيرة */
export type Who = 'lead' | 'finance' | 'validator' | 'office' | 'client' | 'site'

export type FileFacts = {
  status: string
  createdAt: string
  contractSignedOn: string | null
  /** مبلغ العقد مكتوب؟ (بلا المبلغ: الأقساط ما تتكتبش — «اكتب مبلغ العقد أوّلاً») */
  contractPriced: boolean
  installments: number
  requests: readonly { created_at: string }[]
  metres: readonly { id: string; status: string; created_at: string; validated_at: string | null }[]
  versions: readonly { id: string; status: string; created_at: string; submitted_at: string | null; decided_at: string | null }[]
  /** الأسطر اللي تمنع البعث في الإصدار الحالي (estimate_unconfirmed_lines) */
  unconfirmed: number
  offers: readonly { version_id: string; status: string; sent_at: string; responded_at: string | null }[]
  reports: readonly { status: string; report_date: string; submitted_at: string | null }[]
  /** تاريخ الاستلام الفعلي (مرحلة «الاستلام») */
  receivedOn: string | null
}

export type FileStep = {
  stage: FileStage
  tab: FileTab
  next: NextAction | null
  who: Who | null
  /** من وقتاش الخطوة هاذي تستنّى — تاريخ من القاعدة ولّا لا شيء */
  since: string | null
  /** الإصدار ولّا الميتري اللي فيه الخطوة، باش الزرّ يحلّ الشاشة الصحيحة */
  versionId: string | null
  metreId: string | null
  /** كم سطر بسوم ناقص، كم تقرير يستنّى… */
  count: number
}

/** المرحلة ← الخانة اللي فيها خدمتها */
export const TAB_OF: Record<FileStage, FileTab> = {
  demande: 'resume',
  etude: 'etude',
  devis: 'etude',
  offre: 'etude',
  contrat: 'finance',
  chantier: 'chantier',
  livre: 'chantier',
  archive: 'resume',
}

const latest = <T>(rows: readonly T[], at: (r: T) => string | null): T | null => {
  let best: T | null = null
  let bestAt = ''
  for (const r of rows) {
    const a = at(r) ?? ''
    if (best === null || a > bestAt) {
      best = r
      bestAt = a
    }
  }
  return best
}

const earliest = (dates: readonly (string | null)[]): string | null => {
  const real = dates.filter((d): d is string => !!d)
  return real.length === 0 ? null : real.reduce((a, b) => (b < a ? b : a))
}

const step = (stage: FileStage, next: NextAction | null, who: Who | null, since: string | null, extra: Partial<Pick<FileStep, 'versionId' | 'metreId' | 'count'>> = {}): FileStep => ({
  stage,
  tab: TAB_OF[stage],
  next,
  who,
  since,
  versionId: extra.versionId ?? null,
  metreId: extra.metreId ?? null,
  count: extra.count ?? 0,
})

/** الإصدار الحالي: آخر إصدار موش مؤرشف */
export function currentVersion(facts: Pick<FileFacts, 'versions'>): FileFacts['versions'][number] | null {
  return latest(
    facts.versions.filter((v) => v.status !== 'archived'),
    (v) => v.created_at
  )
}

/**
 * وين وصل المشروع وشنوّة الجاي. الترتيب من الآخر للأوّل: مؤرشف، مسلَّم، حظيرة جارية، عقد (ممضي
 * ولّا عرض مقبول)، عرض عند الحريف، ديفي، ميتري، مطلب.
 */
export function fileStep(f: FileFacts): FileStep {
  if (f.status === 'archived') return step('archive', null, null, null)
  if (f.status === 'done' || f.receivedOn) return step('livre', null, null, f.receivedOn)

  if (f.status === 'active') {
    const waiting = f.reports.filter((r) => r.status === 'submitted')
    if (waiting.length > 0) return step('chantier', 'report_validate', 'validator', earliest(waiting.map((r) => r.submitted_at ?? r.report_date)), { count: waiting.length })
    return step('chantier', 'site_follow', 'site', latest(f.reports, (r) => r.report_date)?.report_date ?? null)
  }

  const accepted = latest(
    f.offers.filter((o) => o.status === 'accepted'),
    (o) => o.responded_at ?? o.sent_at
  )
  if (f.contractSignedOn) {
    // العقد ممضي وما عندوش مبلغ: الأقساط تستنّى المبلغ، فالخطوة هي المبلغ (موش «اكتب الأقساط» اللي تدوّر في حلقة)
    if (!f.contractPriced) return step('contrat', 'contract_amount', 'office', f.contractSignedOn)
    if (f.installments === 0) return step('contrat', 'installments_plan', 'office', f.contractSignedOn)
    return step('contrat', 'site_start', 'lead', f.contractSignedOn)
  }
  if (accepted) return step('contrat', 'contract_sign', 'office', accepted.responded_at ?? accepted.sent_at, { versionId: accepted.version_id })

  const open = latest(
    f.offers.filter((o) => o.status === 'sent'),
    (o) => o.sent_at
  )
  if (open) return step('offre', 'client_answer', 'client', open.sent_at, { versionId: open.version_id })

  const version = currentVersion(f)
  if (version) {
    const offered = f.offers.filter((o) => o.version_id === version.id && o.status !== 'withdrawn')
    const declined = latest(
      offered.filter((o) => o.status === 'declined'),
      (o) => o.responded_at ?? o.sent_at
    )
    // الحريف رفض عرض هالإصدار وما تحلّش إصدار جديد بعدو
    if (declined) return step('offre', 'offer_rework', 'lead', declined.responded_at ?? declined.sent_at, { versionId: version.id })
    const ids = { versionId: version.id, count: f.unconfirmed }
    switch (version.status) {
      case 'validated':
        if (f.unconfirmed > 0) return step('devis', 'prices_confirm', 'finance', version.decided_at ?? version.created_at, ids)
        return step('devis', 'offer_send', 'office', version.decided_at ?? version.created_at, ids)
      case 'pending_validation':
        return step('devis', 'devis_validate', 'validator', version.submitted_at ?? version.created_at, ids)
      case 'refused':
        return step('devis', 'devis_rework', 'lead', version.decided_at ?? version.created_at, ids)
      default:
        if (f.unconfirmed > 0) return step('devis', 'prices_confirm', 'finance', version.created_at, ids)
        return step('devis', 'devis_submit', 'lead', version.created_at, ids)
    }
  }

  if (f.metres.length > 0) {
    const validated = latest(
      f.metres.filter((m) => m.status === 'validated'),
      (m) => m.validated_at ?? m.created_at
    )
    if (validated) return step('etude', 'devis_make', 'lead', validated.validated_at ?? validated.created_at, { metreId: validated.id })
    const open = latest(f.metres, (m) => m.created_at)
    return step('etude', 'metre_finish', 'lead', earliest(f.metres.map((m) => m.created_at)), { metreId: open?.id ?? null })
  }

  return step('demande', 'metre_start', 'lead', earliest([...f.requests.map((r) => r.created_at), f.createdAt]))
}

/** صفّ مشروع ← «مبلغ العقد مكتوب؟» لـgetFileSteps (المبلغ نفسو ما يمشيش أبعد) */
export const withContractPriced = <T extends { contract_amount: unknown }>(p: T): T & { contract_priced: boolean } => ({
  ...p,
  contract_priced: p.contract_amount !== null && p.contract_amount !== undefined,
})

/** آخر مشروع لكلّ حريف أوّلاً: نفس الحريف ينجم يكون عندو أكثر من مشروع */
export function projectsOfClient<T extends { id: string; created_at: string }>(rows: readonly { project: T | null }[]): T[] {
  const seen = new Map<string, T>()
  for (const r of rows) if (r.project && !seen.has(r.project.id)) seen.set(r.project.id, r.project)
  return [...seen.values()].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0))
}

/** الخانات اللي يشوفها صاحب الحساب: النظرة العامّة والحضيرة للكلّ (projects.read)، والباقي بصلاحيتو */
export function fileTabsFor(has: (p: string) => boolean): FileTab[] {
  const canSeeEstimates = has('estimates.read')
  const canSeeDocuments = has('purchases.read') || has('budgets.read')
  return FILE_TABS.filter((tab) => {
    // الميتريات والديفيات بـestimates.read، والعروض للحريف بـcitizens.read
    if (tab === 'etude') return canSeeEstimates || has('citizens.read')
    if (tab === 'finance') return canSeeEstimates || canSeeDocuments || has('budgets.read')
    return true
  })
}

/**
 * زرّ الخطوة الجاية يحلّ الشاشة اللي فيها الخطوة — كان يحقّلو يشوفها — واسمو يقول شنوّة يعمل (projectFile.go).
 * نفس الرابط في ملفّ المشروع وفي «اليوم» (الأبواب الخمسة، 02/12/2026).
 */
export function nextHrefOf(s: FileStep, c: { locale: string; projectId: string; tabs: readonly FileTab[]; has: (p: string) => boolean; siteAccess: boolean }): string | null {
  const here = `/${c.locale}/admin/projets/${c.projectId}`
  const canSeeEstimates = c.has('estimates.read')
  const tabHref = (x: FileTab, hash = '') => (c.tabs.includes(x) ? `${here}?tab=${x}${hash}` : null)
  const devis = s.versionId && canSeeEstimates ? `/${c.locale}/admin/devis/${s.versionId}` : null
  switch (s.next) {
    case 'metre_start':
      return tabHref('etude', '#metres')
    case 'metre_finish':
    case 'devis_make':
      return s.metreId && canSeeEstimates ? `/${c.locale}/admin/metres/${s.metreId}` : tabHref('etude', '#metres')
    case 'prices_confirm':
      return devis ? `${devis}#devis-provisional` : null
    case 'devis_submit':
    case 'devis_validate':
    case 'devis_rework':
      return devis
    case 'offer_send':
      return devis && c.has('citizens.offer') ? `${devis}/offre` : devis
    case 'client_answer':
    case 'offer_rework':
      return tabHref('etude', '#offres')
    case 'contract_sign':
      return c.has('projects.file') ? `${here}/modifier` : tabHref('finance')
    case 'contract_amount':
      // المبلغ يتكتب في «عدّل البطاقة» بصلاحية العقد
      return c.has('projects.file') && c.has('projects.contract') ? `${here}/modifier#prj-contract` : tabHref('finance')
    case 'installments_plan':
      return tabHref('finance', '#echeancier')
    case 'site_start':
      // الحالة تتبدّل من «نظرة عامّة»
      return c.has('projects.status') ? `${here}?tab=resume#prj-status` : null
    case 'report_validate':
    case 'site_follow':
      return c.siteAccess ? `/${c.locale}/admin/chantiers/${c.projectId}` : tabHref('chantier')
    default:
      return null
  }
}
