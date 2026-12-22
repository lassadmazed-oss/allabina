import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import PublicHeader from '@/components/PublicHeader'
import BlockVsBrick from '@/components/ds/BlockVsBrick'
import { Ic3d, Ico, v } from '@/components/ds/parts'
import MxCatalogue, { type MxCatLabels } from '@/components/ds/methodes/MxCatalogue'
import { MxImg, Rich, Swoosh } from '@/components/ds/methodes/MxParts'
import { DEFAULT_METHOD, dimensionsCm, extraRate, isFaster, isSameCost, type ConstructionMethod, type MethodOffering } from '@/lib/construction'
import { priceDoor } from '@/lib/ds/build-way'
import { designOr } from '@/lib/ds/copy'
import { MX, MX_SCOPE, designed, dmy, mxKind, originalOf, splitName, splitRef } from '@/lib/ds/methods-design'
import { fileImage } from '@/lib/file-image'
import { formatPercent } from '@/lib/format'
import { CODE_PATTERN } from '@/lib/form'
import { textIn } from '@/lib/french-text'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicMethodDetail, publicMethods, publicStoriesByMethod, publicStoryMedia } from '@/lib/public-cache'
import { methodDescription, pageSeo } from '@/lib/seo'
import '@/styles/ds/methode.css'
import '@/styles/ds-b3.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300
/** كلّ طريقة تتحضّر من أوّل طلب، ثمّ تتخبّى */
export function generateStaticParams(): { code: string }[] {
  return []
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale: rawLocale, code } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const detail = CODE_PATTERN.test(code) ? await publicMethodDetail(code) : null
  if (!detail) return { ...pageSeo(locale, `/methodes/${code}`, t), title: t.build.title }
  const title = nameOf(locale, detail.method)
  // وصفها هي (أوديت 04/12/2026): مبدأها في سطر
  return { ...pageSeo(locale, `/methodes/${code}`, t), title, description: methodDescription(title, locale === 'fr' ? detail.method.principle_fr : detail.method.principle_ar) }
}

/** «2,5» بالفاصلة كيما في التصميم */
const num = (n: number): string => String(n).replace('.', ',')
/** رقم ولّا لاتيني في جملة عربية */
const ltr = (s: string | number) => <bdi dir="ltr">{typeof s === 'number' ? num(s) : s}</bdi>
/** أرقام بـ« · » بيناتهم: «20 · 22 · 25» */
const series = (list: (string | number)[]): ReactNode[] => list.flatMap((x, i) => (i === 0 ? [ltr(x)] : [' · ', ltr(x)])).map((n, i) => <span key={i}>{n}</span>)

/**
 * طريقة بناء بتفاصيلها = methode-bloc.html / methode-traditionnel.html متاع التصميم كيما هوما (07/12/2026): الطريقة
 * تاخذ قالبها (البلوك ولّا التقليدي؛ طريقة جديدة من الإدارة تاخذ الأقرب)، وكلّ قسم يتعمّر من القاعدة.
 *
 * «المصنّعين … جيبهم، وثائقهم الفنّية وتاريخهم» (19/11/2026): كلّ رقم هو رقم مصنّع بعينه في وثيقة بعينها، ومرجعها مكتوب
 * بجانبه. المنصّة تعرض؛ المهندس يقرّر في كلّ مشروع. وعرضٌ لم تكتمل وثائقه لا يظهر. التصميم رسم البطاقات (رأي فنّي، مرجع،
 * تاريخ، عدد العناصر)؛ الكتالوج نفسو (العناصر، البحور، الكمّيات) يقعد تحت البطاقات في «details» بنفس الشكل، ما يضيع منّو شي.
 */
export default async function MethodPage({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale: rawLocale, code } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const b = t.build
  if (!CODE_PATTERN.test(code)) notFound()
  const [detail, stories, methods] = await Promise.all([publicMethodDetail(code), publicStoriesByMethod(code), publicMethods()])
  if (!detail) notFound()
  const { method, history, constraints, offerings } = detail
  // تصاور القصص (التصميم: ثلاثة في كلّ قصّة)، الغلاف هو الأوّل
  const media = await Promise.all(stories.slice(0, 3).map((s) => publicStoryMedia(s.project_id)))

  const fr = locale === 'fr'
  const L = (ar: string, frText: string) => (fr ? frText : ar)
  const to = (p: string) => `/${locale}${p}`
  const k = mxKind(method)
  const c = MX[k]
  const known = designed(method.code)
  const o = originalOf(method.code)
  const same = (db: string | null | undefined, original: string | null | undefined) => !!original && (db ?? '').trim() === original.trim()
  const name = nameOf(locale, method)
  const [first, rest] = splitName(name)
  const faster = isFaster(method)
  const fasterLabel = method.duration_gain_rate !== null ? `${b.fasterBy} ${formatPercent(method.duration_gain_rate)}` : b.faster
  // «نفس الكلفة» على التقليدي زادة كي ما فمّا حتّى طريقة أرخص منّو (التصميم)
  const noDiscount = methods.length > 1 && methods.every((m) => m.discount_rate === 0)

  // الكلام: التصميم كي نصّ القاعدة مازال الأصل وما يقولش حاجة الأرقام ما تقولهاش
  // جملة البلوك ما تقولش حاجة على الكلفة (08/12/2026): الكلفة في العلامات و«النتيجة»، من القاعدة
  const leadOk = known && same(method.summary_ar, o?.summary_ar) && (k === 'traditionnel' ? method.code === DEFAULT_METHOD : faster)
  const timeNote = L(method.time_note_ar ?? '', method.time_note_fr ?? '')
  const lead = leadOk ? L(...c.lead) : [L(method.summary_ar, method.summary_fr), timeNote].filter(Boolean).join(' ')
  const principle = L(method.principle_ar ?? '', method.principle_fr ?? '')
  const steps = known && same(method.principle_ar, o?.principle_ar) ? c.how.steps : []

  const facts: { icon: string; k: string; v: ReactNode }[] = []
  if (constraints.fire_resistance_hours) facts.push({ icon: 'shield', k: L('مقاومة النار', 'Résistance au feu'), v: <>{ltr(constraints.fire_resistance_hours)}<small>{b.hours}</small></> })
  if (constraints.fire_reaction_class) facts.push({ icon: 'medal', k: b.fireClass, v: ltr(constraints.fire_reaction_class) })
  if (constraints.load_bearing_series_cm?.length) facts.push({ icon: 'wall', k: L('سماكة الحيوط الحاملة', 'Épaisseur des murs porteurs'), v: <>{series(constraints.load_bearing_series_cm)}<small>{b.cm}</small></> })
  if (constraints.partition_series_cm?.length) facts.push({ icon: 'brick-grey', k: L('سماكة القواطع', 'Épaisseur des cloisons'), v: <>{series(constraints.partition_series_cm)}<small>{b.cm}</small></> })
  if (constraints.raidisseur_spacing_m) facts.push({ icon: 'compass', k: L('بين عمود تقوية وعمود', 'Entre deux raidisseurs'), v: <>{ltr(constraints.raidisseur_spacing_m)}<small>{b.meter}</small></> })
  if (constraints.enduit_exterieur_mm) facts.push({ icon: 'trowel', k: L('سماكة اللّياسة من برّا', 'Enduit extérieur'), v: <>{ltr(constraints.enduit_exterieur_mm)}<small>{b.mm}</small></> })
  if (constraints.standards?.length) facts.push({ icon: 'roadmap', k: b.standards, v: series(constraints.standards) })
  const excluded = L(constraints.excluded_reason_ar ?? '', constraints.excluded_reason_fr ?? '')
  const excludedDesign = known && k === 'bloc' && same(constraints.excluded_reason_ar, o?.excluded_ar) && constraints.fire_resistance_hours === 1
  const bearing = constraints.load_bearing_series_cm ?? []
  const parts = constraints.partition_series_cm ?? []

  // المصنّعون: كلّ واحد ببطاقتو، وتحتو وثائقو
  const makers = offerings.filter((x) => x.manufacturer)
  const byMaker = [...new Map(makers.map((x) => [x.manufacturer!.code, makers.filter((y) => y.manufacturer!.code === x.manufacturer!.code)])).values()]
  const docKind = (kind: string) => (b.docKinds as Record<string, string>)[kind] ?? kind

  const others = methods.filter((m) => m.code !== method.code)
  const go = (cls: string) => (
    <span className={cls} aria-hidden="true">
      <Ico id="arrow" className="i" />
    </span>
  )
  const otherCard = (m: ConstructionMethod) => {
    const mk = mxKind(m)
    const mo = originalOf(m.code)
    // جملة التصميم للبلوك ما تقولش حاجة على الكلفة (08/12/2026): تصلح بنسبة ولّا بلاش
    const claim = mk === 'bloc' ? isFaster(m) : m.code === DEFAULT_METHOD
    const p = designed(m.code) && same(m.summary_ar, mo?.summary_ar) && claim ? L(...MX[m.code].other.p) : L(m.summary_ar, m.summary_fr)
    return (
      <Link key={m.code} className="mx-pcard" href={to(`/methodes/${m.code}`)} data-reveal>
        <MxImg ph={{ photo: MX[mk].other.photo, alt: ['', ''] }} locale={locale} sizes="(max-width: 640px) 46vw, 600px" decorative />
        <span className="mx-pcard-tag mx-pcard-tag--soft">{others.length > 1 ? L('طريقة أخرى', 'Une autre méthode') : L('الطريقة الأخرى', 'L’autre méthode')}</span>
        <h3>{nameOf(locale, m)}</h3>
        <p>{p}</p>
        <span className="mx-pcard-go">
          {L('تفاصيلها', 'Détails')}
          <Ico id="arrow" className="i" />
        </span>
      </Link>
    )
  }
  // «قريباً» حتّى توصل أوّل قصّة منشورة؛ بعدها «بالأرقام»
  const storyCard = stories.length === 0 ? (
    <Link key="soon" className="mx-pcard" href={to('/realisations')} data-reveal>
      <MxImg ph={{ photo: 'apropos', alt: ['', ''] }} locale={locale} sizes="(max-width: 640px) 46vw, 600px" decorative />
      <span className="mx-pcard-tag">{L('قريباً', 'Bientôt')}</span>
      <h3>{L(...c.soon.t)}</h3>
      <p>{L(...c.soon.p)}</p>
      <span className="mx-pcard-go">
        {L('قصص النجاح', 'Histoires de réussite')}
        <Ico id="arrow" className="i" />
      </span>
    </Link>
  ) : (
    <Link key="compare" className="mx-pcard" href={to('/methodes#compare')} data-reveal>
      <MxImg ph={{ photo: 'maison', alt: ['', ''] }} locale={locale} sizes="(max-width: 640px) 46vw, 600px" decorative />
      <span className="mx-pcard-tag">{L('بالأرقام', 'En chiffres')}</span>
      <h3>{L('الطريقتين وجهاً لوجه', 'Les deux méthodes face à face')}</h3>
      <p>{noDiscount ? L('نفس الدار محسوبة بالطريقتين: الكلفة كيف كيف، والفرق في الوقت.', 'La même maison calculée avec les deux méthodes : le coût est le même, la différence est dans le temps.') : L('نفس الدار محسوبة بكلّ طريقة، بنفس الحساب.', 'La même maison calculée avec chaque méthode, avec le même calcul.')}</p>
      <span className="mx-pcard-go">
        {L('شوف المقارنة', 'Voir la comparaison')}
        <Ico id="arrow" className="i" />
      </span>
    </Link>
  )
  const more = k === 'bloc' ? [storyCard, ...others.map(otherCard)] : [...others.map(otherCard), storyCard]
  const yearOf = (y: string) => (/\d/.test(y) ? <bdi dir="ltr">{y}</bdi> : y)

  return (
    <>
      <PublicHeader locale={locale} t={t} path={`/methodes/${method.code}`} overlay solid />
      <div className="ds ds-c-methode">
        <main id="main" className="mx">
          <section className="mx-hero" aria-labelledby="mx-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container mx-hero-in">
              <div className="mx-hero-txt">
                <Link className="mx-back" href={to('/methodes')} data-up>
                  <Ico id="arrow" className="i" />
                  {L('طرق البناء', 'Méthodes de construction')}
                </Link>
                <ul className="mx-tags" aria-label={L('في كلمتين', 'En deux mots')} data-up style={v({ '--d': '.04s' })}>
                  {method.discount_rate > 0 && (
                    <li className="mx-tag">
                      {b.cheaper} {formatPercent(method.discount_rate)}
                    </li>
                  )}
                  {(isSameCost(method) || (method.code === DEFAULT_METHOD && noDiscount)) && <li className="mx-tag">{b.sameCost}</li>}
                  {faster && <li className="mx-tag">{fasterLabel}</li>}
                  {extraRate(method) > 0 && (
                    <li className="mx-tag mx-tag--soft">
                      {b.dearer} {formatPercent(extraRate(method))}
                    </li>
                  )}
                  {known && c.soft && method.code === DEFAULT_METHOD && <li className="mx-tag mx-tag--soft">{L(...c.soft)}</li>}
                </ul>
                <h1 id="mx-title" data-up style={v({ '--d': '.08s' })}>
                  {first}
                  <span className="pt-gold">
                    {rest}
                    <Swoosh />
                  </span>
                </h1>
                <p className="mx-lead" data-up style={v({ '--d': '.14s' })}>
                  {lead}
                </p>
                <div className="mx-acts" data-up style={v({ '--d': '.2s' })}>
                  <Link className="mx-btn mx-btn--y" href={`/${locale}${priceDoor(method.code)}`}>
                    <span>{method.code === 'bloc' ? L('شوف الديار بأسوامها', 'Voir les maisons et leurs prix') : known ? L(...c.cta.go) : b.simulate}</span>
                    {go('mx-btn-ar')}
                  </Link>
                  {methods.length > 1 && (
                    <Link className="mx-btn mx-btn--line" href={to('/methodes#compare')}>
                      <span>{methods.length > 2 ? L('قارن الطرق', 'Comparer les méthodes') : L('قارن الطريقتين', 'Comparer les deux méthodes')}</span>
                    </Link>
                  )}
                </div>
              </div>
              <div className="mx-collage" data-up style={v({ '--d': '.12s' })}>
                <div className="mx-ph mx-col-main">
                  <MxImg ph={c.collage.main} locale={locale} sizes="(max-width: 900px) 88vw, 600px" eager />
                </div>
                <p className="mx-cap">
                  <Ic3d name={c.collage.capIcon} size={36} eager />
                  {known ? L(...c.collage.cap) : name}
                </p>
                <div className="mx-ph mx-col-sm">
                  <MxImg ph={c.collage.sm} locale={locale} sizes="(max-width: 900px) 34vw, 230px" eager />
                </div>
                <span className="mx-sticker" aria-hidden="true">
                  <Ic3d name={faster ? c.collage.sticker : 'bricks'} size={70} eager />
                </span>
              </div>
            </div>
          </section>

          {/* ============ bloc ou brique (Saif 22/12/2026) ============ */}
          {method.code === 'bloc' && <BlockVsBrick locale={locale} rate={extraRate(method)} faster={faster} />}

          {/* ============ how it works ============ */}
          {(steps.length > 0 || principle) && (
            <section className="mx-sec" aria-labelledby="mx-how-title">
              <div className="container">
                <div className="mx-head" data-reveal>
                  <div>
                    <p className="mx-kick">
                      <Ic3d name="toolbox" size={32} />
                      {b.principle}
                    </p>
                    <h2 id="mx-how-title">{steps.length > 0 ? L(...c.how.title) : name}</h2>
                  </div>
                  {steps.length > 0 && <p>{L(...c.how.lede)}</p>}
                </div>
                {steps.length > 0 ? (
                  <ol className="mx-steps">
                    {steps.map((s, i) => (
                      <li key={i} className="mx-step" data-reveal style={v({ '--delay': `${(i * 0.06).toFixed(2)}s` })}>
                        <div className="mx-step-ph">
                          <MxImg ph={s} locale={locale} sizes="(max-width: 640px) 46vw, (max-width: 1100px) 45vw, 300px" />
                        </div>
                        <div className="mx-step-top">
                          <span className="mx-step-n" aria-hidden="true">
                            {i + 1}
                          </span>
                          <span className="mx-step-ic" aria-hidden="true">
                            <Ic3d name={s.icon} size={48} />
                          </span>
                        </div>
                        <div className="mx-step-b">
                          <h3>{L(...s.t)}</h3>
                          <p>{L(...s.p)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mx-principle" data-reveal>
                    {principle}
                  </p>
                )}
                {(isSameCost(method) || method.discount_rate !== 0) && faster && (
                  <div className="mx-sum" data-reveal>
                    <p>
                      <Ic3d name={extraRate(method) > 0 ? 'stopwatch' : 'coins'} size={44} />
                      <span>
                        <b>{L('النتيجة:', 'Le résultat :')}</b>{' '}
                        {extraRate(method) > 0 ? (
                          <>
                            {L('دار نصف جاهزة بين 60 و90 يوم، وسومها أغلى بـ', 'une maison semi-finie en 60 à 90 jours, plus chère de ')}
                            {formatPercent(extraRate(method))}
                            {L(' من البناء التقليدي.', ' que la construction traditionnelle.')}
                          </>
                        ) : method.discount_rate > 0 ? (
                          <>
                            {L('دار نصف جاهزة أقلّ بـ', 'une maison semi-finie moins chère de ')}
                            {formatPercent(method.discount_rate)}
                            {L(' من البناء التقليدي، والإنجاز أسرع.', ' que la construction traditionnelle, et un chantier plus rapide.')}
                          </>
                        ) : (
                          L('نفس كلفة البناء التقليدي، والإنجاز أسرع.', 'le même coût que la construction traditionnelle, et un chantier plus rapide.')
                        )}
                      </span>
                    </p>
                    <Link className="mx-btn mx-btn--y" href={to('/methodes#compare')}>
                      <span>{L('شوف الأرقام', 'Voir les chiffres')}</span>
                      {go('mx-btn-ar')}
                    </Link>
                  </div>
                )}
                {/* «النسبة على النصف جاهز الكلّ»: كان عند الطريقة هاذي نسبة برك (البلوك أغلى بـ5 % من 22/12/2026) */}
                {method.discount_rate !== 0 && <p className="mx-applies" data-reveal>{b.applies}</p>}
              </div>
            </section>
          )}

          {/* ============ technical data ============ */}
          {facts.length > 0 && (
            <section id="technical" className="mx-spec-band" aria-labelledby="mx-spec-title">
              <div className="container">
                <div className="mx-head" data-reveal>
                  <div>
                    <p className="mx-kick">
                      <Ic3d name="blueprint" size={32} />
                      {b.technical}
                    </p>
                    <h2 id="mx-spec-title">{L(...c.spec.title)}</h2>
                  </div>
                  <p>{L(...c.spec.lede)}</p>
                </div>
                <div className="mx-spec">
                  <figure className="mx-ph mx-spec-ph" data-reveal>
                    <MxImg ph={c.spec.photo} locale={locale} sizes="(max-width: 900px) 92vw, 600px" />
                    {bearing.length > 0 && (
                      <figcaption>
                        {k === 'bloc' ? L('حيط بلوك خرساني', 'Mur en blocs béton') : name}
                        {L(': الحاملة ', ' : porteurs ')}
                        {bearing.length > 1 ? (
                          <>
                            {L('من ', 'de ')}
                            {ltr(Math.min(...bearing))}
                            {L(' حتى ', ' à ')}
                            {ltr(Math.max(...bearing))}
                          </>
                        ) : (
                          ltr(bearing[0])
                        )}{' '}
                        {b.cm}
                        {parts.length > 0 && (
                          <>
                            {L('، والقواطع ', ', cloisons ')}
                            {parts.flatMap((x, i) => (i === 0 ? [<span key={i}>{ltr(x)}</span>] : [<span key={i}>{L(' ولّا ', ' ou ')}{ltr(x)}</span>]))} {b.cm}
                          </>
                        )}
                        .
                      </figcaption>
                    )}
                  </figure>
                  {facts.map((f) => (
                    <div key={f.k} className="mx-tile" data-reveal>
                      <Ic3d name={f.icon} size={46} />
                      <p className="mx-tile-k">{f.k}</p>
                      <p className="mx-tile-v">{f.v}</p>
                    </div>
                  ))}
                  {excluded && (
                    <div className="mx-tile mx-tile--warn" data-reveal>
                      <Ic3d name="hardhat" size={46} />
                      <p className="mx-tile-k">{excludedDesign ? L('تحتاج أكثر من ساعة؟', 'Besoin de plus d’une heure ?') : L('انتبه', 'À savoir')}</p>
                      <p>{excludedDesign ? L('كان مشروعك يطلب مقاومة للنار أكثر من ساعة، يلزمو نظام آخر.', 'Si votre projet exige une résistance au feu de plus d’une heure, il lui faut un autre système.') : excluded}</p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* ============ the maker's documents ============ */}
          {byMaker.length > 0 && (
            <section id="makers" className="mx-sec" aria-labelledby="mx-docs-title">
              <div className="container">
                <div className="mx-head" data-reveal>
                  <div>
                    <p className="mx-kick">
                      <Ic3d name="factory" size={32} />
                      {L('وثائق المصنّع', 'Documents du fabricant')}
                    </p>
                    <h2 id="mx-docs-title">{L(...c.docs.title)}</h2>
                  </div>
                  <p>{L(...c.docs.lede)}</p>
                </div>
                {byMaker.map((group) => (
                  <MakerBlock key={group[0].manufacturer!.code} group={group} locale={locale} b={b} docKind={docKind} />
                ))}
                <div className="mx-fine" data-reveal>
                  <p>
                    <Ico id="shield" />
                    <span>{L('أرقام الوثائق للمعلومة. القياسات النهائية متاع دارك يقرّرها المهندس في الدراسة الفنّية.', 'Les chiffres des documents sont donnés à titre indicatif. Les dimensions finales de votre maison sont fixées par l’ingénieur dans l’étude technique.')}</span>
                  </p>
                  <Link href={to('/contact')}>
                    {L('تحب تشوف وثيقة؟ اطلبها منّا', 'Besoin d’un document ? Demandez-le-nous')}
                    <Ico id="arrow" className="i" />
                  </Link>
                </div>
              </div>
            </section>
          )}

          {/* ============ a real site: حضائر حقيقية بالطريقة هاذي، بصورها ============ */}
          {stories.length > 0 && (
            <section id="demo" className="mx-sec" aria-labelledby="mx-story-title">
              <div className="container">
                <div className="mx-head" data-reveal>
                  <div>
                    <p className="mx-kick">
                      <Ic3d name="site-mini" size={32} />
                      {L('حضاير حقيقية', 'Chantiers réels')}
                    </p>
                    <h2 id="mx-story-title">{L('شوف حضيرة نهار بنهار', 'Suivez un chantier jour après jour')}</h2>
                  </div>
                  <p>{L('حضاير اللّبنة الحقيقية: الصور، المراحل، وشنوّا تعمل كل نهار.', 'Les vrais chantiers d’Al Labina : les photos, les étapes, et ce qui se fait chaque jour.')}</p>
                </div>
                <div className="mx-stories">
                  {stories.map((s, i) => {
                    const photos = (media[i] ?? []).filter((m) => m.kind === 'photo')
                    const shown = [...photos.filter((m) => m.id === s.cover), ...photos.filter((m) => m.id !== s.cover)].slice(0, 3).map((m) => m.id)
                    const ids = shown.length > 0 ? shown : s.cover ? [s.cover] : []
                    const summary = textIn(locale, s.summary_ar ?? '', s.summary_fr)
                    return (
                      <Link key={s.project_id} className="mx-story" href={to(`/realisations/${s.slug}`)} data-reveal>
                        <div className="mx-story-t">
                          <p className="mx-kick">{L('قصّة من حضايرنا', 'Une histoire de nos chantiers')}</p>
                          <h3>{fr ? s.title_fr : s.title_ar}</h3>
                          {summary && <p>{summary}</p>}
                          <ul className="mx-story-chips">
                            {s.project.project_types && <li>{nameOf(locale, s.project.project_types)}</li>}
                            {s.project.governorates && (
                              <li>
                                <Ico id="pin" />
                                {nameOf(locale, s.project.governorates)}
                              </li>
                            )}
                            <li>
                              {ltr(s.photos)} {s.photos === 1 ? L('صورة', 'photo') : L(s.photos >= 3 && s.photos <= 10 ? 'صور' : 'صورة', 'photos')}
                            </li>
                          </ul>
                          <span className="mx-story-go">
                            {t.stories.see}
                            {go('mx-btn-ar')}
                          </span>
                        </div>
                        <div className="mx-story-ph" aria-hidden="true" data-n={ids.length}>
                          {ids.map((id) => (
                            <span key={id}>
                              {/* eslint-disable-next-line @next/next/no-img-element -- صور الحضيرة بمقاساتها (fileImage) */}
                              <img {...fileImage(`/api/files/site/${id}`, 'card', '(max-width: 640px) 30vw, 200px')} alt="" loading="lazy" decoding="async" />
                            </span>
                          ))}
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </div>
            </section>
          )}

          {/* ============ history: كلّ محطّة بمرجعها ============ */}
          {history.length > 0 && (
            <section id="history" className="mx-sec" aria-labelledby="mx-hist-title">
              <div className="container">
                <div className="mx-head" data-reveal>
                  <div>
                    <p className="mx-kick">
                      <Ic3d name="roadmap" size={32} />
                      {known ? L(...c.hist.kick) : b.history}
                    </p>
                    <h2 id="mx-hist-title">{known ? L(...c.hist.title) : name}</h2>
                  </div>
                  {known && <p>{L(...c.hist.lede)}</p>}
                </div>
                <ol className={history.length === 4 ? 'mx-tl mx-tl--4' : 'mx-tl'}>
                  {history.map((h, i) => {
                    const ev = known ? c.hist.events[h.year] : undefined
                    const d = ev && o && same(h.ar, o.history[h.year]) ? ev : undefined
                    const year = yearOf(fr ? (h.year_fr ?? h.year) : h.year)
                    const delay = history.length === 4 ? i * 0.05 : (i % 3) * 0.05
                    return (
                      <li key={i} className={d?.now ? 'mx-ev mx-ev--now' : 'mx-ev'} data-reveal style={delay ? v({ '--delay': `${delay.toFixed(2)}s` }) : undefined}>
                        {d?.photo && (
                          <div className="mx-ev-ph">
                            <MxImg ph={d.photo} locale={locale} sizes="(max-width: 640px) 46vw, (max-width: 1100px) 45vw, 300px" />
                            <span className="mx-ev-y">{year}</span>
                          </div>
                        )}
                        {d?.stat && (
                          <div className={d.stat.dark ? 'mx-stat mx-stat--dark' : 'mx-stat'}>
                            <span className="mx-ev-y">{year}</span>
                            {d.stat.rows.map((r, j) => (
                              <p key={j} className={r.col ? 'mx-stat-row mx-stat-row--col' : 'mx-stat-row'}>
                                <b>
                                  {typeof r.b === 'string' ? (
                                    ltr(fr ? r.b.replace('٪', ' %') : r.b)
                                  ) : (
                                    <>
                                      {ltr(fr ? r.b[0].replace('٪', ' %') : r.b[0])} <Ico id="arrow" className="mx-stat-ar" /> {ltr(fr ? r.b[1].replace('٪', ' %') : r.b[1])}
                                    </>
                                  )}
                                </b>
                                <span>{L(...r.s)}</span>
                              </p>
                            ))}
                          </div>
                        )}
                        <div className="mx-ev-b">
                          {!d?.photo && !d?.stat && <span className="mx-ev-y">{year}</span>}
                          {d && <h3>{L(...d.title)}</h3>}
                          <p>{d && !fr ? <Rich text={d.body} /> : textIn(locale, h.ar, h.fr)}</p>
                          {h.src && (
                            <p className="mx-ref">
                              <span>{b.source}</span>
                              <bdi lang="fr" dir="ltr">
                                {h.src}
                              </bdi>
                            </p>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </div>
            </section>
          )}

          {/* ============ what next ============ */}
          <section className="mx-sec" aria-label={L('شنوّا بعد', 'Et ensuite')}>
            <div className="container">
              <div className="mx-more">{more}</div>
            </div>
          </section>

          <section className="mx-cta-wrap" aria-labelledby="mx-cta-title">
            <div className="container">
              <div className="mx-cta" data-reveal>
                <span className="mx-cta-ic" aria-hidden="true">
                  <Ic3d name="calculator" size={78} />
                </span>
                <div>
                  <h2 id="mx-cta-title">{known ? L(...c.cta.title) : L('قدّاش تتكلّف دارك؟', 'Combien coûte votre maison ?')}</h2>
                  <p>{known ? L(...c.cta.p) : L('حطّ المساحة والطوابق في السيمولاتور، واختار الطريقة في خطوة الهيكل.', 'Indiquez la surface et les étages dans le simulateur, et choisissez la méthode à l’étape de la structure.')}</p>
                </div>
                <div className="mx-cta-acts">
                  <Link className="mx-btn mx-btn--y magnetic" href={`/${locale}${priceDoor(method.code)}`}>
                    <span>{known ? L(...c.cta.go) : b.simulate}</span>
                    {go('mx-btn-ar')}
                  </Link>
                  <Link className="mx-btn mx-btn--ghost" href={to('/commencer')}>
                    <span>{L('ابدأ مشروعك', 'Démarrer mon projet')}</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}

type Build = ReturnType<typeof getDict>['build']

/**
 * المصنّع (بطاقة التصميم «mx-maker»)، بطاقة لكلّ عرض (رأي فنّي، مرجع، تاريخ، عدد العناصر، «فيه زادة»)، وتحتهم الكتالوج
 * نفسو بالجداول — اللي كان في الصفحة القديمة وما رسموش التصميم — في «details» بنفس الشكل.
 */
function MakerBlock({ group, locale, b, docKind }: { group: MethodOffering[]; locale: ReturnType<typeof toLocale>; b: Build; docKind: (kind: string) => string }) {
  const fr = locale === 'fr'
  const L = (ar: string, frText: string) => (fr ? frText : ar)
  const maker = group[0].manufacturer!
  const docs = group.flatMap((x) => x.documents)
  const allAvis = docs.length > 0 && docs.every((d) => d.doc_kind === 'avis_technique')
  const latest = docs.map((d) => d.issued_on).filter((d): d is string => !!d).sort().at(-1)
  const made = [...new Set(group.map((x) => L(...MX_SCOPE[x.element_scope].made)))]
  const zone = maker.governorates ? nameOf(locale, maker.governorates) : null
  const withCatalogue = group.filter((x) => x.components.length + x.spans.length + x.rules.length > 0)
  const labels: MxCatLabels = { catalogue: b.catalogue, ref: b.ref, element: b.element, dims: b.dims, role: b.role, bearingYes: b.bearingYes, spans: b.spans, usage: b.usage, load: b.load, assembly: b.assembly, span: b.span, reinforcement: b.reinforcement, rules: b.rules, thickness: b.thickness, cm: b.cm, meter: b.meter }
  return (
    <>
      <div className="mx-maker" data-reveal>
        <span className="mx-maker-ic" aria-hidden="true">
          <Ic3d name="factory" size={54} />
        </span>
        <p className="mx-maker-t">
          <b>
            {fr ? maker.name_fr : maker.name_ar}
            {!fr && maker.name_fr && (
              <span lang="fr" dir="ltr">
                {maker.name_fr.toUpperCase()}
              </span>
            )}
          </b>
          <small>
            {L('مصنّع ', 'Fabricant ')}
            {made.join(L(' و', ' et '))}
            {zone && `${L('، ', ', ')}${zone}`}
            {maker.website && (
              <>
                {' · '}
                <a href={maker.website} target="_blank" rel="noopener noreferrer nofollow" dir="ltr">
                  {maker.website.replace(/^https?:\/\//, '')}
                </a>
              </>
            )}
          </small>
        </p>
        {docs.length > 0 && (
          <p className="mx-maker-n">
            <span>
              <b>{docs.length}</b>
              {allAvis ? L('آراء فنّية', 'avis techniques') : L('وثائق فنّية', 'documents')}
            </span>
            {latest && (
              <span>
                <b dir="ltr">{dmy(latest)}</b>
                {L('تاريخ الإصدار', 'Date d’émission')}
              </span>
            )}
          </p>
        )}
      </div>
      <div className="mx-docs">
        {group.map((x, i) => {
          const scope = MX_SCOPE[x.element_scope]
          const doc = x.documents[0]
          return (
            <article key={x.id} className="mx-doc" data-reveal style={i % 3 ? v({ '--delay': `${((i % 3) * 0.06).toFixed(2)}s` }) : undefined}>
              <div className="mx-doc-h">
                <span className="mx-doc-ic" aria-hidden="true">
                  <Ic3d name={scope.icon} size={46} />
                </span>
                <div>
                  <p className="mx-doc-k">{doc ? docKind(doc.doc_kind) : L('عرض', 'Offre')}</p>
                  <h3>{L(...scope.t)}</h3>
                </div>
              </div>
              {x.documents.map((d) => (
                <div key={d.id}>
                  {d.ref_code && (
                    <p className="mx-doc-ref" dir="ltr">
                      {splitRef(d.ref_code).map((part) => (
                        <span key={part}>{part}</span>
                      ))}
                    </p>
                  )}
                  <p className="mx-doc-fr" lang="fr" dir="ltr">
                    {d.title}
                    {d.version && ` — ${d.version}`}
                  </p>
                </div>
              ))}
              <dl className="mx-doc-meta">
                {doc?.issued_on && (
                  <div>
                    <dt>{L('صدر في', 'Émis le')}</dt>
                    <dd dir="ltr">{dmy(doc.issued_on)}</dd>
                  </div>
                )}
                <div>
                  <dt>{L('عناصر الكتالوج', 'Éléments du catalogue')}</dt>
                  <dd>{x.components.length}</dd>
                </div>
              </dl>
              {(x.spans.length > 0 || x.rules.length > 0) && (
                <ul className="mx-doc-has" aria-label={L('فيه زادة', 'Contient aussi')}>
                  {x.spans.length > 0 && (
                    <li>
                      <Ico id="check" />
                      {L('أقصى بحور للسقف', 'Portées maximales')}
                    </li>
                  )}
                  {x.rules.length > 0 && (
                    <li>
                      <Ico id="check" />
                      {L('كمّيات مرجعية', 'Quantités de référence')}
                    </li>
                  )}
                </ul>
              )}
            </article>
          )
        })}
      </div>
      {withCatalogue.length > 0 && (
        <div className="mx-cats">
          {withCatalogue.map((x) => (
            <MxCatalogue
              key={x.id}
              title={L(...MX_SCOPE[x.element_scope].t)}
              icon={MX_SCOPE[x.element_scope].icon}
              l={labels}
              rows={{
                components: x.components.map((c) => ({ id: c.id, ref: c.ref_fabricant, name: textIn(locale, c.name_ar, c.name_fr), bearing: !!c.is_load_bearing, dims: dimensionsCm(c), role: (fr ? c.role_fr || c.role_ar : c.role_ar) ?? '' })),
                spans: x.spans.map((sp) => ({ id: sp.id, usage: textIn(locale, sp.usage_ar, sp.usage_fr), load: num(sp.load_kn_m2), assembly: sp.assembly_code, span: num(sp.span_max_m), reinforcement: sp.reinforcement ?? '' })),
                // القاعدة باسمها لا برمزها؛ رمزٌ غير معروف يُعرض كما هو
                rules: x.rules.map((r) => ({ id: r.id, label: (b.ruleKeys as Record<string, string>)[r.rule_key] ?? r.rule_key, variant: r.variant, condition: (fr ? r.condition_fr : r.condition_ar) ?? null, value: num(r.value), unit: textIn(locale, r.unit_ar, r.unit_fr) })),
              }}
            />
          ))}
        </div>
      )}
    </>
  )
}
