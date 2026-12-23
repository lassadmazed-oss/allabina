import { Ic3d } from '@/components/ds/parts'
import { amountWords } from '@/lib/amount-words'
import { offerLeft, type FaciliteSettings } from '@/lib/facilite'
import { formatNumber, ltr } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { TAQSIT_TEXTS } from '@/lib/i18n/taqsit'
import type { TaqsitCard } from '@/lib/taqsit'
import '@/styles/taqsit.css'

/**
 * «ابني دارك بالتقسيط» (سيف 22/12/2026): أوّل قسم تحت الصورة الكبيرة، ورأس صفحة /taqsit. كارطتين، العادي والبلوك، بنفس
 * المثال: السوم، وبكلّ دفعة أولى القسط على 18 شهر، وتحتهم سوم اللي يخلّص الكلّ كاش (−5 %، 23/12/2026). كلّ مبلغ بحروفو. السوم، الدفعة، عدد الأقساط والزيادة الكلّ
 * مكتوبين مع الإشهار (قانون 98-39، الفصل 12). الأيقونات للطريقتين: ياجورة وبلوك. Prefix tq-.
 */
export default function TaqsitBoard({ locale, cards, facilite, page = false }: { locale: Locale; cards: TaqsitCard[]; facilite: FaciliteSettings; page?: boolean }) {
  if (cards.length === 0) return null
  const t = TAQSIT_TEXTS[locale]
  const ft = FACILITE_TEXTS[locale]
  const left = offerLeft(facilite)
  const H = page ? 'h1' : 'h2'
  const free = cards.every((c) => c.plans.every((p) => p.extra === 0))
  const months = cards[0].plans[0].months
  const amount = (n: number, big = false, tax = '') => (
    <>
      <b className={big ? 'tq-big' : undefined}>
        <bdi>{formatNumber(n)}</bdi> <small>
          {t.cur}
          {tax}
        </small>
      </b>
      <span className="ds-words">{amountWords(n, locale)}</span>
    </>
  )
  return (
    <section className={`tq${page ? ' tq--page' : ''}`} id="taqsit" aria-labelledby="tq-t">
      <div className="container">
        <div className="tq-head">
          <p className="tq-chip">
            <Ic3d name="house" size={30} eager={page} />
            {left > 0 ? t.offer(facilite.offer.total) : t.chip}
            {left > 0 && facilite.offer.taken > 0 && <em>{t.left(left)}</em>}
          </p>
          <H id="tq-t">
            {ft.heroA} <span className="tq-hl">{ft.heroB}</span>
          </H>
          <p className="tq-lead">
            {ft.promise(facilite.downs.slice(0, 2), months, months, free)} {t.both}
          </p>
        </div>

        <div className="tq-cards">
          {cards.map((c) => {
            const w = t.ways[c.way]
            return (
              <article key={c.way} className={`tq-card tq-card--${c.way}`} aria-labelledby={`tq-${c.way}`}>
                <header>
                  <Ic3d name={c.way === 'bloc' ? 'brick-grey' : 'brick-yellow'} size={52} eager={page} />
                  <div>
                    <h3 id={`tq-${c.way}`}>{w.name}</h3>
                    <p>{w.line}</p>
                  </div>
                  <span className="tq-time">
                    <Ic3d name="stopwatch" size={26} eager={page} />
                    {w.time}
                  </span>
                </header>
                <p className="tq-cash">
                  <span>{t.example(c.size)}</span>
                  {amount(c.cash, false, ' TTC')}
                </p>
                <ul className="tq-plans">
                  {c.plans.map((p) => (
                    <li key={p.down}>
                      <p className="tq-down">
                        <bdi>{ltr(`${p.down}\u00a0%`)}</bdi> {t.down}
                      </p>
                      <p>
                        <span>{t.advance}</span>
                        {amount(p.advance)}
                      </p>
                      <p>
                        <span>
                          {t.then(p.months)}{locale === 'fr' ? ', ' : '، '}
                          {t.perMonth}
                        </span>
                        {amount(p.monthly, true)}
                      </p>
                      {p.extra > 0 && (
                        <p>
                          <span>{t.total}</span>
                          {amount(p.total)}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
                {c.full !== null && (
                  <p className="tq-kash">
                    <Ic3d name="coins" size={34} eager={page} />
                    <span>{t.kash(facilite.cashOff)}</span>
                    {amount(c.full, false, ' TTC')}
                  </p>
                )}
                <a className="tq-go" href={`/${locale}${c.href}`}>
                  {w.go}
                </a>
              </article>
            )
          })}
        </div>

        <p className="tq-fine">
          <b>{free ? t.same(facilite.cashOff) : ft.rate(facilite.yearlyRate)}</b> {t.fine}{' '}
          {!page && (
            <a href={`/${locale}/taqsit`}>{t.more}</a>
          )}
        </p>
      </div>
    </section>
  )
}
