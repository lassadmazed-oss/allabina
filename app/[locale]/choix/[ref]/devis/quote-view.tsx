import Link from 'next/link'
import { notFound } from 'next/navigation'
import { catIc } from '@/components/ds/choix/cat-icons'
import { Ic3d, Ico, pick } from '@/components/ds/parts'
import { ArrowSwap } from '@/components/ds/wizard/fields'
import { Words, fmt } from '@/components/ds/wizard/money'
import { WzHero } from '@/components/ds/wizard/WzHero'
import PublicHeader from '@/components/PublicHeader'
import { Flash } from '@/components/ui'
import { requestQuoteAction } from '@/lib/actions/quotes'
import type { Session } from '@/lib/auth'
import PrefillFromAccount from '@/components/PrefillFromAccount'
import { getCatalogueArticle } from '@/lib/choice-queries'
import { articleIn } from '@/lib/french-text'
import { articleSlug, refFromArticleSlug } from '@/lib/choices'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, type Locale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import Turnstile from '@/components/Turnstile'
import { fileImage } from '@/lib/file-image'
import '@/styles/ds/start.css'
import '@/styles/ds/wizard.css'

/** الرقم في الملخّص: أوّلو وآخرو برك — الرابط ينجم يتبعث لغير صاحبو */
const maskPhone = (phone: string): string => (/^\d{8}$/.test(phone) ? `${phone.slice(0, 2)} ••• ${phone.slice(5)}` : '•••')
/** الإيميل في الملخّص: أوّل حرفين والدومين برك، لنفس السبب */
const maskEmail = (email: string): string => {
  const at = email.indexOf('@')
  return at > 0 ? `${email.slice(0, Math.min(2, at))}•••${email.slice(at)}` : '•••'
}

/**
 * «اطلب ديفي من الشركة» على قطعة (المرحلة 5 من خطّة 21/11/2026). شاشة وحدها (قاعدتو: كلّ زرّ يحلّ شاشة،
 * والنتيجة فوق): القطعة اللي يسأل عليها، اسمو ورقمو وإيميلو وشنوّة يحبّ. بعد البعث: «وصل طلبك للشركة» فوق
 * وملخّص الطلب كاملاً. بلا حساب.
 *
 * الديفي مباشرة للشركة (04/12/2026): الطلب ونمرتو وإيميلو يمشيو للشركة، وهي تتّصل بيه وتبعثلو الديفي على
 * الإيميل — اللَّبنة ما تتدخّلش. الإيميل إجباري.
 *
 * الشكل (07/12/2026): هالشاشة ما عندهاش تصميم، فتاخذ لغة «ابعثلنا» متاع المعالج في التصميم (wizard.js): المراحل
 * فوق، بطاقة `send-head` ونموذج `send-form` (wz-q، inp، +216)، و«وصلنا» (`done`) بعلامتها والملخّص (`recap`).
 */
export type QuoteQuery = { ok?: string; err?: string; demande?: string }

/**
 * السرعة (06/12/2026): النموذج الفارغ (./page.tsx) يتحضّر مرّة ويتخبّى لكلّ زائر — 173 رابط «اطلب ديفي» في الكاتالوج
 * كانو يترسمو في كلّ ضغطة. الاسم والإيميل لصاحب الحساب يتعمّرو في المتصفّح (PrefillFromAccount). `session` undefined = الصفحة المخبّية
 * (الرأس يجيب الحساب في المتصفّح)؛ null = زائر معروف. بعد البعث
 * (?demande=… ولّا ?err=…) الـmiddleware يبعث لـ./suite/page.tsx اللي يقرا الجلسة والطلب، كيف قبل.
 */
export default async function QuoteView({ locale, slug, sp, session }: { locale: Locale; slug: string; sp: QuoteQuery; session?: Session | null }) {
  const t = getDict(locale)
  const L = pick(locale)
  const k = t.cat
  const ref = refFromArticleSlug(slug)
  if (!ref) notFound()
  const raw = await getCatalogueArticle(ref)
  // النصوص بالفرنسية (04/12/2026): اسم القطعة والشركة بالفرنسية كي يكونو
  const article = raw && articleIn(locale, raw)
  if (!article) notFound()
  const back = `/${locale}/choix/${articleSlug(article.ref)}`

  // الطلب اللي تبعث توّا (نصف ساعة): ملخّصو يبان فوق. بلا معرّف صالح: «وصلنا» بلا تفاصيل
  const sent = !!sp.demande
  type Lead = { full_name: string; phone: string; email: string | null; message: string | null }
  const readLead = async (id: string): Promise<Lead | null> => {
    const since = new Date(Date.now() - 30 * 60_000).toISOString()
    const { data } = await sb().from('partner_leads').select('full_name, phone, email, message').eq('id', id).eq('article_id', article.article_id).gte('created_at', since).maybeSingle()
    return (data as Lead | null) ?? null
  }
  const lead = sp.demande && isUuid(sp.demande) ? await readLead(sp.demande) : null
  // الحريف الداخل بإيميل حقيقي: يتعمّر وحدو (حسابات التليفون عندها إيميل داخلي .invalid ما يتعطاش)
  const knownEmail = session?.citizenId && session.email && !session.email.endsWith('.invalid') ? session.email : ''
  const dt = L('د.ت', 'DT')
  const price = (
    <>
      <bdi dir="ltr">{fmt(article.price)}</bdi> {dt} <span className="ds-q-unit">{t.choices.unit[article.quantity_mode]}</span>
    </>
  )

  // القطعة اللي يسأل عليها: تصويرتها، اسمها، الشركة وثمنها بحروفو
  const product = (
    <div id="quote-product" className="ds-q-product">
      <span className="ds-q-ph">
        {article.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
          <img {...fileImage(`/api/files/partner/${article.cover}`, 'thumb')} alt={article.name} />
        ) : (
          <Ic3d name={catIc(article.category_code)} size={48} />
        )}
      </span>
      <div className="ds-q-txt">
        <small>{k.quoteAbout}</small>
        <Link className="tap" href={back}>
          {article.name}
        </Link>
        <span className="ds-q-by">
          {t.choices.by} {article.company_name}
        </span>
        <p className="ds-q-price">{price}</p>
        <Words v={article.price} locale={locale} />
      </div>
    </div>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path={`/choix/${articleSlug(article.ref)}/devis`} overlay />
      <div className="ds ds-c-start ds-c-wizard">
        <main id="main" className="wz-page">
          <WzHero
            steps={[
              { key: 'piece', label: L('القطعة', 'L’article'), state: 'done', href: back },
              { key: 'send', label: L('ابعثلها', 'Votre demande'), state: sent ? 'done' : 'on' },
              { key: 'done', label: L('وصلت', 'Envoyée'), state: sent ? 'on' : 'todo' },
            ]}
            stepsLabel={L('مراحل الطّلب', 'Les étapes de la demande')}
            chipIcon={catIc(article.category_code)}
            chip={article.company_name}
            chipTag={L('الديفي مباشرة من الشركة', 'Devis direct de l’entreprise')}
            title={k.quote}
          />
          <section className="wz" id="quote" aria-label={k.quote}>
            <div className="container">
              {sent ? (
                /* ── النتيجة فوق، ثمّ الملخّص بكلّ التفاصيل ── */
                <div className="wz-card done" id="quote-result" role="status">
                  <div className="done-mark">
                    <svg viewBox="0 0 48 48" aria-hidden="true">
                      <path pathLength="1" d="M13 25l7 7 15-16" />
                    </svg>
                  </div>
                  <h2>{k.quoteSent}</h2>
                  <p>{k.quoteSentBody}</p>
                  <section className="recap ds-q-recap" aria-labelledby="quote-recap-h">
                    <div className="recap-sec">
                      <div className="recap-head">
                        <b>
                          <Ico id="check" className="i" />
                        </b>
                        <h3 id="quote-recap-h">{k.quoteRecap}</h3>
                      </div>
                      <dl id="quote-recap">
                        <dt>{k.quoteProduct}</dt>
                        <dd>
                          {article.name} <span className="ds-q-ref">{ltr(article.ref)}</span>
                        </dd>
                        <dt>{k.quoteCompany}</dt>
                        <dd>{article.company_name}</dd>
                        <dt>{k.quotePrice}</dt>
                        <dd>
                          {price}
                          <Words v={article.price} locale={locale} />
                        </dd>
                        {lead && (
                          <>
                            <dt>{k.quoteName}</dt>
                            <dd>{lead.full_name}</dd>
                            <dt>{k.quotePhone}</dt>
                            <dd>
                              <bdi dir="ltr">{ltr(maskPhone(lead.phone))}</bdi>
                            </dd>
                            {lead.email && (
                              <>
                                <dt>{k.quoteEmail}</dt>
                                <dd className="ds-q-mail">{ltr(maskEmail(lead.email))}</dd>
                              </>
                            )}
                            {lead.message && lead.message.includes('\n') && (
                              <>
                                <dt>{k.quoteNote}</dt>
                                <dd className="ds-q-note">{lead.message.slice(lead.message.indexOf('\n') + 1)}</dd>
                              </>
                            )}
                          </>
                        )}
                      </dl>
                    </div>
                  </section>
                  <div className="done-acts">
                    <Link className="btn btn-primary" href={`/${locale}/choix`}>
                      {k.backToCatalogue}
                    </Link>
                    <Link className="btn btn-outline-dark" href={back}>
                      {article.name}
                    </Link>
                  </div>
                  <p className="ds-q-more">
                    {k.wholeProject}{' '}
                    <Link className="tap" href={`/${locale}/commencer`}>
                      {t.journey.title}
                    </Link>
                  </p>
                </div>
              ) : (
                <div className="wz-card ds-q-card">
                  <Flash ok={sp.ok} err={sp.err} t={t} />
                  <div className="send-head">
                    <Ic3d name="headset" size={64} eager />
                    <div>
                      <h2>{L('ابعثها للشركة', 'Envoyez-la à l’entreprise')}</h2>
                      <p>{k.quoteLede}</p>
                    </div>
                  </div>
                  {product}
                  <form action={requestQuoteAction} className="send-form" id="quote-form">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="article" value={articleSlug(article.ref)} />
                    {/* خانة لا يراها الإنسان: من ملأها روبوت */}
                    <div aria-hidden="true" className="hidden">
                      <label>
                        Company URL
                        <input name="company_url" tabIndex={-1} autoComplete="off" />
                      </label>
                    </div>
                    <div className="wz-row2">
                      <div className="wz-q">
                        <label className="wz-label" htmlFor="quote-name">
                          {t.citizens.fullName}
                        </label>
                        <input id="quote-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={session?.citizenId ? session.fullName : ''} className="inp" />
                      </div>
                      <div className="wz-q">
                        <label className="wz-label" htmlFor="quote-phone">
                          {t.citizens.phone}
                        </label>
                        <span className="fld fld-pre">
                          <span>+216</span>
                          <input id="quote-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel-national" placeholder="98 124 111" className="inp" />
                        </span>
                        <p className="wz-hint">{t.citizens.phoneHint}</p>
                      </div>
                    </div>
                    {/* الشركة تبعث الديفي على الإيميل: إجباري (04/12/2026) */}
                    <div className="wz-q">
                      <label className="wz-label" htmlFor="quote-email">
                        {k.quoteEmail}
                      </label>
                      <input id="quote-email" name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" defaultValue={knownEmail} className="inp" />
                      <p className="wz-hint">{k.quoteEmailHint}</p>
                    </div>
                    {/* الكمّية (فضاء الشريك P4، 07/12/2026): الشركة تبعث السوم على الكمّية الصحيحة — اختيارية */}
                    <div className="wz-q">
                      <label className="wz-label" htmlFor="quote-quantity">
                        {L('الكمّية اللي تحبّها', 'Quantité souhaitée')} <span className="wz-opt-note">({t.common.optional})</span>
                      </label>
                      <span className="fld fld-pre">
                        <span>{t.choices.unit[article.quantity_mode]}</span>
                        <input id="quote-quantity" name="quantity" dir="ltr" inputMode="decimal" maxLength={12} placeholder="140" className="inp" />
                      </span>
                    </div>
                    <div className="wz-q">
                      <label className="wz-label" htmlFor="quote-message">
                        {k.quoteMessage} <span className="wz-opt-note">({t.common.optional})</span>
                      </label>
                      <textarea id="quote-message" name="message" rows={3} maxLength={480} className="inp" />
                    </div>
                    <Turnstile />
                    <div className="wz-nav">
                      <Link className="wz-back" href={back}>
                        <Ico id="arrow" className="i" />
                        {L('القطعة', 'L’article')}
                      </Link>
                      <button className="wz-next wz-next--dark" type="submit" id="quote-send">
                        {k.quoteSend}
                        <ArrowSwap />
                      </button>
                    </div>
                    {/* الصفحة المخبّية: الاسم والإيميل لصاحب الحساب يتعمّرو هنا (الصفحة بعد البعث تعرف الجلسة: knownEmail) */}
                    {session === undefined && <PrefillFromAccount fields={{ 'quote-name': 'fullName', 'quote-email': 'email' }} />}
                  </form>
                </div>
              )}
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
