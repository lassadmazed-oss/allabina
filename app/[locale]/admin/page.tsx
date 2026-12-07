import Link from 'next/link'
import Icon from '@/components/Icon'
import { SpaceIcon } from '@/components/SpaceIcon'
import SubmitOnChange from '@/components/SubmitOnChange'
import { Kpi, NextBanner, Tag, type KpiTone } from '@/components/EspAdminParts'
import { btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { adminRoleOf } from '@/lib/esp-admin'
import { prospectsFollow } from '@/lib/esp-admin-queries'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import { tunisToday } from '@/lib/sites'
import { BUCKETS, TEAMS, todayBoard, type Bucket, type Team, type TodayTask } from '@/lib/today-queue'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: espAdmin(toLocale((await params).locale)).doors.today }
}

// لغة التصميم (الدفعة 5): للمصادقة قرص أصفر، يلزم يتعمل قرص فحمي بأيقونة صفراء، والانتظار قرص ورقي
const BUCKET_TILE: Record<Bucket, string> = {
  review: 'bg-gold-light text-ink',
  todo: 'bg-ink text-gold-light',
  wait: 'bg-ground text-muted',
}
const BUCKET_TAG: Record<Bucket, KpiTone> = { review: 'gold', todo: 'warn', wait: 'gray' }

/**
 * «اليوم» كيما «استوديو التصميم» (صاحب المشروع، 07/12/2026، A1): بلا زحمة — فوق «الخطوة الجاية اليوم» بجملة حسب
 * الدور (المدير · الكوميرسيال · رئيس الحضيرة) وزرّ ولّا زوز؛ تحتها ثلاث عدّادات برك (ملفّات تستنّى ديفي · ورشات في
 * التنفيذ · شركاء في المتابعة)؛ ومن بعد «جدول مهام اليوم»: الملف · المسؤول · الحالة · الخطوة الجاية، وكلّ سطر بزرّ
 * واحد يهزّك للخدمة — فيه خلاص السبت والشركاء اللي جا وقتهم. الفرز ومنظور الفريق قعدو.
 * قبل (V3، 02/12/2026) كان فمّا مسار روابط، بطاقة فحمية بالعدد، والأرقام القديمة مطويّة — تنحّاو، الأرقام في صفحاتها.
 */
export default async function TodayPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ f?: string; v?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const y = t.admin3.today
  const e = espAdmin(locale)
  const o = e.today
  const session = await requireStaff(locale)
  const has = (p: string) => session.permissions.has(p)
  const base = `/${locale}/admin`
  const role = adminRoleOf(has)
  const today = tunisToday()

  const [board, follow] = await Promise.all([todayBoard(session, t, locale), has('suppliers.read') ? prospectsFollow() : Promise.resolve(null)])
  const tasks = board.tasks

  // «منظور الفريق»: الفرق اللي عندها سطور عند صاحب الحساب برك — كلّ واحد يشوف فريقو
  const teams = TEAMS.filter((team) => tasks.some((x) => x.team === team))
  const view: Team | 'all' = teams.includes(sp.v as Team) ? (sp.v as Team) : 'all'
  const inView = view === 'all' ? tasks : tasks.filter((x) => x.team === view)
  const counts = { all: inView.length, todo: 0, review: 0, wait: 0 } as Record<Bucket | 'all', number>
  for (const x of inView) counts[x.bucket]++
  const bucket: Bucket | 'all' = (BUCKETS as readonly string[]).includes(sp.f ?? '') ? (sp.f as Bucket) : 'all'
  const shown = bucket === 'all' ? inView : inView.filter((x) => x.bucket === bucket)
  const hrefOf = (f: Bucket | 'all') => {
    const q = new URLSearchParams()
    if (f !== 'all') q.set('f', f)
    if (view !== 'all') q.set('v', view)
    const s = q.toString()
    return s ? `${base}?${s}#today-list` : `${base}#today-list`
  }

  // ── «الخطوة الجاية اليوم»: شنوّة يستنّى، بالأرقام، وزرّ الدور ──
  const n = (v: number) => String(v)
  const report = board.sites?.first && (board.sites.first.todayStatus === null || board.sites.first.todayStatus === 'draft') ? board.sites.first : null
  const review = tasks.filter((x) => x.bucket === 'review').reduce((sum, x) => sum + (x.n ?? 1), 0)
  const parts: string[] = []
  if (role === 'chief' && report) parts.push(fill(o.parts.report, { site: report.name }))
  if (role === 'director' && review > 0) parts.push(fill(o.parts.validate, { n: n(review) }))
  if (board.awaiting) parts.push(fill(o.parts.files, { n: n(board.awaiting) }))
  if (board.pay.length > 0) parts.push(fill(o.parts.pay, { n: n(board.pay.length) }))
  if (board.prospects.length > 0) parts.push(fill(o.parts.partners, { n: n(board.prospects.length) }))

  const pitch = has('suppliers.read') && role !== 'chief' ? { href: `${base}/prospection/presentation`, label: o.btn.pitch } : null
  const pay = board.pay[0] ? { href: `${base}/chantiers/${board.pay[0].id}/khlas`, label: o.btn.pay } : null
  const todayReport = report ? { href: `${base}/chantiers/${report.id}/rapport/${today}`, label: o.btn.report } : null
  // الزرّ الأصفر للدور: الكوميرسيال والمدير العرض، الشاف تقرير اليوم؛ والثاني فحمي (خلاص السبت)
  const gold = role === 'chief' ? (todayReport ?? pay) : (pitch ?? todayReport)
  const dark = pay && pay !== gold ? pay : null

  // ── العدّادات الثلاثة ──
  const kpis: { id: string; label: string; value: number; href: string; badge: { tone: KpiTone; text: string } }[] = []
  if (board.awaiting !== null) {
    kpis.push({ id: 'kpi-files', label: o.kpi.files, value: board.awaiting, href: `${base}/projets`, badge: board.awaiting > 0 ? { tone: 'bad', text: o.kpi.filesUrgent } : { tone: 'ok', text: o.kpi.filesNone } })
  }
  if (board.sites) {
    const s = board.sites
    kpis.push({
      id: 'kpi-sites',
      label: o.kpi.sites,
      value: s.active,
      href: `${base}/chantiers`,
      badge: s.active === 0 ? { tone: 'gray', text: o.kpi.sitesNone } : s.noReport > 0 ? { tone: 'warn', text: fill(o.kpi.sitesNoReport, { n: n(s.noReport) }) } : { tone: 'ok', text: o.kpi.sitesAll },
    })
  }
  if (follow) {
    kpis.push({ id: 'kpi-partners', label: o.kpi.partners, value: follow.follow, href: `${base}/prospection`, badge: follow.near > 0 ? { tone: 'gold', text: fill(o.kpi.partnersNear, { n: n(follow.near) }) } : { tone: 'gray', text: o.kpi.partnersNone } })
  }

  return (
    <>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {/* التصميم: لبنة صفراء صغيرة فوق العنوان (.brick) */}
          <span className="mb-3 block h-[9px] w-4 rounded-[2px] bg-gold-light" aria-hidden="true" />
          <h1 className="display text-3xl font-extrabold text-ink sm:text-4xl">{e.doors.today}</h1>
          <p className="mt-2 max-w-[72ch] text-muted">{y.lede}</p>
        </div>
        {teams.length > 1 && (
          <form id="today-view" className="grid min-w-44 gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
            <label htmlFor="today-view-select">{y.view}</label>
            {bucket !== 'all' && <input type="hidden" name="f" value={bucket} />}
            <SubmitOnChange id="today-view-select" name="v" defaultValue={view} label={y.view} submitLabel={y.viewSave} className="ui-input h-11 font-semibold">
              <option value="all">{y.teams.all}</option>
              {teams.map((team) => (
                <option key={team} value={team}>
                  {y.teams[team]}
                </option>
              ))}
            </SubmitOnChange>
          </form>
        )}
      </header>

      {/* ── A1 · «الخطوة الجاية اليوم» حسب الدور ── */}
      <NextBanner id="today-next" kicker={`${o.kicker} · ${e.roles[role]}`} title={parts.length > 0 ? parts.join(' · ') : o.parts.nothing} lead={o.lead[role]}>
        {gold && (
          <Link id="today-next-gold" href={gold.href} className={`${btnGold} ${btnSmall}`}>
            {gold.label}
          </Link>
        )}
        {dark && (
          <Link id="today-next-dark" href={dark.href} className={`${btnPrimary} ${btnSmall}`}>
            {dark.label}
          </Link>
        )}
      </NextBanner>

      {/* ── ثلاث عدّادات مهمّة برك ── */}
      {kpis.length > 0 && (
        <div id="today-kpis" className="mb-4 grid grid-cols-1 gap-2.5 sm:gap-3 @md:grid-cols-3">
          {kpis.map((k) => (
            <Kpi key={k.id} id={k.id} label={k.label} value={formatNumber(k.value)} href={k.href} badge={k.badge} />
          ))}
        </div>
      )}

      {/* ── جدول مهام اليوم ── */}
      <section id="today-list" className="scroll-mt-24 overflow-hidden rounded-[22px] border border-line bg-surface">
        <div className="px-4 pt-4 pb-2.5 sm:px-5">
          <h2 className="text-lg font-extrabold text-ink">{o.table.title}</h2>
        </div>
        <nav aria-label={y.filters} className="border-b border-line px-4 pb-3.5 sm:px-5">
          <ul id="today-buckets" className="flex flex-wrap gap-1.5">
            {(['all', ...BUCKETS] as const).map((k) => {
              const on = k === bucket
              return (
                <li key={k}>
                  <Link
                    href={hrefOf(k)}
                    aria-current={on ? 'page' : undefined}
                    data-bucket={k}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-full border-[1.5px] ps-4 pe-2 font-display text-sm font-medium transition ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink'}`}
                  >
                    {y.buckets[k]}
                    <span className={`num min-w-6 rounded-full px-1.5 text-center text-xs font-bold ${on ? 'bg-gold-light text-ink' : 'bg-ground text-ink-soft'}`}>{formatNumber(counts[k])}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        {shown.length === 0 ? (
          <p className="flex items-center gap-2.5 px-4 py-6 text-muted">
            <SpaceIcon name="star" size={28} />
            {y.empty}
          </p>
        ) : (
          // جدول على الحاسوب، وعلى التليفون كلّ سطر بطاقة (نفس الخانات)
          <table id="today-tasks" className="block w-full border-collapse @3xl:table">
            <thead className="hidden @3xl:table-header-group">
              <tr>
                <th className="ui-th">{o.table.file}</th>
                <th className="ui-th">{o.table.who}</th>
                <th className="ui-th">{o.table.state}</th>
                <th className="ui-th text-end">{o.table.next}</th>
              </tr>
            </thead>
            <tbody className="block @3xl:table-row-group">
              {shown.map((x) => (
                <TaskRow key={x.key} x={x} since={y.since} state={y.buckets[x.bucket]} />
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

/** سطر في جدول مهام اليوم: الملف (شنوّة وعلاش)، المسؤول، الحالة، وزرّ واحد */
function TaskRow({ x, since, state }: { x: TodayTask; since: string; state: string }) {
  const button = x.bucket === 'review' ? btnGold : x.bucket === 'todo' ? btnPrimary : btnGhost
  return (
    <tr
      data-task={x.key}
      data-bucket={x.bucket}
      data-team={x.team}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 border-t border-line px-4 py-3.5 transition first:border-t-0 hover:bg-[#fbf8ef] @3xl:table-row @3xl:p-0"
    >
      <td className="ui-td col-span-2 block border-0 p-0 @3xl:table-cell @3xl:border-b @3xl:px-4 @3xl:py-3 @3xl:align-middle">
        <div className="flex items-start gap-3">
          <span className={`grid size-10 shrink-0 place-items-center rounded-full ${BUCKET_TILE[x.bucket]}`}>
            <Icon name={x.icon} className="size-5" />
          </span>
          <div className="min-w-0">
            <strong className="block text-base leading-6 font-bold text-ink">
              {x.title}
              {x.n !== null && <span className="num ms-2 rounded-full bg-gold-light px-2 text-sm font-bold text-ink">{formatNumber(x.n)}</span>}
            </strong>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-6 text-muted">
              {x.ref && <span className="num rounded-full bg-ground px-2 py-0.5 font-display text-xs font-medium text-ink-soft">{ltr(x.ref)}</span>}
              {x.reason && <span className="min-w-0">{x.reason}</span>}
            </p>
          </div>
        </div>
      </td>
      <td className="ui-td block border-0 p-0 text-sm text-ink-soft @3xl:table-cell @3xl:border-b @3xl:px-3 @3xl:py-3 @3xl:align-middle">{x.who}</td>
      <td className="ui-td block border-0 p-0 text-end @3xl:table-cell @3xl:border-b @3xl:px-3 @3xl:py-3 @3xl:text-start @3xl:align-middle">
        <Tag tone={BUCKET_TAG[x.bucket]}>{state}</Tag>
        {x.since && (
          <small className="mt-1 block text-xs text-muted">
            {since} <span className="num">{formatDate(x.since)}</span>
          </small>
        )}
      </td>
      <td className="ui-td col-span-2 block border-0 p-0 @3xl:table-cell @3xl:border-b @3xl:px-4 @3xl:py-3 @3xl:text-end @3xl:align-middle">
        <Link href={x.href} className={`${button} ${btnSmall} whitespace-nowrap`}>
          {x.cta}
        </Link>
      </td>
    </tr>
  )
}
