import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { ArrowI, ArrowSwap } from '@/components/ds/bits'
import { Ic3d, pick, v } from '@/components/ds/parts'
import PresentationRuntime from '@/components/ds/presentation/PresentationRuntime'
import { COMPANY, OFFICES, TEAM_PHOTO, companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { sizedFile } from '@/lib/file-image'
import { getDict, toLocale } from '@/lib/i18n'
import { LBINA_STAGES, checkpointCount } from '@/lib/lbina'
import { publicCatalogue, publicLbina } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/presentation.css'
import '@/styles/ds-b4.css'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/presentation', t), title: t.site.about }
}

/**
 * تصاور التصميم كانت من unsplash، والموقع ما يحمّلش تصاور من برّا (CSP، وخصوصية الزائر): عوضها تصاور الموقع
 * بنفس الموضوع من public/ds/images/px (نسخ 240 و480)
 */
const un = (name: string, w: number) => `/ds/images/px/${name}-${w <= 240 ? 240 : 480}.webp`
/** كي ما فماش منتجات شركاء بتصاورها: تصاور التصميم */
const SHOP_FALLBACK = ['/ds/images/px/tiles-trad-480.webp', '/ds/images/px/breaker-panel-480.webp', '/ds/images/px/concrete-pour-240.webp', '/ds/images/px/phase-finish-240.webp']

/**
 * «من نحن» = presentation.html متاع التصميم (07/12/2026، «استعمل كلّ تصميم عملتو كيما هو»): الواجهة بالتصاور والأرقام
 * الأربعة، شريط الحضيرة اللي يدور، الطريق في أربعة خطوات، الفريق والعقد اللي يتمضى، «نبني داري / نبيع مواد»، «كلّ رقم
 * عندو أصل»، وبطاقة الشركة مع «دارك تبدا برقم». presentation.js ← PresentationRuntime.
 *
 * المربوط: «لبنة» و«محطّات» من إعداد «لبنة بلبنة» (LBINA_STAGES وcheckpointCount)، تصاور «منتجات شركاءنا» = أوّل قطع
 * الكاتالوج المنشور بتصاورها، والهوية كلّها من lib/company.ts (لا اسم الوكيل ولا هاتف السجلّ).
 * الفريق (24/11/2026): التصويرة الحقيقية وحدها تتقدّم على أنّها فريق اللَّبنة (TEAM_PHOTO.isTeam). ما دامت ما وصلتش، تصاور
 * الحضيرة جنب «فريق اللّبنة» زينة (alt فارغ) وما تتوصفش بالفريق. سطرين «مع شكون تتعامل؟» بكلامو (accueil.whoLines).
 */
export default async function PresentationPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const [lbina, catalogue] = await Promise.all([publicLbina(), publicCatalogue(undefined, undefined)])
  const stops = checkpointCount(lbina.params.stages)
  const covers = catalogue.flatMap((a) => (a.cover ? [`/api/files/partner/${a.cover}`] : [])).slice(0, 4)
  const shop = [...covers.map((src, i) => sizedFile(src, i === 0 ? 640 : 320)), ...SHOP_FALLBACK].slice(0, 4)
  const phone = companyPhoneLabel()
  const web = L('المنصّة', 'La plateforme')
  const site = L('اللّبنة', 'Al Labina')

  const strip = [
    ['concrete-pour', 720, L('الساس', 'Fondations')],
    ['chantier-2', 640, L('الحيوط', 'Murs')],
    ['chantier-3', 270, L('الدالّة', 'Dalle')],
    ['phase-structure', 320, L('الهيكل', 'Structure')],
    ['chantier-1', 360, L('الكهرباء', 'Électricité')],
    ['phase-equip', 320, L('الماء والقنوات', 'Plomberie')],
    ['chantier-4', 480, L('الجليز', 'Carrelage')],
    ['phase-finish', 360, L('الدهن', 'Peinture')],
    ['tiles-trad', 320, L('التشطيب', 'Finitions')],
    ['proj-house', 320, L('المفتاح', 'Les clés')],
  ] as const

  const path: { img: string; w: number; h: number; tag: 'web' | 'site'; icon: string; title: string; body: string; go: { href: string; label: string } }[] = [
    {
      img: un('phase-structure', 520),
      w: 520,
      h: 347,
      tag: 'web',
      icon: 'calculator',
      title: L('تحسب', 'Vous calculez'),
      body: L('تعطينا المساحة والجهة والمستوى، وتاخو تقدير واضح في دقايق.', 'Indiquez la surface, la région et le niveau : une estimation claire en quelques minutes.'),
      go: { href: to('/simulateur?kind=construction'), label: L('جرّب المحاكي', 'Essayer le simulateur') },
    },
    {
      img: '/ds/images/tile-interior-450.webp',
      w: 450,
      h: 563,
      tag: 'web',
      icon: 'palette',
      title: L('تختار', 'Vous choisissez'),
      body: L('المواد والتشطيب بالصورة والسوم من عند الشركاء، والمعماري اللي يعجبك.', 'Matériaux et finitions en photo et au prix des partenaires, et l’architecte qui vous plaît.'),
      go: { href: to('/choix'), label: L('حلّ الكاتالوج', 'Ouvrir le catalogue') },
    },
    {
      img: '/ds/images/px/chantier-hero-480.webp',
      w: 480,
      h: 270,
      tag: 'site',
      icon: 'crane',
      title: L('نبنيو', 'Nous construisons'),
      body: L('نتّفقو على الأشغال والكلفة، نمضيو عقد واحد، وفريقنا يدخل للحضيرة.', 'Nous convenons des travaux et du coût, signons un seul contrat, et notre équipe entre sur le chantier.'),
      go: { href: '#equipe', label: L('شكون يخدم معاك', 'Qui travaille avec vous') },
    },
    {
      img: '/ds/images/tile-garden-560.webp',
      w: 560,
      h: 700,
      tag: 'site',
      icon: 'key',
      title: L('تستلم', 'Vous réceptionnez'),
      body: L('تتبّع الحضيرة من تليفونك حتّى المفتاح، وضمان العشر سنين على الهيكل يبدا من نهار التسليم.', 'Vous suivez le chantier sur votre téléphone jusqu’aux clés, et la garantie de dix ans sur le gros œuvre démarre le jour de la réception.'),
      go: { href: to('/realisations'), label: L('حضيرة من الحقيقة', 'Un vrai chantier') },
    },
  ]

  const copy = (value: string, label: string) => (
    <button className="ap-copy" type="button" data-copy={value} aria-label={label}>
      <svg className="ico ap-copy-a" aria-hidden="true">
        <use href={iconHref('copy')} />
      </svg>
      <svg className="ico ap-copy-b" aria-hidden="true">
        <use href={iconHref('check')} />
      </svg>
    </button>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/presentation" overlay solid />
      <div className="ds ds-c-presentation">
        <main id="main" className="ap">
          {/* 1 · شكون احنا + التصاور + أربعة أرقام */}
          <section className="ap-hero" aria-labelledby="ap-title" data-animate>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container ap-hero-in">
              <div className="ap-txt">
                <p className="pt-chip" data-up>
                  <Ic3d name="team" size={36} eager />
                  {L('شكون احنا', t.site.about)}
                </p>
                <h1 id="ap-title" data-up style={v({ '--d': '.06s' })}>
                  {L('منصّة', 'Une plateforme qui')}{' '}
                  <span className="ap-gold">
                    {L('تحسبلك', 'chiffre')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                  {L('،', ',')}
                  <br />
                  {L('وشركة', 'une entreprise qui')} <span className="ap-ink">{L('تبنيلك.', 'construit.')}</span>
                </h1>
                <p className="ap-motto" data-up style={v({ '--d': '.12s' })}>
                  <svg className="ap-logo" viewBox="0 0 48 48" aria-hidden="true">
                    <use href={iconHref('logo')} />
                  </svg>
                  <span>{L('نحسبوها قبل ما نبنيوها', 'On chiffre avant de construire')}</span>
                </p>
                <p className="ap-lead" data-up style={v({ '--d': '.16s' })}>
                  {L(
                    'اللّبنة تجمعلك في بلاصة وحدة كلّ ما يلزمك باش تبني: تعرف الكلفة، تختار المعماري وشنوّة تحبّ في دارك، وتتبّع الحضيرة حتّى المفتاح والضمان. والخدمة على الأرض؟ فريقنا هو اللي يعملها.',
                    'Al Labina réunit en un seul endroit tout ce qu’il faut pour construire : connaître le coût, choisir l’architecte et ce que vous aimez chez vous, suivre le chantier jusqu’aux clés et à la garantie. Et le travail sur le terrain ? C’est notre équipe qui le fait.',
                  )}
                </p>
                <div className="ap-acts" data-up style={v({ '--d': '.2s' })}>
                  <Link className="btn-hero magnetic" href={to('/commencer')}>
                    <span>{L('ابدا مشروعك', t.journey.title)}</span>
                    <ArrowSwap />
                  </Link>
                  <a className="ap-pill" href="#how">
                    <span className="ap-pill-ic">
                      <Ic3d name="magnifier" size={30} eager />
                    </span>
                    {L('كيفاش نخدمو', 'Comment nous travaillons')}
                  </a>
                </div>
              </div>
              <div className="ap-collage" data-up style={v({ '--d': '.1s' })}>
                <figure className="ap-ph ap-ph--main">
                  {/* eslint-disable-next-line @next/next/no-img-element -- تصاور التصميم بنسخها */}
                  <img
                    src="/ds/images/px/apropos-900.webp"
                    srcSet="/ds/images/px/apropos-480.webp 480w, /ds/images/px/apropos-900.webp 900w, /ds/images/px/apropos-1300.webp 1300w"
                    sizes="(max-width: 900px) 90vw, 520px"
                    alt={L('مهندس بالكاسك يفسّر المخطّط لصاحب الدار قدّام الحضيرة', 'Un ingénieur casqué explique le plan au propriétaire devant le chantier')}
                    width={900}
                    height={563}
                    fetchPriority="high"
                    decoding="async"
                    loading="eager"
                  />
                  <figcaption>
                    <span className="ap-tag ap-tag--web">{L('المنصّة تحسب', 'La plateforme chiffre')}</span>
                    <span className="ap-tag ap-tag--site">{L('اللّبنة تبني', 'Al Labina construit')}</span>
                  </figcaption>
                </figure>
                <figure className="ap-ph ap-ph--a">
                  {/* eslint-disable-next-line @next/next/no-img-element -- تصاور التصميم بنسخها */}
                  <img
                    src="/ds/images/px/chantier-2-480.webp"
                    alt={L('بنّاي يركّب في حيط ياجور', 'Un maçon monte un mur en briques')}
                    width={480}
                    height={640}
                    decoding="async"
                    loading="eager"
                  />
                  <figcaption>{L('الحيوط طالعة', 'Les murs montent')}</figcaption>
                </figure>
                <figure className="ap-ph ap-ph--b">
                  {/* eslint-disable-next-line @next/next/no-img-element -- تصاور التصميم بنسخها */}
                  <img
                    src="/ds/images/px/maison-900.webp"
                    alt={L('دار بيضاء مكمّلة بالمسبح والجنينة', 'Une maison blanche terminée, avec piscine et jardin')}
                    width={900}
                    height={386}
                    decoding="async"
                    loading="eager"
                  />
                  <figcaption>{L('والمفتاح في يدّك', 'Et les clés en main')}</figcaption>
                </figure>
                <span className="ap-float ap-float--a" aria-hidden="true">
                  <span>
                    <Ic3d name="stopwatch" size={64} eager />
                  </span>
                  {L('تقدير في دقايق', 'Estimation en minutes')}
                </span>
                <span className="ap-float ap-float--b" aria-hidden="true">
                  <span>
                    <Ic3d name="handshake" size={64} eager />
                  </span>
                  {L('عقد واحد', 'Un seul contrat')}
                </span>
                <span className="ap-float ap-float--c" aria-hidden="true">
                  <span>
                    <Ic3d name="shield" size={64} eager />
                  </span>
                  {L('الهيكل مضمون 10 سنين', 'Gros œuvre garanti 10 ans')}
                </span>
              </div>
            </div>
            <div className="container">
              <ul className="ap-facts">
                {(
                  [
                    [LBINA_STAGES, L('لبنة', 'briques'), L('البني مقسوم ومحسوب، من الساس للمفتاح', 'La construction découpée et chiffrée, des fondations aux clés')],
                    [stops, L('محطّات', 'arrêts'), L('وين تنجم توقف بلا ما تخسر شيء', 'Où vous pouvez vous arrêter sans rien perdre')],
                    [1, L('عقد', 'contrat'), L('تمضيه مع اللّبنة، موش مع عشرة', 'Signé avec Al Labina, pas avec dix intervenants')],
                    [0, L('د.ت', 'DT'), L('زيادة على الديفي بعد ما تصادق عليه', 'de plus sur le devis une fois validé')],
                  ] as const
                ).map(([n, unit, body], i) => (
                  <li key={unit} data-up style={v({ '--d': `${(0.26 + i * 0.06).toFixed(2)}s` })}>
                    <b>
                      <bdi data-count={n}>{n}</bdi>
                      <small>{unit}</small>
                    </b>
                    <span>{body}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* 2 · شريط الحضيرة، من الأرض للمفتاح (يدور، main.js data-loop) */}
          <section className="ap-strip" aria-labelledby="ap-strip-t" data-animate>
            <div className="container ap-strip-head">
              <p id="ap-strip-t" data-up>
                <b>{L('هذا شغلنا:', 'Notre travail :')}</b> {L('حضيرة تطلع من الأرض حتّى تولّي دار', 'un chantier qui sort de terre jusqu’à devenir une maison')}
              </p>
              <Link className="ap-strip-go" href={to('/etapes')} data-up style={v({ '--d': '.06s' })}>
                {L('شوف المراحل الستّة', 'Voir les six phases')}
                <ArrowI />
              </Link>
            </div>
            <div className="ap-strip-row" data-up style={v({ '--d': '.1s' })}>
              <ul className="ap-strip-track" data-loop="34" data-dir="-1">
                {strip.map(([img, h, label], i) => (
                  <li key={img}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- تصاور التصميم بنسخها */}
                    <img src={`/ds/images/px/${img}-480.webp`} alt="" width={480} height={h} loading="lazy" decoding="async" />
                    <span>
                      <bdi>{String(i + 1).padStart(2, '0')}</bdi>
                      {label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* 3 · من أوّل رقم للمفتاح، تصويرة لكلّ خطوة */}
          <section className="ap-path" aria-labelledby="ap-path-t" data-animate>
            <div className="container">
              <div className="ap-head">
                <p className="ap-k" data-up>
                  <span className="ap-k-ic">
                    <Ic3d name="roadmap" size={24} />
                  </span>
                  {L('من الفكرة للمفتاح', 'De l’idée aux clés')}
                </p>
                <h2 id="ap-path-t" data-up style={v({ '--d': '.05s' })}>
                  {L('خطوة بخطوة،', 'Pas à pas,')} <span className="ap-hl">{L('وإنت ديما تعرف وين واقف', 'et vous savez toujours où vous en êtes')}</span>
                </h2>
                <p className="ap-legend" data-up style={v({ '--d': '.1s' })}>
                  <span className="ap-tag ap-tag--web">{web}</span>
                  {L('تحسب وتنظّم', 'chiffre et organise')}
                  <i></i>
                  <span className="ap-tag ap-tag--site">{site}</span>
                  {L('تبني وتضمن', 'construit et garantit')}
                </p>
              </div>
              <div className="ap-track" data-up style={v({ '--d': '.14s' })}>
                <span className="ap-rail" aria-hidden="true">
                  <i data-rail></i>
                  <b data-runner>
                    <Ic3d name="bricks" size={64} />
                  </b>
                </span>
                <ol className="ap-steps" data-path>
                  {path.map((s, i) => (
                    <li key={s.icon} className="ap-step" style={v({ '--k': String(i) })} data-step={i}>
                      <figure className="ap-step-ph">
                        {/* eslint-disable-next-line @next/next/no-img-element -- تصاور التصميم كيما هي */}
                        <img src={s.img} alt="" width={s.w} height={s.h} loading="lazy" decoding="async" />
                        <span className="ap-step-n">
                          <bdi>{String(i + 1).padStart(2, '0')}</bdi>
                        </span>
                        <span className={`ap-tag ap-tag--${s.tag}`}>{s.tag === 'web' ? web : site}</span>
                        <span className="ap-step-ic">
                          <Ic3d name={s.icon} size={48} />
                        </span>
                      </figure>
                      <h3>{s.title}</h3>
                      <p>{s.body}</p>
                      <Link className="ap-step-go" href={s.go.href}>
                        {s.go.label}
                        <ArrowI />
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>

          {/* 4 · #equipe: عقد واحد والزوز اللي تتعامل معاهم */}
          <section className="ap-team" id="equipe" aria-labelledby="ap-team-t" data-animate>
            <div className="container">
              <div className="ap-team-panel">
                <div className="ap-team-copy">
                  <p className="ap-k ap-k--dark" data-up>
                    <span className="ap-k-ic">
                      <Ic3d name="team" size={24} />
                    </span>
                    {L('فريق اللّبنة', t.accueil.teamTitle)}
                  </p>
                  <h2 id="ap-team-t" data-up style={v({ '--d': '.05s' })}>
                    {L('عقد واحد،', 'Un seul contrat,')}
                    <br />
                    <span className="ap-gold">{L('ووجوه تعرفها.', 'des visages que vous connaissez.')}</span>
                  </h2>
                  <p className="ap-team-lead" data-up style={v({ '--d': '.1s' })}>
                    {L(
                      'تمضي مع اللّبنة، موش مع عشرة مقاولين. نتّفقو معاك على الأشغال والكلفة قبل ما نبداو، وكي تتحلّ الحضيرة، مسؤول من فريقنا يتبّعها ويعلّمك بكلّ خطوة حتّى التسليم.',
                      'Vous signez avec Al Labina, pas avec dix entrepreneurs. Nous convenons avec vous des travaux et du coût avant de commencer, et dès l’ouverture du chantier, un responsable de notre équipe le suit et vous informe à chaque étape jusqu’à la réception.',
                    )}
                  </p>
                  {/* سطرين «مع شكون تتعامل؟» بكلام صاحب المشروع (accueil.whoLines): لا دور ولا اسم زايد */}
                  <ul className="ap-roles">
                    <li data-up style={v({ '--d': '.16s' })}>
                      <span className="ap-role-ph">
                        {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة بنفس موضوع التصميم */}
                        <img src={un('apropos', 200)} alt="" width={200} height={133} loading="lazy" decoding="async" />
                        <i>
                          <Ic3d name="headset" size={64} />
                        </i>
                      </span>
                      <b>{L('فريق اللّبنة', t.accueil.teamTitle)}</b>
                      <span>{L('يحضّرلك الديفي والعقد، ويفسّرلك كلّ سطر فيهم.', 'Prépare votre devis et votre contrat, et vous en explique chaque ligne.')}</span>
                    </li>
                    <li data-up style={v({ '--d': '.22s' })}>
                      <span className="ap-role-ph">
                        {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة التصميم بنسخها */}
                        <img src="/ds/images/px/concrete-pour-480.webp" srcSet="/ds/images/px/concrete-pour-240.webp 240w, /ds/images/px/concrete-pour-480.webp 480w" sizes="72px" alt="" width={480} height={720} loading="lazy" decoding="async" />
                        <i>
                          <Ic3d name="hardhat" size={64} />
                        </i>
                      </span>
                      <b>{L('مسؤول الحضيرة', 'Le responsable de chantier')}</b>
                      <span>{L('يتبّع الخدمة في البلاصة ويجاوبك على أسئلتك.', 'Suit les travaux sur place et répond à vos questions.')}</span>
                    </li>
                  </ul>
                </div>
                <div className="ap-deal" data-up style={v({ '--d': '.12s' })}>
                  <figure className="ap-deal-ph">
                    {/* التصويرة الحقيقية وحدها تتوصف بفريق اللَّبنة (TEAM_PHOTO)؛ تصويرة التصميم زينة */}
                    {TEAM_PHOTO.isTeam ? (
                      // eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة في public/accueil
                      <img src={TEAM_PHOTO.src} alt={t.accueil.teamPhotoAlt} width={1600} height={1000} loading="lazy" decoding="async" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- تصويرة التصميم بنسخها
                      <img src="/ds/images/px/chantier-3-1000.webp" srcSet="/ds/images/px/chantier-3-480.webp 480w, /ds/images/px/chantier-3-1000.webp 1000w" sizes="(max-width: 1080px) 92vw, 560px" alt="" width={1000} height={563} loading="lazy" decoding="async" />
                    )}
                  </figure>
                  <figure className="ap-deal-ph ap-deal-ph--sm">
                    {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة بنفس موضوع التصميم */}
                    <img src={un('chantier-hero', 360)} alt="" width={360} height={240} loading="lazy" decoding="async" />
                  </figure>
                  <div className="ap-paper" aria-hidden="true">
                    <p className="ap-paper-h">
                      <svg className="ap-logo" viewBox="0 0 48 48" aria-hidden="true">
                        <use href={iconHref('logo')} />
                      </svg>
                      <b>{L('عقد إنجاز', 'Contrat de travaux')}</b>
                      <small dir="ltr" data-today>
                        06 · 12 · 2026
                      </small>
                    </p>
                    <dl>
                      <div>
                        <dt>{L('الطرف الأوّل', 'Première partie')}</dt>
                        <dd>{L('إنت', 'Vous')}</dd>
                      </div>
                      <div>
                        <dt>{L('الطرف الثاني', 'Seconde partie')}</dt>
                        <dd>{COMPANY.legalName[locale]}</dd>
                      </div>
                    </dl>
                    <span className="ap-lines">
                      <i></i>
                      <i></i>
                      <i></i>
                    </span>
                    <div className="ap-sign">
                      <span>
                        <svg viewBox="0 0 160 46">
                          <path pathLength="1" d="M6 34c8-14 16-24 21-19s-7 21-1 19 13-25 19-21-4 17 2 17 11-13 17-13 3 8 9 6 12-8 18-9c5 0 2 7 8 7s14-9 22-10 14 2 30 0" />
                        </svg>
                        <small>{L('إمضاءك', 'Votre signature')}</small>
                      </span>
                      <span>
                        <svg viewBox="0 0 160 46">
                          <path pathLength="1" d="M8 30c14-2 20-20 28-18s-4 20 4 20 12-22 22-20-6 18 4 16 16-14 26-12 6 10 16 8 18-12 44-10" />
                        </svg>
                        <small>{site}</small>
                      </span>
                    </div>
                    <span className="ap-stamp">
                      <svg className="ap-logo" viewBox="0 0 48 48" aria-hidden="true">
                        <use href={iconHref('logo')} />
                      </svg>
                      <b>{L('مصادق', 'Validé')}</b>
                    </span>
                  </div>
                  <span className="ap-deal-chip ap-deal-chip--a" aria-hidden="true">
                    <span>
                      <Ic3d name="medal" size={64} />
                    </span>
                    {L('مسؤول واحد بإسمو', 'Un responsable nommé')}
                  </span>
                  <span className="ap-deal-chip ap-deal-chip--b" aria-hidden="true">
                    <span>
                      <Ic3d name="phone" size={64} />
                    </span>
                    {L('يعلّمك بكلّ خطوة', 'Vous informe à chaque étape')}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 5 · الحريف ولّا المزوّد: زوز أبواب، كلّ واحد بتصاورو */}
          <section className="ap-who" aria-labelledby="ap-who-t" data-animate>
            <div className="container">
              <div className="ap-head ap-head--row">
                <h2 id="ap-who-t" data-up>
                  {L('المنصّة تخدم', 'La plateforme sert')} <span className="ap-hl">{L('الزوز', 'les deux')}</span>
                </h2>
                <div className="ap-switch" role="tablist" aria-label={L('شكون إنت؟', 'Qui êtes-vous ?')} data-up style={v({ '--d': '.06s' })} data-switch>
                  <span className="ap-switch-pill" aria-hidden="true"></span>
                  <button type="button" role="tab" id="ap-tab-client" aria-controls="ap-for-client" aria-selected="true" data-who="client">
                    <span>
                      <Ic3d name="house" size={64} />
                    </span>
                    {L('نبني داري', 'Je construis')}
                  </button>
                  <button type="button" role="tab" id="ap-tab-pro" aria-controls="ap-for-pro" aria-selected="false" tabIndex={-1} data-who="pro">
                    <span>
                      <Ic3d name="shop" size={64} />
                    </span>
                    {L('نبيع مواد', 'Je vends des matériaux')}
                  </button>
                </div>
              </div>
              <div className="ap-fors" data-up style={v({ '--d': '.1s' })}>
                <div className="ap-for is-on" id="ap-for-client" role="tabpanel" aria-labelledby="ap-tab-client">
                  <figure className="ap-for-ph">
                    {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة التصميم بنسخها */}
                    <img
                      src="/ds/images/px/proj-house-1200.webp"
                      srcSet="/ds/images/px/proj-house-480.webp 480w, /ds/images/px/proj-house-1200.webp 1200w"
                      sizes="(max-width: 900px) 92vw, 520px"
                      alt={L('دار بيضاء على الطريقة التونسية بالنخلة والجنينة', 'Une maison blanche de style tunisien, avec palmier et jardin')}
                      width={1200}
                      height={800}
                      loading="lazy"
                      decoding="async"
                    />
                    <figcaption>
                      <Ic3d name="house" size={64} />
                      {L('دارك، من أوّل رقم', 'Votre maison, dès le premier chiffre')}
                    </figcaption>
                  </figure>
                  <div className="ap-for-side">
                    <ul className="ap-gets" role="list">
                      {(
                        [
                          ['calculator', L('الكلفة قبل الحفر', 'Le coût avant de creuser'), L('تعرف قدّاش يلزمك قبل ما تحطّ أوّل فلس.', 'Vous savez combien il faut avant de dépenser le premier dinar.')],
                          ['upload', L('طلبك في دقايق', 'Votre demande en minutes'), L('تبعث مشروعك من دارك، بلا تنقّل وبلا أوراق.', 'Vous envoyez votre projet depuis chez vous, sans déplacement ni papiers.')],
                          ['phone', L('تتبّعو من تليفونك', 'Suivi sur votre téléphone'), L('تشوف وين وصل طلبك وحضيرتك وقت ما تحبّ.', 'Vous voyez où en sont votre demande et votre chantier quand vous voulez.')],
                        ] as const
                      ).map(([icon, title, body], i) => (
                        <li key={icon} style={v({ '--k': String(i) })}>
                          <span className="ap-get-ic">
                            <Ic3d name={icon} size={44} />
                          </span>
                          <b>{title}</b>
                          <span>{body}</span>
                        </li>
                      ))}
                    </ul>
                    <Link className="ap-for-go" href={to('/commencer')} style={v({ '--k': '3' })}>
                      <span className="ap-for-go-ic">
                        <Ic3d name="bricks" size={42} />
                      </span>
                      <span className="ap-for-go-t">
                        <b>{L('ابدا مشروعك', t.journey.title)}</b>
                        <small>{L('تقدير، اختيارات، وفريق يبني', 'Estimation, choix, et une équipe qui construit')}</small>
                      </span>
                      <ArrowSwap />
                    </Link>
                  </div>
                </div>
                <div className="ap-for" id="ap-for-pro" role="tabpanel" aria-labelledby="ap-tab-pro" hidden>
                  <figure className="ap-for-ph ap-for-ph--shop">
                    <span className="ap-shop">
                      {shop.map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element -- تصاور قطع الشركاء من /api/files بعد فحص الظهور
                        <img key={src} src={src} alt="" width={i === 0 ? 640 : 320} height={i === 0 ? 480 : 320} loading="lazy" decoding="async" />
                      ))}
                    </span>
                    <figcaption>
                      <Ic3d name="shop" size={64} />
                      {L('منتجات شركائنا في الكاتالوج', 'Les produits de nos partenaires au catalogue')}
                    </figcaption>
                  </figure>
                  <div className="ap-for-side">
                    <ul className="ap-gets" role="list">
                      {(
                        [
                          ['shop', L('شركتك في الواجهة', 'Votre société en vitrine'), L('تعرّف بيك وبمنتجاتك قدّام ناس تبني توّا.', 'Faites connaître votre société et vos produits à ceux qui construisent maintenant.')],
                          ['pricetag', L('سومك إنت تحطّو', 'Vous fixez vos prix'), L('تقترح أسعارك وتبدّلها من فضاءك.', 'Proposez vos prix et modifiez-les depuis votre espace.')],
                          ['mail', L('طلبات أسعار تجيك', 'Des demandes de prix'), L('تجاوب على طلبات الحرفاء من بلاصة وحدة.', 'Répondez aux demandes des clients depuis un seul endroit.')],
                        ] as const
                      ).map(([icon, title, body], i) => (
                        <li key={icon} style={v({ '--k': String(i) })}>
                          <span className="ap-get-ic">
                            <Ic3d name={icon} size={44} />
                          </span>
                          <b>{title}</b>
                          <span>{body}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="ap-for-go ap-for-go--two" style={v({ '--k': '3' })}>
                      <Link href={to('/fournisseur/inscription')}>
                        <span className="ap-for-go-ic">
                          <Ic3d name="handshake" size={42} />
                        </span>
                        <b>{L('سجّل شركتك', 'Inscrire ma société')}</b>
                        <ArrowSwap />
                      </Link>
                      <Link href={to('/publicite')}>
                        <span className="ap-for-go-ic">
                          <Ic3d name="megaphone" size={42} />
                        </span>
                        <b>{L('أعلن معنا', 'Annoncer chez nous')}</b>
                        <ArrowSwap />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 6 · #how: كلّ رقم عندو أصل، تصويرة لكلّ قاعدة + كلمة المحاكي */}
          <section className="ap-how" id="how" aria-labelledby="ap-how-t" data-animate>
            <div className="container">
              <div className="ap-head">
                <p className="ap-k" data-up>
                  <span className="ap-k-ic">
                    <Ic3d name="compass" size={24} />
                  </span>
                  {L('كيفاش نخدمو', 'Comment nous travaillons')}
                </p>
                <h2 id="ap-how-t" data-up style={v({ '--d': '.05s' })}>
                  {L('كلّ رقم', 'Chaque chiffre')} <span className="ap-hl">{L('عندو أصل', 'a une origine')}</span>
                </h2>
              </div>
              <ul className="ap-rules">
                <li data-up style={v({ '--d': '0.08s' })}>
                  <figure className="ap-rule-ph">
                    {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة بنفس موضوع التصميم */}
                    <img src={un('chantier-2', 520)} alt="" width={520} height={347} loading="lazy" decoding="async" />
                    <span className="ap-viz ap-viz--qty" aria-hidden="true">
                      <i>
                        <em>{L('بلوك', 'Blocs')}</em>
                        <b dir="ltr">1 450</b>
                      </i>
                      <i>
                        <em>{L('حديد', 'Acier')}</em>
                        <b dir="ltr">3.2 t</b>
                      </i>
                      <i>
                        <em>{L('بيتون', 'Béton')}</em>
                        <b dir="ltr">38 m³</b>
                      </i>
                    </span>
                  </figure>
                  <span className="ap-rule-ic">
                    <Ic3d name="blueprint" size={34} />
                  </span>
                  <b>{L('الكمّيات مكتوبة', 'Les quantités écrites')}</b>
                  <span>{L('كلّ مادّة بقدّاش ووين تمشي، على الورق قبل الحضيرة.', 'Chaque matériau, combien et où, sur le papier avant le chantier.')}</span>
                </li>
                <li data-up style={v({ '--d': '0.15s' })}>
                  <figure className="ap-rule-ph">
                    {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة بنفس موضوع التصميم */}
                    <img src={un('concrete-pour', 520)} alt="" width={520} height={347} loading="lazy" decoding="async" />
                    <span className="ap-viz ap-viz--date" aria-hidden="true">
                      <small>{L('سوم محيّن', 'Prix à jour')}</small>
                      <b dir="ltr" data-today>
                        06 · 12 · 2026
                      </b>
                    </span>
                  </figure>
                  <span className="ap-rule-ic">
                    <Ic3d name="pricetag" size={34} />
                  </span>
                  <b>{L('كلّ سوم بتاريخو', 'Chaque prix daté')}</b>
                  <span>{L('تعرف وقتاش تحسب السوم، ماهوش رقم طاير.', 'Vous savez quand le prix a été calculé : ce n’est pas un chiffre en l’air.')}</span>
                </li>
                <li data-up style={v({ '--d': '0.22s' })}>
                  <figure className="ap-rule-ph">
                    {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة بنفس موضوع التصميم */}
                    <img src={un('chantier-3', 520)} alt="" width={520} height={347} loading="lazy" decoding="async" />
                    <span className="ap-viz ap-viz--lock" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path className="ap-shackle" d="M8 11V8a4 4 0 0 1 8 0v3" />
                        <rect x="5" y="11" width="14" height="10" rx="2.5" />
                        <path className="ap-tick" pathLength="1" d="m9 16 2 2 4-4" />
                      </svg>
                      <small>{L('مصادق', 'Validé')}</small>
                    </span>
                  </figure>
                  <span className="ap-rule-ic">
                    <Ic3d name="shield" size={34} />
                  </span>
                  <b>{L('الديفي ما يتحرّكش', 'Le devis ne bouge pas')}</b>
                  <span>{L('كي تصادق عليه، يقعد كيف ما هو حتّى للآخر.', 'Une fois validé, il reste tel quel jusqu’au bout.')}</span>
                </li>
                <li data-up style={v({ '--d': '0.29s' })}>
                  <figure className="ap-rule-ph">
                    {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة بنفس موضوع التصميم */}
                    <img src={un('chantier-1', 520)} alt="" width={520} height={347} loading="lazy" decoding="async" />
                    <span className="ap-viz ap-viz--human" aria-hidden="true">
                      <span className="ap-dots">
                        <i></i>
                        <i></i>
                        <i></i>
                      </span>
                      <small>{L('يقرا في طلبك', 'Lit votre demande')}</small>
                    </span>
                  </figure>
                  <span className="ap-rule-ic">
                    <Ic3d name="avatar" size={34} />
                  </span>
                  <b>{L('إنسان يقرّر', 'Un humain décide')}</b>
                  <span>{L('كلّ طلب يقراه واحد من الفريق ويجاوبك، موش آلة.', 'Chaque demande est lue par un membre de l’équipe qui vous répond, pas par une machine.')}</span>
                </li>
              </ul>
              <p className="ap-note" data-up style={v({ '--d': '.3s' })}>
                <span className="ap-note-ic">
                  <Ic3d name="magnifier" size={30} />
                </span>
                {locale === 'fr' ? (
                  <span>
                    Les chiffres du simulateur sont une <b>estimation</b> pour vous aider à comprendre où vous allez, pas une offre ni un contrat. Le prix qui vous engage est
                    celui du devis que vous signez.
                  </span>
                ) : (
                  <span>
                    أرقام المحاكي <b>تقدير</b> يعاونك تفهم وين ماشي، موش عرض ولا عقد. الثمن اللي يلزمك هو اللي في الديفي اللي تمضي عليه.
                  </span>
                )}
              </p>
            </div>
          </section>

          {/* 7 · بطاقة الشركة + «دارك تبدا برقم» فوق دار مكمّلة */}
          <section className="ap-end" aria-labelledby="ap-id-t" data-animate>
            <div className="container">
              <div className="ap-end-in">
                {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة التصميم بنسخها */}
                <img
                  className="ap-end-bg"
                  src="/ds/images/px/maison-1800.webp"
                  srcSet="/ds/images/px/maison-900.webp 900w, /ds/images/px/maison-1800.webp 1800w"
                  sizes="(max-width: 1240px) 100vw, 1200px"
                  alt=""
                  width={1800}
                  height={771}
                  loading="lazy"
                  decoding="async"
                />
                <div className="ap-go" data-up>
                  <span className="ap-go-key" aria-hidden="true">
                    <Ic3d name="key" size={46} />
                  </span>
                  <h2>
                    {L('دارك تبدا', 'Votre maison commence')} <span>{L('برقم.', 'par un chiffre.')}</span>
                  </h2>
                  <p>{L('قلّنا شنوّة تحبّ تبني، نحسبوهالك قبل ما نبنيوها، ونقعدو معاك حتّى المفتاح.', 'Dites-nous ce que vous voulez construire : nous le chiffrons avant de le construire, et restons avec vous jusqu’aux clés.')}</p>
                  <div className="ap-go-acts">
                    <Link className="ap-btn-y magnetic" href={to('/commencer')}>
                      <span>{L('ابدا مشروعك', t.journey.title)}</span>
                      <ArrowSwap />
                    </Link>
                    <Link className="ap-go-link" href={to('/comment-ca-marche')}>
                      {L('كيفاش تخدم المنصّة', 'Comment marche la plateforme')}
                      <ArrowI />
                    </Link>
                  </div>
                </div>
                <article className="ap-card" data-up style={v({ '--d': '.1s' })}>
                  <span className="ap-card-shine" aria-hidden="true"></span>
                  <header className="ap-card-h">
                    <span className="ap-card-logo">
                      <svg className="ap-logo" viewBox="0 0 48 48" aria-hidden="true">
                        <use href={iconHref('logo')} />
                      </svg>
                    </span>
                    <span>
                      <b id="ap-id-t">{COMPANY.legalName[locale]}</b>
                      <small>{L('بطاقة الشركة', 'Fiche de la société')}</small>
                    </span>
                    <span className="ap-card-chip" aria-hidden="true">
                      <i></i>
                      <i></i>
                      <i></i>
                    </span>
                  </header>
                  <dl className="ap-card-dl">
                    <div>
                      <dt>{L('الشكل', 'Forme')}</dt>
                      <dd>{COMPANY.form[locale]}</dd>
                    </div>
                    <div>
                      <dt>{L('المعرّف الوحيد', t.legal.rneShort)}</dt>
                      <dd>
                        <bdi dir="ltr">{COMPANY.rne}</bdi>
                        {copy(COMPANY.rne, L('انسخ المعرّف الوحيد', 'Copier l’identifiant unique'))}
                      </dd>
                    </div>
                    <div className="ap-card-wide">
                      <dt>{L('المقرّ', 'Siège')}</dt>
                      <dd>{COMPANY.address[locale]}</dd>
                    </div>
                    {/* المكتبين الآخرين (08/12/2026) */}
                    <div className="ap-card-wide">
                      <dt>{L('مكاتب أخرى', 'Autres bureaux')}</dt>
                      <dd>
                        {OFFICES.filter((o) => !o.seat).map((o, i) => (
                          <span key={o.key}>
                            {i > 0 && <br />}
                            <b>{o.city[locale]}</b> — {o.address[locale]}
                          </span>
                        ))}
                      </dd>
                    </div>
                    <div>
                      <dt>{L('الهاتف', 'Téléphone')}</dt>
                      <dd>
                        <a href={companyPhoneHref()} dir="ltr">
                          {phone}
                        </a>
                        {copy(COMPANY.phone, L('انسخ الرقم', 'Copier le numéro'))}
                      </dd>
                    </div>
                    <div>
                      <dt>{L('الإيمايل', 'E-mail')}</dt>
                      <dd>
                        <a href={`mailto:${COMPANY.email}`} dir="ltr">
                          {COMPANY.email}
                        </a>
                        {copy(COMPANY.email, L('انسخ الإيمايل', 'Copier l’e-mail'))}
                      </dd>
                    </div>
                  </dl>
                  <p className="ap-copied" role="status" aria-live="polite" data-copied></p>
                </article>
              </div>
            </div>
          </section>
        </main>
        <PresentationRuntime copied={L('تنسخ ✓', 'Copié ✓')} />
      </div>
    </>
  )
}
