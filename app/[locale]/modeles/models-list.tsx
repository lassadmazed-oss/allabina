import ModelsDs from '@/components/ds/modeles/ModelsDs'
import ModelsLatestDs from '@/components/ds/modeles/ModelsLatestDs'
import { KIND_INDEX, type DsArch, type DsModel } from '@/components/ds/modeles/model-data'
import { Ic3d, pick, v } from '@/components/ds/parts'
import PublicHeader from '@/components/PublicHeader'
import { architectWorks } from '@/lib/architect-works'
import { pickMethod } from '@/lib/construction'
import { arCount, frCount } from '@/lib/format'
import { inLocale } from '@/lib/french-text'
import { regionSpread } from '@/lib/hasiba'
import { getDict, type Locale } from '@/lib/i18n'
import { galleryOrder, type AreaBand } from '@/lib/models'
import { firstModels, type HouseModel } from '@/lib/model-queries'
import { isExampleName } from '@/lib/opening'
import { partnerSlug } from '@/lib/partners'
import { publicDirectory, publicHasiba, publicMethods, publicModelSettings, publicModels, publicSimulatorConfig } from '@/lib/public-cache'
import { readyStages, runSimulation } from '@/lib/simulator-data'
import '@/styles/ds/modeles.css'
import '@/styles/ds/picker.css'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * النماذج = modeles.html متاع التصميم (07/12/2026، «use every design I made exactly»): الواجهة (md-hero) بأرقامها والمروحة،
 * الشبكة بفروزها، «شكون رسم النماذج هاذي؟»، «أفكار للداخل»، «عجبك نموذج؟» والنافذة — components/ds/modeles/ModelsDs.tsx.
 *
 * من القاعدة: النماذج المنشورة (الأحدث في الأوّل)، المعماريين الظاهرين في الدليل (صورة من أعمالهم وشعارهم)، والكلفة
 * بنفس حساب صفحة النموذج (runSimulation): «من» بأرخص جهة و«إلى» بأغلاها، كلّ مرحلة معروضة، بالطريقة الأولى.
 * زايد على التصميم: «آخر النماذج» يدوروا (عددهم من الإدارة، 0 = بلا شريط) والمبلغ بالحروف تحت كلّ كلفة.
 *
 * مخبّية لكلّ زائر: بلا جلسة، والفرز بالمساحة (/modeles?s=…) نسخة مخبّية وحدها (./s/[band]).
 */
export default async function ModelsList({ locale, band }: { locale: Locale; band: AreaBand | null }) {
  const t = getDict(locale)
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const [all, modelSettings, architects, config, methods, hasiba] = await Promise.all([
    publicModels(),
    publicModelSettings(),
    publicDirectory('architecte', undefined, undefined),
    publicSimulatorConfig(),
    publicMethods(),
    publicHasiba(),
  ])

  // الكلفة التقريبية لكلّ نموذج (نفس صفحة النموذج): المراحل المنشورة، «من» بأرخص جهة و«إلى» بأغلاها
  const spread = hasiba.enabled ? regionSpread(hasiba.params) : null
  const ready = readyStages(config, config.settings.published)
  const method = pickMethod(methods, undefined)?.code ?? ''
  const costOf = async (m: HouseModel): Promise<DsModel['c']> => {
    if (!config.settings.published) return []
    const at = (wilaya: string | null) => runSimulation({ type: m.housing_type, stage: '', area: m.area_m2, floors: m.floors, choices: wilaya ? { h_wil: wilaya } : {}, method })
    const [low, high] = spread ? await Promise.all([at(spread.low.wilaya), at(spread.high.wilaya)]) : [await at(null), null]
    if (!low.ok) return []
    const top = high?.ok ? high.result.stages : null
    return low.result.stages.filter((x) => ready.includes(x.stage)).map((x) => [x.stage, x.low, top?.find((y) => y.stage === x.stage)?.high ?? x.high])
  }

  // المعماريين الظاهرين: صورة من أعمالهم، شعارهم، واختصاصاتهم
  const works = architectWorks(architects)
  const visible = new Map(architects.map((a) => [a.supplier_id, a]))
  const archs: DsArch[] = works.map((w) => ({
    s: partnerSlug(w.ref),
    n: inLocale(locale, { company_name: w.company_name, company_name_fr: w.company_name_fr }, ['company_name']).company_name,
    ex: isExampleName(w.company_name),
    does: w.specialties.map((s) => (t.archi.specialties as Record<string, string>)[s] ?? s).join(' · '),
    cover: w.cover,
    logo: w.logo_media_id,
  }))
  const shown = new Set(works.map((w) => w.supplier_id))

  const models: DsModel[] = await Promise.all(
    all.map(async (m) => {
      const arch = m.architect_id ? visible.get(m.architect_id) : undefined
      return {
        id: m.id,
        s: m.slug,
        t: locale === 'fr' ? m.title_fr : m.title_ar,
        d: locale === 'fr' ? m.summary_fr : m.summary_ar,
        m2: m.area_m2,
        ty: m.housing_type,
        fl: m.floors,
        bd: m.bedrooms,
        bt: m.bathrooms,
        // بلا معماري: «المعماري X» بعلامة «مثال» كيما التصميم (تصاميم اللَّبنة، صور بالذكاء الاصطناعي)
        by: m.architect_id ? (locale === 'fr' && m.architect_name_fr ? m.architect_name_fr : (m.architect_name ?? '')) : L('المعماري X', 'Architecte X'),
        ex: !m.architect_id || isExampleName(m.architect_name ?? ''),
        a: arch && shown.has(arch.supplier_id) ? partnerSlug(arch.ref) : '',
        g: galleryOrder(m.images).map((i) => [i.id, KIND_INDEX[i.kind] ?? 0] as [string, number]),
        c: await costOf(m),
      }
    })
  )

  // الواجهة: أوّل نموذج عندو الواجهة والبلان 3D والداخل (التصميم: الفيلا المتوسّطية)
  const fan = models.find((m) => [0, 1, 3].every((k) => m.g.some((x) => x[1] === k))) ?? models.find((m) => m.g.some((x) => x[1] === 0)) ?? null
  const img = (m: DsModel, k: number) => m.g.find((x) => x[1] === k)?.[0] ?? null
  const file = (id: string, w: number) => `/api/files/model/${id}?w=${w}`
  const front = fan ? (img(fan, 0) ?? fan.g[0]?.[0] ?? null) : null
  const areas = models.map((m) => m.m2)
  const types = ['villa', 'maison', 'duplex', 'appartement', 'autre'].filter((x) => models.some((m) => m.ty === x))
  const typeNames: Record<string, string> = { villa: L('فيلا', 'villa'), maison: L('دار', 'maison'), duplex: L('دوبلكس', 'duplex'), appartement: L('شقّة', 'appartement'), autre: L('نوع آخر', 'autre') }
  const latest = !band && all.length > 3 && modelSettings.latest_count > 0 ? firstModels(all, modelSettings.latest_count).flatMap((m) => models.filter((x) => x.id === m.id)) : []
  const regionNote = spread ? t.models.regionSpread.replace('{low}', locale === 'fr' ? spread.low.region.label_fr : spread.low.region.label_ar).replace('{high}', locale === 'fr' ? spread.high.region.label_fr : spread.high.region.label_ar) : null

  const cta = (
    <section className="md-cta" aria-labelledby="md-cta-t" data-animate="">
      <div className="container">
        <div className="md-cta-box" data-up="">
          <Ic3d name="key" size={96} className="md-cta-ic ic3d" />
          <div>
            <h2 id="md-cta-t">{L('عجبك نموذج؟ نبنيوهولك.', 'Un modèle vous plaît ? On vous le construit.')}</h2>
            <p>{L('قلّنا على أرضك وشنوّة تحب، ونحسبوها معاك قبل ما نبنيوها. ولا ابدأ بالحاسبة باش تعرف وين ماشي.', 'Parlez-nous de votre terrain et de vos envies : on chiffre avec vous avant de construire. Ou commencez par le simulateur pour savoir où vous allez.')}</p>
          </div>
          <div className="md-cta-acts">
            <a className="md-btn md-btn--y" href={to('/commencer')}>
              {L('ابدأ مشروعك', 'Lancer votre projet')}
            </a>
            <a className="md-btn md-btn--glass" href={to('/simulateur?kind=construction')}>
              {L('احسب الكلفة', 'Calculer le coût')}
            </a>
          </div>
        </div>
      </div>
    </section>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/modeles" overlay solid />
      <div className="ds ds-c-modeles ds-c-picker">
        <main id="main" className="md">
          <section className="md-hero" aria-labelledby="md-title" data-animate="">
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container md-hero-in">
              <div>
                <p className="pt-chip" data-up="">
                  <Ic3d name="blueprint" size={36} eager />
                  {L('نماذج ديار من عند معماريين', 'Des modèles de maisons signés par des architectes')}
                </p>
                <h1 id="md-title" data-up="" style={v({ '--d': '.06s' })}>
                  {L('لقى دار', 'Trouvez une maison')}{' '}
                  <span className="pt-gold">
                    {L('على ذوقك', 'à votre goût')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                  <span className="pt-spark" aria-hidden="true">
                    <i></i>
                    <i></i>
                  </span>
                </h1>
                <p className="md-lead" data-up="" style={v({ '--d': '.12s' })}>
                  {L(
                    'من دار صغيرة لفيلا بمسبح: حلّ أي نموذج تشوف الواجهة، البلان والداخل، وقدّاش يتكلّف تقريبا. عجبك؟ خوذو فكرة لدارك، والمعماري يبدّل فيه على قدّ أرضك وجيبك.',
                    'De la petite maison à la villa avec piscine : ouvrez un modèle pour voir la façade, le plan, l’intérieur et son coût approximatif. Il vous plaît ? Prenez-le comme idée : l’architecte l’adapte à votre terrain et à votre budget.'
                  )}
                </p>
                {models.length > 0 && (
                  <ul className="md-facts" data-up="" style={v({ '--d': '.18s' })}>
                    <li>
                      <b>{models.length}</b>
                      <span>{L(arCount(models.length, 'نموذج', 'نماذج'), frCount(models.length, 'modèle', 'modèles'))}</span>
                    </li>
                    <li>
                      <b>
                        <bdi>{Math.min(...areas)}</bdi>–<bdi>{Math.max(...areas)}</bdi>
                      </b>
                      <span>{L('م²', 'm²')}</span>
                    </li>
                    <li>
                      <b>{types.length}</b>
                      <span>
                        {L(arCount(types.length, 'نوع', 'أنواع'), frCount(types.length, 'type', 'types'))}{L(':', '\u202F:')} {types.map((x) => typeNames[x]).join(L('، ', ', '))}
                      </span>
                    </li>
                  </ul>
                )}
                <div className="md-hero-cta" data-up="" style={v({ '--d': '.24s' })}>
                  <a className="md-btn md-btn--ink" href="#md-list">
                    <span>{L('تفرّج في النماذج', 'Voir les modèles')}</span>
                    <span className="arrow-swap" aria-hidden="true">
                      <svg className="i">
                        <use href={iconHref('arrow')} />
                      </svg>
                      <svg className="i">
                        <use href={iconHref('arrow')} />
                      </svg>
                    </span>
                  </a>
                  <a className="md-btn md-btn--line" href={to('/simulateur?kind=construction')}>
                    <Ic3d name="calculator" size={30} eager />
                    {L('احسب كلفة دارك', 'Calculer le coût de votre maison')}
                  </a>
                </div>
              </div>

              {fan && front && (
                <a className="md-hero-art" href={to(`/modeles/${fan.s}`)} data-hero-m={fan.s} aria-label={L(`حلّ ${fan.t}: الواجهة، البلان والداخل`, `Ouvrir ${fan.t} : façade, plan et intérieur`)} data-up="" style={v({ '--d': '.1s' })}>
                  {img(fan, 1) && (
                    <figure className="md-fan md-fan--b">
                      {/* eslint-disable-next-line @next/next/no-img-element -- تصاور النماذج من /api/files بمقاساتها */}
                      <img src={file(img(fan, 1) as string, 640)} alt="" width={640} height={480} decoding="async" loading="eager" />
                      <figcaption>
                        <i></i>
                        {L('البلان 3D', 'Le plan 3D')}
                      </figcaption>
                    </figure>
                  )}
                  <figure className="md-fan md-fan--a">
                    {/* eslint-disable-next-line @next/next/no-img-element -- صورة الواجهة الكبيرة (LCP) */}
                    <img src={file(front, 1280)} srcSet={`${file(front, 640)} 640w, ${file(front, 1280)} 1280w`} sizes="(max-width: 900px) 62vw, 360px" alt="" width={1280} height={960} fetchPriority="high" decoding="async" loading="eager" />
                    <figcaption>
                      <i></i>
                      {L('الواجهة', 'La façade')}
                    </figcaption>
                  </figure>
                  {img(fan, 3) && (
                    <figure className="md-fan md-fan--c">
                      {/* eslint-disable-next-line @next/next/no-img-element -- من الداخل */}
                      <img src={file(img(fan, 3) as string, 640)} alt="" width={640} height={480} decoding="async" loading="eager" />
                      <figcaption>
                        <i></i>
                        {L('من الداخل', 'L’intérieur')}
                      </figcaption>
                    </figure>
                  )}
                </a>
              )}
            </div>
          </section>

          {latest.length > 0 && <ModelsLatestDs models={latest} locale={locale} t={t} />}

          <ModelsDs locale={locale} models={models} archs={archs} initialSize={band ?? ''} ttc={config.settings.tax_mode === 'ttc'} regionNote={regionNote} cta={cta} />
        </main>
      </div>
    </>
  )
}
