import Link from 'next/link'
import AddProspectForm from '@/components/AddProspectForm'
import { Banner, Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { TRADES, isTrade, phoneLabel } from '@/lib/partners'
import { getProspectOwners, getProspects, getWeekActivity } from '@/lib/prospect-queries'
import {
  ENDINGS,
  GROUP_TRADE,
  PIPELINE,
  PROSPECT_EXTRA_TRADES,
  PROSPECT_GROUPS,
  STAGE_TONE,
  isOverdue,
  isProspectExtraTrade,
  isProspectGroup,
  isProspectStatus,
  prospectGroup,
  weekStart,
} from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).prospects.title }
}

/** «بلا اتصال من 7 أيّام»: جهة في وسط المسار ما تكلّمناش معاها من أسبوع */
const STALE_DAYS = 7
const IN_PROGRESS = ['contacted', 'meeting', 'agreed', 'invited', 'review']

/**
 * الـCRM متاع الشركاء (خطّة الشركاء، 25/11/2026): كلّ جهة بمرحلتها، مسؤولها وخطوتها الجاية، مبوّبة كما طلب صاحب
 * المشروع (20/11/2026): الشركات، المعماريون، المعماريون الداخليون، مهندسو الهندسة المدنية، والطوبوغرافيون. فوقها أرقام
 * الأسبوع: «قدّاش اتصلنا، قدّاش فعّلنا، وين وقفوا الباقي». للفريق وحده: لا شيء من هذه الصفحة يُنشر، ولا يُسمّى أحدٌ
 * «شريكاً» قبل أن يسجّل.
 */
export default async function ProspectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; groupe?: string; statut?: string; moi?: string; retard?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.prospects
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.followup')
  const group = sp.groupe && isProspectGroup(sp.groupe) ? sp.groupe : 'societes'
  const status = sp.statut && isProspectStatus(sp.statut) ? sp.statut : undefined
  const mine = sp.moi === '1'
  const late = sp.retard === '1'
  const today = tunisToday()
  const since = weekStart(today)
  const staleBefore = new Date(Date.now() - STALE_DAYS * 86400000).toISOString()

  const [everyone, owners, governorates, week] = await Promise.all([getProspects(), getProspectOwners(), getGovernorates(), getWeekActivity(since)])
  const ownerName = new Map(owners.map((o) => [o.id, o.full_name]))

  // أرقام الكلّ (كلّ الأبواب): المسار والأسبوع
  const stageCounts: Record<string, number> = {}
  for (const x of everyone) stageCounts[x.status] = (stageCounts[x.status] ?? 0) + 1
  const overdue = everyone.filter((x) => isOverdue(x, today)).length
  const stale = everyone.filter((x) => IN_PROGRESS.includes(x.status) && (!x.last_contact_at || x.last_contact_at < staleBefore)).length

  const groupCounts: Record<string, number> = {}
  for (const x of everyone) groupCounts[prospectGroup(x.trade)] = (groupCounts[prospectGroup(x.trade)] ?? 0) + 1
  const inGroup = everyone.filter((x) => prospectGroup(x.trade) === group && (!mine || x.owner_id === session.userId) && (!late || isOverdue(x, today)))
  const counts: Record<string, number> = {}
  for (const x of inGroup) counts[x.status] = (counts[x.status] ?? 0) + 1
  const prospects = status ? inGroup.filter((x) => x.status === status) : inGroup

  const path = `/${locale}/admin/prospection`
  const query = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams()
    const all = { groupe: group, statut: status, moi: mine ? '1' : undefined, retard: late ? '1' : undefined, ...over }
    for (const [k, v] of Object.entries(all)) if (v) q.set(k, v)
    return `${path}?${q.toString()}`
  }
  const tradeName = (code: string | null) => (code && isTrade(code) ? t.partners.trades[code] : code && isProspectExtraTrade(code) ? p.extraTrades[code] : p.noTrade)
  const count = (n: number) => <span className="num ms-1 opacity-75">{formatQuantity(n)}</span>
  const chip = (on: boolean) => `rounded-full px-3 py-1 ${on ? 'bg-brand-soft font-semibold text-brand' : 'text-ink-soft hover:bg-surface-2'}`

  const weekTiles: { id: string; label: string; value: number; tone?: string }[] = [
    { id: 'week-contacts', label: p.week.contacts, value: week.contacts },
    { id: 'week-reached', label: p.week.reached, value: week.reached },
    { id: 'week-activated', label: p.week.activated, value: week.entered.active ?? 0, tone: 'text-ok' },
    { id: 'week-overdue', label: p.week.overdue, value: overdue, tone: overdue > 0 ? 'text-bad' : undefined },
    { id: 'week-stale', label: p.week.stale, value: stale, tone: stale > 0 ? 'text-warn' : undefined },
  ]

  return (
    <>
      <PageHeader
        title={p.title}
        lede={p.lede}
        action={
          <Link href={`/${locale}/admin/abonnements`} className={btnGhost}>
            {t.nav.packs}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <div className="mb-4">
        <Banner tone="warn">{p.notPartners}</Banner>
      </div>

      {/* ── الأسبوع والمسار (الأبواب الكلّ) ── */}
      <section id="prospect-week" className="mb-5 grid gap-3">
        <h2 className="text-sm font-semibold text-ink-soft">
          {p.week.title} <span className="num text-xs font-normal text-muted">{formatDate(since)}</span>
        </h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {weekTiles.map((w) => (
            <li key={w.id} id={w.id} className="rounded-xl border border-line bg-surface px-3 py-2">
              <p className={`num display text-2xl font-bold ${w.tone ?? 'text-brand'}`}>{formatQuantity(w.value)}</p>
              <p className="text-xs text-muted">{w.label}</p>
            </li>
          ))}
        </ul>
        <ol id="prospect-pipeline" aria-label={p.pipelineLabel} className="flex flex-wrap gap-1.5 text-xs">
          {[...PIPELINE, ...ENDINGS].map((s) => (
            <li key={s}>
              <Pill tone={STAGE_TONE[s]}>
                {p.statuses[s]}
                {count(stageCounts[s] ?? 0)}
              </Pill>
            </li>
          ))}
        </ol>
      </section>

      <nav id="prospect-groups" aria-label={p.groupsLabel} className="mb-3 flex flex-wrap gap-2">
        {PROSPECT_GROUPS.map((g) => (
          <Link key={g} href={query({ groupe: g, statut: undefined })} aria-current={g === group ? 'page' : undefined} className={`${g === group ? btnPrimary : btnGhost} ${btnSmall}`}>
            {p.groups[g]}
            {count(groupCounts[g] ?? 0)}
          </Link>
        ))}
      </nav>

      <nav id="prospect-filters" className="mb-2 flex flex-wrap gap-1.5 text-sm">
        <Link href={query({ moi: mine ? undefined : '1' })} aria-pressed={mine} className={chip(mine)}>
          {p.mine}
        </Link>
        <Link href={query({ retard: late ? undefined : '1' })} aria-pressed={late} className={chip(late)}>
          {p.overdueOnly}
        </Link>
      </nav>

      <nav id="prospect-statuses" aria-label={t.common.status} className="mb-4 flex flex-wrap gap-1.5 border-t border-line pt-3 text-sm">
        <Link href={query({ statut: undefined })} className={chip(!status)}>
          {p.allStatuses}
          {count(inGroup.length)}
        </Link>
        {[...PIPELINE, ...ENDINGS].map((s) => (
          <Link key={s} href={query({ statut: s })} className={chip(s === status)}>
            {p.statuses[s]}
            {count(counts[s] ?? 0)}
          </Link>
        ))}
      </nav>

      {prospects.length === 0 ? (
        <Card>
          <Empty>{p.empty}</Empty>
        </Card>
      ) : (
        <ul id="prospects" className="grid gap-3">
          {prospects.map((x) => {
            const state = isProspectStatus(x.status) ? x.status : 'new'
            const lateStep = isOverdue(x, today)
            const gov = governorates.find((g) => g.code === x.governorate_code)
            return (
              <li key={x.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="display text-lg font-bold text-brand">
                      <Link href={`${path}/${x.ref}`} className="hover:underline">
                        <bdi>{x.company_name}</bdi>
                      </Link>{' '}
                      <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      {tradeName(x.trade)}
                      {gov && <span className="font-normal text-muted"> · {nameOf(locale, gov)}</span>}
                    </p>
                  </div>
                  <div className="text-end">
                    <Pill tone={STAGE_TONE[state]}>{p.statuses[state]}</Pill>
                    <p className="mt-1 text-xs text-muted">{x.owner_id ? (ownerName.get(x.owner_id) ?? p.noOwner) : p.noOwner}</p>
                  </div>
                </div>
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-muted">{p.nextStep}</dt>
                    <dd className={lateStep ? 'font-semibold text-bad' : 'text-ink'}>
                      {x.next_step ?? (x.next_step_on ? '—' : p.noNextStep)} {x.next_step_on && <span className="num">{formatDate(x.next_step_on)}</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{p.lastContact}</dt>
                    <dd className="num text-ink">{x.last_contact_at ? formatDate(x.last_contact_at) : p.never}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{p.phone}</dt>
                    <dd className="num text-ink">{x.phone ? ltr(phoneLabel(x.phone)) : '—'}</dd>
                  </div>
                </dl>
                <div className="mt-3 border-t border-line pt-3">
                  <Link href={`${path}/${x.ref}`} className={`${btnGhost} ${btnSmall}`}>
                    {p.open}
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {canManage && (
        <section id="new-prospect" className="mt-6">
          <Card title={p.addTitle} hint={p.addHint}>
            <AddProspectForm
              locale={locale}
              defaultTrade={GROUP_TRADE[group]}
              trades={[...TRADES.map((code) => ({ code, name: t.partners.trades[code] })), ...PROSPECT_EXTRA_TRADES.map((code) => ({ code, name: p.extraTrades[code] }))]}
              governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
              w={{
                name: p.name,
                trade: p.trade,
                phone: p.phone,
                email: p.card.email,
                contactName: p.card.contactName,
                governorate: p.card.governorate,
                source: p.source,
                speciality: p.speciality,
                note: p.note,
                optional: t.common.optional,
                add: p.add,
                dupTitle: p.duplicates.title,
                dupHint: p.duplicates.hint,
                dupProspect: p.duplicates.prospect,
                dupPartner: p.duplicates.partner,
                dupConfirm: p.duplicates.confirm,
              }}
              errors={t.err}
            />
          </Card>
        </section>
      )}
    </>
  )
}
