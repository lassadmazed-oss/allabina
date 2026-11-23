import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import ModelCard from '@/components/ModelCard'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Banner, Field, Flash, Pill, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { chooseArchitectAction, chooseArticleAction } from '@/lib/actions/board'
import { sendPartnerLeadAction } from '@/lib/actions/partners'
import { getSession } from '@/lib/auth'
import { chosenIds, getMyDraft } from '@/lib/board-queries'
import { byFamily, getCatalogue, getChoiceCategories, getPartnerMeta } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { displayPhone } from '@/lib/citizens'
import { formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import Icon from '@/components/Icon'
import { getPublishedModelsOf } from '@/lib/model-queries'
import { getVisiblePartner } from '@/lib/partner-queries'
import { LOAN_YEARS, leadKindOf, partnerSlug, refFromSlug } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  const partner = refFromSlug(ref) ? await getVisiblePartner(refFromSlug(ref) as string) : null
  return { title: partner?.company_name ?? getDict(toLocale(locale)).partners.title }
}

/**
 * صفحة شريك — ما يراه الحريف عنه: شعاره، مهنته، تعريفه، أعماله، كاتالوجه، وكيف يتّصل به.
 * شريكٌ بلا باك جارٍ = صفحة غير موجودة: لا نقول إنّه كان هنا.
 *
 * منذ 19/11/2026 الصفحة تتبع المهنة:
 *   · المعماري — اختصاصاته، خبرته، تصاميمه باسمه، «استشر المعماري»، و«اختاره لمشروعي».
 *   · البنك — «اطلب تمويل»: المبلغ والمدّة، ولا شيء غير ما يكتبه صاحب الطلب.
 *   · غيرهما — كاتالوجه بمجموعاته («الألوان»، «دهن داخلي»…) وكلّ قطعة تُزاد للسلّة من هنا.
 */
export default async function PartnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ref: string }>
  searchParams: Promise<{ ok?: string; err?: string; modele?: string }>
}) {
  const { locale: rawLocale, ref: slug } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const ref = refFromSlug(slug)
  if (!ref) notFound()

  const [session, partner, governorates, categories] = await Promise.all([getSession(), getVisiblePartner(ref), getGovernorates(), getChoiceCategories()])
  if (!partner) notFound()
  const isCitizen = session?.kind === 'citizen' && !!session.citizenId
  const kind = leadKindOf(partner.trade)
  const isArchitect = partner.trade === 'architecte'
  const [catalogue, designs, mine, draft] = await Promise.all([
    getCatalogue({ supplierId: partner.supplier_id }),
    isArchitect ? getPublishedModelsOf(partner.supplier_id) : Promise.resolve([]),
    isCitizen ? chosenIds(session.citizenId as string) : Promise.resolve(new Set<string>()),
    isCitizen && isArchitect ? getMyDraft(session.citizenId as string) : Promise.resolve(null),
  ])
  const articles = catalogue.slice(0, partner.max_articles)
  const verified = (await getPartnerMeta([partner.supplier_id])).get(partner.supplier_id)?.verified ?? false
  const zone = nameOf(locale, governorates.find((g) => g.code === partner.governorate_code))
  const here = `/${locale}/partenaires/${partnerSlug(partner.ref)}`
  const about = designs.find((m) => m.slug === sp.modele) ?? null
  const chosen = draft?.architect_id === partner.supplier_id
  const back = isArchitect ? `/${locale}/architectes` : kind === 'financing' ? `/${locale}/financement` : `/${locale}/partenaires`
  const backLabel = isArchitect ? t.archi.all : kind === 'financing' ? t.bank.title : p.title

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/partenaires/${partnerSlug(partner.ref)}`} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <Link href={back} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          {locale === 'ar' ? '→' : '←'} {backLabel}
        </Link>

        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0">
            <div className="flex items-center gap-4">
              <PartnerLogo id={partner.logo_media_id} name={partner.company_name} size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone="blue">{p.trades[partner.trade]}</Pill>
                  {partner.featured && <Pill tone="gold">{p.featured}</Pill>}
                  {verified && (
                    <span id="partner-verified" title={t.cat.verifiedHint} className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 text-xs font-bold text-ok">
                      <Icon name="shield" className="size-3.5" />
                      {t.cat.verified}
                    </span>
                  )}
                </div>
                <h1 className="display mt-1 text-2xl font-extrabold break-words text-brand sm:text-3xl">{partner.company_name}</h1>
                {zone !== '—' && <p className="mt-0.5 text-sm text-muted">{zone}</p>}
              </div>
            </div>

            {isArchitect && (partner.specialties.length > 0 || partner.experience_years !== null || partner.order_number) && (
              <dl id="architect-profile" className="mt-5 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div>
                  <dt className="text-xs text-muted">{t.archi.specialtiesLabel}</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    {partner.specialties.length === 0
                      ? '—'
                      : partner.specialties.map((s) => (
                          <Pill key={s} tone="gold">
                            {(t.archi.specialties as Record<string, string>)[s] ?? s}
                          </Pill>
                        ))}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t.archi.experience}</dt>
                  <dd className="num mt-1 text-lg font-extrabold text-brand">{partner.experience_years !== null ? formatNumber(partner.experience_years) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t.archi.orderNumber}</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">{partner.order_number ? ltr(partner.order_number) : '—'}</dd>
                </div>
              </dl>
            )}

            {partner.presentation && <p className="mt-4 text-sm leading-7 whitespace-pre-line text-ink-soft">{partner.presentation}</p>}

            {isArchitect && (
              <>
                <h2 className="display mt-8 text-lg font-bold text-brand">{t.archi.designs}</h2>
                {designs.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{t.archi.noDesigns}</p>
                ) : (
                  <div id="architect-designs" className="mt-3 grid gap-5 sm:grid-cols-2">
                    {designs.map((m) => (
                      <ModelCard key={m.id} model={m} locale={locale} t={t} />
                    ))}
                  </div>
                )}
              </>
            )}

            {kind !== 'financing' && (
              <>
                <h2 className="display mt-8 text-lg font-bold text-brand">{p.works}</h2>
                {partner.media.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{p.noWorks}</p>
                ) : (
                  <ul id="partner-photos" className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {partner.media.map((m) => (
                      <li key={m.id} className="overflow-hidden rounded-xl border border-line bg-surface">
                        {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                        <img src={`/api/files/partner/${m.id}`} alt={m.caption ?? partner.company_name} loading="lazy" className="aspect-square w-full object-cover" />
                        {m.caption && <p className="px-2 py-1.5 text-xs text-ink-soft">{m.caption}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {articles.length > 0 && (
              <section id="partner-articles" className="scroll-mt-4">
                <div className="mt-8 flex flex-wrap items-end justify-between gap-2">
                  <h2 className="display text-lg font-bold text-brand">{p.catalogue}</h2>
                  <Link id="partner-catalogue-link" href={`/${locale}/choix?partenaire=${partnerSlug(partner.ref)}`} className="text-sm font-semibold text-brand underline underline-offset-4">
                    {t.cat.itsCatalogue}
                  </Link>
                </div>
                <p className="mt-1 text-xs text-muted">{t.sim.taxHt}</p>
                {byFamily(articles).map(([family, list]) => (
                  <div key={family || 'others'} className="mt-4">
                    <h3 className="text-sm font-bold text-ink">{family || (byFamily(articles).length > 1 ? t.choices.others : '')}</h3>
                    <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {list.map((a) => (
                        <li key={a.article_id} className={`flex flex-col overflow-hidden rounded-xl border bg-surface ${mine.has(a.article_id) ? 'border-gold' : 'border-line'}`}>
                          <Link href={`/${locale}/choix/${articleSlug(a.ref)}`} className="block">
                            <span className="block aspect-square bg-surface-2">
                              {a.cover && (
                                // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                                <img src={`/api/files/partner/${a.cover}`} alt={a.name} loading="lazy" className="h-full w-full object-cover" />
                              )}
                            </span>
                            <span className="block px-2 pt-1.5 text-xs text-muted">{nameOf(locale, categories.find((c) => c.code === a.category_code))}</span>
                            <span className="block px-2 text-sm font-semibold text-ink">{a.name}</span>
                            <span className="block px-2 pb-2 text-sm">
                              <span className="num font-bold text-gold">{formatMoney(a.price, locale)}</span> <span className="text-xs text-muted">{t.choices.unit[a.quantity_mode]}</span>
                              <AmountWords amount={a.price} locale={locale} />
                            </span>
                          </Link>
                          <div className="mt-auto px-2 pb-2">
                            {mine.has(a.article_id) ? (
                              <Link href={`/${locale}/citoyen/projet`} className={`${btnGhost} ${btnSmall} w-full`}>
                                {t.choices.inProject}
                              </Link>
                            ) : isCitizen ? (
                              <form action={chooseArticleAction}>
                                <input type="hidden" name="locale" value={locale} />
                                <input type="hidden" name="article_id" value={a.article_id} />
                                <input type="hidden" name="back" value={here} />
                                <button type="submit" className={`${btnPrimary} ${btnSmall} w-full`}>
                                  {t.choices.addToProject}
                                </button>
                              </form>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}
          </div>

          <aside id="contact" className="scroll-mt-4 rounded-2xl border border-line bg-surface p-5">
            {/* المزوّد: «اطلب ديفي من اللَّبنة» (المرحلة 5، 21/11/2026) — الاتّصال يتعدّى من اللَّبنة */}
            <h2 className="display text-lg font-bold text-brand">{kind === 'consultation' ? t.archi.consultTitle : kind === 'financing' ? t.bank.requestTitle : t.cat.quote}</h2>
            <p className="mt-1 mb-4 text-xs leading-6 text-muted">{kind === 'consultation' ? t.archi.consultLede : kind === 'financing' ? t.bank.requestLede : t.cat.quoteLede}</p>
            <Flash ok={sp.ok} err={sp.err} t={t} />

            {isArchitect && (
              <div className="mb-4 border-b border-line pb-4">
                {chosen ? (
                  <Banner tone="ok">{t.archi.chosen}</Banner>
                ) : isCitizen ? (
                  <form action={chooseArchitectAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="architect_id" value={partner.supplier_id} />
                    <input type="hidden" name="back" value={here} />
                    <button type="submit" className={`${btnGold} min-h-12 w-full text-base`}>
                      {t.archi.choose}
                    </button>
                  </form>
                ) : (
                  !session && (
                    <p className="text-sm leading-6 text-ink-soft">
                      {t.archi.loginToChoose}{' '}
                      <Link href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(here)}`} className="font-semibold text-brand underline underline-offset-4">
                        {t.auth.citizenSignup}
                      </Link>{' '}
                      ·{' '}
                      <Link href={`/${locale}/connexion?next=${encodeURIComponent(here)}`} className="font-semibold text-brand underline underline-offset-4">
                        {t.common.login}
                      </Link>
                    </p>
                  )
                )}
              </div>
            )}

            {partner.phone && (
              <p className="mb-3 text-sm">
                {p.phone}:{' '}
                <a href={`tel:+216${partner.phone}`} className="num font-bold text-brand">
                  {ltr(displayPhone(partner.phone))}
                </a>
              </p>
            )}
            {partner.website && (
              <p className="mb-3 text-sm">
                {p.website}:{' '}
                <a href={partner.website} rel="noopener noreferrer nofollow" target="_blank" dir="ltr" className="font-semibold break-all text-brand underline underline-offset-4">
                  {partner.website.replace(/^https?:\/\//, '')}
                </a>
              </p>
            )}

            <form action={sendPartnerLeadAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="partner" value={partnerSlug(partner.ref)} />
              {about && <input type="hidden" name="model" value={about.slug} />}
              {/* خانة لا يراها الإنسان: من ملأها روبوت */}
              <div aria-hidden="true" className="hidden">
                <label>
                  Company URL
                  <input name="company_url" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              {about && (
                <p className="rounded-lg bg-gold-soft px-3 py-2 text-sm text-brand-deep">
                  {t.archi.consultAbout}: <strong>{locale === 'fr' ? about.title_fr : about.title_ar}</strong>
                </p>
              )}
              <Field label={t.citizens.fullName}>
                <input id="lead-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={session?.kind === 'citizen' ? session.fullName : ''} className={inputCls} />
              </Field>
              <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
                <input id="lead-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className={inputCls} />
              </Field>
              {kind === 'financing' && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <Field label={t.bank.amount}>
                    <input id="lead-amount" name="amount" required inputMode="decimal" dir="ltr" className={`${inputCls} num`} />
                  </Field>
                  <Field label={t.bank.duration}>
                    <select id="lead-duration" name="duration_years" required defaultValue="15" dir="ltr" className={`${inputCls} num`}>
                      {LOAN_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {`${y} ${t.bank.years}`}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
              <Field label={p.message} optional={t.common.optional}>
                <textarea id="lead-message" name="message" rows={3} maxLength={600} className={inputCls} />
              </Field>
              <button type="submit" className={btnPrimary}>
                {kind === 'consultation' ? t.archi.consultSend : kind === 'financing' ? t.bank.send : t.cat.quoteSend}
              </button>
            </form>
            {kind === 'financing' && <p className="mt-3 text-xs leading-6 text-faint">{t.bank.notAdvice}</p>}
            <div className="mt-4 border-t border-line pt-3">
              <Link href={`/${locale}/commencer`} className={btnGhost}>
                {t.journey.title}
              </Link>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
