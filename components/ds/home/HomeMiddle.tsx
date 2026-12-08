import Link from 'next/link'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import type { Locale } from '@/lib/i18n'

/**
 * وسط الصفحة الأولى = index.html في التصميم كيما هو: «مراحل الأشغال» (ثلاث بطاقات تتمدّ)، «من فكرتك… إلى دارك»
 * (سبع خطوات، نصّها من صفحة «كيف تشتغل»)، و«مع شكون تتعامل؟» (الفريق، مسؤول الورشة، الشركاء). صاحب المشروع
 * 08/12/2026: الزوز الأخرانين في آخر الصفحة، بعد منتوجات الشركاء وقبل «عندك مشروع؟».
 */

const ARROW = <Ico id="arrow" className="i" />

export function HomePhasesDs({ locale }: { locale: Locale }) {
  const L = pick(locale)
  const phases = [
    {
      img: 'phase-structure',
      h: 800,
      pos: '42% 50%',
      ic: 'wall',
      name: L('الهيكل', 'La structure'),
      body: L('الأساسات، الهيكل الخرساني، الجدران والسقف: القاعدة اللي تقوم عليها الدار.', 'Les fondations, la structure en béton, les murs et la dalle : la base sur laquelle repose la maison.'),
      tags: [L('أساسات', 'Fondations'), L('هيكل خرساني', 'Structure en béton'), L('بني وسقف', 'Murs et dalle')],
    },
    {
      img: 'phase-equip',
      h: 800,
      pos: '50% 50%',
      ic: 'faucet',
      name: L('التجهيز', 'L’équipement'),
      body: L('اللّيقة، الماء والكهرباء: كلّ شي يتعدّى في الحيوط قبل التشطيب.', 'L’enduit, l’eau et l’électricité : tout passe dans les murs avant les finitions.'),
      tags: [L('كهرباء', 'Électricité'), L('ماء وقنوات', 'Eau et canalisations'), L('لّيقة', 'Enduit')],
    },
    {
      img: 'phase-finish',
      h: 900,
      pos: '56% 30%',
      ic: 'paint',
      name: L('التشطيب', 'Les finitions'),
      body: L('جليز، دهن، نجارة وواجهات. لمسات أخيرة نظيفة، ودار جاهزة للسكنى.', 'Carrelage, peinture, menuiserie et façades. Des finitions soignées, et une maison prête à habiter.'),
      tags: [L('جليز ورخام', 'Carrelage et marbre'), L('دهن وديكور', 'Peinture et déco'), L('نجارة', 'Menuiserie')],
    },
  ]
  return (
    <section className="phases" id="phases" aria-labelledby="phases-title" data-animate>
      <svg className="lb-sun lb-sun--low" viewBox="0 0 150 300" aria-hidden="true">
        <circle className="lb-d1" cx="150" cy="150" r="150" />
        <circle className="lb-d2" cx="150" cy="150" r="88" />
      </svg>
      <span className="ph-blob" aria-hidden="true" />
      <div className="container ph-grid">
        <div className="ph-head">
          <p className="ph-kicker" data-up>
            <span aria-hidden="true" />
            {L('كيفاش نخدموا', 'Notre façon de travailler')}
          </p>
          <h2 id="phases-title" data-up style={v({ '--d': '.06s' })}>
            {L('مراحل', 'Les étapes')} <br />
            {L('الأشغال', 'des travaux')}
          </h2>
          <p className="ph-lead" data-up style={v({ '--d': '.12s' })}>
            {L(
              'من أوّل حجرة في الأساس لآخر مفتاح. ثلاث مراحل واضحة، وفريق واحد يتابعكم من البداية للتسليم.',
              'De la première pierre des fondations à la dernière clé. Trois étapes claires, et une seule équipe qui vous suit du début à la remise des clés.'
            )}
          </p>
          <div className="ph-nav" data-up style={v({ '--d': '.18s' })}>
            <p className="ph-count" aria-hidden="true">
              <span className="ph-now">
                <b>01</b>
              </span>
              <span className="ph-total">/ 03</span>
            </p>
            <div className="ph-arrows">
              <button className="ph-arrow ph-prev" type="button" aria-label={L('المرحلة اللي قبل', 'Étape précédente')}>
                {ARROW}
              </button>
              <button className="ph-arrow ph-next" type="button" aria-label={L('المرحلة اللي بعد', 'Étape suivante')}>
                {ARROW}
              </button>
            </div>
          </div>
          <Link className="btn-outline magnetic" data-up style={v({ '--d': '.24s' })} href={`/${locale}/methodes`}>
            {L('تعرّفوا على خدماتنا', 'Découvrez nos services')} <Ico id="arrow" className="i i-move" />
          </Link>
        </div>

        <div className="ph-cards">
          {phases.map((p, i) => {
            const no = String(i + 1).padStart(2, '0')
            return (
              <article key={p.img} className={`phx${i === 0 ? ' is-active' : ''}`} style={v({ '--i': String(i) })}>
                <picture>
                  <source type="image/avif" srcSet={`/ds/images/${p.img}-520.avif 520w, /ds/images/${p.img}-800.avif 800w, /ds/images/${p.img}-1200.avif 1200w`} sizes="(max-width: 760px) 100vw, 720px" />
                  {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
                  <img className="phx-img" src={`/ds/images/${p.img}-800.webp`} srcSet={`/ds/images/${p.img}-520.webp 520w, /ds/images/${p.img}-800.webp 800w, /ds/images/${p.img}-1200.webp 1200w`} sizes="(max-width: 760px) 100vw, 720px" width={1200} height={p.h} alt="" loading="lazy" decoding="async" style={v({ '--pos': p.pos })} />
                </picture>
                <span className="phx-shade" aria-hidden="true" />
                <span className="phx-num" aria-hidden="true">
                  {no}
                </span>
                <div className="phx-body">
                  <p>{p.body}</p>
                  <ul className="phx-tags">
                    {p.tags.map((tag) => (
                      <li key={tag}>{tag}</li>
                    ))}
                  </ul>
                </div>
                <span className="phx-pill">
                  <span className="pc-icon">
                    <Ic3d name={p.ic} size={35} />
                  </span>
                  <span className="pc-name">{p.name}</span>
                </span>
                <span className="phx-progress" aria-hidden="true" />
                <button className="phx-hit" type="button" aria-pressed={i === 0} aria-label={L(`المرحلة ${no}: ${p.name}`, `Étape ${no} : ${p.name}`)} />
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function HomeJourney({ locale }: { locale: Locale }) {
  const L = pick(locale)
  const steps: { ic: string; t: string; p: string }[] = [
    { ic: 'house', t: L('اختار مشروعك', 'Choisissez votre projet'), p: L('دار، سور، تهيئة محلّ، عمارة، مصنع…', 'Maison, clôture, aménagement de local, immeuble, usine…') },
    { ic: 'calculator', t: L('قلّنا قدّاش عندك', 'Dites-nous votre budget'), p: L('باش نقترحولك الأشغال اللي تنجم تعملها توّا.', 'Pour vous proposer les travaux que vous pouvez faire dès maintenant.') },
    { ic: 'blueprint', t: L('البلان والمعماري', 'Le plan et l’architecte'), p: L('تبعثلنا البلان، ولا تختار معماري من اللَّبنة.', 'Envoyez-nous le plan, ou choisissez un architecte d’Al Labina.') },
    { ic: 'upload', t: L('ابعثلنا مشروعك', 'Envoyez-nous votre projet'), p: L('تعمل حسابك باسمك وتليفونك وقت ما تبعث.', 'Vous créez votre compte avec votre nom et votre téléphone au moment de l’envoi.') },
    { ic: 'headset', t: L('ندرسو ونعطيوك عرض واضح', 'On étudie et on vous fait une offre claire'), p: L('فريق اللَّبنة يتّصل بيك ويحضّرلك عرض قبل التعاقد.', 'L’équipe Al Labina vous appelle et vous prépare une offre avant le contrat.') },
    { ic: 'laptop', t: L('تابع ورشتك من حسابك', 'Suivez votre chantier depuis votre compte'), p: L('وين وصلنا وشنوّة باقي، بالتصاور والتقارير.', 'Où on en est et ce qui reste, en photos et en rapports.') },
    { ic: 'shield', t: L('التسليم والضمان', 'La remise et la garantie'), p: L('محضر تسليم في الآخر، وضمان عشر سنين.', 'Un procès-verbal de remise à la fin, et une garantie de dix ans.') },
  ]
  const total = String(steps.length).padStart(2, '0')
  return (
    <section className="journey" id="how" aria-labelledby="journey-title" data-animate>
      <div className="container">
        <div className="jr-head">
          <p className="chip jr-chip" data-up>
            <span className="jr-rule" aria-hidden="true" />
            <span className="chip-in">{L('كيفاش تمشي الحكاية', 'Comment ça se passe')}</span>
            <span className="jr-rule" aria-hidden="true" />
          </p>
          <h2 id="journey-title" data-up style={v({ '--d': '.06s' })}>
            {L('من فكرتك… إلى ', 'De votre idée… à votre ')}
            <span className="mark">
              {L('دارك', 'maison')}
              <svg viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength={1} d="M3 15C50 6 140 4 197 11" />
              </svg>
            </span>
          </h2>
          <p className="jr-lead" data-up style={v({ '--d': '.12s' })}>
            {L('7 خطوات واضحة، باش تبني مشروعك مع اللَّبنة بكلّ ساهولة.', '7 étapes claires pour construire votre projet avec Al Labina, simplement.')}
          </p>
        </div>
        <div className="jr-box">
          <ol className="jr-list">
            {steps.map((s, i) => (
              <li key={s.ic} className={`jr-item${i === 0 ? ' is-on' : ''}`} style={v({ '--i': String(i) })}>
                <button className="jr-btn" type="button" aria-expanded={i === 0}>
                  <span className="jr-n">{String(i + 1).padStart(2, '0')}</span>
                  <span className="jr-t">{s.t}</span>
                </button>
                <div className="jr-more">
                  <p>{s.p}</p>
                </div>
                <span className="jr-bar" aria-hidden="true">
                  <i />
                </span>
              </li>
            ))}
          </ol>
          <div className="jr-stage" aria-hidden="true">
            <span className="jr-orbit">
              <i />
            </span>
            <span className="jr-big">
              <b>01</b>
            </span>
            <span className="jr-disc" />
            <div className="jr-icons">
              {steps.map((s, i) => (
                <Ic3d key={s.ic} name={s.ic} size={206} className={i === 0 ? 'ic3d is-on' : 'ic3d'} />
              ))}
            </div>
            <p className="jr-meter">
              <span>
                {L('الخطوة', 'Étape')} <b className="jr-cur">01</b> / {total}
              </span>
              <span className="jr-dots">
                {steps.map((s, i) => (
                  <i key={s.ic} className={i === 0 ? 'is-done' : undefined} />
                ))}
              </span>
            </p>
          </div>
        </div>
        <div className="jr-foot" data-up style={v({ '--d': '.2s' })}>
          <Link className="btn-hero magnetic" href={`/${locale}/commencer`}>
            <span>{L('ابدأ مشروعك', 'Commencez votre projet')}</span>
            <span className="arrow-swap" aria-hidden="true">
              {ARROW}
              {ARROW}
            </span>
          </Link>
          <Link className="link-more" href={`/${locale}/comment-ca-marche`}>
            {L('التفاصيل الكلّ', 'Tous les détails')} {ARROW}
          </Link>
        </div>
      </div>
    </section>
  )
}

export function HomeTeam({ locale }: { locale: Locale }) {
  const L = pick(locale)
  const steps = [
    { label: L('قبل الورشة', 'Avant le chantier'), ic: 'calculator', h: L('فريق اللّبنة', 'L’équipe Al Labina'), p: L('يحضّرلك الديفي والعقد: الأشغال والكلفة واضحين قبل ما تبدا.', 'Elle vous prépare le devis et le contrat : les travaux et le coût sont clairs avant de commencer.') },
    { label: L('وقت الأشغال', 'Pendant les travaux'), ic: 'headset', h: L('مسؤول الورشة', 'Le chef de chantier'), p: L('يتابع الأشغال في البلاصة ويجاوبك على أسئلتك، ويعلّمك وين وصلنا.', 'Il suit les travaux sur place, répond à vos questions et vous dit où on en est.') },
    { label: L('في التشطيب', 'Aux finitions'), ic: 'floor', h: L('شركاء اللّبنة', 'Les partenaires Al Labina'), p: L('تختار التشطيبات من الكاتالوج متاعهم: كلّ قطعة بثمنها، والمجموع يتبع اختياراتك.', 'Vous choisissez les finitions dans leur catalogue : chaque pièce avec son prix, et le total suit vos choix.') },
  ]
  return (
    <section className="team" id="team" aria-labelledby="team-title" data-animate>
      <div className="container">
        <div className="tm-head">
          <div>
            <p className="tm-kicker" data-up>
              <span aria-hidden="true" />
              {L('فريق واحد، من الديفي للتسليم', 'Une seule équipe, du devis à la remise des clés')}
            </p>
            <h2 id="team-title" data-up style={v({ '--d': '.06s' })}>
              {L('مع ', 'Avec ')}
              <span className="mark">
                {L('شكون', 'qui')}
                <svg className="mark-sw" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                </svg>
              </span>
              {L(' تتعامل؟', ' travaillez-vous ?')}
            </h2>
          </div>
          <p className="tm-lead" data-up style={v({ '--d': '.12s' })}>
            {L(
              'ما تلوّجش على الصنايعية وحدك: عندك فريق يحضّر، ومسؤول يتابع، وشركاء تختار منهم.',
              'Ne cherchez plus les artisans tout seul : une équipe prépare, un responsable suit, et des partenaires parmi lesquels vous choisissez.'
            )}
          </p>
        </div>

        <ol className="tm-steps">
          {steps.map((s, i) => (
            <li key={s.ic} className={`tm-step${i === 0 ? ' is-on' : ''}`} style={v({ '--i': String(i) })}>
              <div className="tm-stage">
                <span className="tm-dot" aria-hidden="true" />
                <span className="tm-label">{s.label}</span>
                <span className="tm-line" aria-hidden="true">
                  <i />
                </span>
                {i === steps.length - 1 && (
                  <span className="tm-end" aria-hidden="true">
                    <span className="tm-key">
                      <Ic3d name="key" size={24} />
                    </span>
                    {L('التسليم', 'La remise')}
                  </span>
                )}
              </div>
              <article className="tm-card">
                <span className="tm-ic" aria-hidden="true">
                  <Ic3d name={s.ic} size={79} />
                </span>
                <span className="tm-num" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3>{s.h}</h3>
                <p>{s.p}</p>
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
