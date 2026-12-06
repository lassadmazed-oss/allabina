import Link from 'next/link'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import PublicHeader from '@/components/PublicHeader'
import { Banner, Field, Flash, btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { requestQuoteAction } from '@/lib/actions/quotes'
import type { Session } from '@/lib/auth'
import PrefillFromAccount from '@/components/PrefillFromAccount'
import { getCatalogueArticle } from '@/lib/choice-queries'
import { articleIn } from '@/lib/french-text'
import { articleSlug, refFromArticleSlug } from '@/lib/choices'
import { formatMoney, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, type Locale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import Turnstile from '@/components/Turnstile'
import { fileImage } from '@/lib/file-image'
import DirArrow from '@/components/DirArrow'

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

  const product = (
    <div id="quote-product" className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5">
      <span className="block size-20 shrink-0 overflow-hidden rounded-xl bg-surface-2">
        {article.cover && (
          // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
          <img {...fileImage(`/api/files/partner/${article.cover}`, 'thumb')} alt={article.name} className="size-full object-cover" />
        )}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted">{k.quoteAbout}</p>
        <p className="display text-base leading-6 font-bold break-words text-brand">{article.name}</p>
        <p className="text-xs text-ink-soft">
          {t.choices.by} {article.company_name}
        </p>
        <p className="mt-1 text-sm">
          <span className="num font-bold text-gold">{formatMoney(article.price, locale)}</span> <span className="text-xs text-muted">{t.choices.unit[article.quantity_mode]}</span>
          <AmountWords amount={article.price} locale={locale} />
        </p>
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/choix/${articleSlug(article.ref)}/devis`} />

      <main className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
        <Link href={back} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          <DirArrow /> {article.name}
        </Link>
        <h1 className="display mt-3 text-2xl font-extrabold text-brand sm:text-3xl">{k.quote}</h1>

        {sent ? (
          <>
            {/* ── النتيجة فوق، ثمّ الملخّص بكلّ التفاصيل ── */}
            <div id="quote-result" className="mt-4">
              <Banner tone="ok">
                <span className="font-bold">{k.quoteSent}.</span> {k.quoteSentBody}
              </Banner>
            </div>
            <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
              <h2 className="text-xs font-semibold text-muted">{k.quoteRecap}</h2>
              <dl id="quote-recap" className="mt-2 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
                <dt className="text-muted">{k.quoteProduct}</dt>
                <dd className="min-w-0 font-semibold break-words text-ink">
                  {article.name} <span className="num text-xs font-normal text-muted">{ltr(article.ref)}</span>
                </dd>
                <dt className="text-muted">{k.quoteCompany}</dt>
                <dd className="min-w-0 break-words text-ink">{article.company_name}</dd>
                <dt className="text-muted">{k.quotePrice}</dt>
                <dd className="text-ink">
                  <span className="num font-semibold">{formatMoney(article.price, locale)}</span> <span className="text-xs text-muted">{t.choices.unit[article.quantity_mode]}</span>
                  <AmountWords amount={article.price} locale={locale} />
                </dd>
                {lead && (
                  <>
                    <dt className="text-muted">{k.quoteName}</dt>
                    <dd className="min-w-0 break-words text-ink">{lead.full_name}</dd>
                    <dt className="text-muted">{k.quotePhone}</dt>
                    <dd className="num text-ink">{ltr(maskPhone(lead.phone))}</dd>
                    {lead.email && (
                      <>
                        <dt className="text-muted">{k.quoteEmail}</dt>
                        <dd className="min-w-0 break-all text-ink">{ltr(maskEmail(lead.email))}</dd>
                      </>
                    )}
                    {lead.message && lead.message.includes('\n') && (
                      <>
                        <dt className="text-muted">{k.quoteNote}</dt>
                        <dd className="min-w-0 break-words whitespace-pre-line text-ink">{lead.message.slice(lead.message.indexOf('\n') + 1)}</dd>
                      </>
                    )}
                  </>
                )}
              </dl>
            </section>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href={`/${locale}/choix`} className={btnPrimary}>
                {k.backToCatalogue}
              </Link>
              <span className="text-sm text-ink-soft">{k.wholeProject}</span>
              <Link href={`/${locale}/commencer`} className={btnGold}>
                {t.journey.title}
              </Link>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm leading-7 text-ink-soft">{k.quoteLede}</p>
            <div className="mt-4">
              <Flash ok={sp.ok} err={sp.err} t={t} />
            </div>
            {product}
            <form action={requestQuoteAction} className="mt-4 grid gap-3 rounded-2xl border border-line bg-surface p-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="article" value={articleSlug(article.ref)} />
              {/* خانة لا يراها الإنسان: من ملأها روبوت */}
              <div aria-hidden="true" className="hidden">
                <label>
                  Company URL
                  <input name="company_url" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t.citizens.fullName}>
                  <input id="quote-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={session?.citizenId ? session.fullName : ''} className="ui-input" />
                </Field>
                <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
                  <input id="quote-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className="ui-input" />
                </Field>
              </div>
              {/* الشركة تبعث الديفي على الإيميل: إجباري (04/12/2026) */}
              <Field label={k.quoteEmail} hint={k.quoteEmailHint}>
                <input id="quote-email" name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" defaultValue={knownEmail} className="ui-input" />
              </Field>
              <Field label={k.quoteMessage} optional={t.common.optional}>
                <textarea id="quote-message" name="message" rows={4} maxLength={480} className="ui-input" />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={`${btnPrimary} min-h-12 text-base`}>
                  {k.quoteSend}
                </button>
                <Link href={back} className={btnGhost}>
                  {t.common.back}
                </Link>
              </div>
              <Turnstile />
              {/* الصفحة المخبّية: الاسم والإيميل لصاحب الحساب يتعمّرو هنا (الصفحة بعد البعث تعرف الجلسة: knownEmail) */}
              {session === undefined && <PrefillFromAccount fields={{ 'quote-name': 'fullName', 'quote-email': 'email' }} />}
            </form>
          </>
        )}
      </main>
    </div>
  )
}
