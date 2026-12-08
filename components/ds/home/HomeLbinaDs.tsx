import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { formatPercent } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { LBINA_STAGES, checkpointCount, lbinaPlan, stageNo, type LbinaParams, type LbinaStage } from '@/lib/lbina'
import '@/styles/v4/home-lbina.css'

/**
 * «لبنة بلبنة» في الصفحة الأولى = القسمين متاع التصميم (index.html: .lb-intro و.lb-how). الأرقام اللي كانت مكتوبة في
 * التصميم (24 000 د.ت، 4 من 20، 7 محطات، المرحلة 05 بـ 6 900 د.ت، 7 أيّام…) هي بالضبط إعداد البرنامج الأصلي، فولّات
 * تتقرا من إعداد الإدارة (/admin/lbina): الحالة اللي تتحلّ بيها الحاسبة (المساحة الأصلية، أوّل مستوى، الفلوس الأصلية).
 * اللي يبدّل الإعداد يلقى المثال تبدّل معاه، والحركة (lib/ds/runtime.ts) تقرا أرقامها من data-*.
 * زدنا (القطعة الناقصة): المبلغ بالحروف تحت كلّ مبلغ ظاهر («أيّ رقم، تحت منه»).
 *
 * صاحب المشروع 08/12/2026 (بعد ما قصّرناها في 12b6e2fa): «رجّعلي هالقسم» = «كيفاش يعمل البرنامج؟ / دارك تتبنى مرحلة
 * بمرحلة.» كيما كان (الشاشة الكحلة بالحركة، الخطوات الثلاثة، الشريط) في بلاصتو تحت «شركاؤنا» (`HomeLbinaDs`)؛ و«ما عادش
 * لازمك 180 مليون…» مع الدار والكارطة يرجعو زادة، أما في لوطة الصفحة (`HomeLbinaPromo`، الصفحة الأولى تحطّو قبل «عندك
 * مشروع؟»). كلّ قسم وحدو توّا: تنحّات الكتلة الصفراء اللي كانت راكبة على الحدّ بيناتهم (.lb-seam). الشمس (.lb-sun) تقعد
 * في `HomeLbinaDs`: نصّها الفوقاني هنا ونصّها اللوطاني في أوّل «مراحل الأشغال» (HomeMiddle.tsx). الألوان والشمس:
 * styles/v4/home-lbina.css.
 */

/** 24 000 كيما في التصميم: فراغ رفيع بين الآلاف (main.js يكتب بنفس الطريقة وقت يعدّ) */
const nb = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
/** اسم المرحلة بلا الشرح اللاتيني بين قوسين: «الميدة والفرشة الأرضية المسلحة (Longrines & Chape)» ← «الميدة والفرشة الأرضية المسلحة» */
const short = (title: string): string => title.replace(/\s*\([^)]*\)\s*$/, '').trim()

/** المثال اللي يورّيه القسمين: الحالة اللي تتحلّ بيها الحاسبة (إعداد الإدارة) */
function example(locale: Locale, params: LbinaParams) {
  const L = pick(locale)
  const fr = locale === 'fr'
  const dt = L('د.ت', 'DT')
  const page = `/${locale}/brique-par-brique`
  const standing = params.standings[0]
  const plan = lbinaPlan(params, { area: params.defaultArea, rate: standing.rate, cash: params.cash.start, monthly: params.monthly.start })
  const stages = params.stages
  const stops = checkpointCount(stages)
  const done = Math.min(plan.unlocked, LBINA_STAGES - 1)
  // المرحلة اللي الفلوس وصلتلها: في الأصل 05 (88 %)
  const nextId = done + 1
  const next: LbinaStage = stages[nextId - 1]
  const cost = plan.costs[nextId - 1]
  const left = done < plan.unlocked ? cost : Math.max(0, plan.cash - (done > 0 ? plan.cumul[done - 1] : 0))
  const missing = Math.max(0, cost - left)
  const fill = cost > 0 ? Math.min(100, Math.round((left / cost) * 100)) : 0
  const title = (s: LbinaStage) => short(fr && s.title_fr ? s.title_fr : s.title_ar)
  const materials = fr && next.materials_fr.length > 0 ? next.materials_fr : next.materials_ar
  // خمسة أسطر في «المراحل بالترتيب»: زوز قبل المرحلة، هي، وزوز بعدها
  const from = Math.max(1, Math.min(nextId - 2, LBINA_STAGES - 4))
  const list = stages.slice(from - 1, from + 4)
  const say = [
    L('شوف مراحل البناء بالترتيب، واعرف شنوّة يلزم في كل مرحلة.', 'Voyez les étapes de la construction dans l’ordre, et ce qu’il faut pour chacune.'),
    L('شوف قدّاش تكلّفك كل مرحلة والمواد اللازمة ليها.', 'Voyez combien coûte chaque étape et les matériaux qu’il lui faut.'),
    L('كل ما توفّر الميزانية، تنجم تتقدّم للمرحلة اللي بعدها.', 'Dès que le budget le permet, vous passez à l’étape suivante.'),
  ]
  const tabs = [
    { ic: 'roadmap', b: L('اختار المرحلة', 'Choisissez l’étape'), dur: '5.5s' },
    { ic: 'coins', b: L('اعرف التكلفة', 'Connaissez le coût'), dur: '6s' },
    { ic: 'house', b: L('كمّل على قد إمكانياتك', 'Avancez selon vos moyens'), dur: '7.5s' },
  ]
  const flag = (size: number) => <Ic3d name="flag" size={size} />
  const check = <Ico id="check" className="i" />
  return { L, dt, page, plan, stages, stops, done, nextId, next, cost, left, missing, fill, title, materials, list, say, tabs, flag, check }
}

/** «كيفاش يعمل البرنامج؟»: الخطوات الثلاثة تحرّك مثال حيّ على شاشة كحلة صغيرة؛ main.js يلعب الخطوات وحدها وقت القسم
 * يبان، ويوقف كي تختار وحدة. «شوف المراحل الـ20 كاملة» ← /brique-par-brique. */
export default function HomeLbinaDs({ locale, params }: { locale: Locale; params: LbinaParams }) {
  const { L, dt, page, plan, stages, done, nextId, next, cost, left, missing, fill, title, materials, list, say, tabs, flag } = example(locale, params)

  return (
    <section className="lb lb-how lbs-how" id="method" aria-labelledby="lb-how-title" data-animate>
      <svg className="lb-shape lb-shape--c" viewBox="0 0 520 620" aria-hidden="true">
        <path d="M0 30C110 0 250 10 330 80C420 160 430 250 360 330C300 400 330 470 300 540C276 596 160 624 0 600Z" />
      </svg>
      <span className="lb-dots" aria-hidden="true" />
      {/* yellow ring + dark core: its top half here, its bottom half at the top of «كيفاش نخدموا» */}
      <svg className="lb-sun" viewBox="0 0 150 300" aria-hidden="true">
        <circle className="lb-d1" cx="150" cy="150" r="150" />
        <circle className="lb-d2" cx="150" cy="150" r="88" />
      </svg>
      <div className="container">
        <header className="lb-head">
          <p className="lb-pill lb-pill--q" data-up>
            {L('كيفاش يعمل البرنامج؟', 'Comment fonctionne le programme ?')}
          </p>
          <h2 className="lb-h2" id="lb-how-title" data-up style={v({ '--d': '.08s' })}>
            {L('دارك تتبنى ', 'Votre maison se construit ')}
            <span className="lb-swoosh">
              {L('مرحلة', 'étape')}
              <svg viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength={1} d="M4 17C60 5 140 3 196 12" />
              </svg>
            </span>
            {L(' بمرحلة.', ' par étape.')}
          </h2>
        </header>

        {/* data-cost / data-left / data-done: أرقام المثال للحركة (lib/ds/runtime.ts)، من إعداد البرنامج */}
        <div className="hw" data-hw data-cost={cost} data-left={left} data-done={done}>
          <div className="hw-side">
            <div className="hw-tabs" role="tablist" aria-label={L('ثلاث خطوات', 'Trois étapes')}>
              {tabs.map((tab, i) => (
                <button
                  key={tab.ic}
                  className={`hw-tab${i === 0 ? ' is-on' : ''}`}
                  type="button"
                  role="tab"
                  id={`hw-tab-${i}`}
                  aria-selected={i === 0}
                  aria-controls="hw-screen"
                  tabIndex={i === 0 ? undefined : -1}
                  data-hw-tab={i}
                  style={v({ '--i': String(i), '--dur': tab.dur })}
                >
                  <span className="hw-ic">
                    <Ic3d name={tab.ic} size={46} />
                    <svg className="hw-ring" viewBox="0 0 64 64" aria-hidden="true">
                      <circle className="hw-ring-t" cx="32" cy="32" r="30" />
                      <circle className="hw-ring-p" cx="32" cy="32" r="30" pathLength={1} />
                    </svg>
                  </span>
                  <span className="hw-txt">
                    <small>{stageNo(i + 1)}</small>
                    <b>{tab.b}</b>
                    <span className="hw-p">
                      <span>{say[i]}</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {/* phones: the chosen step's sentence, under the three tabs */}
            <p className="hw-say" data-hw-say>
              {say[0]}
            </p>

            <ul className="hw-trust">
              <li>
                <span className="hw-trust-ic">
                  <Ic3d name="shield" size={36} />
                </span>
                {L('محطات توقف آمنة', 'Des arrêts sûrs')}
              </li>
              <li>
                <span className="hw-trust-ic">
                  <Ic3d name="handshake" size={36} />
                </span>
                {L('شركاء موثوقين', 'Des partenaires de confiance')}
              </li>
              <li>
                <span className="hw-trust-ic">
                  <Ic3d name="house" size={36} />
                </span>
                {L('مشروع يناسب ميزانيتك', 'Un projet à la mesure de votre budget')}
              </li>
            </ul>
          </div>

          <div className="hw-screen" id="hw-screen" role="tabpanel" aria-labelledby="hw-tab-0" data-hw-screen data-step="0">
            <div className="hw-top">
              <p className="hw-house">
                <span className="hw-ex">{L('مثال', 'Exemple')}</span>
                {L(`دار ${plan.area} م²`, `Maison de ${plan.area} m²`)}
              </p>
              <p className="hw-done">
                <b dir="ltr">
                  <span data-hw-done>{done}</span> / {LBINA_STAGES}
                </b>{' '}
                {L('مراحل مكتملة', 'étapes terminées')}
              </p>
            </div>
            <ol className="hw-bricks" aria-hidden="true">
              {stages.map((s) => {
                const cls = [s.id <= done && 'is-done', s.id === nextId && 'is-half', s.checkpoint && 'is-stop'].filter(Boolean).join(' ')
                return <li key={s.id} className={cls || undefined} />
              })}
            </ol>
            <p className="hw-scale" aria-hidden="true">
              <span>01</span>
              <span className="hw-legend">
                <i />
                {L('محطة توقف آمنة', 'arrêt sûr')}
              </span>
              <span>{stageNo(LBINA_STAGES)}</span>
            </p>

            <div className="hw-views">
              {/* 1 · pick the stage */}
              <div className="hw-view hw-pick is-on" data-hw-view="0">
                <p className="hw-label">{L('المراحل بالترتيب', 'Les étapes dans l’ordre')}</p>
                <ul className="hw-list">
                  {list.map((s, k) => {
                    const cls = s.id <= done ? 'is-done' : s.id === nextId ? 'is-pick' : undefined
                    return (
                      <li key={s.id} className={cls} style={v({ '--k': String(k) })}>
                        <span className="hw-n">{stageNo(s.id)}</span>
                        <span className="hw-nm">{title(s)}</span>
                        {s.id <= done && (
                          <i className="hw-ok">
                            <Ico id="check" className="i" />
                          </i>
                        )}
                        {s.id === nextId && s.checkpoint && (
                          <span className="hw-stop">
                            {flag(20)}
                            {L('محطة آمنة', 'arrêt sûr')}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>

              {/* 2 · what it costs */}
              <div className="hw-view hw-cost" data-hw-view="1">
                <div className="hw-stage">
                  <span className="hw-disc">
                    <Ic3d name="shield" size={36} />
                  </span>
                  <p>
                    <small>{L(`المرحلة ${stageNo(nextId)}`, `Étape ${stageNo(nextId)}`)}</small>
                    <b>{title(next)}</b>
                  </p>
                </div>
                <div className="hw-price">
                  <p className="hw-price-n">
                    <b data-hw-cost>{nb(cost)}</b> <small>{dt}</small>
                  </p>
                  <p className="hw-price-x">
                    {L(`${formatPercent(next.pct)} من كلفة الدار · حوالي ${next.days} أيّام خدمة`, `${formatPercent(next.pct)} du coût de la maison · environ ${next.days} jours de travail`)}
                  </p>
                  <AmountWords amount={cost} locale={locale} className="ds-words ds-words--dark" />
                </div>
                <p className="hw-label">{L('شنوّة يلزمها', 'Ce qu’il lui faut')}</p>
                <ul className="hw-mats">
                  {materials.slice(0, 3).map((m, k) => (
                    <li key={m} style={v({ '--k': String(k) })}>
                      <i className="hw-ok">
                        <Ico id="check" className="i" />
                      </i>
                      {m}
                    </li>
                  ))}
                </ul>
              </div>

              {/* 3 · go on as your money allows */}
              <div className="hw-view hw-go" data-hw-view="2">
                <div className="hw-wallet">
                  <span className="hw-disc hw-disc--y">
                    <Ic3d name="wallet" size={36} />
                  </span>
                  <p>
                    <small>{L('ميزانيتك اليوم', 'Votre budget aujourd’hui')}</small>
                    <b>
                      {nb(plan.cash)} <small>{dt}</small>
                    </b>
                    <AmountWords amount={plan.cash} locale={locale} className="ds-words ds-words--dark" />
                  </p>
                  {done > 0 && (
                    <span className="hw-paid">
                      <Ico id="check" className="i" />
                      {L(`المراحل 01–${stageNo(done)} خالصة`, `Étapes 01–${stageNo(done)} payées`)}
                    </span>
                  )}
                </div>
                <div className="hw-fill" style={v({ '--hw-fill': `${fill}%` })}>
                  <p className="hw-fill-top">
                    <span>{L(`المرحلة ${stageNo(nextId)}`, `Étape ${stageNo(nextId)}`)}</span>
                    <b>
                      <bdi dir="ltr">
                        <span data-hw-left>{nb(left)}</span> / {nb(cost)}
                      </bdi>{' '}
                      <small>{dt}</small>
                    </b>
                  </p>
                  <div className="hw-meter">
                    <i />
                    <span className="hw-plus">
                      <bdi dir="ltr">+{nb(missing)}</bdi> {dt}
                    </span>
                  </div>
                  <div className="hw-after">
                    <p className="hw-note">
                      {L('ناقصك ', 'Il vous manque ')}
                      <b>
                        {nb(missing)} {dt}
                      </b>
                      {L(' باش تكمّلها. كي توفّرهم، تتقدّم.', ' pour la terminer. Dès que vous les avez, vous avancez.')}
                    </p>
                    {next.checkpoint && (
                      <p className="hw-safe">
                        <span className="hw-disc hw-disc--y">
                          <Ic3d name="flag" size={36} />
                        </span>
                        <span>
                          <b>{L('وصلت لمحطة توقف آمنة.', 'Vous avez atteint un arrêt sûr.')}</b>{' '}
                          {nextId === 5
                            ? L('الساس مقفول ومحمي: ترتاح، وتكمّل وقت ما تحبّ.', 'Les fondations sont fermées et protégées : vous soufflez, et vous continuez quand vous voulez.')
                            : L('ترتاح، وتكمّل وقت ما تحبّ.', 'Vous soufflez, et vous continuez quand vous voulez.')}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <Link className="hw-more" href={page}>
              {L(`شوف المراحل الـ${LBINA_STAGES} كاملة`, `Voir les ${LBINA_STAGES} étapes`)} <Ico id="arrow" className="i" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

/** «ما عادش لازمك 180 مليون باش تبدأ دارك!» + صورة الدار + كارطة التقدّم (ميزانيتك اليوم، 4 من 20، العشرين نقطة،
 * المحطات الآمنة) + «جرّب حاسبتنا» ← /brique-par-brique#pocket. في لوطة الصفحة الأولى، قبل «عندك مشروع؟». */
export function HomeLbinaPromo({ locale, params }: { locale: Locale; params: LbinaParams }) {
  const { L, dt, page, plan, stages, stops, flag, check } = example(locale, params)

  return (
    <section className="lb lb-intro lbs-promo" id="lbina-promo" aria-labelledby="lbina-promo-title" data-animate>
      <svg className="lb-shape lb-shape--a" viewBox="0 0 600 520" aria-hidden="true">
        <path d="M0 40C120 10 300 0 420 40C520 74 572 150 548 236C522 330 420 352 360 410C300 468 250 520 150 512C80 506 30 470 0 430Z" />
      </svg>
      <div className="container lb-intro-grid">
        <div className="lb-copy">
          <p className="lb-pill" data-up>
            <span className="lb-pill-ic">
              <Ic3d name="bricks" size={30} />
            </span>
            {L('برنامج «لبنة بلبنة»', 'Programme « Brique par brique »')}
          </p>
          <h2 className="lb-title" id="lbina-promo-title" data-up style={v({ '--d': '.08s' })}>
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
          <Link className="lb-cta magnetic" data-up style={v({ '--d': '.24s' })} href={`${page}#pocket`}>
            <span>{L('جرّب حاسبتنا', 'Essayez notre calculateur')}</span>
            <span className="arrow-swap" aria-hidden="true">
              <Ico id="arrow" className="i" />
              <Ico id="arrow" className="i" />
            </span>
          </Link>
        </div>

        <div className="lb-visual">
          <figure className="lb-photo" data-reveal>
            <picture>
              <source type="image/avif" srcSet="/ds/images/maison-640.avif 640w, /ds/images/maison-1100.avif 1100w, /ds/images/maison-1800.avif 1800w" sizes="(max-width: 900px) 100vw, 680px" />
              {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
              <img src="/ds/images/maison-1100.webp" srcSet="/ds/images/maison-640.webp 640w, /ds/images/maison-1100.webp 1100w, /ds/images/maison-1800.webp 1800w" sizes="(max-width: 900px) 100vw, 680px" width={1800} height={771} alt="" loading="lazy" decoding="async" />
            </picture>
          </figure>
          <div
            className="lb-card"
            data-reveal
            style={v({ '--delay': '.15s' })}
            role="img"
            aria-label={L(
              `مثال: بـ ${nb(plan.cash)} دينار تكمّل ${plan.unlocked} مراحل من ${LBINA_STAGES}، والمشروع فيه ${stops} محطات توقف آمنة`,
              `Exemple : avec ${nb(plan.cash)} DT vous terminez ${plan.unlocked} étapes sur ${LBINA_STAGES}, et le projet compte ${stops} arrêts sûrs`
            )}
          >
            <div className="lb-card-top" aria-hidden="true">
              <div className="lb-stat">
                <span className="lb-stat-ic lb-stat-ic--coins">
                  <Ic3d name="coins" size={48} />
                </span>
                <span className="lb-stat-txt">
                  <b className="lb-num">
                    <span data-count={plan.cash}>{nb(plan.cash)}</span> <small>{dt}</small>
                  </b>
                  <span>{L('ميزانيتك اليوم', 'votre budget aujourd’hui')}</span>
                  <AmountWords amount={plan.cash} locale={locale} className="ds-words" />
                </span>
              </div>
              <i className="lb-sep" />
              <div className="lb-stat">
                <span className="lb-stat-ic lb-stat-ic--house">
                  <Ic3d name="house" size={48} />
                </span>
                <span className="lb-stat-txt">
                  <b className="lb-num" dir="ltr">
                    <span data-count={plan.unlocked}>{plan.unlocked}</span> / {LBINA_STAGES}
                  </b>
                  <span>{L('مراحل مكتملة', 'étapes terminées')}</span>
                </span>
              </div>
            </div>
            <div className="lb-bar" aria-hidden="true">
              <i style={{ width: `${(plan.unlocked / LBINA_STAGES) * 100}%` }} />
            </div>
            <ol className="lb-steps" aria-hidden="true">
              {stages.map((s, i) => {
                const isDone = s.id <= plan.unlocked
                const cls = [isDone && 'is-done', s.id === plan.unlocked + 1 && 'is-next', s.checkpoint && 'is-stop'].filter(Boolean).join(' ')
                return (
                  <li key={s.id} className={cls || undefined} style={v({ '--i': String(i) })}>
                    <span>{s.id}</span>
                    {isDone && <i className="lb-tick">{check}</i>}
                    {s.checkpoint && <i className="lb-flag">{flag(24)}</i>}
                  </li>
                )
              })}
            </ol>
            <p className="lb-legend" aria-hidden="true">
              <span className="lb-legend-ic">{flag(24)}</span>
              {L(`${stops} محطات توقف آمنة`, `${stops} arrêts sûrs`)}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
