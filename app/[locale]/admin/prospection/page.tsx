import Link from 'next/link'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { addProspectAction, setProspectStatusAction } from '@/lib/actions/prospects'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { TRADES, isTrade, phoneLabel } from '@/lib/partners'
import { getProspects } from '@/lib/prospect-queries'
import {
  GROUP_TRADE,
  PROSPECT_EXTRA_TRADES,
  PROSPECT_GROUPS,
  PROSPECT_LIMITS,
  PROSPECT_STATUSES,
  contactSegments,
  isProspectExtraTrade,
  isProspectGroup,
  isProspectStatus,
  prospectGroup,
} from '@/lib/prospects'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).prospects.title }
}

/**
 * «من نتّصل بهم» (البروسبكسيون) — قائمة عمل للفريق، مبوّبة كما طلب صاحب المشروع (20/11/2026): الشركات
 * وحدها، المعماريون وحدهم، المعماريون الداخليون وحدهم، مهندسو الهندسة المدنية وحدهم، والطوبوغرافيون
 * وحدهم. للفريق وحده: لا شيء من هذه الصفحة يُنشر، ولا يُسمّى أحدٌ «شريكاً» قبل أن يسجّل.
 */
export default async function ProspectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; groupe?: string; statut?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.prospects
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.followup')
  const group = sp.groupe && isProspectGroup(sp.groupe) ? sp.groupe : 'societes'
  const status = sp.statut && isProspectStatus(sp.statut) ? sp.statut : undefined
  const everyone = await getProspects()
  const groupCounts: Record<string, number> = {}
  for (const x of everyone) groupCounts[prospectGroup(x.trade)] = (groupCounts[prospectGroup(x.trade)] ?? 0) + 1
  const inGroup = everyone.filter((x) => prospectGroup(x.trade) === group)
  const counts: Record<string, number> = {}
  for (const x of inGroup) counts[x.status] = (counts[x.status] ?? 0) + 1
  const prospects = status ? inGroup.filter((x) => x.status === status) : inGroup
  const path = `/${locale}/admin/prospection`
  const groupPath = `${path}?groupe=${group}`
  const here = status ? `${groupPath}&statut=${status}` : groupPath
  const tone = { new: 'gold', contacted: 'blue', interested: 'amber', refused: 'gray', signed: 'green' } as const
  const tradeName = (code: string | null) => (code && isTrade(code) ? t.partners.trades[code] : code && isProspectExtraTrade(code) ? p.extraTrades[code] : p.noTrade)
  const count = (n: number) => <span className="num ms-1 opacity-75">{formatQuantity(n)}</span>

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

      <nav id="prospect-groups" aria-label={p.groupsLabel} className="mb-3 flex flex-wrap gap-2">
        {PROSPECT_GROUPS.map((g) => (
          <Link key={g} href={`${path}?groupe=${g}`} aria-current={g === group ? 'page' : undefined} className={`${g === group ? btnPrimary : btnGhost} ${btnSmall}`}>
            {p.groups[g]}
            {count(groupCounts[g] ?? 0)}
          </Link>
        ))}
      </nav>

      <nav id="prospect-statuses" aria-label={t.common.status} className="mb-4 flex flex-wrap gap-1.5 border-t border-line pt-3 text-sm">
        <Link href={groupPath} className={`rounded-full px-3 py-1 ${status ? 'text-ink-soft hover:bg-surface-2' : 'bg-brand-soft font-semibold text-brand'}`}>
          {p.allStatuses}
          {count(inGroup.length)}
        </Link>
        {PROSPECT_STATUSES.map((s) => (
          <Link key={s} href={`${groupPath}&statut=${s}`} className={`rounded-full px-3 py-1 ${s === status ? 'bg-brand-soft font-semibold text-brand' : 'text-ink-soft hover:bg-surface-2'}`}>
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
        <ul id="prospects" className="grid gap-4">
          {prospects.map((x) => {
            const state = isProspectStatus(x.status) ? x.status : 'new'
            return (
              <li key={x.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="display text-lg font-bold text-brand">
                      <bdi>{x.company_name}</bdi> <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">{tradeName(x.trade)}</p>
                  </div>
                  <div className="text-end">
                    <Pill tone={tone[state]}>{p.statuses[state]}</Pill>
                    <p className="mt-1 text-xs text-muted">
                      {p.updated} <span className="num">{formatDate(x.updated_at)}</span>
                    </p>
                  </div>
                </div>

                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  {x.speciality && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted">{p.speciality}</dt>
                      <dd dir="auto" className="text-ink">{x.speciality}</dd>
                    </div>
                  )}
                  {x.address && (
                    <div>
                      <dt className="text-xs text-muted">{p.address}</dt>
                      <dd dir="auto" className="text-ink">{x.address}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-muted">{p.website}</dt>
                    {x.website ? (
                      <dd dir="ltr" className="text-ink" title={p.websiteHint}>
                        {x.website}
                      </dd>
                    ) : (
                      <dd className="text-faint">—</dd>
                    )}
                  </div>
                  {x.source_contact && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted" title={p.sourceContactHint}>
                        {p.sourceContact}
                      </dt>
                      <dd dir="ltr" className="text-start text-ink">
                        {contactSegments(x.source_contact).map((s, i) =>
                          s.tel ? (
                            <a key={i} href={`tel:${s.tel}`} className="num font-semibold whitespace-nowrap text-brand underline underline-offset-4">
                              {s.text}
                            </a>
                          ) : (
                            <span key={i}>{s.text}</span>
                          )
                        )}
                      </dd>
                    </div>
                  )}
                  {x.market_note && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted">{p.marketNote}</dt>
                      <dd dir="auto" className="text-ink-soft">{x.market_note}</dd>
                    </div>
                  )}
                  {x.source && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted">{p.source}</dt>
                      <dd dir="auto" className="text-xs text-ink-soft">{x.source}</dd>
                    </div>
                  )}
                </dl>

                {canManage ? (
                  <form action={setProspectStatusAction} className="mt-3 grid gap-2 border-t border-line pt-3 @lg:grid-cols-[10rem_1fr_auto_auto] sm:items-end">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="back" value={here} />
                    <Field label={p.phone}>
                      <input
                        name="phone"
                        inputMode="tel"
                        dir="ltr"
                        defaultValue={x.phone ?? ''}
                        placeholder={x.phone ? undefined : p.phoneNone}
                        title={p.phoneMissing}
                        className={`${inputCls} num`}
                      />
                    </Field>
                    <Field label={p.note}>
                      <input name="note" maxLength={PROSPECT_LIMITS.note} defaultValue={x.note ?? ''} className={inputCls} />
                    </Field>
                    <Field label={t.common.status}>
                      <select name="status" defaultValue={state} className={`${inputCls} w-auto`}>
                        {PROSPECT_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {p.statuses[s]}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <button type="submit" className={`${btnPrimary} ${btnSmall} min-h-10`}>
                      {p.save}
                    </button>
                  </form>
                ) : (
                  <div className="mt-3 border-t border-line pt-3 text-sm">
                    {x.phone && <p className="num font-semibold text-ink">{ltr(phoneLabel(x.phone))}</p>}
                    {x.note && <p className="text-ink-soft">{x.note}</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {canManage && (
        <section id="new-prospect" className="mt-6">
          <Card title={p.addTitle} hint={p.addHint}>
            <form action={addProspectAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <Field label={p.name}>
                <input name="company_name" required minLength={2} maxLength={PROSPECT_LIMITS.name} className={inputCls} />
              </Field>
              <Field label={p.trade} optional={t.common.optional}>
                <select name="trade" defaultValue={GROUP_TRADE[group]} className={inputCls}>
                  <option value="">—</option>
                  {TRADES.map((code) => (
                    <option key={code} value={code}>
                      {t.partners.trades[code]}
                    </option>
                  ))}
                  {PROSPECT_EXTRA_TRADES.map((code) => (
                    <option key={code} value={code}>
                      {p.extraTrades[code]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={p.phone} optional={t.common.optional}>
                <input name="phone" inputMode="tel" dir="ltr" className={`${inputCls} num`} />
              </Field>
              <Field label={p.website} optional={t.common.optional}>
                <input name="website" dir="ltr" maxLength={PROSPECT_LIMITS.website} className={inputCls} />
              </Field>
              <Field label={p.speciality} optional={t.common.optional}>
                <input name="speciality" dir="auto" maxLength={PROSPECT_LIMITS.speciality} className={inputCls} />
              </Field>
              <Field label={p.address} optional={t.common.optional}>
                <input name="address" dir="auto" maxLength={PROSPECT_LIMITS.address} className={inputCls} />
              </Field>
              <div className="sm:col-span-2">
                <Field label={p.note} optional={t.common.optional}>
                  <input name="note" maxLength={PROSPECT_LIMITS.note} className={inputCls} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className={btnPrimary}>
                  {p.add}
                </button>
              </div>
            </form>
          </Card>
        </section>
      )}
    </>
  )
}
