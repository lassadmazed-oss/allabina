import Link from 'next/link'
import { Btn, Empty, MoreItem, Notice, PageHead, Sheet } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Field, Pill, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { createAdAction, saveAdSpaceAction, setAdActiveAction, setAdRequestStatusAction } from '@/lib/actions/ads'
import { getAdRequests, getAdSpaces, getAds, getShownAds } from '@/lib/ad-queries'
import { AD_REQUEST_STATUSES, isAdRequestStatus, isAdSpace, isSpaceShown } from '@/lib/ads'
import { requirePartnersOffice } from '@/lib/partner-office-guard'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { phoneLabel } from '@/lib/partners'
import { fileImage } from '@/lib/file-image'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).ads.adminTitle }
}

const decimal = (n: number) => String(n).replace('.', ',')

/** the errors the «new ad» form comes back with (lib/actions/ads.ts → `#nouvelle`): the sheet opens again on them */
const NOT_NEW_AD = new Set(['amount_invalid', 'not_found', 'generic'])

/**
 * المساحات الإشهارية عند الفريق — «خلّق لنا مساحات إشهارية، مش نبيعوها للعباد احنا زادة»
 * (صاحب المشروع، 19/11/2026): طلبات المعلنين، الإعلانات (بصورها، ما يظهر منها وما لا يظهر)،
 * وأثمان المساحتين. إعلان التجربة يُعلَّم هنا، فيُكتب عليه «تجربة» أينما ظهر.
 *
 * compact (owner 08/12/2026, «admin compact»): no lede; «new ad» in a sheet; the ads (photos, 2 per row on a phone) in
 * their own box; the advertisers' requests (open while one waits) and the spaces' prices folded behind one line with
 * their count; the pitch and the public page behind «⋯». The anchors the actions return to stay: #demandes, #annonces,
 * #espaces, #nouvelle.
 */
export default async function AdsAdminPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const a = t.ads
  const session = await requirePartnersOffice(locale)
  const canManage = session.permissions.has('suppliers.ads')
  const [spaces, ads, shown, requests] = await Promise.all([getAdSpaces(false), getAds(), getShownAds(), getAdRequests()])
  const shownIds = new Set(shown.map((x) => x.id))
  // ما يُعرض للإنشاء وللتسعير: المساحات الظاهرة في الموقع (الشريط الدوّار مخبّى منذ 24/11/2026)
  const offered = spaces.filter((s) => isSpaceShown(s.code))
  const spaceName = (code: string | null) => (code && isAdSpace(code) ? nameOf(locale, spaces.find((s) => s.code === code)) : '—')
  const tone = { new: 'gold', contacted: 'blue', closed: 'gray' } as const
  const NEW_SHEET = 'ad-new'
  const here = `/${locale}/admin/publicite`
  // a request still to handle keeps its fold open
  const waiting = requests.filter((r) => (isAdRequestStatus(r.status) ? r.status : 'new') !== 'closed').length

  return (
    <>
      <PageHead
        title={a.adminTitle}
        action={
          canManage ? (
            <Btn sheet={NEW_SHEET} kind="gold" size="sm">
              {a.newAd}
            </Btn>
          ) : undefined
        }
        more={
          <>
            <MoreItem href={`/${locale}/admin/prospection/presentation?tab=ads`} ai="megaphone" label={t.admin3.commercial.openPitch} />
            <MoreItem href={`/${locale}/publicite`} ai="globe" label={a.title} />
          </>
        }
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
        moreId="ads-more"
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div className="ak-folds aa-folds aa-folds--top">
        <details id="demandes" className="ak-fold scroll-mt-4" open={waiting > 0}>
          <summary>
            {a.requestsTitle} (<span className="num">{formatNumber(requests.length)}</span>)
          </summary>
          <div>
            {requests.length === 0 ? (
              <p className="text-sm text-muted">{a.noRequests}</p>
            ) : (
              <ul className="grid max-h-[40dvh] gap-1.5 overflow-y-auto overscroll-contain">
                {requests.map((r) => {
                  const state = isAdRequestStatus(r.status) ? r.status : 'new'
                  return (
                    <li key={r.id} className="grid gap-1.5 rounded-lg border border-line p-2 text-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-center">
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
                        {r.message && <p className="mt-1 line-clamp-3 whitespace-pre-line text-ink-soft">{r.message}</p>}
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
          </div>
        </details>
      </div>

      <div id="annonces" className="scroll-mt-4">
        <h2 className="aa-h2">
          {a.adsTitle} <span className="num text-muted">({formatNumber(ads.length)})</span>
        </h2>
        {ads.length === 0 ? (
          <Empty ai="megaphone" title={a.noAds} />
        ) : (
          <Fit label={a.adsTitle}>
            <ul id="ads-list" className="aa-tiles">
              {ads.map((x) => (
                <li key={x.id} className={`overflow-hidden rounded-xl border bg-surface ${shownIds.has(x.id) ? 'border-line' : 'border-line opacity-70'}`}>
                  <div className="relative aspect-[16/10] bg-brand-soft">
                    {/* eslint-disable-next-line @next/next/no-img-element -- صورة الإعلان، للفريق حتّى وهو مخفيّ */}
                    <img {...fileImage(`/api/files/ad/${x.id}`, 'card')} alt={x.title} loading="lazy" className="size-full object-cover" />
                    {x.is_test && <span className="absolute start-0 top-2 rounded-e-full bg-warn px-2.5 py-0.5 text-[0.7rem] font-extrabold text-white">{a.testTag} · TEST</span>}
                  </div>
                  <div className="grid gap-0.5 p-2 text-sm">
                    <p className="display font-bold break-words text-brand">
                      {x.title} <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                    </p>
                    <p className="text-xs font-semibold break-words text-gold">{x.advertiser_name}</p>
                    <p className="text-xs text-muted">
                      {spaceName(x.space_code)} · <span className="num">{formatDate(x.starts_on)}</span> {locale === 'ar' ? '←' : '→'} <span className="num">{x.ends_on ? formatDate(x.ends_on) : a.open}</span>
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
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
          </Fit>
        )}
      </div>

      <div className="ak-folds aa-folds">
        <details id="espaces" className="ak-fold scroll-mt-4" open={sp.err === 'amount_invalid' || sp.ok === 'saved'}>
          <summary>
            {a.spacesTitle} (<span className="num">{formatNumber(offered.length)}</span>)
          </summary>
          <div>
            <p className="mb-2 text-xs leading-5 text-muted">{a.priceHint}</p>
            <div className="grid gap-2 lg:grid-cols-2">
              {offered.map((s) => (
                <form key={s.code} action={saveAdSpaceAction} className="grid content-start gap-2 rounded-xl border border-line p-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="code" value={s.code} />
                  <h3 className="display text-base font-bold text-brand">{nameOf(locale, s)}</h3>
                  <p className="text-xs leading-5 text-ink-soft">{locale === 'fr' ? s.summary_fr : s.summary_ar}</p>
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
          </div>
        </details>
      </div>

      {canManage && (
        <Sheet id={NEW_SHEET} title={a.newAd} kicker={a.adminTitle} size="wide" defaultOpen={!!sp.err && !NOT_NEW_AD.has(sp.err)} closeHref={sp.err ? here : undefined} closeLabel={t.v4admin.close} notice={sp.err && !NOT_NEW_AD.has(sp.err) ? <Notice err={sp.err} t={t} /> : null}>
          <section id="nouvelle" className="scroll-mt-4">
            <form action={createAdAction} className="grid gap-3 sm:grid-cols-2">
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
          </section>
        </Sheet>
      )}
    </>
  )
}
