import Link from 'next/link'
import AddProspectForm from '@/components/AddProspectForm'
import SelectAll from '@/components/SelectAll'
import { assignProspectsAction } from '@/lib/actions/prospects'
import { Banner, Card, Empty, Flash, PageHeader, Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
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
  newestFirst,
  prospectGroup,
  weekStart,
} from '@/lib/prospects'
import { getPartnerActivity } from '@/lib/mission-queries'
import { activeReason } from '@/lib/missions'
import { getGovernorates } from '@/lib/queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).prospects.title }
}

/** «بلا اتصال من 7 أيّام»: جهة في وسط المسار ما تكلّمناش معاها من أسبوع */
const STALE_DAYS = 7
const IN_PROGRESS = ['contacted', 'meeting', 'agreed', 'invited', 'review']
/** القائمة في صفحات (25/11/2026): 500 مزوّد في الخطّة، والصفحة تقعد خفيفة */
const PAGE_SIZE = 50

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
  searchParams: Promise<{ ok?: string; err?: string; groupe?: string; statut?: string; moi?: string; retard?: string; categorie?: string; wilaya?: string; responsable?: string; source?: string; p?: string }>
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
  // الفلاتر (الدفعة الثانية، 25/11/2026): الصنف، الولاية، المسؤول («aucun» = بلا مسؤول)، والدفعة
  const category = sp.categorie?.slice(0, 40) || undefined
  const wilaya = sp.wilaya && /^\d{2}$/.test(sp.wilaya) ? sp.wilaya : undefined
  const responsible = sp.responsable === 'aucun' || (sp.responsable && /^[0-9a-f-]{36}$/.test(sp.responsable)) ? sp.responsable : undefined
  const source = sp.source?.slice(0, 160) || undefined
  const today = tunisToday()
  const since = weekStart(today)
  const staleBefore = new Date(Date.now() - STALE_DAYS * 86400000).toISOString()

  const [everyone, owners, governorates, week] = await Promise.all([getProspects(), getProspectOwners(), getGovernorates(), getWeekActivity(since)])
  const ownerName = new Map(owners.map((o) => [o.id, o.full_name]))
  // «نشط»: شريك مفعّل جاوب على طلب سعر ولّا تعامل مع مهمة (الدفعة الثالثة)
  const activity = await getPartnerActivity(everyone.filter((x) => x.status === 'active' && x.supplier_id).map((x) => x.supplier_id as string))
  const isActive = (x: (typeof everyone)[number]) => x.status === 'active' && !!x.supplier_id && !!activeReason(x.trade, activity.get(x.supplier_id) ?? { quotes: 0, missions: 0 })

  // أرقام الكلّ (كلّ الأبواب): المسار والأسبوع
  const stageCounts: Record<string, number> = {}
  for (const x of everyone) stageCounts[x.status] = (stageCounts[x.status] ?? 0) + 1
  const overdue = everyone.filter((x) => isOverdue(x, today)).length
  const stale = everyone.filter((x) => IN_PROGRESS.includes(x.status) && (!x.last_contact_at || x.last_contact_at < staleBefore)).length

  const groupCounts: Record<string, number> = {}
  for (const x of everyone) groupCounts[prospectGroup(x.trade)] = (groupCounts[prospectGroup(x.trade)] ?? 0) + 1
  const filtered = (x: (typeof everyone)[number]) =>
    (!category || x.trade === category) &&
    (!wilaya || x.governorate_code === wilaya || x.coverage.includes(wilaya)) &&
    (!responsible || (responsible === 'aucun' ? !x.owner_id : x.owner_id === responsible)) &&
    (!source || x.source === source)
  const groupTrades = [...new Set(everyone.filter((x) => prospectGroup(x.trade) === group && x.trade).map((x) => x.trade as string))]
  const sources = [...new Set(everyone.map((x) => x.source).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b))
  const inGroup = everyone.filter((x) => prospectGroup(x.trade) === group && filtered(x) && (!mine || x.owner_id === session.userId) && (!late || isOverdue(x, today)))
  const counts: Record<string, number> = {}
  for (const x of inGroup) counts[x.status] = (counts[x.status] ?? 0) + 1
  // الجدد في الأوّل (25/11/2026: «خلّي الجدد يطلعو الأوّلين»)؛ نفس الملفّ يقعد بترتيبه
  const prospects = newestFirst(status ? inGroup.filter((x) => x.status === status) : inGroup)
  // صفحات (25/11/2026: «قسّم الشركاء المحتملين لصفحات»): خمسين في الصفحة. الأرقام فوق (الأسبوع، المسار، الأبواب،
  // الحالات) تقعد على الكلّ؛ الفلاتر تقعد، وكلّ تبديل فيها يرجّع للصفحة الأولى.
  const pageCount = Math.max(1, Math.ceil(prospects.length / PAGE_SIZE))
  const page = Math.min(pageCount, Math.max(1, Number.parseInt(sp.p ?? '1', 10) || 1))
  const shown = prospects.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const path = `/${locale}/admin/prospection`
  const query = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams()
    const all = { groupe: group, statut: status, moi: mine ? '1' : undefined, retard: late ? '1' : undefined, categorie: category, wilaya, responsable: responsible, source, ...over }
    for (const [k, v] of Object.entries(all)) if (v) q.set(k, v)
    return `${path}?${q.toString()}`
  }
  const tradeName = (code: string | null) => (code && isTrade(code) ? t.partners.trades[code] : code && isProspectExtraTrade(code) ? p.extraTrades[code] : p.noTrade)
  const count = (n: number) => <span className="num ms-1 opacity-75">{formatQuantity(n)}</span>
  const chip = (on: boolean) => `rounded-full px-3 py-1 ${on ? 'bg-brand-soft font-semibold text-brand' : 'text-ink-soft hover:bg-surface-2'}`
  // رابط صفحة بنفس الفلاتر، ينزل للقائمة
  const pageLink = (n: number) => `${query({ p: n > 1 ? String(n) : undefined })}#prospects`
  const pager =
    pageCount > 1 ? (
      <nav aria-label={p.pages.label} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {page > 1 ? (
          <Link href={pageLink(page - 1)} rel="prev" className={`${btnGhost} ${btnSmall}`}>
            {p.pages.prev}
          </Link>
        ) : (
          <span />
        )}
        <span className="flex flex-wrap items-center gap-1 text-muted">
          {pageCount <= 12
            ? Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                <Link key={n} href={pageLink(n)} aria-current={n === page ? 'page' : undefined} className={`${chip(n === page)} num`}>
                  {formatQuantity(n)}
                </Link>
              ))
            : (
              <span className="num">{ltr(`${page} / ${pageCount}`)}</span>
            )}
        </span>
        {page < pageCount ? (
          <Link href={pageLink(page + 1)} rel="next" className={`${btnGhost} ${btnSmall}`}>
            {p.pages.next}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    ) : null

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
          <div className="flex flex-wrap gap-2">
            <Link id="prospect-pitch-link" href={`${path}/presentation`} className={btnGold}>
              {t.admin3.commercial.openPitch}
            </Link>
            <Link id="prospect-opening-link" href={`${path}/ouverture`} className={btnGhost}>
              {t.opening.link}
            </Link>
            <Link id="prospect-report-link" href={`${path}/rapport`} className={btnGhost}>
              {p.report.link}
            </Link>
            {canManage && (
              <Link id="prospect-import-link" href={`${path}/import`} className={btnGhost}>
                {p.import.link}
              </Link>
            )}
            <Link href={`/${locale}/admin/abonnements`} className={btnGhost}>
              {t.nav.packs}
            </Link>
          </div>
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

      <form id="prospect-filter" method="get" action={path} aria-label={p.filters.label} className="mb-3 grid gap-2 rounded-xl border border-line bg-surface p-3 sm:grid-cols-5">
        <input type="hidden" name="groupe" value={group} />
        {status && <input type="hidden" name="statut" value={status} />}
        {mine && <input type="hidden" name="moi" value="1" />}
        {late && <input type="hidden" name="retard" value="1" />}
        <label className="grid gap-1 text-xs text-muted">
          {p.filters.trade}
          <select name="categorie" defaultValue={category ?? ''} className="ui-input">
            <option value="">{p.filters.any}</option>
            {groupTrades.map((code) => (
              <option key={code} value={code}>
                {tradeName(code)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {p.filters.governorate}
          <select name="wilaya" defaultValue={wilaya ?? ''} className="ui-input">
            <option value="">{p.filters.any}</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {nameOf(locale, g)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {p.filters.owner}
          <select name="responsable" defaultValue={responsible ?? ''} className="ui-input">
            <option value="">{p.filters.any}</option>
            <option value="aucun">{p.noOwner}</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.full_name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {p.filters.source}
          <select name="source" defaultValue={source ?? ''} className="ui-input">
            <option value="">{p.filters.any}</option>
            {sources.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
            {p.filters.apply}
          </button>
          {(category || wilaya || responsible || source) && (
            <Link href={query({ categorie: undefined, wilaya: undefined, responsable: undefined, source: undefined })} className={`${btnGhost} ${btnSmall}`}>
              {p.filters.reset}
            </Link>
          )}
        </div>
      </form>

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
        <>
        {canManage && (
          <form id="assign-form" action={assignProspectsAction} className="mb-3 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface-2 p-3">
            <input type="hidden" name="locale" value={locale} />
            {/* بعد التوزيع: نفس الصفحة بنفس الفلاتر */}
            <input type="hidden" name="back" value={query({ p: page > 1 ? String(page) : undefined })} />
            <div className="grid gap-1">
              <p className="text-sm font-semibold text-ink">{p.assign.title}</p>
              <p className="text-xs text-muted">{p.assign.hint}</p>
              <SelectAll form="assign-form" name="ids" label={p.assign.selectAll} />
            </div>
            <label className="grid gap-1 text-xs text-muted">
              {p.assign.to}
              <select id="assign-owner" name="owner_id" defaultValue="" className="ui-input">
                <option value="">{p.noOwner}</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.full_name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
              {p.assign.submit}
            </button>
          </form>
        )}
        {pageCount > 1 && (
          <p id="prospects-range" className="mb-2 text-xs text-muted">
            {p.pages.showing} <span className="num">{ltr(`${formatQuantity((page - 1) * PAGE_SIZE + 1)}–${formatQuantity((page - 1) * PAGE_SIZE + shown.length)}`)}</span> {p.pages.of}{' '}
            <span className="num">{formatQuantity(prospects.length)}</span>
          </p>
        )}
        <ul id="prospects" className="grid gap-3">
          {shown.map((x) => {
            const state = isProspectStatus(x.status) ? x.status : 'new'
            const lateStep = isOverdue(x, today)
            const gov = governorates.find((g) => g.code === x.governorate_code)
            return (
              <li key={x.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    {canManage && <input type="checkbox" name="ids" value={x.id} form="assign-form" aria-label={`${p.assign.pick} ${x.company_name}`} className="mt-1.5 size-4 shrink-0" />}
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
                    {x.source && <p className="mt-0.5 text-xs text-muted">{x.source}</p>}
                    </div>
                  </div>
                  <div className="text-end">
                    <Pill tone={STAGE_TONE[state]}>{p.statuses[state]}</Pill>
                    {x.referred_by && (
                      <span className="ms-1">
                        <Pill tone="gold">{p.referral.pill}</Pill>
                      </span>
                    )}
                    {isActive(x) && (
                      <span className="ms-1">
                        <Pill tone="green">{p.activity.active}</Pill>
                      </span>
                    )}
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
        {pager && <div className="mt-4">{pager}</div>}
        </>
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
