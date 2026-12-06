import Link from 'next/link'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { createAdAction, saveAdSpaceAction, setAdActiveAction, setAdRequestStatusAction } from '@/lib/actions/ads'
import { getAdRequests, getAdSpaces, getAds, getShownAds } from '@/lib/ad-queries'
import { AD_REQUEST_STATUSES, isAdRequestStatus, isAdSpace, isSpaceShown } from '@/lib/ads'
import { requireStaff } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { phoneLabel } from '@/lib/partners'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).ads.adminTitle }
}

const decimal = (n: number) => String(n).replace('.', ',')

/**
 * المساحات الإشهارية عند الفريق — «خلّق لنا مساحات إشهارية، مش نبيعوها للعباد احنا زادة»
 * (صاحب المشروع، 19/11/2026): طلبات المعلنين، الإعلانات (بصورها، ما يظهر منها وما لا يظهر)،
 * وأثمان المساحتين. إعلان التجربة يُعلَّم هنا، فيُكتب عليه «تجربة» أينما ظهر.
 */
export default async function AdsAdminPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const a = t.ads
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.ads')
  const [spaces, ads, shown, requests] = await Promise.all([getAdSpaces(false), getAds(), getShownAds(), getAdRequests()])
  const shownIds = new Set(shown.map((x) => x.id))
  // ما يُعرض للإنشاء وللتسعير: المساحات الظاهرة في الموقع (الشريط الدوّار مخبّى منذ 24/11/2026)
  const offered = spaces.filter((s) => isSpaceShown(s.code))
  const spaceName = (code: string | null) => (code && isAdSpace(code) ? nameOf(locale, spaces.find((s) => s.code === code)) : '—')
  const tone = { new: 'gold', contacted: 'blue', closed: 'gray' } as const

  return (
    <>
      <PageHeader
        title={a.adminTitle}
        lede={a.adminLede}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={`/${locale}/admin/prospection/presentation?tab=ads`} className={btnGold}>
              {t.admin3.commercial.openPitch}
            </Link>
            <Link href={`/${locale}/publicite`} className={btnGhost}>
              {a.title}
            </Link>
          </div>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <div id="demandes" className="scroll-mt-4">
          <Card title={a.requestsTitle}>
            {requests.length === 0 ? (
              <Empty>{a.noRequests}</Empty>
            ) : (
              <ul className="grid gap-2">
                {requests.map((r) => {
                  const state = isAdRequestStatus(r.status) ? r.status : 'new'
                  return (
                    <li key={r.id} className="grid gap-2 rounded-lg border border-line p-3 text-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-center">
                      <div className="min-w-0">
                        <p>
                          <span className="font-semibold text-ink">{r.full_name}</span>
                          {r.company && <span className="ms-2 text-ink-soft">{r.company}</span>}
                          <a href={`tel:${r.phone}`} className="num ms-2 text-xs font-semibold text-brand underline underline-offset-4">
                            {ltr(phoneLabel(r.phone))}
                          </a>{' '}
                          <Pill tone={tone[state]}>{a.requestStatuses[state]}</Pill>
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {spaceName(r.space_code)} · {a.received} <span className="num">{formatDate(r.created_at)}</span>
                        </p>
                        {r.message && <p className="mt-1 whitespace-pre-line text-ink-soft">{r.message}</p>}
                      </div>
                      {canManage && (
                        <form action={setAdRequestStatusAction} className="flex flex-wrap items-center gap-1.5">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={r.id} />
                          <input name="note" maxLength={500} defaultValue={r.note ?? ''} aria-label={a.note} placeholder={a.note} className={`${inputCls} min-w-32 flex-1`} />
                          <select name="status" defaultValue={state} aria-label={t.common.status} className={`${inputCls} w-auto`}>
                            {AD_REQUEST_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {a.requestStatuses[s]}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                            {a.setStatus}
                          </button>
                        </form>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>

        <div id="annonces" className="scroll-mt-4">
          <Card title={a.adsTitle}>
            {ads.length === 0 ? (
              <Empty>{a.noAds}</Empty>
            ) : (
              <ul id="ads-list" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {ads.map((x) => (
                  <li key={x.id} className={`overflow-hidden rounded-xl border bg-surface ${shownIds.has(x.id) ? 'border-line' : 'border-line opacity-70'}`}>
                    <div className="relative aspect-[4/3] bg-brand-soft">
                      {/* eslint-disable-next-line @next/next/no-img-element -- صورة الإعلان، للفريق حتّى وهو مخفيّ */}
                      <img {...fileImage(`/api/files/ad/${x.id}`, 'card')} alt={x.title} loading="lazy" className="size-full object-cover" />
                      {x.is_test && <span className="absolute start-0 top-3 rounded-e-full bg-warn px-3 py-1 text-xs font-extrabold text-white">{a.testTag} · TEST</span>}
                    </div>
                    <div className="grid gap-1 p-3 text-sm">
                      <p className="display font-bold text-brand">
                        {x.title} <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                      </p>
                      <p className="text-xs font-semibold text-gold">{x.advertiser_name}</p>
                      <p className="text-xs text-muted">
                        {spaceName(x.space_code)} · <span className="num">{formatDate(x.starts_on)}</span> {locale === 'ar' ? '←' : '→'} <span className="num">{x.ends_on ? formatDate(x.ends_on) : a.open}</span>
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                        <Pill tone={shownIds.has(x.id) ? 'green' : 'gray'}>{shownIds.has(x.id) ? a.shownNow : a.notShown}</Pill>
                        {canManage && (
                          <form action={setAdActiveAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={x.id} />
                            <input type="hidden" name="active" value={x.is_active ? '0' : '1'} />
                            <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                              {x.is_active ? a.hide : a.show}
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {canManage && (
              <details id="nouvelle" className="mt-5 scroll-mt-4 rounded-xl border border-dashed border-line-strong p-4">
                <summary className="display cursor-pointer text-base font-bold text-brand">{a.newAd}</summary>
                <form action={createAdAction} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="locale" value={locale} />
                  <Field label={a.space}>
                    <select id="na-space" name="space_code" required defaultValue="vitrine" className="ui-input">
                      {offered.map((s) => (
                        <option key={s.code} value={s.code}>
                          {nameOf(locale, s)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={a.advertiser}>
                    <input id="na-advertiser" name="advertiser_name" required minLength={2} maxLength={80} className="ui-input" />
                  </Field>
                  <Field label={a.adTitle}>
                    <input id="na-title" name="title" required minLength={2} maxLength={80} className="ui-input" />
                  </Field>
                  <Field label={a.adSubtitle} optional={t.common.optional}>
                    <input id="na-subtitle" name="subtitle" maxLength={140} className="ui-input" />
                  </Field>
                  <Field label={a.link} hint={a.linkHint} optional={t.common.optional}>
                    <input id="na-link" name="link_url" dir="ltr" maxLength={300} className="ui-input" />
                  </Field>
                  <Field label={a.image} hint={a.imageHint}>
                    <input id="na-image" name="image" type="file" required accept="image/jpeg,image/png,image/webp" className="ui-input" />
                  </Field>
                  <Field label={a.startsOn}>
                    <input id="na-start" name="starts_on" type="date" dir="ltr" required defaultValue={todayIso()} className="ui-input" />
                  </Field>
                  <Field label={a.endsOn} optional={t.common.optional}>
                    <input id="na-end" name="ends_on" type="date" dir="ltr" className="ui-input" />
                  </Field>
                  <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
                    <input id="na-test" type="checkbox" name="is_test" className="accent-brand" />
                    {a.isTest}
                  </label>
                  <div className="sm:col-span-2">
                    <button type="submit" className={btnPrimary}>
                      {a.newAd}
                    </button>
                  </div>
                </form>
              </details>
            )}
          </Card>
        </div>

        <div id="espaces" className="scroll-mt-4">
          <Card title={a.spacesTitle} hint={a.priceHint}>
            <div className="grid gap-4 lg:grid-cols-2">
              {offered.map((s) => (
                <form key={s.code} action={saveAdSpaceAction} className="grid content-start gap-3 rounded-xl border border-line p-4">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="code" value={s.code} />
                  <h3 className="display text-base font-bold text-brand">{nameOf(locale, s)}</h3>
                  <p className="text-xs leading-6 text-ink-soft">{locale === 'fr' ? s.summary_fr : s.summary_ar}</p>
                  <Field label={a.spacePrice}>
                    <input id={`sp-price-${s.code}`} name="monthly_price" inputMode="decimal" dir="ltr" required defaultValue={decimal(s.monthly_price)} disabled={!canManage} className="ui-input" />
                  </Field>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input id={`sp-active-${s.code}`} type="checkbox" name="is_active" defaultChecked={s.is_active} disabled={!canManage} className="accent-brand" />
                    {t.common.active}
                  </label>
                  {canManage && (
                    <button type="submit" className={btnPrimary}>
                      {t.common.save}
                    </button>
                  )}
                </form>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
