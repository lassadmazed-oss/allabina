import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { Ic3d } from '@/components/ds/parts'
import { getSession } from '@/lib/auth'
import { CARD_TOKEN_RE, cardState, holderShort } from '@/lib/carte'
import { cardByToken } from '@/lib/carte-queries'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { NOINDEX } from '@/lib/seo'
import { tunisToday } from '@/lib/sites'
import '@/styles/ds/legal.css'
import '@/styles/ds-b6.css'
import '@/styles/ds-carte.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  return { ...NOINDEX, title: carteText(locale).verify.title }
}

/**
 * صفحة التحقّق (القطعة الثانية من «بطاقة اللّبنة»، 11/12/2026): رمز QR اللي على البطاقة يحلّها. الشريك يشوف: صالحة ولّا
 * انتهات ولّا ملغاة، الرقم، والتاريخ — والاسم الأوّل مع أوّل حرف من اللقب برك (لا تليفون لا لقب كامل). السرّ عشوائي
 * (12 بايت)، والصفحة ما تتفهرسش. رمز غالط = «ما لقيناهاش»، بلا تفاصيل.
 */
export default async function CardVerifyPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale: raw, token } = await params
  const locale = toLocale(raw)
  const t = getDict(locale)
  const c = carteText(locale)
  const v = c.verify
  const [session, card] = await Promise.all([getSession(), CARD_TOKEN_RE.test(token) ? cardByToken(token) : Promise.resolve(null)])
  const state = card ? cardState(card, tunisToday()) : null

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path={`/carte-labina/v/${token}`} overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg">
          <section className="lg-hero" aria-labelledby="bq-verify-t">
            <span className="pt-sun" aria-hidden="true"></span>
            <div className="container bq-ask">
              <div id="bq-verify" className={`b6-form-card bq-ask-done bq-verify is-${state ?? 'unknown'}`}>
                <Ic3d name={state === 'active' ? 'shield' : 'stopwatch'} size={84} eager />
                <h1 id="bq-verify-t">{card && state ? v.states[state] : v.unknown}</h1>
                {card && state ? (
                  <dl className="bq-rows">
                    <div>
                      <dt>{v.holder}</dt>
                      <dd>{holderShort(card.holder_name)}</dd>
                    </div>
                    <div>
                      <dt>{v.number}</dt>
                      <dd className="num">{ltr(card.number)}</dd>
                    </div>
                    {state !== 'cancelled' && (
                      <div>
                        <dt>{state === 'active' ? v.until : v.ended}</dt>
                        <dd>{formatDate(card.valid_until)}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p>{v.unknownText}</p>
                )}
                {card && <p className="bq-verify-note">{v.note}</p>}
                <Link href={`/${locale}/carte-labina#bq-partners`} className="btn btn-outline-dark btn-lg">
                  {v.partners}
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
