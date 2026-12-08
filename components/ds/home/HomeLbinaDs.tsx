import Link from 'next/link'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import type { Locale } from '@/lib/i18n'
import { LBINA_STAGES, type LbinaParams } from '@/lib/lbina'
import '@/styles/v4/home-lbina.css'

/**
 * «لبنة بلبنة» في الصفحة الأولى، قصيرة (صاحب المشروع 08/12/2026: «كيفاش يعمل البرنامج؟» كانت «مكلكة وصعيبة تتفهم؛
 * عوض ما تكون معبّية، حاجات ساهلة تفسّر النقاط الكبار، والتفاصيل في صفحة وحدها، بزرّ»).
 *
 * قسم واحد: العنوان، جملة وحدة، 3 نقاط (أيقونة + كلمتين)، وزرّ ذهبي واحد ← /brique-par-brique.
 * اللي تنحّى من هنا موجود كلّو في صفحة البرنامج (components/ds/brique/BriqueProgram.tsx): المثال «4 من 20» ولّا
 * الحاسبة (#pocket: «فلوسك اليوم توصّل دارك لـ … من 20»)، العشرين مرحلة بالترتيب وسوم كلّ وحدة وموادها وأيّامها
 * (#house)، المحطات الآمنة، و«شكون معاك في كلّ لبنة؟» (#team).
 *
 * الشمس (.lb-sun): نصّها الفوقاني هنا، ونصّها اللوطاني في أوّل «مراحل الأشغال» (HomeMiddle.tsx، .lb-sun--low).
 * `params` يقعد في النوع باش الصفحة الأولى ما تتبدّلش؛ ما عادش نورّيو أرقام هنا (الأرقام في صفحة البرنامج).
 */
export default function HomeLbinaDs({ locale }: { locale: Locale; params: LbinaParams }) {
  const L = pick(locale)
  const page = `/${locale}/brique-par-brique`
  const points = [
    { ic: 'roadmap', b: L('اختار المرحلة', 'Choisissez l’étape'), s: L('المراحل بالترتيب، واضحة', 'Les étapes dans l’ordre, claires') },
    { ic: 'coins', b: L('اعرف التكلفة', 'Connaissez le coût'), s: L('سوم كلّ مرحلة وموادها', 'Le prix de chaque étape et ses matériaux') },
    { ic: 'flag', b: L('كمّل على قد إمكانياتك', 'Avancez selon vos moyens'), s: L('وتوقف في محطة آمنة وقت تحبّ', 'et faites une pause sur un arrêt sûr') },
  ]

  return (
    <section className="lb lb-intro lbs" id="method" aria-labelledby="method-title" data-animate>
      <svg className="lb-shape lb-shape--a" viewBox="0 0 600 520" aria-hidden="true">
        <path d="M0 40C120 10 300 0 420 40C520 74 572 150 548 236C522 330 420 352 360 410C300 468 250 520 150 512C80 506 30 470 0 430Z" />
      </svg>
      {/* yellow ring + dark core: its top half here, its bottom half at the top of «مراحل الأشغال» */}
      <svg className="lb-sun" viewBox="0 0 150 300" aria-hidden="true">
        <circle className="lb-d1" cx="150" cy="150" r="150" />
        <circle className="lb-d2" cx="150" cy="150" r="88" />
      </svg>
      <div className="container lbs-grid">
        <header className="lbs-head">
          <p className="lb-pill" data-up>
            <span className="lb-pill-ic">
              <Ic3d name="bricks" size={30} />
            </span>
            {L('برنامج «لبنة بلبنة»', 'Programme « Brique par brique »')}
          </p>
          <h2 className="lb-title" id="method-title" data-up style={v({ '--d': '.08s' })}>
            <span className="lb-l1">
              {L('ما عادش لازمك', 'Plus besoin de')}
              <span className="lb-spark" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </span>{' '}
            <span className="lb-brush">{L('180 مليون', '180 000 DT')}</span> <span className="lb-l3">{L('باش تبدأ دارك!', 'pour commencer votre maison !')}</span>
          </h2>
          <p className="lb-lead" data-up style={v({ '--d': '.16s' })}>
            {L('مع برنامج «لبنة بلبنة»، مشروع بناء دارك يتقسّم إلى ', 'Avec le programme « Brique par brique », la construction de votre maison se découpe en ')}
            <b>{L(`${LBINA_STAGES} مرحلة واضحة`, `${LBINA_STAGES} étapes claires`)}</b>.
          </p>
        </header>

        <figure className="lb-photo lbs-photo" data-reveal>
          <picture>
            <source type="image/avif" srcSet="/ds/images/maison-640.avif 640w, /ds/images/maison-1100.avif 1100w, /ds/images/maison-1800.avif 1800w" sizes="(max-width: 1000px) 100vw, 640px" />
            {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
            <img src="/ds/images/maison-1100.webp" srcSet="/ds/images/maison-640.webp 640w, /ds/images/maison-1100.webp 1100w, /ds/images/maison-1800.webp 1800w" sizes="(max-width: 1000px) 100vw, 640px" width={1800} height={771} alt="" loading="lazy" decoding="async" />
          </picture>
        </figure>

        <ol className="lbs-points">
          {points.map((p, i) => (
            <li key={p.ic} data-up style={v({ '--d': `${0.22 + i * 0.08}s` })}>
              <span className="lbs-ic">
                <Ic3d name={p.ic} size={40} />
              </span>
              <span className="lbs-txt">
                <b>{p.b}</b>
                <span>{p.s}</span>
              </span>
            </li>
          ))}
        </ol>

        <Link className="lb-cta magnetic lbs-cta" data-up style={v({ '--d': '.46s' })} href={page}>
          <span>{L('اكتشف البرنامج', 'Découvrir le programme')}</span>
          <span className="arrow-swap" aria-hidden="true">
            <Ico id="arrow" className="i" />
            <Ico id="arrow" className="i" />
          </span>
        </Link>
      </div>
    </section>
  )
}
