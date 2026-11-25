import Link from 'next/link'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { addProviderAction, setProviderStatusAction } from '@/lib/actions/providers'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { phoneLabel } from '@/lib/partners'
import { contactSegments } from '@/lib/prospects'
import { countServiceProvidersByKind, getServiceProviders } from '@/lib/provider-queries'
import { PROVIDER_KINDS, PROVIDER_LIMITS, PROVIDER_STATUSES, isProviderKind, isProviderStatus } from '@/lib/providers'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).providers.title }
}

/**
 * «مخابر ومكاتب مراقبة» — صاحب المشروع (20/11/2026): «والمخابر قائمة وحدهم». لمشاريع الشركة: من
 * نتّصل به ومن نخدم معه. للفريق وحده، لا شيء من هذه الصفحة يُنشر.
 */
export default async function ServiceProvidersPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; type?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.providers
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.providers')
  const kind = sp.type && isProviderKind(sp.type) ? sp.type : undefined
  const [providers, counts] = await Promise.all([getServiceProviders({ kind }), countServiceProvidersByKind()])
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const path = `/${locale}/admin/prestataires`
  const here = kind ? `${path}?type=${kind}` : path
  const tone = { new: 'gold', contacted: 'blue', agreed: 'green', refused: 'gray' } as const
  const count = (n: number) => <span className="num ms-1 opacity-75">{formatQuantity(n)}</span>

  return (
    <>
      <PageHeader title={p.title} lede={p.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <div className="mb-4">
        <Banner tone="info">{p.unverified}</Banner>
      </div>

      <nav className="mb-4 flex flex-wrap gap-2">
        <Link href={path} className={`${kind ? btnGhost : btnPrimary} ${btnSmall}`}>
          {p.all}
          {count(total)}
        </Link>
        {PROVIDER_KINDS.map((k) => (
          <Link key={k} href={`${path}?type=${k}`} className={`${k === kind ? btnPrimary : btnGhost} ${btnSmall}`}>
            {p.kinds[k]}
            {count(counts[k] ?? 0)}
          </Link>
        ))}
      </nav>

      {providers.length === 0 ? (
        <Card>
          <Empty>{p.empty}</Empty>
        </Card>
      ) : (
        <ul id="providers" className="grid gap-4">
          {providers.map((x) => {
            const state = isProviderStatus(x.status) ? x.status : 'new'
            const type = isProviderKind(x.kind) ? x.kind : 'labo_sol'
            return (
              <li key={x.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="display text-lg font-bold text-brand">
                      <bdi>{x.name}</bdi> <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">{p.kindOne[type]}</p>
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
                  {x.website && (
                    <div>
                      <dt className="text-xs text-muted">{p.website}</dt>
                      <dd dir="ltr" className="text-ink">{x.website}</dd>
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
                  <form action={setProviderStatusAction} className="mt-3 grid gap-2 border-t border-line pt-3 @2xl:grid-cols-[9rem_12rem_1fr_auto_auto] sm:items-end">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="back" value={here} />
                    <Field label={p.phone}>
                      <input name="phone" inputMode="tel" dir="ltr" defaultValue={x.phone ?? ''} placeholder={x.phone ? undefined : p.phoneNone} className={`${inputCls} num`} />
                    </Field>
                    <Field label={p.email}>
                      <input name="email" type="email" dir="ltr" defaultValue={x.email ?? ''} className={inputCls} />
                    </Field>
                    <Field label={p.note}>
                      <input name="note" maxLength={PROVIDER_LIMITS.note} defaultValue={x.note ?? ''} placeholder={p.notePlaceholder} className={inputCls} />
                    </Field>
                    <Field label={t.common.status}>
                      <select name="status" defaultValue={state} className={`${inputCls} w-auto`}>
                        {PROVIDER_STATUSES.map((s) => (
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
                    {x.email && <p className="num text-ink">{ltr(x.email)}</p>}
                    {x.note && <p className="text-ink-soft">{x.note}</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {canManage && (
        <section id="new-provider" className="mt-6">
          <Card title={p.addTitle}>
            <form action={addProviderAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <Field label={p.name}>
                <input name="name" required minLength={2} maxLength={PROVIDER_LIMITS.name} dir="auto" className={inputCls} />
              </Field>
              <Field label={p.kind}>
                <select name="kind" defaultValue={kind ?? 'labo_sol'} className={inputCls}>
                  {PROVIDER_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {p.kindOne[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={p.phone} optional={t.common.optional}>
                <input name="phone" inputMode="tel" dir="ltr" className={`${inputCls} num`} />
              </Field>
              <Field label={p.email} optional={t.common.optional}>
                <input name="email" type="email" dir="ltr" className={inputCls} />
              </Field>
              <Field label={p.speciality} optional={t.common.optional}>
                <input name="speciality" dir="auto" maxLength={PROVIDER_LIMITS.speciality} className={inputCls} />
              </Field>
              <Field label={p.address} optional={t.common.optional}>
                <input name="address" dir="auto" maxLength={PROVIDER_LIMITS.address} className={inputCls} />
              </Field>
              <Field label={p.website} optional={t.common.optional}>
                <input name="website" dir="ltr" maxLength={PROVIDER_LIMITS.website} className={inputCls} />
              </Field>
              <Field label={p.note} optional={t.common.optional}>
                <input name="note" maxLength={PROVIDER_LIMITS.note} className={inputCls} />
              </Field>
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
