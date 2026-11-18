import Link from 'next/link'
import ModelCard from '@/components/ModelCard'
import PublicHeader from '@/components/PublicHeader'
import { Empty, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatQuantity } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getPublishedModels } from '@/lib/model-queries'
import { AREA_BANDS, bandOf, isAreaBand } from '@/lib/models'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).models.title }
}

/**
 * نماذج المساكن: أمثلة توضيحية بصور 3D و2D حسب المساحة — «صورة جميلة للّي
 * يخمّم ويحبّ يعمل فكرة». المنشور فقط، بلا حساب. والفرز بالمساحة رابط،
 * لا شفرة في المتصفّح.
 */
export default async function ModelsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ s?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const [session, all] = await Promise.all([getSession(), getPublishedModels()])
  const band = sp.s && isAreaBand(sp.s) ? sp.s : null
  const models = band ? all.filter((m) => bandOf(m.area_m2) === band) : all
  // أفكار الديكور: صورة الداخل من كلّ نموذج معروض، تقود إلى نموذجها
  const interiors = models.flatMap((model) => model.images.filter((i) => i.kind === 'interior').map((image) => ({ image, model })))
  const base = `/${locale}/modeles`
  const chip = (on: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm font-semibold transition ${on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink-soft hover:border-brand hover:text-brand'}`

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/modeles" />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <p className="text-sm font-semibold text-gold">{t.models.eyebrow}</p>
        <h1 className="display mt-1 text-3xl font-extrabold text-brand sm:text-4xl">{t.models.title}</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">{t.models.lede}</p>

        {all.length > 0 && (
          <nav className="mt-6 flex flex-wrap gap-2" aria-label={t.models.filter}>
            <Link href={base} className={chip(!band)}>
              {t.common.all}
            </Link>
            {AREA_BANDS.filter((b) => all.some((m) => bandOf(m.area_m2) === b)).map((b) => (
              <Link key={b} href={`${base}?s=${b}`} className={chip(band === b)}>
                {t.models.bands[b]}
              </Link>
            ))}
          </nav>
        )}

        <div className="mt-6">
          {models.length === 0 ? (
            <Empty>{t.models.empty}</Empty>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {models.map((m) => (
                <ModelCard key={m.id} model={m} locale={locale} t={t} />
              ))}
            </div>
          )}
        </div>

        {interiors.length > 0 && (
          <section className="mt-12" aria-labelledby="ideas">
            <h2 id="ideas" className="display text-2xl font-extrabold text-brand sm:text-3xl">
              {t.models.ideasTitle}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-ink-soft">{t.models.ideasLede}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {interiors.map(({ image, model }) => {
                const title = locale === 'fr' ? model.title_fr : model.title_ar
                return (
                  <Link
                    key={image.id}
                    href={`/${locale}/modeles/${model.slug}`}
                    className="group relative block overflow-hidden rounded-2xl border border-line bg-brand-soft shadow-sm transition hover:border-gold-light hover:shadow-lg"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/files/model/${image.id}`}
                      alt={`${title} — ${t.models.kinds.interior}`}
                      loading="lazy"
                      className="aspect-[3/2] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-4 pb-3 pt-12 text-sm font-semibold text-white">
                      {title} · <span className="num">{formatQuantity(model.area_m2)}</span> {t.projects.squareMeters}
                    </span>
                  </Link>
                )
              })}
            </div>
          </section>
        )}

        <p className="mt-8 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{t.models.disclaimer}</p>
        <div className="mt-6">
          <Link href={`/${locale}/simulateur`} className={btnPrimary}>
            {t.site.heroCta}
          </Link>
        </div>
      </main>
    </div>
  )
}
