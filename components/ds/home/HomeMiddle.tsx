import Link from 'next/link'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import type { Locale } from '@/lib/i18n'

/**
 * وسط الصفحة الأولى = index.html في التصميم كيما هو: «مراحل الأشغال» (ثلاث بطاقات تتمدّ). صاحب المشروع 08/12/2026
 * نحّى «من فكرتك… إلى دارك» (الخطوات السبعة: صفحتها /comment-ca-marche) و«مع شكون تتعامل؟» (الفريق: «من نحن؟» #equipe).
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
