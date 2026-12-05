import Link from 'next/link'
import Icon from '@/components/Icon'
import PublicHeader from '@/components/PublicHeader'
import { btnGold } from '@/components/ui'
import { formatDate, isolateNumbers } from '@/lib/format'
import { PRICE_WATCH_CATS } from '@/lib/hasiba-data'
import { publicHasiba, publicPriceWatch } from '@/lib/public-cache'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'

/** صفحة عمومية مخبّية: الجدول يتبدّل من الإدارة («مرصد الأسوام») ويتفرّغ بـ revalidatePublic */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/prix', t), title: t.prix.title }
}

const row = 'sm:grid sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.6fr)] sm:gap-4'

/**
 * «مرصد الأسعار» (05/12/2026، من ملفّ al_labina.html): أسوام السوق التقريبية بالأداء، أربعة أقسام. صاحب المشروع:
 * «نمشيو في جدول في الإدارة … مع المرجع» — السطور تتكتب وتتخبّى من /admin/prix-marche، وما تتمحاش.
 * السوم نصّ كيما يتقرا («195 – 235 د.ت/م³»)، والأرقام فيه تتعزل باش ما ينقلبش المدى.
 */
export default async function PriceWatchPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const p = t.prix
  const [rows, hasiba] = await Promise.all([publicPriceWatch(), publicHasiba()])
  const fr = locale === 'fr'
  const pick = (ar: string | null, frText: string | null) => isolateNumbers((fr && frText ? frText : ar) ?? '')
  const cats = PRICE_WATCH_CATS.filter((c) => rows.some((r) => r.cat === c))
  const updated = rows.reduce<string | null>((max, r) => (!max || r.updated_at > max ? r.updated_at : max), null)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/prix" />
      <main id="contenu" className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <h1 className="display text-3xl font-extrabold text-brand sm:text-4xl">{p.title}</h1>
        <p className="mt-3 max-w-2xl leading-7 text-ink-soft">{p.lede}</p>
        {/* ملفّو: «محينه وفق أسعار تونس 2026» — العام من إعداد الحاسبة في الإدارة */}
        <p id="prix-year" className="mt-3 inline-flex rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-semibold text-ink-soft">
          {isolateNumbers(t.hasiba.pricesUpdated.replace('{year}', String(hasiba.params.pricesYear)))}
        </p>
        {updated && (
          <p className="mt-2 text-xs text-muted">
            {p.updated}: <span className="num">{formatDate(updated)}</span>
          </p>
        )}

        {cats.length > 0 && (
          <nav aria-label={p.title} className="mt-5 flex flex-wrap gap-2">
            {cats.map((c) => (
              <a key={c} href={`#prix-${c}`} className="sim-choice-chip inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-3.5 text-sm font-semibold text-ink hover:border-brand">
                {p.cats[c]}
              </a>
            ))}
          </nav>
        )}

        {cats.length === 0 && <p className="mt-8 rounded-xl border border-line bg-surface px-4 py-6 text-center text-ink-soft">{p.empty}</p>}

        {cats.map((c) => (
          <section key={c} id={`prix-${c}`} className="mt-8 scroll-mt-24">
            <h2 className="display text-xl font-bold text-brand-deep">{p.cats[c]}</h2>
            <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface">
              <div className={`${row} hidden border-b-2 border-brand/20 bg-surface-2 px-4 py-2 text-xs font-semibold text-muted`} aria-hidden>
                <span>{p.cols.name}</span>
                <span>{p.cols.unit}</span>
                <span>{p.cols.price}</span>
                <span>{p.cols.note}</span>
              </div>
              <ul>
                {rows
                  .filter((r) => r.cat === c)
                  .map((r) => (
                    <li key={r.id} className={`${row} border-b border-line px-4 py-3 last:border-b-0`}>
                      <div>
                        <p className="font-bold text-ink">{pick(r.name_ar, r.name_fr)}</p>
                        {(r.spec_ar || r.spec_fr) && <p className="mt-0.5 text-xs leading-6 text-muted">{pick(r.spec_ar, r.spec_fr)}</p>}
                      </div>
                      <p className="mt-1 text-sm text-ink-soft sm:mt-0">
                        <span className="sr-only sm:hidden">{p.cols.unit}: </span>
                        {pick(r.unit_ar, r.unit_fr)}
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-brand sm:mt-0">
                        <span className="sr-only sm:hidden">{p.cols.price}: </span>
                        {pick(r.price_ar, r.price_fr)}
                      </p>
                      <p className="mt-1 text-xs leading-6 text-ink-soft sm:mt-0 sm:text-sm">{pick(r.note_ar, r.note_fr)}</p>
                    </li>
                  ))}
              </ul>
            </div>
          </section>
        ))}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={`/${locale}/simulateur?kind=construction`} className={`${btnGold} min-h-12 gap-2`}>
            <Icon name="calc" className="size-5" />
            {p.cta}
          </Link>
          <Link href={`/${locale}/annuaire`} className="inline-flex min-h-12 items-center px-2 text-sm font-semibold text-brand underline underline-offset-4">
            {t.annuaire.title}
          </Link>
        </div>
      </main>
    </div>
  )
}
