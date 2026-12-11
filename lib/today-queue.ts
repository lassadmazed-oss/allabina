import 'server-only'
import type { IconName } from '@/components/Icon'
import type { Session } from '@/lib/auth'
import { adminCounts } from '@/lib/admin-nav'
import { getOpenProjectsMoney } from '@/lib/gestion'
import type { Dict, Locale } from '@/lib/i18n'
import { fileTabsFor, nextHrefOf, withContractPriced, type FileStep, type NextAction } from '@/lib/project-file'
import { FILE_EMBED, fileEmbedFilters, getFileStepsOf, type FileEmbed } from '@/lib/project-file-queries'
import { getSites } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { awaitsDevis } from '@/lib/esp-admin'
import { dueProspects, payReadySites, type DueProspect, type PayReady } from '@/lib/esp-admin-queries'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import { formatDate } from '@/lib/format'
import { partnersOffice, seesPartnerMoney } from '@/lib/partner-office'

/**
 * «اليوم» (النموذج V3، صاحب المشروع، 02/12/2026): قائمة خدمة وحدة — كلّ سطر شنوّة يلزم يتعمل، علاش، المرجع، شكون،
 * وزرّ واحد يحلّ الشاشة. ثلاث حالات: يلزم يتعمل · للمصادقة · في الانتظار.
 *
 * المصادر موجودة قبل: الخطوة الجاية متاع كلّ ملفّ (lib/project-file.ts)، الأرقام اللي كانت في «شنوّة لازم تعمل توّا»،
 * وحضائر صاحب الحساب. كلّ سطر يطلع كان صاحب الحساب يحقّلو يعمل الخدمة هاذيكا — «كلّ شيف يشوف فريقو»: رئيس الحضيرة
 * يشوف حضائر فريقو برك (getSites)، والمالية تشوف خدمة المالية.
 */

export const BUCKETS = ['todo', 'review', 'wait'] as const
export type Bucket = (typeof BUCKETS)[number]
export const TEAMS = ['clients', 'study', 'field', 'finance', 'partners', 'media', 'admin'] as const
export type Team = (typeof TEAMS)[number]

export type TodayTask = {
  key: string
  bucket: Bucket
  team: Team
  icon: IconName
  title: string
  /** علاش: اسم المشروع، ولّا جملة */
  reason: string | null
  ref: string | null
  /** شكون: المسؤول متاع الخطوة (projectFile.who)، وإلّا الفريق */
  who: string
  since: string | null
  n: number | null
  href: string
  cta: string
  /** a file line: its next step (lets «توّا» say it in ≤ 3 words) */
  step?: NextAction
}

type Has = (p: string) => boolean

/** الخطوة الجاية متاع الملف ← الحالة، الفريق، والصلاحية اللي تعملها. الحظيرة تجي من حضائر صاحب الحساب */
const STEP: Record<NextAction, { bucket: Bucket; team: Team; can: (has: Has) => boolean } | null> = {
  metre_start: { bucket: 'todo', team: 'study', can: (h) => h('estimates.metre') || h('estimates.prepare') },
  metre_finish: { bucket: 'todo', team: 'study', can: (h) => h('estimates.metre') || h('estimates.prepare') },
  devis_make: { bucket: 'todo', team: 'study', can: (h) => h('estimates.prepare') },
  prices_confirm: { bucket: 'todo', team: 'finance', can: (h) => h('estimates.prices') },
  devis_submit: { bucket: 'todo', team: 'study', can: (h) => h('estimates.prepare') || h('estimates.metre') || h('estimates.prices') },
  devis_validate: { bucket: 'review', team: 'admin', can: (h) => h('estimates.validate') },
  devis_rework: { bucket: 'todo', team: 'study', can: (h) => h('estimates.prepare') },
  offer_send: { bucket: 'todo', team: 'clients', can: (h) => h('citizens.offer') },
  client_answer: { bucket: 'wait', team: 'clients', can: (h) => h('citizens.read') || h('estimates.read') },
  offer_rework: { bucket: 'todo', team: 'study', can: (h) => h('estimates.prepare') },
  contract_sign: { bucket: 'todo', team: 'clients', can: (h) => h('projects.file') },
  contract_amount: { bucket: 'todo', team: 'clients', can: (h) => h('projects.file') && h('projects.contract') },
  installments_plan: { bucket: 'todo', team: 'finance', can: (h) => h('projects.file') },
  site_start: { bucket: 'todo', team: 'field', can: (h) => h('projects.status') },
  report_validate: null,
  site_follow: null,
}

const ICON: Record<Bucket, IconName> = { todo: 'file', review: 'check', wait: 'clock' }

/**
 * «اليوم» كيما «استوديو التصميم» (07/12/2026، A1): نفس قائمة الخدمة، وزيدة العدّادات الثلاثة (ملفّات تستنّى ديفي ·
 * ورشات في التنفيذ · الشركاء) وسطور خلاص السبت والشركاء اللي جا وقت متابعتهم — من نفس القراءات، في نفس الموجة.
 */
export type TodayBoard = {
  tasks: TodayTask[]
  /** ملفّات تستنّى ديفي (null = ما يشوفش الملفّات) */
  awaiting: number | null
  /** الورشات الجارية اللي يدخلها، وكم منها بلا تقرير اليوم (null = ما يدخلش الورشات) */
  sites: { active: number; noReport: number; first: { id: string; name: string; todayStatus: string | null } | null } | null
  pay: PayReady[]
  prospects: DueProspect[]
}

/** «اليوم» القديم: قائمة الخدمة برك */
export async function todayTasks(session: Session, t: Dict, locale: Locale): Promise<TodayTask[]> {
  return (await todayBoard(session, t, locale)).tasks
}

export async function todayBoard(session: Session, t: Dict, locale: Locale): Promise<TodayBoard> {
  const has: Has = (p) => session.permissions.has(p)
  const base = `/${locale}/admin`
  const d = t.dashboard
  const y = t.admin3.today
  const f = t.projectFile
  const when = <T,>(ok: boolean, read: () => Promise<T>, none: T): Promise<T> => (ok ? read() : Promise.resolve(none))
  const today = tunisToday()

  // المشاريع ومعطيات ملفّاتها في طلب واحد (السرعة، 09/12/2026، «الإدارة بطيئة برشا»: كانت القائمة، ثمّ رحلة لمعطيات
  // الملفّات، ثمّ رحلة لآخر تقرير — توّا الطلب هذا، ورحلة وحدة زايدة كان فمّا ديفي يستنّى تأكيد الأسوام)
  const projectsRead = when(
    has('projects.read'),
    async () =>
      ((
        await fileEmbedFilters(
          sb()
            .from('projects')
            .select(`id, ref, name, status, created_at, contract_signed_on, contract_amount, ${FILE_EMBED}`)
            .is('deleted_at', null)
            .neq('status', 'archived')
        )
          .order('created_at', { ascending: false })
          .limit(200)
      ).data ?? []) as ({ id: string; ref: string; name: string; status: string; created_at: string; contract_signed_on: string | null; contract_amount: number | string | null } & FileEmbed)[],
    []
  )
  // الخطوة الجاية متاع كلّ ملفّ تبدا كي توصل قائمة المشاريع، موش كي يكمّل الكلّ (السرعة، 04/12/2026: كانت تستنّى
  // قائمة الحضائر — أربعة رحلات — وبعدها ثلاثة متاعها؛ توّا يمشيو مع بعضهم)
  const stepsRead = projectsRead.then((list) => (list.length > 0 ? getFileStepsOf(list.map(withContractPriced)) : new Map<string, FileStep>()))
  // خلاص السبت (A1): الورشات الجارية اللي يخلّص فيها (فريقها وعندو «الخلاص»، ولّا المكتب، ولّا الكلّ) — كي توصل الورشات
  const sitesRead = when(has('sites.work'), () => getSites(session, today), [])
  const payRead = sitesRead.then((list) =>
    payReadySites(
      list.filter((c) => !c.storyOnly && c.status === 'active' && ((c.member && has('sites.pay')) || has('expenses.pay') || has('sites.all'))),
      today
    )
  )
  // The menu's counters (speed, 09/12/2026): «توّا» and the menu's badges read the same cache entry (lib/admin-nav.ts
  // adminCounts, kept ADMIN_COUNTS_FOR_S = 20 s), so they always agree. Before, ~18 counters ran again here on every
  // «توّا», countByStage alone up to 1000 + 2000 + 5000 rows. Each condition below holds only where the menu's condition
  // for the counter of the same NAME holds too (tests/speed-today-counts.test.ts), so the cache has the number.
  const counts = adminCounts(session)

  const [projects, steps, sites, pay, prospects, stages, resets, housingToDecide, packs, pros, ads, articles, models, suppliersPending, purchases, needs, transports, money, estimates, prices, materialsPending, withoutReference, social, toSort] =
    await Promise.all([
      projectsRead,
      stepsRead,
      sitesRead,
      payRead,
      // الشركاء اللي جا وقت متابعتهم (A1 · A2): متاعي كان عندي، وإلّا الكلّ
      when(has('suppliers.read'), () => dueProspects(today, session.userId), []),
      when(has('citizens.read'), () => counts.then((c) => c.stages), null),
      when(has('citizens.read') && has('citizens.access'), () => counts.then((c) => c.resets), 0),
      when(has('citizens.decide'), () => countRows('housing_requests', (q) => q.eq('status', 'pending_decision')), 0),
      // the sales agent: the companies, not the money nor the partners' office (lib/partner-office.ts, 11/12/2026)
      when(has('suppliers.read') && seesPartnerMoney(session.permissions), () => counts.then((c) => c.followup), 0),
      when(has('suppliers.read') && partnersOffice(session.permissions), () => counts.then((c) => c.pros), 0),
      when(has('suppliers.read') && partnersOffice(session.permissions), () => counts.then((c) => c.adRequests), 0),
      when(has('suppliers.read') && has('suppliers.content'), () => counts.then((c) => c.articles), 0),
      when(has('citizens.read') && has('citizens.models'), () => counts.then((c) => c.proposals), 0),
      when(has('suppliers.approve'), () => countRows('suppliers', (q) => q.eq('status', 'pending')), 0),
      when(has('purchases.read') && has('purchases.validate'), () => counts.then((c) => c.requestsWaiting), 0),
      when(has('purchases.read') && has('purchases.needs'), () => counts.then((c) => c.needsWaiting), 0),
      when(has('purchases.read') && has('purchases.transport'), () => counts.then((c) => c.transportsWaiting), 0),
      when(has('budgets.read'), () => getOpenProjectsMoney(), []),
      // الديفيات اللي تستنّى المصادقة تجي من الملفات؛ لمن ما يشوفش الملفات، رقمها
      when(!has('projects.read') && has('estimates.read') && has('estimates.validate'), () => counts.then((c) => c.estimatesWaiting), 0),
      when(has('prices.read') && has('prices.validate'), () => counts.then((c) => c.pricesPending), 0),
      when(has('catalog.validate'), () => countRows('materials', (q) => q.eq('status', 'pending')), 0),
      when(has('prices.read'), () => countRows('material_overview', (q) => q.eq('status', 'validated').is('reference_amount', null)), 0),
      when(has('media.publish'), () => counts.then((c) => c.socialToDo), 0),
      when(has('media.publish'), () => counts.then((c) => c.toSort), 0),
    ])

  const out: TodayTask[] = []

  // ── الملفات: الخطوة الجاية متاع كلّ مشروع ──
  if (projects.length > 0) {
    const tabs = fileTabsFor(has)
    for (const p of projects) {
      const s = steps.get(p.id)
      if (!s?.next) continue
      const rule = STEP[s.next]
      if (!rule || !rule.can(has)) continue
      const href = nextHrefOf(s, { locale, projectId: p.id, tabs, has, siteAccess: false })
      const counted = s.next === 'prices_confirm' && s.count > 0 ? ` (${s.count} ${f.counts.prices_confirm})` : ''
      out.push({
        key: `file-${p.id}`,
        bucket: rule.bucket,
        team: rule.team,
        icon: rule.bucket === 'todo' ? 'file' : ICON[rule.bucket],
        title: f.actions[s.next],
        reason: `${p.name}${counted}`,
        ref: p.ref,
        who: s.who ? f.who[s.who] : y.teams[rule.team],
        since: s.since,
        n: null,
        href: href ?? `${base}/projets/${p.id}`,
        cta: href ? f.go[s.next] : y.openFile,
        step: s.next,
      })
    }
  }

  // ── الحضائر: حضائر فريقك (ولّا الكلّ لمن عندو «الحضائر كلّها») ──
  for (const c of sites) {
    if (c.storyOnly) continue
    const site = `${base}/chantiers/${c.id}`
    if (c.toValidate > 0) {
      out.push({ key: `validate-${c.id}`, bucket: 'review', team: 'admin', icon: 'check', title: y.siteValidate, reason: `${c.name} · ${y.siteValidateWhy}`, ref: c.ref, who: y.teams.admin, since: null, n: c.toValidate, href: site, cta: y.openSite })
    }
    if (c.member && c.status === 'active') {
      if (c.todayStatus === null || c.todayStatus === 'draft') {
        out.push({ key: `report-${c.id}`, bucket: 'todo', team: 'field', icon: 'helmet', title: y.siteReport, reason: `${c.name} · ${y.siteReportWhy}`, ref: c.ref, who: f.who.site, since: today, n: null, href: `${site}/rapport/${today}`, cta: y.open })
      } else if (c.todayStatus === 'submitted') {
        out.push({ key: `report-${c.id}`, bucket: 'wait', team: 'field', icon: 'clock', title: y.siteReportWait, reason: `${c.name} · ${y.siteReportWaitWhy}`, ref: c.ref, who: y.teams.admin, since: today, n: null, href: `${site}/rapport/${today}`, cta: y.open })
      }
    }
    if (c.myTasks > 0) {
      out.push({ key: `tasks-${c.id}`, bucket: 'todo', team: 'field', icon: 'helmet', title: y.siteTasks, reason: `${c.name} · ${y.siteTasksWhy}`, ref: c.ref, who: y.teams.field, since: null, n: c.myTasks, href: site, cta: y.openSite })
    }
    if (c.incoming > 0) {
      out.push({ key: `incoming-${c.id}`, bucket: 'todo', team: 'field', icon: 'basket', title: y.siteIncoming, reason: `${c.name} · ${y.siteIncomingWhy}`, ref: c.ref, who: y.teams.field, since: null, n: c.incoming, href: site, cta: y.openSite })
    }
  }

  // ── الأرقام اللي كانت في «شنوّة لازم تعمل توّا»: كلّ رقم سطر ──
  const count = (key: string, n: number, bucket: Bucket, team: Team, icon: IconName, title: string, href: string, reason: string | null = null) => {
    if (n > 0) out.push({ key, bucket, team, icon, title, reason, ref: null, who: y.teams[team], since: null, n, href, cta: y.open })
  }
  if (stages) {
    count('new', stages.new, 'todo', 'clients', 'file', d.todoNew, `${base}/suivi#stage-new`)
    count('accepted', stages.accepted, 'todo', 'clients', 'chat', d.todoAccepted, `${base}/reponses?f=accepted`)
    count('remarks', stages.remarks, 'todo', 'clients', 'chat', d.todoRemarks, `${base}/reponses?f=declined`)
  }
  count('resets', resets, 'todo', 'clients', 'user', d.resetRequests, `${base}/citoyens#resets`)
  count('decide', housingToDecide, 'review', 'admin', 'file', d.requestsToDecide, `${base}/demandes?status=pending_decision`)
  count('estimates', estimates, 'review', 'admin', 'calc', d.estimatesPending, `${base}/devis?status=pending_validation`)
  count('purchases', purchases, 'review', 'finance', 'basket', d.requestsPending, `${base}/achats?status=submitted`)
  count('needs', needs, 'todo', 'finance', 'basket', y.needs, `${base}/achats`)
  count('transports', transports, 'todo', 'finance', 'route', y.transports, `${base}/achats`)
  count('over', money.reduce((sum, p) => sum + p.totals.overLines, 0), 'review', 'finance', 'coins', d.overLots, `${base}/finances`)
  count('prices', prices, 'review', 'finance', 'coins', d.pricesPending, `${base}/prix`)
  count('materials', materialsPending, 'review', 'study', 'box', d.materialsPending, `${base}/materiaux?status=pending`)
  // V4 (07/12/2026): a partner waiting for activation is in countPackFollowup ('pending' / 'requested') AND in the
  // "suppliers waiting" line below — counted twice. The follow-up line keeps the others (pack requests, ends of subscription).
  count('packs', Math.max(0, packs - suppliersPending), 'todo', 'partners', 'star', d.todoPacks, `${base}/abonnements`)
  count('pros', pros, 'review', 'partners', 'helmet', d.todoPros, `${base}/candidatures`)
  count('ads', ads, 'todo', 'partners', 'megaphone', d.todoAds, `${base}/publicite`)
  count('articles', articles, 'review', 'partners', 'choices', d.todoArticles, `${base}/choix`)
  count('models', models, 'review', 'partners', 'home', d.todoModels, `${base}/modeles`)
  count('suppliers', suppliersPending, 'review', 'partners', 'store', d.suppliersPending, `${base}/fournisseurs?status=pending`)
  // المنشورات (صاحب المشروع، 02/12/2026: «يطلع سطر في اليوم»)
  count('social', social, 'review', 'media', 'megaphone', y.publications, `${base}/publications`, y.publicationsWhy)
  count('montage', toSort, 'todo', 'media', 'camera', y.montage, `${base}/montage`, y.montageWhy)
  count('noref', withoutReference, 'todo', 'finance', 'tag', d.withoutReference, `${base}/materiaux?ref=none`)

  // ── خلاص السبت (A1): ورشة بورشة، زرّ واحد يحلّ الخلاص ──
  const e = espAdmin(locale).today
  for (const c of pay) {
    out.push({ key: `pay-${c.id}`, bucket: 'todo', team: 'field', icon: 'coins', title: e.payTitle, reason: fill(e.payWhy, { site: c.name, n: String(c.workers), date: formatDate(c.saturday) }), ref: c.ref, who: f.who.site, since: null, n: c.workers, href: `${base}/chantiers/${c.id}/khlas`, cta: e.payGo })
  }

  // ── الشركاء (A1 · A2): الخطوة الجاية اليوم ولّا فاتت — خمسة، والباقي سطر واحد ──
  const st = t.prospects.statuses as Record<string, string>
  for (const p of prospects.slice(0, 5)) {
    out.push({
      key: `prospect-${p.id}`,
      bucket: 'todo',
      team: 'partners',
      icon: 'phone',
      title: p.company_name,
      reason: fill(e.partnerWhy, { stage: st[p.status] ?? p.status, next: p.next_step ?? e.noNext }),
      ref: p.ref,
      who: p.owner ?? y.teams.partners,
      since: p.next_step_on,
      n: null,
      href: `${base}/prospection/${encodeURIComponent(p.ref)}/pack`,
      cta: e.partnerGo,
    })
  }
  if (prospects.length > 5) {
    const more = prospects.length - 5
    out.push({ key: 'prospects-more', bucket: 'todo', team: 'partners', icon: 'phone', title: fill(e.partnersMore, { n: String(more) }), reason: null, ref: null, who: y.teams.partners, since: null, n: more, href: `${base}/prospection?retard=1`, cta: e.partnersMoreGo })
  }

  // للمصادقة أوّلاً، ثمّ اللي يلزم يتعمل، ثمّ اللي يستنّى؛ وفي كلّ حالة الأقدم فوق
  const rank: Record<Bucket, number> = { review: 0, todo: 1, wait: 2 }
  const tasks = out
    .map((task, i) => ({ task, i }))
    .sort((a, b) => rank[a.task.bucket] - rank[b.task.bucket] || (a.task.since ?? '9').localeCompare(b.task.since ?? '9') || a.i - b.i)
    .map((x) => x.task)

  // ── العدّادات الثلاثة (A1): نفس القراءات ──
  const awaiting = has('projects.read') ? projects.filter((p) => awaitsDevis(steps.get(p.id)?.next ?? null)).length : null
  const running = sites.filter((c) => !c.storyOnly && c.status === 'active')
  const mineFirst = running.find((c) => c.member) ?? null
  return {
    tasks,
    awaiting,
    sites: has('sites.work') ? { active: running.length, noReport: running.filter((c) => c.todayStatus === null).length, first: mineFirst ? { id: mineFirst.id, name: mineFirst.name, todayStatus: mineFirst.todayStatus } : null } : null,
    pay,
    prospects,
  }
}

/** منشئ فلتر PostgREST — بلا أنواع مولَّدة للقاعدة بعد، فنوعه مفتوح */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Filter = any

async function countRows(table: string, filter: (q: Filter) => Filter): Promise<number> {
  const { count } = await filter(sb().from(table).select('id', { count: 'exact', head: true }))
  return count ?? 0
}
