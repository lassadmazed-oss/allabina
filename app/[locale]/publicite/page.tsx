import { Suspense } from 'react'
import AmountWords from '@/components/AmountWords'
import PubLive from '@/components/ds/publicite/PubLive'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import PublicHeader from '@/components/PublicHeader'
import Turnstile from '@/components/Turnstile'
import { submitAdRequestAction } from '@/lib/actions/ads'
import { adHref } from '@/lib/ads'
import { COMPANY, companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { sizedFile } from '@/lib/file-image'
import { flashTexts } from '@/lib/form'
import { formatMoney } from '@/lib/format'
import { hasArabic } from '@/lib/french-text'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicAdSpaces, publicAds } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/publicite.css'
import '@/styles/ds-b2/publicite.css'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح، و`?envoye=1`
 * و`?err=` يتقراو فيه (components/ds/publicite/PubLive.tsx).
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/publicite', t), title: t.ads.title }
}

/** الأيقونات ثلاثية الأبعاد متاع التصميم (icons/ai) بنفس أحجامها */
const ic = (name: string, size: number, eager = false) => <Ic3d name={name} size={size} eager={eager} />

/**
 * «أعلن معنا» = publicite.html متاع التصميم كيما هو (07/12/2026، «use every design I made exactly… a full remake»):
 * الواجهة (الكلام + المتصفّح الصغير اللي تدور فيه الإعلانات والفأرة تضغط) والحقايق الأربعة ← الشريط الغامق بالإعلانات
 * اللي تدور (main.js [data-loop] ← lib/ds/runtime.ts) وكلمة الباكات ← «احجز بلاصتك»: الخطوات الخمسة اللي تتبع الفورم،
 * الفورم، بطاقة التليفون، والخلاص. حركة publicite.js في components/ds/publicite/PubLive.tsx.
 *
 * المربوط بالقاعدة: الإعلانات الظاهرة في «الواجهة الكبيرة» (publicAds، بصورها من /api/files/ad) عوض أمثلة التصميم،
 * وإعلان التجربة يقعد بعلامتو «تجربة · TEST»؛ المساحات الظاهرة (publicAdSpaces) في اختيار «البلاصة» وفي بطاقة السوم؛
 * والفورم يمشي لـsubmitAdRequestAction (الطلب يوصل الفريق، والباقي بالتليفون، بلا خلاص في المنصّة).
 * زدنا بنفس الشكل (كانو في الصفحة القديمة): اسم كلّ مساحة ووصفها وسومها في الشهر (كي الإدارة تكتبو، وإلّا «كلّمنا»)
 * بالحروف تحتو، المعلن تحت كلّ إعلان ورابط الإعلان الحقيقي، الخانة المخبّية للروبوت، Turnstile، وسطر الغلطة بعد الإرسال.
 */
export default async function AdvertisePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const a = t.ads
  const L = pick(locale)
  const [spaces, shown] = await Promise.all([publicAdSpaces(), publicAds()])
  // «الواجهة الكبيرة» برك: الشريط الدوّار مخبّي (lib/ads.ts BANNER_STRIP_VISIBLE)
  const ads = shown.filter((x) => x.space_code === 'vitrine')
  const slides = ads.slice(0, 6)
  const vitrine = spaces.find((s) => s.code === 'vitrine')
  const testMark = `${a.testTag} · TEST`
  const anyTest = ads.some((x) => x.is_test)
  // الصفحة الفرنسية والنصّ مازال بالعربي (إعلانات التجربة): قارئ الشاشة يقراه بالعربي
  const langOf = (text: string | null) => (locale === 'fr' && hasArabic(text) ? 'ar' : undefined)
  const photo = (id: string) => sizedFile(`/api/files/ad/${id}`, 640)
  const arrows = (
    <span className="arrow-swap" aria-hidden="true">
      <Ico id="arrow" className="i" />
      <Ico id="arrow" className="i" />
    </span>
  )
  const phone = companyPhoneLabel()

  return (
    <>
      {/* الرأس غامق فوق الواجهة الفاتحة (التصميم: body.hdr-solid) */}
      <PublicHeader locale={locale} t={t} path="/publicite" overlay solid />
      <div className="ds ds-c-publicite">
        <main id="main" className="pb">
          {/* ============ 1 · الواجهة: الكلام + المتصفّح الصغير، والحقايق الأربعة ============ */}
          <section className="pb-hero" aria-labelledby="pb-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container pb-hero-in">
              <div className="pb-txt">
                <p className="pt-chip" data-up>
                  {ic('megaphone', 36, true)}
                  {L('أعلن معنا', 'Annoncez chez nous')}
                </p>
                <h1 id="pb-title" data-up style={v({ '--d': '.06s' })}>
                  {L('خلّي منتوجك', 'Votre produit')}
                  <br />
                  {L('قدّام ', 'devant ')}
                  <span className="pb-gold">
                    {L('اللي يبني', 'ceux qui bâtissent')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>{' '}
                  {L('توّا.', 'dès aujourd’hui.')}
                </h1>
                <p className="pb-lead" data-up style={v({ '--d': '.12s' })}>
                  {L(
                    'اللي يدخل للّبنة جاي يحسب داره ويختار موادّها. إعلانك يستنّاه في الصفحة الأولى: تصويرة كبيرة، إسمك، ومنتوجك.',
                    'Qui vient sur Al Labina vient chiffrer sa maison et choisir ses matériaux. Votre annonce l’attend sur la page d’accueil : une grande photo, votre nom et votre produit.',
                  )}
                </p>
                <div className="pb-acts" data-up style={v({ '--d': '.18s' })}>
                  <a className="btn-hero magnetic" href="#demande" data-pick-space={vitrine ? 'vitrine' : undefined}>
                    <span>{L('احجز بلاصتك', 'Réservez votre place')}</span>
                    {arrows}
                  </a>
                  <a className="pb-pill" href={companyPhoneHref()}>
                    <span className="pb-pill-ic">{ic('phone', 30, true)}</span>
                    <span dir="ltr">{phone}</span>
                  </a>
                </div>
              </div>
              <div className="pb-stage" data-up style={v({ '--d': '.1s' })} aria-hidden="true">
                <div className="pb-win">
                  <div className="pb-win-bar">
                    <i />
                    <i />
                    <i />
                    <span dir="ltr">{COMPANY.website.replace(/^www\./, '')}</span>
                  </div>
                  <div className="pb-win-page">
                    <div className="pb-win-nav">
                      <svg className="pb-logo" viewBox="0 0 48 48" aria-hidden="true">
                        <use href={iconHref('logo')} />
                      </svg>
                      <i />
                      <i />
                      <i />
                      <b />
                    </div>
                    <div className="pb-win-hero">
                      <span>
                        <i />
                        <i />
                        <i />
                      </span>
                      <em />
                    </div>
                    {/* الإعلانات الحقيقية تدور هنا (publicite.js ← PubLive) */}
                    <div className="pb-show" data-rotator>
                      {slides.map((x, i) => (
                        <figure key={x.id} className={`pb-slide${i === 0 ? ' is-on' : ''}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص أنّ الإعلان ظاهر */}
                          <img src={photo(x.id)} width={640} height={478} alt="" loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
                          <figcaption>
                            <small lang={x.is_test ? undefined : langOf(x.advertiser_name)}>{x.is_test ? testMark : x.advertiser_name}</small>
                            <b lang={langOf(x.title)}>{x.title}</b>
                          </figcaption>
                        </figure>
                      ))}
                      {slides.length > 1 && (
                        <span className="pb-show-dots">
                          {slides.map((x, i) => (
                            <i key={x.id} className={i === 0 ? 'is-on' : undefined} />
                          ))}
                        </span>
                      )}
                      <span className="pb-spot">
                        <b>{L('بلاصتك هنا', 'Votre place ici')}</b>
                      </span>
                      <span className="pb-tap" />
                    </div>
                    <div className="pb-win-cards">
                      <i />
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                  <svg className="pb-cursor" viewBox="0 0 24 24">
                    <path d="M5 3.5 19 11l-6.2 1.6L10 19z" />
                  </svg>
                </div>
                <span className="pb-chip pb-chip--a">
                  <span>{ic('house', 64, true)}</span>
                  {L('يحضّر باش يبني', 'Prépare sa maison')}
                </span>
                <span className="pb-chip pb-chip--b">
                  <span>{ic('magnifier', 64, true)}</span>
                  {L('يقارن ويختار', 'Compare et choisit')}
                </span>
              </div>
            </div>
            <div className="container">
              <ul className="pb-facts">
                {(
                  [
                    ['pin', L('الصفحة الأولى', 'La page d’accueil'), L('أوّل حاجة يشوفها اللي داخل', 'La première chose que voit le visiteur')],
                    ['palette', L('تصويرة كبيرة', 'Une grande photo'), L('منتوجك بالصورة وبإسمك', 'Votre produit en image, à votre nom')],
                    ['stopwatch', L('تدور مع غيرها', 'En rotation'), L('كلّ إعلان ياخو دورو في الواجهة', 'Chaque annonce a son tour dans la vitrine')],
                    ['coins', L('السوم حسب المدّة', 'Le prix selon la durée'), L('كلّمنا ونتّفقو مع بعضنا', 'Appelez-nous, on s’entend ensemble')],
                  ] as const
                ).map(([icon, title, line], i) => (
                  <li key={icon} data-up style={v({ '--d': `${(0.24 + i * 0.06).toFixed(2)}s` })}>
                    <span className="pb-fact-ic">{ic(icon, 38)}</span>
                    <b>{title}</b>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* ============ 2 · الشريط الغامق: الإعلانات اللي تدور في الواجهة ============ */}
          <section className="pb-wall" aria-labelledby="pb-wall-t" data-animate>
            <div className="container">
              <div className="pb-wall-in">
                <div className="pb-wall-head">
                  <div>
                    <p className="pb-k pb-k--dark" data-up>
                      <span className="pb-k-ic">{ic('palette', 24)}</span>
                      {L('هكا يبان إعلانك', 'Voici votre annonce')}
                    </p>
                    <h2 id="pb-wall-t" data-up style={v({ '--d': '.05s' })}>
                      {anyTest || ads.length === 0 ? L('أمثلة ', 'Des exemples ') : L('إعلانات ', 'Des annonces ')}
                      <span className="pb-gold">{L('تدور', 'qui tournent')}</span>
                      {L(' في الواجهة', ' dans la vitrine')}
                    </h2>
                  </div>
                  <a className="pb-wall-go" href="#demande" data-up style={v({ '--d': '.1s' })}>
                    {L('زيد إعلانك للدورة', 'Ajoutez votre annonce')}
                    <Ico id="arrow" className="i" />
                  </a>
                </div>
                {ads.length > 0 && (
                  <div className="pb-ribbon" data-up style={v({ '--d': '.12s' })}>
                    <div className="pb-ribbon-track" data-loop="36" data-dir="1">
                      {ads.map((x) => {
                        // إعلان التجربة يفتح الفورم كيما التصميم؛ الحقيقي يفتح رابطو (ولّا صفحة المعلن)
                        const link = x.is_test ? null : adHref(x, locale)
                        const outside = link?.external ? { target: '_blank', rel: 'noopener sponsored' } : {}
                        return (
                          <a key={x.id} className="pb-ad" href={link?.href ?? '#demande'} {...outside}>
                            <span className="pb-ad-ph">
                              {/* eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص أنّ الإعلان ظاهر */}
                              <img src={photo(x.id)} width={640} height={478} alt="" loading="lazy" decoding="async" />
                            </span>
                            {x.is_test && <span className="pb-ad-tag">{testMark}</span>}
                            <span className="pb-ad-info">
                              <b lang={langOf(x.title)}>{x.title}</b>
                              <small lang={langOf(x.advertiser_name)}>{x.advertiser_name}</small>
                            </span>
                          </a>
                        )
                      })}
                    </div>
                  </div>
                )}
                <div className="pb-wall-foot" data-up style={v({ '--d': '.18s' })}>
                  {anyTest && (
                    <p>
                      <Ico id="shield" />
                      {ads.every((x) => x.is_test)
                        ? L('البطاقات هاذم أمثلة باش تتصوّر إعلانك، موش منتوجات للبيع.', 'Ces cartes sont des exemples pour imaginer votre annonce, pas des produits à vendre.')
                        : L(`البطاقات اللي عليها «${testMark}» أمثلة باش تتصوّر إعلانك، موش منتوجات للبيع.`, `Les cartes marquées « ${testMark} » sont des exemples, pas des produits à vendre.`)}
                    </p>
                  )}
                  <a href={`/${locale}/packs`}>
                    <span className="pb-wall-foot-ic">{ic('coins', 25)}</span>
                    {L('عندك باك مع اللّبنة؟ قطعك تدور في الواجهة مع الباك', 'Vous avez un pack Al Labina ? Vos articles tournent dans la vitrine avec le pack')}
                    <b>
                      {L('شوف الباكات', 'Voir les packs')}
                      <Ico id="arrow" className="i" />
                    </b>
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* ============ 3 · «احجز بلاصتك»: الخطوات الخمسة، الفورم، التليفون والخلاص ============ */}
          <section className="pb-req" id="demande" aria-labelledby="pb-req-t" data-animate>
            <div className="container">
              <div className="pb-req-head">
                <p className="pb-k" data-up>
                  <span className="pb-k-ic">{ic('megaphone', 24)}</span>
                  {L('احجز بلاصتك', 'Réservez votre place')}
                </p>
                <h2 id="pb-req-t" data-up style={v({ '--d': '.05s' })}>
                  {L('خمسة خطوات، ', 'Cinq étapes, ')}
                  <span className="pb-hl">{L('وإعلانك يطلع', 'et votre annonce paraît')}</span>
                </h2>
              </div>
              <ol className="pb-steps" data-up style={v({ '--d': '.1s' })} data-steps>
                {(
                  [
                    ['phone', L('تكتبلنا', 'Vous écrivez'), L('إسمك ورقمك', 'Nom et numéro')],
                    ['headset', L('نكلّموك', 'On vous appelle'), L('في نهارها ولا غدوة', 'Le jour même ou le lendemain')],
                    ['handshake', L('نتّفقو', 'On s’entend'), L('على المدّة والسوم', 'Sur la durée et le prix')],
                    ['upload', L('تبعث تصويرتك', 'Vous envoyez la photo'), L('ونحضّروها للواجهة', 'On la prépare pour la vitrine')],
                    ['megaphone', L('يطلع إعلانك', 'L’annonce paraît'), L('قدّام اللي يبني', 'Devant ceux qui bâtissent')],
                  ] as const
                ).map(([icon, title, line], i) => (
                  <li key={icon} className={`pb-step${i === 0 ? ' is-on' : ''}`} data-st={i}>
                    <span className="pb-step-ic">
                      {ic(icon, 42)}
                      <i aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <path d="m6 12.5 4 4 8-9" />
                        </svg>
                      </i>
                    </span>
                    <b>{title}</b>
                    <small>{line}</small>
                  </li>
                ))}
              </ol>
              <div className="pb-req-in">
                <div className="pb-card" data-up style={v({ '--d': '.14s' })}>
                  <div className="pb-form-wrap" data-form-wrap>
                    <form className="pb-form" data-ad-form action={submitAdRequestAction} noValidate aria-labelledby="pb-req-t">
                      <input type="hidden" name="locale" value={locale} />
                      {/* سطر الغلطة بعد الإرسال (`?err=`، يتقرا في المتصفّح) */}
                      <p className="ds-pb-flash" role="alert" data-flash hidden />
                      {/* خانة ما يشوفهاش الإنسان: اللي يعمّرها روبوت */}
                      <div className="pb-hp" aria-hidden="true">
                        <label htmlFor="f-site">Site</label>
                        <input id="f-site" name="company_url" type="text" tabIndex={-1} autoComplete="off" />
                      </div>
                      <div className="pb-row">
                        <div className="pb-q" data-q="name">
                          <label className="pb-label" htmlFor="f-name">
                            {L('إسمك ولقبك', 'Nom et prénom')}
                          </label>
                          <input className="pb-inp" id="f-name" name="full_name" type="text" required minLength={2} maxLength={120} autoComplete="name" aria-describedby="e-name" />
                          <p className="pb-err" id="e-name">
                            {L('اكتب إسمك ولقبك.', 'Écrivez votre nom et prénom.')}
                          </p>
                        </div>
                        <div className="pb-q" data-q="phone">
                          <label className="pb-label" htmlFor="f-phone">
                            {L('رقم التليفون', 'Numéro de téléphone')}
                          </label>
                          <span className="pb-pre">
                            <span dir="ltr">+216</span>
                            <input className="pb-inp" id="f-phone" name="phone" type="tel" required inputMode="numeric" autoComplete="tel-national" placeholder={phone} aria-describedby="e-phone" />
                          </span>
                          <p className="pb-err" id="e-phone">
                            {L('الرقم لازم 8 أرقام.', 'Le numéro doit avoir 8 chiffres.')}
                          </p>
                        </div>
                      </div>
                      <div className="pb-row">
                        <div className="pb-q">
                          <label className="pb-label" htmlFor="f-brand">
                            {L('الشركة ولا الماركة', 'Société ou marque')}
                            <span className="pb-opt">{L('موش لازم', 'facultatif')}</span>
                          </label>
                          <input className="pb-inp" id="f-brand" name="company" type="text" maxLength={120} autoComplete="organization" />
                        </div>
                        <fieldset className="pb-q">
                          <legend className="pb-label">{L('البلاصة', 'L’emplacement')}</legend>
                          <div className="pb-pills">
                            <label className="pb-choice">
                              <input type="radio" name="space_code" value="" defaultChecked />
                              <span>{L('مازلت ما قرّرتش', 'Pas encore décidé')}</span>
                            </label>
                            {spaces.map((s) => (
                              <label key={s.code} className="pb-choice" title={locale === 'fr' ? s.summary_fr : s.summary_ar}>
                                <input type="radio" name="space_code" value={s.code} />
                                <span>
                                  <Ico id="star" className="i" />
                                  {nameOf(locale, s)}
                                </span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      </div>
                      <div className="pb-q">
                        <label className="pb-label" htmlFor="f-msg">
                          {L('حاجة أخرى تحبّ تقولها؟', 'Autre chose à nous dire ?')}
                          <span className="pb-opt">{L('موش لازم', 'facultatif')}</span>
                        </label>
                        <textarea
                          className="pb-inp"
                          id="f-msg"
                          name="message"
                          rows={3}
                          maxLength={600}
                          placeholder={L('مثلاً: نحبّ نبداو الشهر الجاي، والمنتوج دهن واجهات.', 'Par exemple : on voudrait commencer le mois prochain, le produit est une peinture de façade.')}
                        />
                      </div>
                      <Turnstile />
                      <div className="pb-send-row">
                        <button className="btn-hero pb-send" type="submit">
                          <span>{L('ابعث الطلب', 'Envoyer la demande')}</span>
                          {arrows}
                        </button>
                        <p className="pb-send-note">
                          <Ico id="shield" />
                          {L('رقمك يقعد عندنا، ما نعطيوه لحتّى حدّ.', 'Votre numéro reste chez nous, nous ne le donnons à personne.')}
                        </p>
                      </div>
                    </form>
                  </div>
                  {/* بعد الإرسال (`?envoye=1#recu`) */}
                  <div className="pb-done" id="recu" data-done hidden role="status" tabIndex={-1}>
                    <div className="pb-done-mark">
                      <svg viewBox="0 0 48 48" aria-hidden="true">
                        <path pathLength={1} d="M13 25l7 7 15-16" />
                      </svg>
                    </div>
                    <h3>{L('وصلنا طلبك', 'Demande reçue')}</h3>
                    <p data-done-t>{L('واحد من الفريق يكلّمك باش نتّفقو على المدّة، وبعد تبعثلنا تصويرتك.', 'Un membre de l’équipe vous appelle pour convenir de la durée, puis vous nous envoyez votre photo.')}</p>
                    <button className="pb-again" type="button" data-again>
                      {L('طلب آخر', 'Une autre demande')}
                    </button>
                  </div>
                </div>
                <aside className="pb-side" data-up style={v({ '--d': '.2s' })}>
                  <div className="pb-call">
                    <span className="pb-call-ic">{ic('headset', 42)}</span>
                    <p>{L('تحبّ تحكي توّا؟', 'Envie d’en parler maintenant ?')}</p>
                    <a className="pb-call-num" href={companyPhoneHref()} dir="ltr">
                      {phone}
                    </a>
                    <a className="pb-call-mail" href={`mailto:${COMPANY.email}`} dir="ltr">
                      {COMPANY.email}
                    </a>
                  </div>
                  {/* المساحات وسومها في الشهر (الإدارة تكتبو؛ صفر = «كلّمنا») — كانت في الصفحة القديمة */}
                  {spaces.map((s) => (
                    <p key={s.code} className="pb-pay ds-pb-space">
                      <span className="pb-pay-ic">{ic('pricetag', 36)}</span>
                      <span>
                        <b>{nameOf(locale, s)}</b>
                        {locale === 'fr' ? s.summary_fr : s.summary_ar}
                        {s.monthly_price > 0 ? (
                          <span className="ds-pb-price">
                            <strong className="num">{formatMoney(s.monthly_price, locale)}</strong> {L('في الشهر، دون أداء', 'par mois, HT')}
                            <AmountWords amount={s.monthly_price} locale={locale} className="ds-words" />
                          </span>
                        ) : (
                          <span className="ds-pb-price">{L('السوم: كلّمنا ونتّفقو', 'Prix : appelez-nous, on s’entend')}</span>
                        )}
                      </span>
                    </p>
                  ))}
                  <p className="pb-pay">
                    <span className="pb-pay-ic">{ic('wallet', 36)}</span>
                    <span>
                      <b>{L('الخلاص برّا المنصّة', 'Paiement hors plateforme')}</b>
                      {L('تخلّص مباشرة مع الفريق، كيف ما نتّفقو.', 'Vous réglez directement avec l’équipe, comme convenu.')}
                    </span>
                  </p>
                  <p className="pb-pay">
                    <span className="pb-pay-ic">{ic('stopwatch', 36)}</span>
                    <span>
                      <b>{L('المدّة على كيفك', 'La durée qui vous convient')}</b>
                      {L('جمعة، شهر ولا أكثر: إنت تختار.', 'Une semaine, un mois ou plus : vous choisissez.')}
                    </span>
                  </p>
                </aside>
              </div>
            </div>
          </section>
        </main>
      </div>
      {/* حركة publicite.js: الواجهة تدور، الخطوات تتبع الفورم، و`?envoye=1` / `?err=` بعد الإرسال */}
      <Suspense fallback={null}>
        <PubLive
          errors={flashTexts(t, [], ['citizen_name', 'phone_invalid', 'human_check', 'form_busy', 'form_too_many', 'generic'])}
          thanks={L('شكراً {name}. واحد من الفريق يكلّمك على {phone} باش نتّفقو على المدّة، وبعد تبعثلنا تصويرتك.', 'Merci {name}. Un membre de l’équipe vous appelle au {phone} pour convenir de la durée, puis vous nous envoyez votre photo.')}
        />
      </Suspense>
    </>
  )
}
