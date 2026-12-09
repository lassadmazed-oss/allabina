import { Btn, Chips, Empty, Field, FormActions, FormGrid, Notice, PageHead, Pill, Sheet, Submit } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { inputCls } from '@/components/ui'
import { addProviderAction, setProviderStatusAction } from '@/lib/actions/providers'
import { requireStaff } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { phoneLabel } from '@/lib/partners'
import { contactSegments } from '@/lib/prospects'
import { countServiceProvidersByKind, getServiceProviders } from '@/lib/provider-queries'
import { PROVIDER_KINDS, PROVIDER_LIMITS, PROVIDER_STATUSES, isProviderKind, isProviderStatus } from '@/lib/providers'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).providers.title }
}

/**
 * «مخابر ومكاتب مراقبة» — صاحب المشروع (20/11/2026): «والمخابر قائمة وحدهم». لمشاريع الشركة: من
 * نتّصل به ومن نخدم معه. للفريق وحده، لا شيء من هذه الصفحة يُنشر.
 * Admin compact (owner 08/12/2026, part B): no lede; the kinds as ONE row of chips; each lab a short card (name, kind,
 * state, how to reach it), two in a row, in a box that scrolls; its details and its form folded; «add» in a sheet.
 */
export default async function ServiceProvidersPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; type?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.providers
  const v = t.v4admin
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.providers')
  const kind = sp.type && isProviderKind(sp.type) ? sp.type : undefined
  const [providers, counts] = await Promise.all([getServiceProviders({ kind }), countServiceProvidersByKind()])
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const path = `/${locale}/admin/prestataires`
  const here = kind ? `${path}?type=${kind}` : path
  const tone = { new: 'gold', contacted: 'info', agreed: 'ok', refused: 'dim' } as const

  return (
    <>
      <PageHead
        title={p.title}
        sub={p.unverified}
        action={
          canManage ? (
            <Btn sheet="new-provider" kind="gold" ai="magnifier">
              {p.addTitle}
            </Btn>
          ) : undefined
        }
      >
        <Chips
          label={p.title}
          items={[
            { href: path, label: p.all, count: total, on: !kind },
            ...PROVIDER_KINDS.map((k) => ({ href: `${path}?type=${k}`, label: p.kinds[k], count: counts[k] ?? 0, on: k === kind })),
          ]}
        />
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {providers.length === 0 ? (
        <Empty ai="magnifier" title={p.empty} />
      ) : (
        <Fit label={p.title}>
          <ul id="providers" className="grid gap-2 @3xl:grid-cols-2">
            {providers.map((x) => {
              const state = isProviderStatus(x.status) ? x.status : 'new'
              const type = isProviderKind(x.kind) ? x.kind : 'labo_sol'
              const more = [x.address, x.source_contact, x.website, x.source].filter(Boolean).length
              return (
                <li key={x.id} className="rounded-xl border border-line bg-surface px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 font-semibold text-ink">
                      <bdi>{x.name}</bdi> <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                      <span className="block text-xs font-normal text-ink-soft">
                        {p.kindOne[type]}
                        {x.speciality ? <> · <bdi className="line-clamp-1 inline">{x.speciality}</bdi></> : null}
                      </span>
                    </p>
                    <span className="shrink-0 text-end">
                      <Pill tone={tone[state]}>{p.statuses[state]}</Pill>
                      <small className="mt-0.5 block text-[11px] text-muted">
                        {p.updated} <span className="num">{formatDate(x.updated_at)}</span>
                      </small>
                    </span>
                  </div>
                  {x.phone || x.email || x.note ? (
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm">
                      {x.phone && (
                        <a href={`tel:${x.phone}`} className="num font-semibold text-brand">
                          {ltr(phoneLabel(x.phone))}
                        </a>
                      )}
                      {x.email && <span className="num text-ink">{ltr(x.email)}</span>}
                      {x.note && <span className="text-ink-soft">{x.note}</span>}
                    </p>
                  ) : null}

                  {more > 0 || canManage ? (
                    <details className="mt-1.5 text-sm">
                      <summary className="cursor-pointer text-xs font-semibold text-muted">
                        {canManage ? v.kit.edit : v.kit.open}
                        {more ? ` · ${more}` : ''}
                      </summary>
                      <dl className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {x.address && (
                          <div>
                            <dt className="text-xs text-muted">{p.address}</dt>
                            <dd dir="auto" className="text-ink">{x.address}</dd>
                          </div>
                        )}
                        {x.website && (
                          <div>
                            <dt className="text-xs text-muted">{p.website}</dt>
                            <dd dir="ltr" className="text-ink">{x.website}</dd>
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
                        {x.source && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted">{p.source}</dt>
                            <dd dir="auto" className="text-xs text-ink-soft">{x.source}</dd>
                          </div>
                        )}
                      </dl>
                      {canManage ? (
                        <form action={setProviderStatusAction} className="mt-2 grid gap-2 border-t border-line pt-2 sm:grid-cols-2">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={x.id} />
                          <input type="hidden" name="back" value={here} />
                          <Field label={p.phone}>
                            <input name="phone" inputMode="tel" dir="ltr" defaultValue={x.phone ?? ''} placeholder={x.phone ? undefined : p.phoneNone} className={`${inputCls} num`} />
                          </Field>
                          <Field label={p.email}>
                            <input name="email" type="email" dir="ltr" defaultValue={x.email ?? ''} className="ui-input" />
                          </Field>
                          <Field label={p.note}>
                            <input name="note" maxLength={PROVIDER_LIMITS.note} defaultValue={x.note ?? ''} placeholder={p.notePlaceholder} className="ui-input" />
                          </Field>
                          <Field label={t.common.status}>
                            <select name="status" defaultValue={state} className="ui-input">
                              {PROVIDER_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {p.statuses[s]}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <div className="sm:col-span-2">
                            <Submit kind="primary" size="sm" pending={v.kit.saving}>
                              {p.save}
                            </Submit>
                          </div>
                        </form>
                      ) : null}
                    </details>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </Fit>
      )}

      {canManage && (
        <Sheet id="new-provider" title={p.addTitle} kicker={p.title} closeLabel={v.close}>
          <form action={addProviderAction}>
            <input type="hidden" name="locale" value={locale} />
            <FormGrid>
              <Field label={p.name}>
                <input name="name" required minLength={2} maxLength={PROVIDER_LIMITS.name} dir="auto" className="ui-input" />
              </Field>
              <Field label={p.kind}>
                <select name="kind" defaultValue={kind ?? 'labo_sol'} className="ui-input">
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
                <input name="email" type="email" dir="ltr" className="ui-input" />
              </Field>
              <Field label={p.speciality} optional={t.common.optional}>
                <input name="speciality" dir="auto" maxLength={PROVIDER_LIMITS.speciality} className="ui-input" />
              </Field>
              <Field label={p.address} optional={t.common.optional}>
                <input name="address" dir="auto" maxLength={PROVIDER_LIMITS.address} className="ui-input" />
              </Field>
              <Field label={p.website} optional={t.common.optional}>
                <input name="website" dir="ltr" maxLength={PROVIDER_LIMITS.website} className="ui-input" />
              </Field>
              <Field label={p.note} optional={t.common.optional}>
                <input name="note" maxLength={PROVIDER_LIMITS.note} className="ui-input" />
              </Field>
            </FormGrid>
            <FormActions>
              <Submit kind="gold" pending={v.kit.saving}>
                {p.add}
              </Submit>
            </FormActions>
          </form>
        </Sheet>
      )}
    </>
  )
}
