import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import Icon from '@/components/Icon'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Flash, Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { pickArticleAction } from '@/lib/actions/basket'
import { getSmsSettings } from '@/lib/phone-codes'
import { readBasket } from '@/lib/visitor-basket'
import { getSession } from '@/lib/auth'
import { chosenIds } from '@/lib/board-queries'
import { articleSlug, refFromArticleSlug } from '@/lib/choices'
import { formatMoney, formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { articleDescription, pageSeo } from '@/lib/seo'
import { fileImage } from '@/lib/file-image'
import { articleIn, articleReadyInFrench, frenchMeta, hasArabic } from '@/lib/french-text'
import { publicAllChoiceCategories, publicArticle, publicCatalogue, publicGovernorates, publicPartnerMeta } from '@/lib/public-cache'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const raw = refFromArticleSlug(ref) ? await publicArticle(refFromArticleSlug(ref) as string) : null
  if (!raw) return { ...pageSeo(locale, `/choix/${ref}`, t), title: t.choices.title }
  // النصوص بالفرنسية (04/12/2026): الاسم والوصف بالفرنسية كي يكونو، والنسخة اللي مازالت بالعربي ما تتفهرسش
  const article = articleIn(locale, raw)
  // وصفها هي (أوديت 04/12/2026): الاسم، الصنف، الشركة، وأوّل وصفها — بلا ثمن
  const categories = await publicAllChoiceCategories()
  const category = categories.find((x) => x.code === article.category_code)
  const description = articleDescription(t.seo.detail, {
    name: article.name,
    category: category ? nameOf(locale, category) : null,
    company: article.company_name,
    description: article.description,
  })
  // frenchMeta بعد pageSeo: كي الفرنسية مازالت بالعربي، قاعدتها (noindex، بلا hreflang fr) هي اللي تغلب
  return { ...pageSeo(locale, `/choix/${articleSlug(raw.ref)}`, t), title: article.name, description, ...frenchMeta(locale, `/choix/${articleSlug(raw.ref)}`, articleReadyInFrench(raw)) }
}

/**
 * قطعة من الكاتالوج: صورها، وصفها، ثمنها دون أداءات، ومن يعرضها. غير المعروضة = غير موجودة.
 *
 * العرض الجديد (المرحلة 5 من خطّة 21/11/2026 — أفكار elbatima.tn بألوان اللَّبنة): التصاور تتقلّب (سحب،
 * بلا جافاسكريبت)، «مقترح من» الشركة ببطاقتها، القطعة اللي قبلها واللي بعدها عند نفس الشركة، وزرّان:
 * «زيد لمشروعي» و«اطلب ديفي من اللَّبنة». لا تليفون الشريك هنا: الاتّصال يتعدّى ديما من اللَّبنة.
 */
export default async function ArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ref: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, ref: slug } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const k = t.cat
  const ref = refFromArticleSlug(slug)
  if (!ref) notFound()

  // السرعة (25/11/2026): إعدادات الـSMS مع الباقي، موش بعدهم
  const [session, raw, categories, sms] = await Promise.all([getSession(), publicArticle(ref), publicAllChoiceCategories(), getSmsSettings()])
  if (!raw) notFound()
  const article = articleIn(locale, raw)
  const isCitizen = !!session?.citizenId
  // «الاختيار زادة يطلب الاسم والرقم قبل» (23/11/2026): الزائر يُقال له قبل ما يضغط
  const needAccount = !session && sms.gate_estimate
  const [mine, rawSiblings, meta, governorates] = await Promise.all([
    // الحريف: لوحته. الزائر: بانيه في متصفّحه (23/11/2026). غيرهما لا يختار
    isCitizen && session.citizenId ? chosenIds(session.citizenId) : session ? Promise.resolve(new Set<string>()) : readBasket().then((ids) => new Set(ids)),
    publicCatalogue(undefined, article.supplier_id),
    publicPartnerMeta([article.supplier_id]),
    publicGovernorates(),
  ])
  const siblings = rawSiblings.map((a) => articleIn(locale, a))
  // الصفحة الفرنسية والنصّ مازال بالعربي: قارئ الشاشة يقراه بالعربي
  const textLang = (text: string | null) => (locale === 'fr' && hasArabic(text) ? 'ar' : undefined)
  const here = `/${locale}/choix/${articleSlug(article.ref)}`
  const category = categories.find((x) => x.code === article.category_code)
  const info = meta.get(article.supplier_id)
  const zone = info?.governorate_code ? governorates.find((g) => g.code === info.governorate_code) : undefined
  // اللي قبلها واللي بعدها عند نفس الشركة، بترتيب كاتالوجها
  const at = siblings.findIndex((a) => a.article_id === article.article_id)
  const prev = at > 0 ? siblings[at - 1] : null
  const next = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : null
  const others = siblings.filter((a) => a.article_id !== article.article_id).slice(0, 4)
  const company = `/${locale}/partenaires/${partnerSlug(article.partner_ref)}`
  const companyCatalogue = `/${locale}/choix?partenaire=${partnerSlug(article.partner_ref)}`

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/choix/${articleSlug(article.ref)}`} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={`/${locale}/choix?categorie=${article.category_code}`} className="tap inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {locale === 'ar' ? '→' : '←'} {nameOf(locale, category)}
          </Link>
          {/* ── اللي قبلها واللي بعدها ── */}
          {(prev || next) && (
            <nav id="article-neighbours" aria-label={k.sameCompany} className="flex flex-wrap gap-2 text-sm">
              {prev && (
                <Link href={`/${locale}/choix/${articleSlug(prev.ref)}`} className={`${btnGhost} ${btnSmall}`}>
                  {locale === 'ar' ? '→' : '←'} {k.prev}
                </Link>
              )}
              {next && (
                <Link href={`/${locale}/choix/${articleSlug(next.ref)}`} className={`${btnGhost} ${btnSmall}`}>
                  {k.next} {locale === 'ar' ? '←' : '→'}
                </Link>
              )}
            </nav>
          )}
        </div>
        <div className="mt-3">
          <Flash ok={sp.ok} err={sp.err} t={t} />
        </div>

        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          {/* ── التصاور: وحدة كبيرة تتسحب، وتحتها الصغار ── */}
          <div className="min-w-0">
            {article.media.length === 0 ? (
              <div className="aspect-square rounded-2xl bg-surface-2" />
            ) : (
              <>
                <ul id="article-photos" className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl border border-line bg-surface">
                  {article.media.map((m, index) => (
                    <li key={m.id} id={`photo-${index + 1}`} className="w-full shrink-0 snap-center">
                      {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                      <img {...fileImage(`/api/files/partner/${m.id}`, 'half')} alt={m.caption ?? article.name} loading={index === 0 ? 'eager' : 'lazy'} className="aspect-square w-full object-cover" />
                    </li>
                  ))}
                </ul>
                {article.media.length > 1 && (
                  <ul id="article-thumbs" className="mt-2.5 flex flex-wrap gap-2">
                    {article.media.map((m, index) => (
                      <li key={m.id}>
                        <a href={`#photo-${index + 1}`} aria-label={`${k.photo} ${formatNumber(index + 1)}`} className="block size-16 overflow-hidden rounded-lg border border-line bg-surface hover:border-brand">
                          {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                          <img {...fileImage(`/api/files/partner/${m.id}`, 'thumb')} alt="" loading="lazy" className="size-full object-cover" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          <div className="grid min-w-0 gap-4">
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="blue">{nameOf(locale, category)}</Pill>
                {article.family && <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-ink-soft">{article.family}</span>}
              </div>
              <h1 lang={textLang(article.name)} className="display mt-2 text-2xl font-extrabold break-words text-brand">{article.name}</h1>
              <p className="mt-4">
                <span id="article-price" className="num display text-3xl font-extrabold text-gold">
                  {formatMoney(article.price, locale)}
                </span>{' '}
                <span className="text-sm text-muted">{c.unit[article.quantity_mode]}</span>
                <AmountWords amount={article.price} locale={locale} className="text-sm" />
              </p>
              <p className="text-xs text-muted">{t.sim.taxHt}</p>
              {article.description && <p lang={textLang(article.description)} className="mt-4 text-sm leading-7 whitespace-pre-line text-ink-soft">{article.description}</p>}

              {/* ── الزرّان: «زيد لمشروعي» و«اطلب ديفي من اللَّبنة» ── */}
              <div id="article-actions" className="mt-5 grid gap-2.5 border-t border-line pt-4">
                {mine.has(article.article_id) ? (
                  <Link id="article-in-project" href={`/${locale}/${isCitizen ? 'citoyen/projet' : 'projet'}`} className={`${btnGhost} min-h-12 text-base`}>
                    {needAccount ? t.basket.pendingPick : k.inProject}
                  </Link>
                ) : isCitizen || !session ? (
                  <form action={pickArticleAction} className="grid gap-1.5">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="article_id" value={article.article_id} />
                    <input type="hidden" name="back" value={here} />
                    <button id="article-add" type="submit" className={`${btnPrimary} min-h-12 w-full text-base`}>
                      {k.add}
                    </button>
                    {!session && (
                      <p id="article-add-note" className="text-xs leading-6 text-muted">
                        {needAccount ? t.basket.needAccountNote : t.basket.noAccountNote}
                      </p>
                    )}
                  </form>
                ) : (
                  <p id="article-staff-note" className="rounded-lg bg-surface-2 px-3 py-2 text-xs leading-6 text-ink-soft">
                    {t.basket.staffNote}
                  </p>
                )}
                <Link id="article-quote" href={`${here}/devis`} className={`${btnGold} min-h-12 text-base`}>
                  {k.quote}
                </Link>
              </div>
            </div>

            {/* ── «مقترح من»: بطاقة الشركة ── */}
            <section id="article-company" className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs font-semibold text-muted">{k.proposedBy}</p>
              <div className="mt-2 flex items-start gap-3">
                <PartnerLogo id={article.logo_media_id} name={article.company_name} />
                <div className="min-w-0">
                  <p className="display text-lg leading-6 font-bold break-words text-brand">{article.company_name}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                    {info?.verified && (
                      <span title={k.verifiedHint} className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 font-bold text-ok">
                        <Icon name="shield" className="size-3.5" />
                        {k.verified}
                      </span>
                    )}
                    {zone && (
                      <span className="inline-flex items-center gap-1">
                        <Icon name="pin" className="size-3.5" />
                        {nameOf(locale, zone)}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={company} className={`${btnGhost} ${btnSmall}`}>
                  {k.seeCompany}
                </Link>
                <Link href={companyCatalogue} className={`${btnGhost} ${btnSmall}`}>
                  {k.itsCatalogue} <span className="num ms-1">{formatNumber(siblings.length)}</span>
                </Link>
              </div>
            </section>
          </div>
        </div>

        {/* ── قطع أخرى عند نفس الشركة ── */}
        {others.length > 0 && (
          <section id="article-others" className="mt-10">
            <h2 className="display text-lg font-bold text-brand">{k.sameCompany}</h2>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {others.map((a) => (
                <li key={a.article_id} className="overflow-hidden rounded-xl border border-line bg-surface">
                  <Link href={`/${locale}/choix/${articleSlug(a.ref)}`} className="block">
                    <span className="block aspect-square bg-surface-2">
                      {a.cover && (
                        // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                        <img {...fileImage(`/api/files/partner/${a.cover}`, 'card')} alt={a.name} loading="lazy" className="h-full w-full object-cover" />
                      )}
                    </span>
                    <span className="block px-2.5 pt-2 text-sm leading-5 font-semibold break-words text-ink">{a.name}</span>
                    <span className="block px-2.5 pb-2.5 text-sm">
                      <span className="num font-bold text-gold">{formatMoney(a.price, locale)}</span> <span className="text-xs text-muted">{c.unit[a.quantity_mode]}</span>
                      <AmountWords amount={a.price} locale={locale} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  )
}
