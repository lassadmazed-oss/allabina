import Link from 'next/link'
import { ArrowI } from '@/components/ds/bits'
import { Ic3d, pick, v } from '@/components/ds/parts'
import type { Locale } from '@/lib/i18n'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * الصفحات القانونية = conditions.html وconfidentialite.html متاع التصميم (07/12/2026): الواجهة («اطبع الصفحة» والتاريخ)،
 * «بالمختصر» في أربعة أسطر، والفهرس على الجنب مع المواد مرقّمة، وفي الآخر «عندك سؤال؟». نفس الكلاسات (legal.css)؛
 * الحركة في LegalRuntime (legal.js).
 */

const MONTHS_AR = ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** «6 ديسمبر 2026» بأرقام معزولة، كيما التصميم */
export function LongDate({ iso, locale }: { iso: string; locale: Locale }) {
  const [y, m, d] = iso.split('-').map(Number)
  return (
    <time dateTime={iso}>
      <bdi>{d}</bdi> {(locale === 'fr' ? MONTHS_FR : MONTHS_AR)[m - 1]} <bdi>{y}</bdi>
    </time>
  )
}

/** الخطّ الأصفر تحت الكلمة الذهبية */
export const Swoosh = () => (
  <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
    <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
  </svg>
)

export function LegalHero({
  locale,
  icon,
  chip,
  title,
  gold,
  lead,
  updated,
  other,
}: {
  locale: Locale
  icon: string
  chip: string
  title: string
  gold: string
  lead: string
  updated: string
  other: { href: string; label: string }
}) {
  const L = pick(locale)
  return (
    <section className="lg-hero" aria-labelledby="lg-title" data-animate>
      <span className="pt-sun" aria-hidden="true"></span>
      <span className="pt-dotgrid" aria-hidden="true"></span>
      <div className="container lg-hero-in">
        <p className="pt-chip" data-up>
          <Ic3d name={icon} size={36} eager />
          {chip}
        </p>
        <h1 id="lg-title" data-up style={v({ '--d': '.06s' })}>
          {title}{' '}
          <span className="pt-gold">
            {gold}
            <Swoosh />
          </span>
        </h1>
        <p className="lg-lead" data-up style={v({ '--d': '.12s' })}>
          {lead}
        </p>
        <div className="lg-meta" data-up style={v({ '--d': '.18s' })}>
          <span>
            <i className="lg-dot" aria-hidden="true"></i>
            {L('آخر تحديث:', 'Dernière mise à jour :')} <LongDate iso={updated} locale={locale} />
          </span>
          <button type="button" data-print>
            <svg className="ico" aria-hidden="true">
              <use href={iconHref('contract')} />
            </svg>
            {L('اطبع الصفحة', 'Imprimer la page')}
          </button>
          <Link href={other.href}>
            {other.label}
            <ArrowI />
          </Link>
        </div>
      </div>
    </section>
  )
}

/** «بالمختصر، قبل ما تقرا الكلّ»: أربعة أسطر بأيقوناتهم */
export function LegalShort({ locale, items }: { locale: Locale; items: { icon: string; title: string; body: string }[] }) {
  const L = pick(locale)
  return (
    <section className="lg-short" aria-labelledby="lg-short-t">
      <div className="container">
        <div className="lg-short-card" data-reveal>
          <h2 id="lg-short-t">
            <span>{L('بالمختصر', 'En bref')}</span>
            {L('قبل ما تقرا الكلّ', 'avant de tout lire')}
          </h2>
          <ul className="lg-short-list">
            {items.map((it) => (
              <li key={it.title}>
                <Ic3d name={it.icon} size={64} />
                <b>{it.title}</b>
                <span>{it.body}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

export type LegalArticle = { id: string; title: string; tldr: string; body: React.ReactNode }

/** الفهرس على الجنب، المواد مرقّمة (01، 02…)، و«عندك سؤال؟» في الآخر */
export function LegalBody({
  locale,
  label,
  articles,
  ask,
}: {
  locale: Locale
  label: string
  articles: LegalArticle[]
  ask: { title: string; body: string; other: { href: string; label: string } }
}) {
  const L = pick(locale)
  const n = (i: number) => String(i + 1).padStart(2, '0')
  return (
    <section className="lg-body" aria-label={label}>
      <div className="container lg-body-in">
        <nav className="lg-toc" aria-label={L('محتوى الصفحة', 'Sommaire')}>
          <p className="lg-toc-h">{L('في الصفحة', 'Dans cette page')}</p>
          <ol>
            {articles.map((a, i) => (
              <li key={a.id}>
                <a href={`#${a.id}`}>
                  <i>{n(i)}</i>
                  {a.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="lg-arts">
          {articles.map((a, i) => (
            <article key={a.id} className="lg-art" id={a.id} aria-labelledby={`${a.id}-t`}>
              <header>
                <i className="lg-n" aria-hidden="true">
                  {n(i)}
                </i>
                <h2 id={`${a.id}-t`}>{a.title}</h2>
              </header>
              <p className="lg-tldr">
                <b>{L('باختصار', 'En bref')}</b>
                <span>{a.tldr}</span>
              </p>
              {a.body}
            </article>
          ))}
          <aside className="lg-ask" aria-label={ask.title}>
            <span className="lg-ask-ic" aria-hidden="true">
              <Ic3d name="headset" size={64} />
            </span>
            <div>
              <h2>{ask.title}</h2>
              <p>{ask.body}</p>
            </div>
            <div className="lg-ask-acts">
              <Link className="lg-btn lg-btn--y" href={`/${locale}/contact`}>
                <span>{L('اتّصل بنا', 'Nous contacter')}</span>
                <span className="lg-btn-ar" aria-hidden="true">
                  <ArrowI />
                </span>
              </Link>
              <Link className="lg-btn lg-btn--ghost" href={ask.other.href}>
                {ask.other.label}
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
