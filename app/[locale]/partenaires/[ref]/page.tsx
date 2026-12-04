import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import Icon from '@/components/Icon'
import ModelCard from '@/components/ModelCard'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Banner, Field, Flash, Pill, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { pickArticleAction } from '@/lib/actions/basket'
import { chooseArchitectAction } from '@/lib/actions/board'
import { sendPartnerLeadAction } from '@/lib/actions/partners'
import { getSession } from '@/lib/auth'
import { chosenIds, getMyDraft } from '@/lib/board-queries'
import { byFamily } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { displayPhone } from '@/lib/citizens'
import { formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { taglineOf } from '@/lib/partner-profile'
import { LOAN_YEARS, leadKindOf, partnerSlug, refFromSlug } from '@/lib/partners'
import { readBasket } from '@/lib/visitor-basket'
import { pageSeo, partnerDescription } from '@/lib/seo'
import Turnstile from '@/components/Turnstile'
import { fileImage } from '@/lib/file-image'
import { publicCatalogue, publicChoiceCategories, publicGovernorates, publicModelSettings, publicModelsOf, publicPartner, publicPartnerMeta } from '@/lib/public-cache'
import { articleIn, frenchMeta, hasArabic, partnerIn, partnerReadyInFrench, tagsIn } from '@/lib/french-text'
import { firstModels } from '@/lib/model-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const raw = refFromSlug(ref) ? await publicPartner(refFromSlug(ref) as string) : null
  if (!raw) return { ...pageSeo(locale, `/partenaires/${ref}`, t), title: t.partners.title }
  // النصوص بالفرنسية (04/12/2026): الاسم والسطر بالفرنسية كي يكونو، والنسخة اللي مازالت بالعربي ما تتفهرسش
  const partner = partnerIn(locale, raw)
  // وصفها هي (أوديت 04/12/2026): الاسم، المهنة، الولاية، وسطرها — والاتّصال ديما عن طريق اللَّبنة
  const governorates = await publicGovernorates()
  const governorate = governorates.find((g) => g.code === partner.governorate_code)
  const description = partnerDescription(t.seo.detail, {
    company: partner.company_name,
    trade: t.partners.trades[partner.trade],
    place: governorate ? nameOf(locale, governorate) : null,
    tagline: taglineOf(partner),
  })
  // frenchMeta بعد pageSeo: كي الفرنسية مازالت بالعربي، قاعدتها (noindex، بلا hreflang fr) هي اللي تغلب
  return { ...pageSeo(locale, `/partenaires/${partnerSlug(raw.ref)}`, t), title: partner.company_name, description, ...frenchMeta(locale, `/partenaires/${partnerSlug(raw.ref)}`, partnerReadyInFrench(raw)) }
}

/**
 * صفحة شريك — ما يراه الحريف عنه: شعاره، مهنته، تعريفه، أعماله، كاتالوجه، وكيف يتّصل به.
 * شريكٌ بلا باك جارٍ = صفحة غير موجودة: لا نقول إنّه كان هنا.
 *
 * منذ 19/11/2026 الصفحة تتبع المهنة:
 *   · المعماري — اختصاصاته، خبرته، تصاميمه باسمه، «استشر المعماري»، و«اختاره لمشروعي».
 *   · البنك — «اطلب تمويل»: المبلغ والمدّة، ولا شيء غير ما يكتبه صاحب الطلب.
 *   · غيرهما — كاتالوجه بمجموعاته («الألوان»، «دهن داخلي»…) وكلّ قطعة تُزاد للسلّة من هنا.
 *
 * ومنذ 23/11/2026 على الصور اللي بعثها صاحب المشروع (صفحة شركة في موقع آخر — الفكرة لا الألوان ولا
 * النصوص): بطاقة رأس (صورة، مهنة، سطر يقول شنوّا تعمل، الولاية، كلماتها)، شريط أفعال يبدا بـ«اطلب ديفي
 * من اللَّبنة» (الاتّصال يتعدّى من اللَّبنة)، أعمالها، «عن الشركة»، وفي الجنب «الإحداثيات» بفروعها
 * وأوقاتها وخريطتها. والاختيار من كاتالوجها للزائر كذلك (باني الزائر).
 */
export default async function PartnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ref: string }>
  searchParams: Promise<{ ok?: string; err?: string; modele?: string; tous?: string }>
}) {
  const { locale: rawLocale, ref: slug } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const f = t.fiche
  const ref = refFromSlug(slug)
  if (!ref) notFound()

  const [session, raw, governorates, categories] = await Promise.all([getSession(), publicPartner(ref), publicGovernorates(), publicChoiceCategories()])
  if (!raw) notFound()
  // الصفحة الفرنسية والنصّ مازال بالعربي: قارئ الشاشة يقراه بالعربي
  const textLang = (text: string | null) => (locale === 'fr' && hasArabic(text) ? 'ar' : undefined)
  // الكلمات وتعاليق الصور ما عندهاش نسخة فرنسية: على الصفحة الفرنسية تبان الفرنسية منها برك
  const frenchOnly = (text: string | null) => (textLang(text) ? null : text)
  const localized = partnerIn(locale, raw)
  const partner =
    locale === 'fr'
      ? { ...localized, tags: tagsIn(locale, localized.tags), media: localized.media.map((m) => ({ ...m, caption: frenchOnly(m.caption) })) }
      : localized
  const isCitizen = !!session?.citizenId
  // الاختيار من الكاتالوج: الحريف في لوحته، والزائر في بانيه (23/11/2026). غيرهما لا يختار
  const canPick = isCitizen || !session
  const kind = leadKindOf(partner.trade)
  const isArchitect = partner.trade === 'architecte'
  const [catalogue, designs, mine, draft, meta] = await Promise.all([
    publicCatalogue(undefined, partner.supplier_id),
    isArchitect ? publicModelsOf(partner.supplier_id) : Promise.resolve([]),
    isCitizen ? chosenIds(session.citizenId as string) : session ? Promise.resolve(new Set<string>()) : readBasket().then((ids) => new Set(ids)),
    isCitizen && isArchitect ? getMyDraft(session.citizenId as string) : Promise.resolve(null),
    publicPartnerMeta([partner.supplier_id]),
  ])
  const articles = catalogue.slice(0, partner.max_articles).map((a) => articleIn(locale, a))
  const verified = meta.get(partner.supplier_id)?.verified ?? false
  const zoneOf = (code: string | null) => {
    const name = nameOf(locale, governorates.find((g) => g.code === code))
    return name === '—' ? '' : name
  }
  const zone = zoneOf(partner.governorate_code)
  const here = `/${locale}/partenaires/${partnerSlug(partner.ref)}`
  const about = designs.find((m) => m.slug === sp.modele) ?? null
  // «تصاميمه»: العدد من الإدارة (04/12/2026، 0 = الكلّ)؛ «شوف الكلّ» (?tous=1) يحلّهم الكلّ
  const shownDesigns = isArchitect && sp.tous !== '1' ? firstModels(designs, (await publicModelSettings()).architect_designs_count) : designs
  const chosen = draft?.architect_id === partner.supplier_id
  const back = isArchitect ? `/${locale}/architectes` : kind === 'financing' ? `/${locale}/financement` : `/${locale}/partenaires`
  const backLabel = isArchitect ? t.archi.all : kind === 'financing' ? t.bank.title : p.title
  const myProject = `/${locale}/${isCitizen ? 'citoyen/projet' : 'projet'}`
  const tagline = taglineOf(partner)
  // البانيير في بطاقة الرأس: أوّل صورة من أعماله (غلاف «افتح شركتك»)، وإلّا صورة أوّل قطعة في كاتالوجه، وشعاره فوقه في الركن؛ بلا صورة، الشعار وحده
  const cover = partner.media[0]?.id ?? articles.find((a) => a.cover)?.cover ?? null
  const ctaTitle = kind === 'consultation' ? t.archi.consultTitle : kind === 'financing' ? t.bank.requestTitle : t.cat.quote
  const hasCoordinates = !!(zone || partner.address || partner.phone || partner.opening_hours || partner.maps_url || partner.branches.length > 0)
  const telOf = (phone: string) => `tel:+216${phone.replace(/\D/g, '').slice(-8)}`

  /** سطر من «الإحداثيات»: أيقونة، تسمية صغيرة، وقيمة */
  const line = (icon: 'pin' | 'phone' | 'clock', label: string, value: React.ReactNode) => (
    <div className="flex items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-gold">
        <Icon name={icon} className="size-4.5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-faint">{label}</p>
        <div lang={typeof value === 'string' ? textLang(value) : undefined} className="text-sm font-semibold break-words text-ink">
          {value}
        </div>
      </div>
    </div>
  )
  const phoneLink = (phone: string) => (
    <a href={telOf(phone)} className="tap num inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1 font-bold text-brand hover:border-brand">
      {ltr(displayPhone(phone))}
    </a>
  )
  const mapLink = (url: string, label: string) => (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={`${btnGhost} ${btnSmall} w-full`}>
      <Icon name="route" className="size-4" />
      {label}
    </a>
  )

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/partenaires/${partnerSlug(partner.ref)}`} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <Link href={back} className="tap inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
          {locale === 'ar' ? '→' : '←'} {backLabel}
        </Link>

        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          <div className="grid min-w-0 gap-6">
            {/* ── بطاقة الرأس ── */}
            <section id="partner-head" className="overflow-hidden rounded-2xl border border-line bg-surface">
              {/* الغلاف بانيير عريض كيما مزاد (03/12/2026، «إيه، اعمله»): صورة الغلاف من «افتح شركتك» = أوّل صورة من أعمالو */}
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                <img id="partner-banner" {...fileImage(`/api/files/partner/${cover}`, 'wide', '(min-width: 1152px) 760px, (min-width: 1024px) 66vw, 100vw')} alt="" fetchPriority="high" className="aspect-[2/1] w-full object-cover sm:aspect-[3/1]" />
              ) : (
                <div className="h-1 bg-gold" aria-hidden="true" />
              )}
              <div className="p-4 sm:p-5">
                {/* الشعار فوق البانيير في الركن */}
                {cover && (
                  <div className="-mt-14 mb-3 sm:-mt-16">
                    <span id="partner-banner-logo" className="inline-block rounded-[1.25rem] border-4 border-surface bg-surface shadow-sm">
                      <PartnerLogo id={partner.logo_media_id} name={partner.company_name} size="lg" />
                    </span>
                  </div>
                )}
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

                <div className="mt-3 flex items-start gap-4">
                  {!cover && <PartnerLogo id={partner.logo_media_id} name={partner.company_name} size="lg" />}
                  <div className="min-w-0 flex-1">
                    <h1 lang={textLang(partner.company_name)} className="display text-2xl leading-tight font-extrabold break-words text-brand sm:text-3xl">{partner.company_name}</h1>
                    {tagline && (
                      <p id="partner-tagline" className="mt-1.5 text-sm leading-6 text-ink-soft">
                        {tagline}
                      </p>
                    )}
                    {zone && (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-sm text-muted">
                        <Icon name="pin" className="size-4" />
                        {zone}
                      </p>
                    )}
                  </div>
                </div>

                {partner.tags.length > 0 && (
                  <ul id="partner-tags" aria-label={f.keywords} className="mt-4 flex flex-wrap gap-1.5">
                    {partner.tags.map((tag) => (
                      <li key={tag} className="rounded-full border border-line-strong bg-surface-2 px-3 py-1 text-xs font-semibold text-ink-soft">
                        {tag}
                      </li>
                    ))}
                  </ul>
                )}

                {/* ── شريط الأفعال: الأوّل دائماً عبر اللَّبنة ── */}
                <div id="partner-actions" className="mt-4 grid overflow-hidden rounded-xl border border-line sm:auto-cols-fr sm:grid-flow-col">
                  <a href="#contact" className="flex items-center justify-between gap-3 bg-gold-light px-4 py-3 text-brand-deep transition hover:brightness-95 sm:col-span-2">
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold opacity-80">{t.brand}</span>
                      <span className="display block text-base font-extrabold">{ctaTitle}</span>
                    </span>
                    <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
                  </a>
                  {partner.phone && (
                    <a href={telOf(partner.phone)} className="flex items-center gap-2.5 border-t border-line px-4 py-3 hover:bg-surface-2 sm:border-t-0 sm:border-s">
                      <Icon name="phone" className="size-5 text-gold" />
                      <span className="min-w-0">
                        <span className="block text-[11px] font-semibold text-faint">{f.phone}</span>
                        <span className="num block text-sm font-bold text-ink">{ltr(displayPhone(partner.phone))}</span>
                      </span>
                    </a>
                  )}
                  {partner.website && (
                    <a href={partner.website} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2.5 border-t border-line px-4 py-3 hover:bg-surface-2 sm:border-t-0 sm:border-s">
                      <Icon name="globe" className="size-5 text-gold" />
                      <span className="min-w-0">
                        <span className="block text-[11px] font-semibold text-faint">{f.website}</span>
                        <span dir="ltr" className="block truncate text-sm font-bold text-ink">
                          {partner.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                        </span>
                      </span>
                    </a>
                  )}
                </div>
              </div>
            </section>

            {/* ── صور أعماله في دوائر: نقرة تنزل للصورة ── */}
            {kind !== 'financing' && partner.media.length > 1 && (
              <ul id="partner-stories" className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-1">
                {partner.media.slice(0, 8).map((m) => (
                  <li key={m.id} className="w-20 shrink-0 text-center">
                    <a href={`#photo-${m.id}`} className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                      <img {...fileImage(`/api/files/partner/${m.id}`, 'thumb')} alt="" loading="lazy" className="mx-auto size-18 rounded-full border-2 border-gold object-cover p-0.5" />
                      <span className="mt-1 line-clamp-2 block text-[11px] leading-4 font-semibold text-ink-soft">{m.caption ?? partner.company_name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}

            {isArchitect && (partner.specialties.length > 0 || partner.experience_years !== null || partner.order_number) && (
              <dl id="architect-profile" className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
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

            {/* ── أعماله: الصورة وعليها عنوانها. مزوّدٌ بلا صور أعمال وله كاتالوج: الكاتالوج يكفي ── */}
            {kind !== 'financing' && (partner.media.length > 0 || articles.length === 0) && (
              <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="display inline-flex items-center gap-2 text-lg font-bold text-brand">
                    <Icon name="briefcase" className="size-5 text-gold" />
                    {p.works}
                  </h2>
                  {partner.media.length > 0 && <span className="num text-xs font-semibold text-muted">{formatNumber(partner.media.length)}</span>}
                </div>
                {partner.media.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{p.noWorks}</p>
                ) : (
                  <ul id="partner-photos" className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    {partner.media.map((m) => (
                      <li key={m.id} id={`photo-${m.id}`} className="relative scroll-mt-24 overflow-hidden rounded-xl border border-line bg-surface-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                        <img {...fileImage(`/api/files/partner/${m.id}`, 'card')} alt={m.caption ?? partner.company_name} loading="lazy" className="aspect-[4/5] w-full object-cover" />
                        {m.caption && <p className="absolute inset-x-0 bottom-0 bg-brand-deep/75 px-2.5 py-2 text-xs leading-5 font-semibold text-white">{m.caption}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {isArchitect && (
              <section>
                <h2 className="display text-lg font-bold text-brand">{t.archi.designs}</h2>
                {designs.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{t.archi.noDesigns}</p>
                ) : (
                  <>
                    <div id="architect-designs" className="mt-3 grid scroll-mt-4 gap-5 sm:grid-cols-2">
                      {shownDesigns.map((m) => (
                        <ModelCard key={m.id} model={m} locale={locale} t={t} />
                      ))}
                    </div>
                    {shownDesigns.length < designs.length && (
                      <Link id="architect-designs-all" href={`${here}?tous=1#architect-designs`} className={`${btnGhost} mt-4`}>
                        {t.fiche.seeAll} · <span className="num">{formatNumber(designs.length)}</span>
                      </Link>
                    )}
                  </>
                )}
              </section>
            )}

            {articles.length > 0 && (
              <section id="partner-articles" className="scroll-mt-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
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
                                <img {...fileImage(`/api/files/partner/${a.cover}`, 'card')} alt={a.name} loading="lazy" className="h-full w-full object-cover" />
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
                              <Link href={myProject} className={`${btnGhost} ${btnSmall} w-full`}>
                                {t.choices.inProject}
                              </Link>
                            ) : canPick ? (
                              <form action={pickArticleAction}>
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

            {partner.presentation && (
              <section id="partner-about" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <h2 className="display inline-flex items-center gap-2 text-lg font-bold text-brand">
                  <Icon name="info" className="size-5 text-gold" />
                  {f.about}
                </h2>
                <p lang={textLang(partner.presentation)} className="mt-2 text-sm leading-7 whitespace-pre-line text-ink-soft">{partner.presentation}</p>
              </section>
            )}
          </div>

          <div className="grid gap-4">
            <aside id="contact" className="scroll-mt-4 rounded-2xl border border-gold bg-surface p-5">
              {/* المزوّد: «اطلب ديفي من اللَّبنة» (المرحلة 5، 21/11/2026) — الاتّصال يتعدّى من اللَّبنة */}
              <h2 className="display text-lg font-bold text-brand">{ctaTitle}</h2>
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
                  <input id="lead-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={session?.citizenId ? session.fullName : ''} className="ui-input" />
                </Field>
                <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
                  <input id="lead-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className="ui-input" />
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
                  <textarea id="lead-message" name="message" rows={3} maxLength={600} className="ui-input" />
                </Field>
                <button type="submit" className={btnPrimary}>
                  {kind === 'consultation' ? t.archi.consultSend : kind === 'financing' ? t.bank.send : t.cat.quoteSend}
                </button>
                <Turnstile />
              </form>
              {kind === 'financing' && <p className="mt-3 text-xs leading-6 text-faint">{t.bank.notAdvice}</p>}
              <div className="mt-4 border-t border-line pt-3">
                <Link href={`/${locale}/commencer`} className={btnGhost}>
                  {t.journey.title}
                </Link>
              </div>
            </aside>

            {/* ── الإحداثيات: المقرّ، الفروع، الأوقات، والخريطة ── */}
            {hasCoordinates && (
              <aside id="partner-coordinates" className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-lg bg-gold-soft text-gold">
                    <Icon name="pin" className="size-4.5" />
                  </span>
                  <div>
                    <h2 className="display text-base font-bold text-brand">{f.contact}</h2>
                    <p className="text-xs text-muted">{f.contactLede}</p>
                  </div>
                </div>

                <div className="mt-4 grid gap-2.5">
                  <details open className="group rounded-xl border border-line">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5">
                      <span className="inline-flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                        <Icon name="building" className="size-4.5 text-gold" />
                        <span className="truncate">
                          {f.main}
                          {zone && ` — ${zone}`}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-ok">
                          <Icon name="star" className="size-3.5" />
                          {f.mainBadge}
                        </span>
                      </span>
                      <Icon name="chevron" className="size-4 shrink-0 rotate-90 text-muted transition group-open:-rotate-90" />
                    </summary>
                    <div className="grid gap-3 border-t border-line px-3 py-3">
                      {partner.address && line('pin', f.address, partner.address)}
                      {partner.phone && line('phone', f.phone, phoneLink(partner.phone))}
                      {partner.maps_url && mapLink(partner.maps_url, f.map)}
                      {!partner.address && !partner.phone && !partner.maps_url && <p className="text-sm text-muted">{zone}</p>}
                    </div>
                  </details>

                  {partner.branches.map((b) => {
                    const where = zoneOf(b.governorate_code)
                    return (
                      <details key={b.id} className="group rounded-xl border border-line">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5">
                          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                            <Icon name="store" className="size-4.5 text-gold" />
                            <span className="truncate">
                              {b.label}
                              {where && ` — ${where}`}
                            </span>
                          </span>
                          <Icon name="chevron" className="size-4 shrink-0 rotate-90 text-muted transition group-open:-rotate-90" />
                        </summary>
                        <div className="grid gap-3 border-t border-line px-3 py-3">
                          {b.address && line('pin', f.address, b.address)}
                          {b.phone && line('phone', f.phone, phoneLink(b.phone))}
                          {b.opening_hours && line('clock', f.hours, b.opening_hours)}
                          {b.maps_url && mapLink(b.maps_url, f.map)}
                        </div>
                      </details>
                    )
                  })}
                </div>

                {partner.opening_hours && <div className="mt-4 border-t border-line pt-4">{line('clock', f.hours, partner.opening_hours)}</div>}
                {partner.maps_url && (
                  <a href={partner.maps_url} target="_blank" rel="noopener noreferrer nofollow" className={`${btnGold} mt-4 w-full`}>
                    <Icon name="route" className="size-4" />
                    {f.route}
                  </a>
                )}
              </aside>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
