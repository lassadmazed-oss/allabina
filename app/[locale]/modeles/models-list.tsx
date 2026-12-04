import Link from 'next/link'
import ArchitectWorkCard from '@/components/ArchitectWorkCard'
import ModelCard from '@/components/ModelCard'
import ModelsRoll from '@/components/ModelsRoll'
import PublicHeader from '@/components/PublicHeader'
import { Empty, btnPrimary } from '@/components/ui'
import { RAIL_CARD_SIZES, fileImage, gridSizes } from '@/lib/file-image'
import { formatQuantity } from '@/lib/format'
import { getDict, type Locale } from '@/lib/i18n'
import { AREA_BANDS, bandOf, type AreaBand } from '@/lib/models'
import { firstModels } from '@/lib/model-queries'
import { publicDirectory, publicModelSettings, publicModels } from '@/lib/public-cache'
import { architectLogos, architectWorks } from '@/lib/architect-works'

/**
 * نماذج المساكن: أمثلة توضيحية بصور 3D و2D حسب المساحة — «صورة جميلة للّي
 * يخمّم ويحبّ يعمل فكرة». المنشور فقط، بلا حساب. والفرز بالمساحة رابط،
 * لا شفرة في المتصفّح.
 *
 * الصفحة تتحضّر مرّة وتتخبّى لكلّ زائر (04/12/2026، «سرعة الصفحات العمومية»): /modeles بلا فرز، و/modeles?s=…
 * الـmiddleware يبعثها لـ/modeles/s/<الفرز> — كلّ فرز صفحة مخبّية وحدها، والرابط اللي يشوفو الزائر ما تبدّلش.
 */
export default async function ModelsList({ locale, band }: { locale: Locale; band: AreaBand | null }) {
  const t = getDict(locale)
  const [all, modelSettings, architects] = await Promise.all([publicModels(), publicModelSettings(), publicDirectory('architecte', undefined, undefined)])
  // «من أعمال المعماريين» (04/12/2026): صورة وحدة لكلّ معماري ظاهر، واللوغو على تصاميمهم — lib/architect-works.ts
  const works = architectWorks(architects)
  const logos = architectLogos(architects)
  const models = band ? all.filter((m) => bandOf(m.area_m2) === band) : all
  // أفكار الديكور: صورة الداخل من كلّ نموذج معروض، تقود إلى نموذجها
  const interiors = models.flatMap((model) => model.images.filter((i) => i.kind === 'interior').map((image) => ({ image, model })))
  const base = `/${locale}/modeles`
  const chip = (on: boolean) =>
    `tap rounded-full border px-4 py-1.5 text-sm font-semibold transition ${on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink-soft hover:border-brand hover:text-brand'}`

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/modeles" />
      <main className="mx-auto max-w-6xl px-4 py-5 sm:py-12">
        {/* الهاتف: العنوان ثمّ الأزرار؛ الشرح للشاشات الأوسع */}
        <p className="hidden text-sm font-semibold text-gold sm:block">{t.models.eyebrow}</p>
        <h1 className="display text-2xl font-extrabold text-brand sm:mt-1 sm:text-4xl">{t.models.title}</h1>
        <p className="mt-2 hidden max-w-2xl text-ink-soft sm:block">{t.models.lede}</p>

        {/* الأحدث يدوروا وحدهم فوق (29/11/2026، «نحبهم يقعدوا ديما يمشيوا ويدوروا … الأولين») — بلا فرز برك */}
        {/* العدد من الإدارة (30/11/2026): 0 = بلا شريط */}
        {!band && all.length > 3 && modelSettings.latest_count > 0 && (
          <section aria-label={t.models.latest} className="-mx-4 mt-4 sm:mx-0 sm:mt-6">
            <h2 className="display mb-2 px-4 text-sm font-bold text-gold sm:px-0">{t.models.latest}</h2>
            <ModelsRoll models={firstModels(all, modelSettings.latest_count)} logos={logos} locale={locale} t={t} id="models-roll" priority />
          </section>
        )}

        {all.length > 0 && (
          <nav className="chips mt-3 sm:mt-6" aria-label={t.models.filter}>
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

        <div className="mt-4 sm:mt-6">
          {models.length === 0 ? (
            <Empty>{t.models.empty}</Empty>
          ) : (
            <div id="models-list" className="grid gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {models.map((m) => (
                <ModelCard key={m.id} model={m} logo={m.architect_id ? logos.get(m.architect_id) : null} locale={locale} t={t} row />
              ))}
            </div>
          )}
        </div>

        {/* «من أعمال المعماريين» (04/12/2026، «نزيدو أعمال المعماريين في صفحة النماذج»): صورة وحدة لكلّ معماري،
            تهزّ لـ«من أعماله» في صفحتو. بلا فرز برك: الصور موش مفروزة بالمساحة */}
        {!band && works.length > 0 && (
          <section id="archi-works" className="mt-8 sm:mt-12" aria-labelledby="archi-works-title">
            <h2 id="archi-works-title" className="display text-lg font-extrabold text-brand sm:text-3xl">
              {t.models.archiWorksTitle}
            </h2>
            <p className="mt-1 text-sm text-ink-soft">{t.models.archiWorksLede}</p>
            {/* الهاتف: سطر يتسحب بالصبع؛ من اللوحة: شبكة */}
            <ul id="archi-works-list" className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-1 swipe-row sm:mx-0 sm:mt-5 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3">
              {works.map((w) => (
                <li key={w.supplier_id} className="grid w-[78%] shrink-0 snap-start sm:w-auto">
                  <ArchitectWorkCard work={w} locale={locale} t={t} sizes={RAIL_CARD_SIZES} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {interiors.length > 0 && (
          <section className="mt-8 sm:mt-12" aria-labelledby="ideas">
            <h2 id="ideas" className="display text-lg font-extrabold text-brand sm:text-3xl">
              {t.models.ideasTitle}
            </h2>
            <p className="mt-1 hidden max-w-2xl text-sm text-ink-soft sm:block">{t.models.ideasLede}</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-5 sm:gap-4 lg:grid-cols-3">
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
                      {...fileImage(`/api/files/model/${image.id}`, 'card', gridSizes({ base: 2, lg: 3 }))}
                      alt={`${title} — ${t.models.kinds.interior}`}
                      loading="lazy"
                      className="aspect-[3/2] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pt-8 pb-2 text-xs font-semibold text-white sm:px-4 sm:pt-12 sm:pb-3 sm:text-sm">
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
          <Link href={`/${locale}/commencer`} className={btnPrimary}>
            {t.journey.title}
          </Link>
        </div>
      </main>
    </div>
  )
}
