import Link from 'next/link'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { ArticleAdd, ArticleAddNote } from '@/components/ds/choix/ArticleAdd'
import { pickTextsOf } from '@/components/ds/choix/pick-texts'
import { catIc } from '@/components/ds/choix/cat-icons'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { Words, fmt } from '@/components/ds/wizard/money'
import PublicHeader from '@/components/PublicHeader'
import { UrlFlash } from '@/components/UrlFlash'
import { flashTexts } from '@/lib/form'
import { articleSlug, refFromArticleSlug } from '@/lib/choices'
import { formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { articleDescription, pageSeo } from '@/lib/seo'
import { fileImage } from '@/lib/file-image'
import { articleIn, articleReadyInFrench, frenchMeta, hasArabic } from '@/lib/french-text'
import { getSmsSettings } from '@/lib/phone-codes'
import { publicAllChoiceCategories, publicArticle, publicCatalogue, publicGovernorates, publicHouseRef, publicPartnerMeta } from '@/lib/public-cache'
import '@/styles/ds/catalogue.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب واللي اختارو يجيو في
 * المتصفّح (components/ds/choix/ArticleAdd.tsx)، وسطر «تمّ» من العنوان (components/UrlFlash.tsx).
 */
export const revalidate = 300

/** ولا قطعة تتحضّر في البناء: كلّ وحدة تتحضّر أوّل ما تتطلب، وتقعد */
export function generateStaticParams(): { ref: string }[] {
  return []
}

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
 * قطعة من الكاتالوج = «شوف القطعة» (`.ch-qv`) متاع catalogue.html (07/12/2026، «use every design I made exactly»): في
 * التصميم نافذة فوق القائمة، هنا صفحة — التصويرة على جنب، والصنف والاسم والوصف والشركة والثمن والزرّين على الجنب
 * الآخر، فوق الأرضية الكريمية متاع الكاتالوج. غير المعروضة = غير موجودة. لا تليفون الشريك هنا: الاتّصال من اللَّبنة.
 *
 * زايد على التصميم (اللي كانت الصفحة تعملو): التصاور الكلّ تتسحب وصغارها فوقها، الصنف رابط يرجع لقائمتو، القطعة
 * اللي قبلها واللي بعدها عند نفس الشركة، «موثّق» والمجموعة، كاتالوج الشركة بعددو، و«قطع أخرى عند نفس الشركة»
 * ببطاقات الكاتالوج. «اطلب ديفي» يمشي لشاشة الديفي متاع القطعة (./devis) كيف قبل. «×» متاع النافذة ما يلزمش:
 * سهم الرجوع في الرأس (ديما سهم واحد، 24/11/2026).
 */
export default async function ArticlePage({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref: slug } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const L = pick(locale)
  const c = t.choices
  const k = t.cat
  const ref = refFromArticleSlug(slug)
  if (!ref) notFound()

  // السرعة (25/11/2026): إعدادات الـSMS مع الباقي، موش بعدهم — «الاختيار زادة يطلب الاسم والرقم قبل» (23/11/2026): الزائر
  // يُقال له قبل ما يضغط. الإعدادات موش في الحافظة العمومية (tests/vitesse.test.ts): تتقرا كي تتحضّر الصفحة، كلّ 5 دقايق
  const [raw, categories, sms] = await Promise.all([publicArticle(ref), publicAllChoiceCategories(), getSmsSettings()])
  if (!raw) notFound()
  const article = articleIn(locale, raw)
  const [rawSiblings, meta, governorates, houseRef] = await Promise.all([
    publicCatalogue(undefined, article.supplier_id),
    publicPartnerMeta([article.supplier_id]),
    publicGovernorates(),
    publicHouseRef(),
  ])
  const siblings = rawSiblings.map((a) => articleIn(locale, a))
  // الصفحة الفرنسية والنصّ مازال بالعربي: قارئ الشاشة يقراه بالعربي
  const textLang = (text: string | null) => (locale === 'fr' && hasArabic(text) ? 'ar' : undefined)
  const here = `/${locale}/choix/${articleSlug(article.ref)}`
  const category = categories.find((x) => x.code === article.category_code)
  const info = meta.get(article.supplier_id)
  const zone = info?.governorate_code ? governorates.find((g) => g.code === info.governorate_code) : undefined
  const city = zone ? nameOf(locale, zone) : ''
  // اللي قبلها واللي بعدها عند نفس الشركة، بترتيب كاتالوجها
  const at = siblings.findIndex((a) => a.article_id === article.article_id)
  const prev = at > 0 ? siblings[at - 1] : null
  const next = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : null
  const others = siblings.filter((a) => a.article_id !== article.article_id).slice(0, 4)
  const companyCatalogue = `/${locale}/choix?partenaire=${partnerSlug(article.partner_ref)}`
  // منتوجات الإدارة (22/12/2026): بلا صفحة شركة
  const isHouse = article.partner_ref === houseRef
  const company = isHouse ? companyCatalogue : `/${locale}/partenaires/${partnerSlug(article.partner_ref)}`
  const dt = L('د.ت', 'DT')
  const labels = {
    add: k.add,
    inProject: k.inProject,
    pendingPick: t.basket.pendingPick,
    needAccountNote: t.basket.needAccountNote,
    noAccountNote: t.basket.noAccountNote,
    staffNote: t.basket.staffNote,
    myProject: t.nav.myProject,
  }

  return (
    <>
      <PublicHeader locale={locale} t={t} path={`/choix/${articleSlug(article.ref)}`} overlay />
      <div className="ds ds-c-catalogue">
        <main id="main" className="ch">
          <section className="ch-hero ds-art" aria-labelledby="ch-qv-name" data-animate="">
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <span className="pt-hands ch-ghost" aria-hidden="true">
              <Ic3d name={catIc(article.category_code)} size={330} eager className="" />
            </span>
            <div className="container ch-hero-in">
              {/* فوق: الصنف (يرجع لقائمتو في الكاتالوج)، واللي قبلها واللي بعدها */}
              <div className="ds-art-top" data-up="">
                <Link className="pt-chip ds-art-cat" href={`/${locale}/choix?categorie=${article.category_code}`}>
                  <Ic3d name={catIc(article.category_code)} size={36} eager />
                  {L('الكاتالوج', 'Le catalogue')} · {nameOf(locale, category)}
                </Link>
                {(prev || next) && (
                  <nav id="article-neighbours" className="ds-art-nav" aria-label={k.sameCompany}>
                    {prev && (
                      <Link className="ch-sbtn ch-sbtn--w" href={`/${locale}/choix/${articleSlug(prev.ref)}`}>
                        <Ico id="arrow" className="i ds-art-back" /> {k.prev}
                      </Link>
                    )}
                    {next && (
                      <Link className="ch-sbtn ch-sbtn--w" href={`/${locale}/choix/${articleSlug(next.ref)}`}>
                        {k.next} <Ico id="arrow" className="i" />
                      </Link>
                    )}
                  </nav>
                )}
              </div>
              <div className="ds-art-flash">
                <Suspense fallback={null}>
                  <UrlFlash texts={flashTexts(t, ['choice_saved', 'choice_removed'], ['choice_client_only', 'not_found', 'article_gone', 'basket_full', 'generic'])} />
                </Suspense>
              </div>

              <article className="ch-qv-in ds-art-card" data-up="" style={v({ '--d': '.08s' })}>
                {/* التصاور: وحدة كبيرة تتسحب (بلا جافاسكريبت)، وصغارها فوقها */}
                <div className="ch-qv-ph">
                  {article.media.length > 0 && (
                    <ul id="article-photos" className="ds-art-photos">
                      {article.media.map((m, index) => (
                        <li key={m.id} id={`photo-${index + 1}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                          <img {...fileImage(`/api/files/partner/${m.id}`, 'half')} alt={m.caption ?? article.name} loading={index === 0 ? 'eager' : 'lazy'} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {article.media.length > 1 && (
                    <ul id="article-thumbs" className="ds-art-thumbs">
                      {article.media.map((m, index) => (
                        <li key={m.id}>
                          <a href={`#photo-${index + 1}`} aria-label={`${k.photo} ${formatNumber(index + 1)}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                            <img {...fileImage(`/api/files/partner/${m.id}`, 'thumb')} alt="" loading="lazy" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="ch-qv-txt">
                  <p className="ds-art-tags">
                    <span className="ch-tag">
                      <span className="ch-tag-ic">
                        <Ic3d name={catIc(article.category_code)} size={20} eager />
                      </span>
                      {nameOf(locale, category)}
                    </span>
                    {article.family && <span className="ch-tag ds-art-fam">{article.family}</span>}
                  </p>
                  <h1 id="ch-qv-name" lang={textLang(article.name)}>
                    {article.name}
                  </h1>
                  {article.description && (
                    <p className="ch-qv-desc" lang={textLang(article.description)}>
                      {article.description}
                    </p>
                  )}
                  {/* «مقترح من»: الشركة، مدينتها و«موثّق» — رابط لصفحتها */}
                  <Link className="ch-qv-firm" id="article-company" href={company}>
                    <span className="ch-qv-lg">
                      {article.logo_media_id ? (
                        // eslint-disable-next-line @next/next/no-img-element -- الشعار يُقرأ من /api/files بعد فحص الظهور
                        <img {...fileImage(`/api/files/partner/${article.logo_media_id}`, 'thumb')} alt="" width={160} height={160} loading="lazy" decoding="async" />
                      ) : (
                        <Ic3d name="shop" size={36} />
                      )}
                    </span>
                    <span>
                      <small>{k.proposedBy}</small>
                      <b>{article.company_name}</b>
                      {(city || info?.verified) && (
                        <small className="ds-art-city">
                          {city}
                          {info?.verified && (
                            <span className="ds-art-ok" title={k.verifiedHint}>
                              <Ico id="shield" className="i" />
                              {k.verified}
                            </span>
                          )}
                        </small>
                      )}
                    </span>
                    <Ico id="arrow" className="i" />
                  </Link>
                  <div className="ch-price ch-price--big">
                    <p className="ch-price-v">
                      <b>
                        <bdi dir="ltr" id="article-price">
                          {fmt(article.price)}
                        </bdi>
                      </b>
                      <small>{dt}</small>
                      <span className="ch-unit">{c.unit[article.quantity_mode]}</span>
                    </p>
                    {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026) */}
                    <Words v={article.price} locale={locale} className="ch-price-w" />
                    <span className="ch-price-t">{t.sim.taxHt}</span>
                  </div>
                  {/* الزرّين: «زيد لمشروعي» (الحريف: لوحته، الزائر: بانيه في متصفّحه) و«اطلب ديفي» */}
                  <div className="ch-qv-acts" id="article-actions">
                    <ArticleAdd locale={locale} articleId={article.article_id} back={here} gate={sms.gate_estimate} labels={labels} texts={pickTextsOf(t, locale)} />
                    <Link className="ch-sbtn ch-sbtn--w" id="article-quote" href={`${here}/devis`}>
                      {k.quote}
                    </Link>
                  </div>
                  <ArticleAddNote locale={locale} articleId={article.article_id} gate={sms.gate_estimate} labels={labels} />
                  <p className="ds-art-links">
                    {!isHouse && (
                      <Link className="tap" href={company}>
                        {k.seeCompany}
                      </Link>
                    )}
                    <Link className="tap" href={companyCatalogue}>
                      {k.itsCatalogue} <bdi>{formatNumber(siblings.length)}</bdi>
                    </Link>
                  </p>
                </div>
              </article>
            </div>
          </section>

          {/* قطع أخرى عند نفس الشركة: بطاقات الكاتالوج */}
          {others.length > 0 && (
            <section className="ch-body ds-art-others" id="article-others" aria-labelledby="article-others-h">
              <div className="container">
                <div className="ch-head">
                  <h2 className="ch-count" id="article-others-h">
                    {k.sameCompany}
                  </h2>
                  <Link className="ch-sbtn ch-sbtn--w ds-art-all" href={companyCatalogue}>
                    {k.itsCatalogue} <bdi>{formatNumber(siblings.length)}</bdi> <Ico id="arrow" className="i" />
                  </Link>
                </div>
                <ul className="ch-list ds-art-list">
                  {others.map((a, index) => {
                    const href = `/${locale}/choix/${articleSlug(a.ref)}`
                    return (
                      <li key={a.article_id} className="is-new" style={v({ '--i': index })}>
                        <article className="ch-card">
                          <Link className="ch-ph" href={href} tabIndex={-1} aria-hidden="true">
                            {a.cover && (
                              // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                              <img {...fileImage(`/api/files/partner/${a.cover}`, 'card', '(max-width: 1000px) 46vw, 290px')} alt={a.name} loading="lazy" />
                            )}
                            <span className="ch-tag">
                              <span className="ch-tag-ic">
                                <Ic3d name={catIc(a.category_code)} size={20} />
                              </span>
                              {nameOf(locale, categories.find((x) => x.code === a.category_code))}
                            </span>
                          </Link>
                          <div className="ch-txt">
                            <h3 className="ch-name">
                              <Link className="tap" href={href}>
                                {a.name}
                              </Link>
                            </h3>
                            {a.description && <p className="ch-desc">{a.description}</p>}
                          </div>
                          <div className="ch-price">
                            <p className="ch-price-v">
                              <b>
                                <bdi dir="ltr">{fmt(a.price)}</bdi>
                              </b>
                              <small>{dt}</small>
                              <span className="ch-unit">{c.unit[a.quantity_mode]}</span>
                            </p>
                            <Words v={a.price} locale={locale} className="ch-price-w" />
                            <span className="ch-price-t">{t.sim.taxHt}</span>
                          </div>
                          <div className="ch-acts">
                            <Link className="ch-view" href={href}>
                              {c.see}
                            </Link>
                          </div>
                        </article>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </section>
          )}
        </main>
      </div>
    </>
  )
}
