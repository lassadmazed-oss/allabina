import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatMoney, formatPercentDrop, formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { inLocale } from '@/lib/french-text'
import { MODEL_SLUG } from '@/lib/models'
import { modelDescription } from '@/lib/seo'
import { partnerSlug } from '@/lib/partners'
import { getSimulatorConfig, readyStages, runSimulation } from '@/lib/simulator-data'
import { fileImage } from '@/lib/file-image'
import { publicMethods, publicModel, publicVisibleByIds } from '@/lib/public-cache'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: rawLocale, slug } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const model = MODEL_SLUG.test(slug) ? await publicModel(slug) : null
  if (!model) return { title: t.models.title }
  const title = locale === 'fr' ? model.title_fr : model.title_ar
  // وصفو هو (أوديت 4 ديسمبر): قبل كان ياخذ الوصف العامّ كيف بقيّة صفحات التفاصيل
  const description = modelDescription(t.seo.detail, {
    title,
    type: (t.requests.types as Record<string, string>)[model.housing_type] ?? model.housing_type,
    area: formatQuantity(model.area_m2),
    bedrooms: model.bedrooms,
    summary: locale === 'fr' ? model.summary_fr : model.summary_ar,
  })
  return { title, description }
}

/**
 * نموذج مسكن: صوره كبيرةً (واجهة 3D، مخطّط 3D، مخطّط 2D، داخل)، معطياته،
 * وتقدير كلفته بالمستويات الثلاثة — محسوباً من إعدادات المحاكي نفسها، لا
 * رقماً مكتوباً هنا. ومنه: احسب بالتفصيل، أو «يهمّني».
 */
export default async function ModelPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>
  searchParams: Promise<{ methode?: string }>
}) {
  const { locale: rawLocale, slug } = await params
  const sp = await searchParams
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  if (!MODEL_SLUG.test(slug)) notFound()
  // السرعة (25/11): النموذج والإعدادات والطرق مع بعضهم، وصاحب التصميم والتقدير مع بعضهم — كانت خمس رحلات متتابعة
  const [session, model, config, methods] = await Promise.all([getSession(), publicModel(slug), getSimulatorConfig(), publicMethods()])
  if (!model) notFound()
  // اسم مكتب المعماري بالفرنسية كي يكون (نشرة النصوص بالفرنسية)
  const architect = inLocale(locale, model, ['architect_name']).architect_name
  const [author, run] = await Promise.all([
    // صاحب التصميم: اسمه يُعرض دائماً (التصميم تصميمه)؛ صفحته وشعاره متى كان ظاهراً في الدليل
    model.architect_id ? publicVisibleByIds([model.architect_id]).then((m) => m.get(model.architect_id as string) ?? null) : Promise.resolve(null),
    // التقدير الاسترشادي: نفس حساب المحاكي — المرحلتان المعروضتان لهذا النموذج، كلٌّ شاملٌ اليد العاملة
    config.settings.published ? runSimulation({ type: model.housing_type, stage: '', area: model.area_m2, floors: model.floors, choices: {}, method: sp.methode }) : Promise.resolve(null),
  ])

  const title = locale === 'fr' ? model.title_fr : model.title_ar
  const summary = locale === 'fr' ? model.summary_fr : model.summary_ar
  const hero = model.images.find((i) => i.kind === 'exterior') ?? model.images[0] ?? null
  const rest = model.images.filter((i) => i.id !== hero?.id)
  // المخطّطان جنباً إلى جنب، وصور الداخل بعرض الصفحة مثل الواجهة
  const plans = rest.filter((i) => i.kind === 'plan3d' || i.kind === 'plan2d')
  const views = rest.filter((i) => i.kind !== 'plan3d' && i.kind !== 'plan2d')
  const kinds = t.models.kinds as Record<string, string>

  const usedMethod = run?.ok ? run.method : null
  const ready = readyStages(config, config.settings.published)
  const estimates = run?.ok ? run.result.stages.filter((x) => ready.includes(x.stage)) : []

  const simulator = `/${locale}/simulateur?type=${model.housing_type}&area=${model.area_m2}&floors=${model.floors}${usedMethod ? `&method=${usedMethod.code}` : ''}`
  const deposit = `/${locale}/citoyen/demandes/nouvelle?modele=${model.id}`
  const interest = session?.citizenId ? deposit : `/${locale}/citoyen/inscription?next=${encodeURIComponent(deposit)}`
  // «عجبو البلان هذا يبدا يديفلوبي عليه»: لوحته تنطلق من معطيات هذا النموذج
  const start = `/${locale}/citoyen/projet?modele=${model.id}`
  const board = session?.citizenId ? start : `/${locale}/citoyen/inscription?next=${encodeURIComponent(start)}`

  const facts: [string, React.ReactNode][] = [
    [t.models.area, <><span className="num">{formatQuantity(model.area_m2)}</span> {t.projects.squareMeters}</>],
    [t.sim.step1, (t.requests.types as Record<string, string>)[model.housing_type] ?? model.housing_type],
    [t.sim.floors, <span className="num">{formatQuantity(model.floors)}</span>],
  ]
  if (model.bedrooms !== null) facts.push([t.models.bedrooms, <span className="num">{formatQuantity(model.bedrooms)}</span>])
  if (model.bathrooms !== null) facts.push([t.models.bathrooms, <span className="num">{formatQuantity(model.bathrooms)}</span>])

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/modeles/${model.slug}`} />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
        <Link href={`/${locale}/modeles`} className="tap inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
          {t.models.all}
        </Link>
        <h1 className="display mt-2 text-3xl font-extrabold text-brand sm:text-4xl">{title}</h1>

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0">
            {hero && (
              <figure className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
                <a href={`/api/files/model/${hero.id}`} target="_blank" rel="noopener">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...fileImage(`/api/files/model/${hero.id}`, 'wide')} alt={`${title} — ${kinds[hero.kind] ?? hero.kind}`} className="w-full object-cover" />
                </a>
                <figcaption className="px-4 py-2 text-xs font-semibold text-muted">{kinds[hero.kind] ?? hero.kind}</figcaption>
              </figure>
            )}
            {plans.length > 0 && (
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {plans.map((image) => (
                  <figure key={image.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
                    <a href={`/api/files/model/${image.id}`} target="_blank" rel="noopener">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img {...fileImage(`/api/files/model/${image.id}`, 'half')} alt={`${title} — ${kinds[image.kind] ?? image.kind}`} loading="lazy" className="w-full object-contain" />
                    </a>
                    <figcaption className="border-t border-line bg-surface px-4 py-2 text-xs font-semibold text-muted">{kinds[image.kind] ?? image.kind}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            {views.map((image) => (
              <figure key={image.id} className="mt-5 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
                <a href={`/api/files/model/${image.id}`} target="_blank" rel="noopener">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...fileImage(`/api/files/model/${image.id}`, 'half')} alt={`${title} — ${kinds[image.kind] ?? image.kind}`} loading="lazy" className="w-full object-cover" />
                </a>
                <figcaption className="px-4 py-2 text-xs font-semibold text-muted">{kinds[image.kind] ?? image.kind}</figcaption>
              </figure>
            ))}
          </div>

          <aside className="grid gap-4 lg:sticky lg:top-4">
            {model.architect_name && (
              <section id="model-author" className="rounded-2xl border border-gold-light bg-surface p-5">
                <p className="text-xs font-semibold text-gold">{t.archi.designedBy}</p>
                <div className="mt-2 flex items-center gap-3">
                  <PartnerLogo id={author?.logo_media_id} name={architect ?? model.architect_name} />
                  <p className="display min-w-0 text-lg font-bold text-brand">{architect}</p>
                </div>
                {author && (
                  <div className="mt-4 grid gap-2">
                    <Link href={`/${locale}/partenaires/${partnerSlug(author.ref)}?modele=${model.slug}#contact`} className={btnGold}>
                      {t.archi.askDesigner}
                    </Link>
                    <Link href={`/${locale}/partenaires/${partnerSlug(author.ref)}`} className={btnGhost}>
                      {t.archi.see}
                    </Link>
                  </div>
                )}
              </section>
            )}
            {!model.architect_name && (
              <section id="model-author-example" className="rounded-2xl border border-dashed border-gold-light bg-surface p-5">
                <p className="flex items-center gap-2 text-xs font-semibold text-gold">
                  {t.archi.designedBy}
                  <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-bold">{t.archi.exampleTag}</span>
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <PartnerLogo id={null} name="X" />
                  <p className="display min-w-0 text-lg font-bold text-brand">{t.archi.exampleName}</p>
                </div>
                <p className="mt-3 text-xs leading-6 text-ink-soft">{t.archi.exampleNote}</p>
                <Link href={`/${locale}/packs?metier=architecte`} className="tap mt-2 inline-block text-sm font-semibold text-brand underline underline-offset-4">
                  {t.archi.exampleCta}
                </Link>
              </section>
            )}
            <section className="rounded-2xl border border-line bg-surface p-5">
              <dl className="grid gap-2 text-sm">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line pb-2 last:border-0 last:pb-0">
                    <dt className="text-muted">{label}</dt>
                    <dd className="font-bold text-brand">{value}</dd>
                  </div>
                ))}
              </dl>
              {summary && <p className="mt-4 text-sm leading-7 text-ink-soft">{summary}</p>}
            </section>

            {estimates.length > 0 && (
              <section className="rounded-2xl border border-gold-light bg-gold-soft p-5">
                <h2 className="display text-base font-bold text-brand-deep">{t.models.budget}</h2>
                {methods.length > 1 && (
                  <p id="model-methods" className="mt-2 flex flex-wrap gap-2">
                    {methods.map((x) => (
                      <Link
                        key={x.code}
                        href={`/${locale}/modeles/${model.slug}?methode=${x.code}`}
                        scroll={false}
                        className={`tap rounded-full border px-3 py-1 text-xs font-semibold ${x.code === usedMethod?.code ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}
                      >
                        {nameOf(locale, x)}
                        {x.discount_rate > 0 && <span className="num ms-1">{formatPercentDrop(x.discount_rate)}</span>}
                      </Link>
                    ))}
                  </p>
                )}
                <ul className="mt-3 grid gap-2 text-sm">
                  {estimates.map((e) => (
                    <li key={e.stage}>
                      <span className="block font-semibold text-ink">{t.sim.stages[e.stage].name}</span>
                      <span className="text-ink-soft">
                        {t.sim.between} <span className="num font-bold text-brand">{formatMoney(e.low, locale)}</span>
                        <AmountWords amount={e.low} locale={locale} className="mb-1" />
                        {t.sim.and} <span className="num font-bold text-brand">{formatMoney(e.high, locale)}</span>
                        <AmountWords amount={e.high} locale={locale} />
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs leading-6 text-ink-soft">
                  {t.sim.laborIncluded} {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}. {t.models.budgetNote}
                </p>
                {/* التشطيبات ليست في هذا التقدير: ثمنها من اختياراته، ولوحته تنطلق من هذا النموذج */}
                <p id="model-finish" className="mt-2 text-xs leading-6 text-ink-soft">
                  {t.sim.finishShort}{' '}
                  <Link href={board} className="font-semibold text-brand underline underline-offset-4">
                    {t.build.chooseFinishes}
                  </Link>
                </p>
              </section>
            )}

            <div className="grid gap-2">
              {(!session || !!session.citizenId) && (
                <Link href={interest} className={`${btnGold} min-h-12 text-base`}>
                  {t.models.interested}
                </Link>
              )}
              <Link href={board} className={`${btnPrimary} min-h-12 text-base`}>
                {t.choices.start}
              </Link>
              <Link href={simulator} className={`${btnGhost} min-h-12 text-base`}>
                {t.models.simulate}
              </Link>
              <Link href={`/${locale}/modeles`} className={btnGhost}>
                {t.models.all}
              </Link>
            </div>
          </aside>
        </div>

        <p className="mt-8 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{t.models.disclaimer}</p>
      </main>
    </div>
  )
}
