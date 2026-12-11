import Link from 'next/link'
import PrintButton from '@/components/PrintButton'
import { sendWeeklyReportAction } from '@/lib/actions/weekly-report'
import { PageHead } from '@/components/admin/kit'
import { Pill, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import '@/styles/v4/admin-compact-partners.css'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { SUPPLIER_CATEGORIES } from '@/lib/partners'
import { getLinkedPartners, getProspects, getReportLogs, getStaffNames } from '@/lib/prospect-queries'
import { ALTERNATES, PLAN_GOALS, REPORT_STAGES, inGovernorate, nextWeek, previousWeek, weekBounds, weekReport } from '@/lib/prospect-report'
import { STAGE_TONE, activationOf, isProspectStatus, weekStart, type ActivationItem } from '@/lib/prospects'
import { getPartnerActivity } from '@/lib/mission-queries'
import { activeReason } from '@/lib/missions'
import { getGovernorates } from '@/lib/queries'
import { isIsoDate, tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).prospects.report.title }
}

/**
 * تقرير الجمعة (الـCRM، الدفعة الثانية، 25/11/2026): «قدّاش اتصلنا، قدّاش فعّلنا، وين وقفوا الباقي، وشنوّة مازال ناقص
 * باش نخدموا أول مشروع». أسبوع من الاثنين للأحد، وولاية كي تحبّ (صفاقس أوّلاً). للفريق اللي يشوف الشركاء.
 * الصفحة برك: ما يتبعثش بالإيميل في الدفعة هاذي.
 * Admin compact (owner 08/12/2026, part B): no lede; the week on the title's line; the week arrows and the governorate on
 * one row; the two rows of numbers first, in small tiles; the team, where the others stopped and what is missing each
 * folded behind one line with its count (opened when printing).
 */
export default async function ProspectReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ semaine?: string; wilaya?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.prospects
  const r = p.report
  const today = tunisToday()
  const current = weekStart(today)
  const monday = sp.semaine && isIsoDate(sp.semaine) ? weekStart(sp.semaine) : current
  const wilaya = sp.wilaya && /^\d{2}$/.test(sp.wilaya) ? sp.wilaya : null
  const { from, to } = weekBounds(monday)

  // speed (11/12/2026): the week's reads need no session: they start with the session check (a refused session drops
  // them), each as soon as what it needs is there (before: one after the other). Same reads, same report.
  const week = started(
    Promise.all([getProspects(), getGovernorates(), getReportLogs(from, to)]).then(([everyone, governorates, logs]) => ({
      governorates,
      logs,
      prospects: everyone.filter((x) => inGovernorate(x, wilaya)),
    })),
  )
  const reportRead = started(
    week.then(async ({ prospects, logs }) => {
      const linked = prospects.filter((x) => x.supplier_id && x.status !== 'active' && x.status !== 'refused').map((x) => ({ id: x.id, supplier_id: x.supplier_id as string }))
      const partners = await getLinkedPartners(linked)
      const activation = new Map<string, ActivationItem[]>([...partners].map(([id, partner]) => [id, activationOf(partner)]))
      const report = weekReport({ prospects, logs, activation, categories: SUPPLIER_CATEGORIES, today })
      const names = await getStaffNames([...report.agents.keys()])
      return { report, names }
    }),
  )
  // «النشط جاوب على طلب سعر أو تعامل مع مهمة فعلية»: من المفعّلين
  const activityRead = started(
    week.then(({ prospects }) => {
      const activeLinked = prospects.filter((x) => x.status === 'active' && x.supplier_id)
      return getPartnerActivity(activeLinked.map((x) => x.supplier_id as string)).then((activity) => ({ activeLinked, activity }))
    }),
  )
  const session = await requireStaff(locale, 'suppliers.read')
  const [{ governorates, prospects }, { report, names }, { activeLinked, activity }] = await Promise.all([week, reportRead, activityRead])
  const activeCount = activeLinked.filter((x) => activeReason(x.trade, activity.get(x.supplier_id as string) ?? { quotes: 0, missions: 0 })).length

  const path = `/${locale}/admin/prospection`
  const self = (over: { semaine?: string; wilaya?: string | null }) => {
    const q = new URLSearchParams()
    const week = over.semaine ?? monday
    if (week !== current) q.set('semaine', week)
    const w = over.wilaya === undefined ? wilaya : over.wilaya
    if (w) q.set('wilaya', w)
    const s = q.toString()
    return `${path}/rapport${s ? `?${s}` : ''}`
  }
  const n = (v: number) => <span className="num">{formatQuantity(v)}</span>
  const tile = (id: string, label: string, value: number, tone = 'text-brand') => (
    <li key={id} id={id} className="rounded-xl border border-line bg-surface px-2.5 py-1.5">
      <p className={`num display text-lg leading-6 font-bold ${tone}`}>{formatQuantity(value)}</p>
      <p className="text-[11px] leading-4 text-muted">{label}</p>
    </li>
  )
  const card = (ref: string, name: string) => (
    <Link href={`${path}/${ref}`} className="underline underline-offset-4">
      <bdi>{name}</bdi>
    </Link>
  )
  const agents = [...report.agents.entries()].sort((a, b) => b[1].contacts - a[1].contacts)
  const blockers = Object.entries(report.blockers).sort((a, b) => b[1] - a[1])
  const lastDay = new Date(Date.parse(`${to}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)

  const shortCount = report.coverage.filter((c) => c.active < ALTERNATES).length
  const period = (
    <span id="report-period">
      {r.weekOf} <span className="num">{formatDate(from)}</span> {r.to} <span className="num">{formatDate(lastDay)}</span>
      {wilaya && <> · {nameOf(locale, governorates.find((g) => g.code === wilaya))}</>}
    </span>
  )

  return (
    <>
      <PageHead
        title={r.title}
        sub={period}
        back={{ href: `/${locale}/admin/fournisseurs`, label: t.v4adminAreas.board.title }}
        action={
          <div className="no-print flex flex-wrap gap-2">
            {/* تقرير الجمعة بالإيميل للمدير العامّ (الدفعة الخامسة): يخرج وحدو، والزرّ للتجربة ولّا كي يستحقّو قبل */}
            {session.permissions.has('suppliers.followup') && (
              <form action={sendWeeklyReportAction}>
                <input type="hidden" name="locale" value={locale} />
                <button id="weekly-send" type="submit" title={r.sendHint} className={`${btnGhost} ${btnSmall}`}>
                  {r.sendNow}
                </button>
              </form>
            )}
            <PrintButton label={r.print} className={`${btnGhost} ${btnSmall}`} />
          </div>
        }
      >
        <nav id="report-week" className="no-print flex flex-wrap items-center gap-2">
          <Link href={self({ semaine: previousWeek(monday) })} className={`${btnGhost} ${btnSmall}`}>
            {r.prev}
          </Link>
          {monday !== current && (
            <Link href={self({ semaine: current })} className={`${btnGhost} ${btnSmall}`}>
              {r.current}
            </Link>
          )}
          {monday < current && (
            <Link href={self({ semaine: nextWeek(monday) })} className={`${btnGhost} ${btnSmall}`}>
              {r.next}
            </Link>
          )}
          <form method="get" action={`${path}/rapport`} className="ms-auto flex items-center gap-2">
            {monday !== current && <input type="hidden" name="semaine" value={monday} />}
            <select id="report-wilaya" name="wilaya" defaultValue={wilaya ?? ''} aria-label={r.governorate} className="ui-input w-auto">
              <option value="">{r.allGovernorates}</option>
              {governorates.map((g) => (
                <option key={g.code} value={g.code}>
                  {nameOf(locale, g)}
                </option>
              ))}
            </select>
            <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
              {p.filters.apply}
            </button>
          </form>
        </nav>
      </PageHead>

      <div className="grid gap-2.5">
        {/* ── قدّاش اتصلنا ── */}
        <section aria-label={r.contacted.title}>
          <h2 className="mb-1 text-xs font-bold text-ink-soft">{r.contacted.title}</h2>
          <ul id="report-contacted" className="grid grid-cols-4 gap-1.5 @3xl:grid-cols-7">
            {tile('rc-contacts', r.contacted.contacts, report.contacts)}
            {tile('rc-reached', r.contacted.reached, report.reached)}
            {tile('rc-noanswer', r.contacted.noAnswer, report.noAnswer, 'text-ink-soft')}
            {tile('rc-visits', r.contacted.visits, report.visits)}
            {tile('rc-qualified', r.contacted.qualified, report.qualified)}
            {tile('rc-meetings', r.contacted.meetings, report.meetings)}
            {tile('rc-refused', r.contacted.refused, report.refused, report.refused > 0 ? 'text-bad' : 'text-ink-soft')}
          </ul>
        </section>

        {/* ── قدّاش فعّلنا ── */}
        <section aria-label={r.activated.title}>
          <h2 className="mb-1 text-xs font-bold text-ink-soft">{r.activated.title}</h2>
          <ul id="report-activated" className="grid grid-cols-3 gap-1.5 @3xl:grid-cols-6">
            {tile('ra-week', r.activated.week, report.activated, 'text-ok')}
            <li id="ra-suppliers" className="rounded-xl border border-line bg-surface px-2.5 py-1.5">
              <p className="num display text-lg leading-6 font-bold text-brand">
                {formatQuantity(report.active.suppliers)} <span className="text-xs font-normal text-muted">/ {formatQuantity(PLAN_GOALS.suppliers)}</span>
              </p>
              <p className="text-[11px] leading-4 text-muted">
                {r.activated.suppliers} · {r.activated.goal}
              </p>
            </li>
            <li id="ra-architects" className="rounded-xl border border-line bg-surface px-2.5 py-1.5">
              <p className="num display text-lg leading-6 font-bold text-brand">
                {formatQuantity(report.active.architects)} <span className="text-xs font-normal text-muted">/ {formatQuantity(PLAN_GOALS.architects)}</span>
              </p>
              <p className="text-[11px] leading-4 text-muted">
                {r.activated.architects} · {r.activated.goal}
              </p>
            </li>
            {tile('ra-interior', r.activated.interior, report.active.interior)}
            {tile('ra-active', r.activated.active, activeCount, 'text-ok')}
            {tile('ra-referrals', t.prospects.referral.week, prospects.filter((x) => x.referred_by && x.created_at >= `${from}T00:00:00` && x.created_at < `${to}T00:00:00`).length)}
          </ul>
        </section>

        <div className="ak-folds">
        {/* ── كلّ واحد من الفريق ── */}
        <details className="ak-fold akb-print-open">
          <summary>
            {r.agents.title} <span className="num text-muted">· {formatQuantity(agents.length)}</span>
          </summary>
          <div>
          {agents.length === 0 ? (
            <p className="text-sm text-muted">{r.agents.none}</p>
          ) : (
            <div className="overflow-x-auto">
              <table id="report-agents" className="w-full text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="py-1.5 text-start">{r.agents.name}</th>
                    <th className="py-1.5 text-end">{r.agents.contacts}</th>
                    <th className="py-1.5 text-end">{r.agents.reached}</th>
                    <th className="py-1.5 text-end">{r.agents.qualified}</th>
                    <th className="py-1.5 text-end">{r.agents.meetings}</th>
                    <th className="py-1.5 text-end">{r.agents.activated}</th>
                  </tr>
                </thead>
                <tbody>
                  {agents.map(([id, a]) => (
                    <tr key={id} className="border-t border-line">
                      <td className="py-1.5">{names.get(id) ?? '—'}</td>
                      <td className="py-1.5 text-end">{n(a.contacts)}</td>
                      <td className="py-1.5 text-end">{n(a.reached)}</td>
                      <td className="py-1.5 text-end">{n(a.qualified)}</td>
                      <td className="py-1.5 text-end">{n(a.meetings)}</td>
                      <td className="py-1.5 text-end font-semibold text-ok">{n(a.activated)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </details>

        {/* ── وين وقفوا الباقي ── */}
        <details className="ak-fold akb-print-open">
          <summary>
            {r.stopped.title} <span className="num text-muted">· {formatQuantity(report.stalled.length)}</span>
          </summary>
          <div>
          <h3 className="text-xs font-semibold text-ink-soft">{r.stopped.stages}</h3>
          <ol id="report-stages" className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {REPORT_STAGES.map((s) => (
              <li key={s}>
                <Pill tone={STAGE_TONE[s]}>
                  {p.statuses[s]} <span className="num ms-1 opacity-75">{formatQuantity(report.stages[s] ?? 0)}</span>
                </Pill>
              </li>
            ))}
            <li>
              <Pill tone={report.overdue > 0 ? 'red' : 'gray'}>
                {r.stopped.overdue} <span className="num ms-1 opacity-75">{formatQuantity(report.overdue)}</span>
              </Pill>
            </li>
          </ol>

          <h3 className="mt-4 text-xs font-semibold text-ink-soft">{r.stopped.blockers}</h3>
          {blockers.length === 0 ? (
            <p className="mt-1 text-sm text-muted">{r.stopped.noBlockers}</p>
          ) : (
            <ul id="report-blockers" className="mt-1 grid gap-0.5 text-sm">
              {blockers.map(([key, count]) => (
                <li key={key}>
                  <span className="num font-semibold text-warn">{formatQuantity(count)}</span> · {p.activation.items[key as keyof typeof p.activation.items]}
                </li>
              ))}
            </ul>
          )}

          <h3 className="mt-4 text-xs font-semibold text-ink-soft">{r.stopped.stalled}</h3>
          {report.stalled.length === 0 ? (
            <p className="mt-1 text-sm text-muted">{r.stopped.noStalled}</p>
          ) : (
            <ul id="report-stalled" className="mt-1 grid gap-1 text-sm">
              {report.stalled.slice(0, 40).map((x) => (
                <li key={x.ref}>
                  {card(x.ref, x.company_name)} <span className="num text-xs text-muted">{ltr(x.ref)}</span> · {isProspectStatus(x.status) ? p.statuses[x.status] : x.status} ·{' '}
                  <span className="num">{formatQuantity(x.days)}</span> {r.stopped.days}
                  {x.missing.length > 0 && <span className="text-xs text-warn"> · {x.missing.map((k) => p.activation.items[k]).join('، ')}</span>}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-ink-soft">{r.stopped.refusals}</h3>
              {report.refusals.length === 0 ? (
                <p className="mt-1 text-sm text-muted">{r.stopped.noRefusals}</p>
              ) : (
                <ul id="report-refusals" className="mt-1 grid gap-1 text-sm">
                  {report.refusals.map((x) => (
                    <li key={x.ref}>
                      {card(x.ref, x.company_name)} · <span dir="auto">{x.reason ?? r.stopped.noReason}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="text-xs font-semibold text-ink-soft">{r.stopped.comingBack}</h3>
              {report.comingBack.length === 0 ? (
                <p className="mt-1 text-sm text-muted">{r.stopped.noComingBack}</p>
              ) : (
                <ul id="report-coming-back" className="mt-1 grid gap-1 text-sm">
                  {report.comingBack.map((x) => (
                    <li key={x.ref}>
                      {card(x.ref, x.company_name)} · <span className="num">{formatDate(x.on)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          </div>
        </details>

        {/* ── شنوّة مازال ناقص ── */}
        <details className="ak-fold akb-print-open">
          <summary>
            {r.missing.title} <span className="num text-muted">· {formatQuantity(shortCount)}</span>
          </summary>
          <div>
          <p className="mb-1 text-xs text-muted">{r.missing.hint}</p>
          <div className="overflow-x-auto">
            <table id="report-coverage" className="w-full text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1.5 text-start">{r.missing.category}</th>
                  <th className="py-1.5 text-end">{r.missing.active}</th>
                  <th className="py-1.5 text-end">{r.missing.inProgress}</th>
                  <th className="py-1.5 text-end" />
                </tr>
              </thead>
              <tbody>
                {report.coverage.map((c) => (
                  <tr key={c.trade} data-short={c.active < ALTERNATES ? '1' : '0'} className="border-t border-line">
                    <td className="py-1.5">{t.partners.trades[c.trade as keyof typeof t.partners.trades] ?? c.trade}</td>
                    <td className="py-1.5 text-end">{n(c.active)}</td>
                    <td className="py-1.5 text-end">{n(c.inProgress)}</td>
                    <td className="py-1.5 text-end text-xs">{c.active < ALTERNATES ? <span className="font-semibold text-bad">{r.missing.short}</span> : <span className="text-ok">{r.missing.enough}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        </details>
        </div>
      </div>
    </>
  )
}
