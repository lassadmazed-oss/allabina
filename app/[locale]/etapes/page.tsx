import type { Metadata } from 'next'
import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { Arrow, Ic3d, Ico, pick, v } from '@/components/ds/parts'
import EtapesScript from '@/components/ds/etapes/EtapesScript'
import { Latin } from '@/components/ds/prix/PrixParts'
import { amountWords } from '@/lib/amount-words'
import { nb, rangeWords } from '@/lib/ds/copy'
import { ET_BUDGET, ET_MAX, ET_MIN, ET_PRESETS, etRound, etSays, etTotal } from '@/lib/ds/etapes'
import { countWord, etFacts, etPhases } from '@/lib/ds/etapes-design'
import { PX_PHOTOS } from '@/lib/ds/prix-design'
import { LBINA_STAGES } from '@/lib/lbina'
import { getDict, toLocale } from '@/lib/i18n'
import { publicHasiba } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/etapes.css'
import '@/styles/ds-b3.css'

/** صفحة عمومية مخبّية (كيما /presentation): المراحل تتبدّل من الإدارة («الحاسبة الذكية» ← «المدّة والمراحل») */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/etapes', t), title: t.etapes.title }
}

/** «قسّمها على 20 لبنة»: الأرقام في <bdi> كيما التصميم */
const bdiNums = (s: string) => s.split(/(\d+)/).map((x, i) => (i % 2 ? <bdi key={i}>{x}</bdi> : x))

/**
 * «مراحل البناء» = etapes.html متاع التصميم الجديد (07/12/2026، «استعمل كلّ تصميم عملتو كيما هو»): الواجهة بلوحة
 * «ميزانيتك، مرحلة بمرحلة»، المراحل الستّة ببطاقاتها وتصاورها، «قدّاش تاخو الخدمة؟» بالزربة / العادة / على مهلك، والبطاقة
 * الصفراء في الآخر. الحركة: etapes.js (components/ds/etapes/EtapesScript.tsx).
 *
 * المربوط بالقاعدة: المراحل (عددها، عناوينها، نصيبها من الميزانية، مدّتها، شرحها ونصيحتها) من إعداد «الحاسبة الذكية»؛
 * الأرقام اللي في الواجهة (عدد المراحل، 9 – 16 شهر، 40%) والجدول الزمني محسوبين منها. كلام التصميم بالدارجة يبان كي نصّ
 * الإدارة مازال هو الأصل (lib/ds/etapes-design.ts). زدنا: المبلغ بالحروف تحت الميزانية وتحت «من ميزانيتك»، والفرنسي بالمراية.
 * عدد اللبنات (20) من برنامج «لبنة بلبنة» (LBINA_STAGES).
 */
export default async function PhasesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const e = t.etapes
  const L = pick(locale)
  const fr = locale === 'fr'
  const dt = L('د.ت', 'DT')
  const { params: hp } = await publicHasiba()
  const list = etPhases(hp.phases, fr)
  const f = etFacts(list)
  const count = countWord(f.count, fr)
  const Count = fr ? count.charAt(0).toUpperCase() + count.slice(1) : count
  const bigLabel = f.big && f.big.no === 3 && f.big.designed ? L('تقريبًا للهيكل الأسود', 'environ pour le gros œuvre') : f.big ? L(`تقريبًا: ${f.big.row}`, `environ : ${f.big.row}`) : ''
  const ticks: number[] = []
  for (let m = 0; m < f.max; m += 2) ticks.push(m)
  // أوّل رسمة: 180 000 (المتصفّح يرجّع المبلغ المحفوظ)
  const at = (k: number, p: (typeof list)[number]['ph']) => (ET_BUDGET * (k ? p.hi : p.lo)) / 100
  let s = 0
  const starts = list.map((x) => {
    const here = s
    s += x.ph.d[1]
    return here
  })
  const arrows = (
    <span className="arrow-swap" aria-hidden="true">
      <Ico id="arrow" className="i" />
      <Ico id="arrow" className="i" />
    </span>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/etapes" overlay solid />
      <div className="ds ds-c-etapes">
        <main id="main" className="et">
          <section className="et-hero" aria-labelledby="et-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container et-hero-in">
              <div className="et-head">
                <p className="pt-chip" data-up>
                  <Ic3d name="roadmap" size={36} eager />
                  {L('مراحل البناء', 'Les étapes de construction')}
                </p>
                <h1 id="et-title" data-up style={v({ '--d': '.06s' })}>
                  {L('من الأرض ', 'Du terrain ')}
                  <span className="et-gold">
                    {L('للمفتاح', 'aux clés')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                  {L('،', ',')}
                  <br />
                  {L(`في ${count} مراحل.`, `en ${count} étapes.`)}
                </h1>
                <p className="et-lead" data-up style={v({ '--d': '.12s' })}>
                  {L(
                    'كلّ مرحلة بنصيبها من الفلوس ووقتها، ونصيحة من عند اللّبنة باش ما تعاودش الخدمة مرّتين. حطّ ميزانيتك وشوف وين يمشي كلّ دينار.',
                    'Chaque étape avec sa part du budget et sa durée, et un conseil d’AL LABINA pour ne pas refaire le travail deux fois. Entrez votre budget et voyez où va chaque dinar.',
                  )}
                </p>
                <div className="et-acts" data-up style={v({ '--d': '.18s' })}>
                  <Link className="btn-hero magnetic" href={`/${locale}/simulateur?kind=construction`}>
                    <span>{e.cta}</span>
                    {arrows}
                  </Link>
                  <a className="et-pill" href="#marahil">
                    <span className="et-pill-ic">
                      <Ic3d name="magnifier" size={30} eager />
                    </span>
                    {L('شوف المراحل', 'Voir les étapes')}
                  </a>
                </div>
                <ul className="et-facts-row">
                  <li data-up style={v({ '--d': '.24s' })}>
                    <span>
                      <Ic3d name="roadmap" size={64} />
                    </span>
                    <b>
                      <bdi>{f.count}</bdi>
                    </b>{' '}
                    {L('مراحل بالترتيب', 'étapes dans l’ordre')}
                  </li>
                  {f.slow > 0 && (
                    <li data-up style={v({ '--d': '.3s' })}>
                      <span>
                        <Ic3d name="stopwatch" size={64} />
                      </span>
                      <b>
                        <bdi>{f.fast === f.slow ? f.slow : `${f.fast} – ${f.slow}`}</bdi>
                      </b>{' '}
                      {L('شهر تقريبًا', 'mois environ')}
                    </li>
                  )}
                  {f.big && (
                    <li data-up style={v({ '--d': '.36s' })}>
                      <span>
                        <Ic3d name="bricks" size={64} />
                      </span>
                      <b>
                        <bdi>{L(`${f.bigPct}%`, `${f.bigPct} %`)}</bdi>
                      </b>{' '}
                      {bigLabel}
                    </li>
                  )}
                </ul>
              </div>

              {/* اللوحة: ميزانيتك مقسومة على المراحل */}
              <form className="et-plan" data-plan data-up style={v({ '--d': '.16s' })} aria-labelledby="et-plan-t">
                <header className="et-plan-h">
                  <span className="et-plan-ic">
                    <Ic3d name="calculator" size={38} eager />
                  </span>
                  <span className="et-plan-t">
                    <b id="et-plan-t">{L('ميزانيتك، مرحلة بمرحلة', 'Votre budget, étape par étape')}</b>
                    <small>{L('حرّك المبلغ وشوف كيفاش يتقسم', 'Bougez le montant et voyez comment il se répartit')}</small>
                  </span>
                </header>
                <label className="et-budget">
                  <span className="et-budget-l">{L('شحال ناوي تصرف؟', 'Combien comptez-vous dépenser ?')}</span>
                  <span className="et-budget-f">
                    <input type="text" inputMode="numeric" dir="ltr" defaultValue={nb(ET_BUDGET)} autoComplete="off" aria-describedby="et-plan-note" data-budget />
                    <span className="et-cur">{dt}</span>
                  </span>
                  <span className="ds-words" data-bw>
                    {amountWords(ET_BUDGET, locale)}
                  </span>
                </label>
                <input className="et-range" type="range" min={ET_MIN} max={ET_MAX} step={5000} defaultValue={ET_BUDGET} aria-label={L('الميزانية بالدينار', 'Le budget en dinars')} data-range />
                <div className="et-presets" role="group" aria-label={L('مبالغ جاهزة', 'Montants prêts')}>
                  {ET_PRESETS.map((n) => (
                    <button key={n} type="button" data-preset={n} className={n === ET_BUDGET ? 'is-on' : undefined}>
                      <bdi>{nb(n)}</bdi>
                    </button>
                  ))}
                </div>
                <div className="et-bar" aria-hidden="true" data-bar>
                  {list.map((x, i) => (
                    <i key={x.no} style={v({ '--w': (x.ph.lo + x.ph.hi) / 2 })} data-seg={i}>
                      <b>{x.num}</b>
                    </i>
                  ))}
                </div>
                <ol className="et-rows" data-rows>
                  {list.map((x, i) => (
                    <li key={x.no} data-row={i}>
                      <a href={`#marhla-${x.no}`}>
                        <bdi className="et-n">{x.num}</bdi>
                        <span className="et-rn">
                          <Latin text={x.row} fr={fr} />
                        </span>
                        <span className="et-rp">{x.share ? <bdi>{x.share}</bdi> : x.shareRaw}</span>
                        <span className="et-ra">
                          {x.ph.hi > 0 && (
                            <>
                              <bdi data-amt={i}>{etSays(at(0, x.ph), at(1, x.ph), x.ph.lo === x.ph.hi)}</bdi> <small>{dt}</small>
                            </>
                          )}
                        </span>
                      </a>
                    </li>
                  ))}
                </ol>
                <p className="et-plan-f">
                  <span id="et-plan-note">{L('أرقام تقريبية، تتبدّل حسب المشروع.', 'Chiffres approximatifs, qui changent selon le projet.')}</span>
                  <Link href={`/${locale}/brique-par-brique`}>
                    {bdiNums(t.lbina.fromPhases)}
                    <Arrow />
                  </Link>
                </p>
              </form>
            </div>
          </section>

          <section className="et-phases" id="marahil" aria-labelledby="et-ph-t" data-animate>
            <div className="container">
              <div className="et-sec-head">
                <h2 id="et-ph-t" data-up>
                  {L(`${Count} مراحل، `, `${Count} étapes, `)}
                  <span className="et-hl">{L('وحدة ورا وحدة', 'l’une après l’autre')}</span>
                </h2>
                <p data-up style={v({ '--d': '.05s' })}>
                  {L(
                    'شنوّة يصير في كلّ مرحلة، قدّاش تاخو من الميزانية ومن الوقت، ووين تلزمك تردّ بالك.',
                    'Ce qui se passe à chaque étape, ce qu’elle prend du budget et du temps, et où faire attention.',
                  )}
                </p>
              </div>
              <ol className="et-grid">
                {list.map((x, i) => {
                  const p = PX_PHOTOS[x.photo]
                  const lo = etRound(at(0, x.ph))
                  const hi = etRound(at(1, x.ph))
                  return (
                    <li key={x.no} className={`et-card${x.big ? ' is-big' : ''}`} id={`marhla-${x.no}`} data-card={i} data-reveal style={v({ '--delay': `${[0, 0.06, 0.12][i % 3]}s` })}>
                      <div className="et-card-h">
                        {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
                        <img
                          className="et-card-ph"
                          src={p.src}
                          srcSet={p.srcSet}
                          sizes="(max-width: 760px) 46vw, 380px"
                          alt={x.alt}
                          width={p.w}
                          height={p.h}
                          loading="lazy"
                          decoding="async"
                          style={x.pos ? { objectPosition: x.pos } : undefined}
                        />
                        <span className="et-card-ic">
                          <Ic3d name={x.icon} size={48} />
                        </span>
                        {x.big && <span className="et-badge">{L('أكبر مصروف', 'Plus grosse dépense')}</span>}
                        <bdi className="et-card-n" aria-hidden="true">
                          {x.num}
                        </bdi>
                      </div>
                      <h3>
                        <span className="et-vh">{L(`المرحلة ${x.no}: `, `Étape ${x.no} : `)}</span>
                        <Latin text={x.title} fr={fr} />
                      </h3>
                      <ul className="et-facts">
                        <li>
                          {x.share ? (
                            <>
                              <b>
                                <bdi>{x.share}</bdi>
                              </b>{' '}
                              {e.share}
                            </>
                          ) : (
                            <Latin text={x.shareRaw ?? ''} fr={fr} />
                          )}
                        </li>
                        <li>
                          {x.dur[0] ? (
                            <>
                              <b>
                                <bdi>{x.dur[0]}</bdi>
                              </b>{' '}
                              {x.dur[1]}
                            </>
                          ) : (
                            x.dur[1]
                          )}
                        </li>
                      </ul>
                      {x.ph.hi > 0 && (
                        <>
                          <p className="et-amt">
                            {L('من ميزانيتك: ', 'De votre budget : ')}
                            <b>
                              <bdi data-amt={i}>{etSays(lo, hi, x.ph.lo === x.ph.hi)}</bdi>
                            </b>{' '}
                            {dt}
                          </p>
                          <span className={x.big ? 'ds-words ds-words--dark' : 'ds-words'} data-aw={i}>
                            {rangeWords(lo, hi, locale)}
                          </span>
                        </>
                      )}
                      {x.what && (
                        <p className="et-what">
                          <Latin text={x.what} fr={fr} />
                        </p>
                      )}
                      {x.tags.length > 0 && (
                        <ul className="et-tags">
                          {x.tags.map((g) => (
                            <li key={g} dir={!fr && !/[؀-ۿ]/.test(g) ? 'ltr' : undefined}>
                              {g}
                            </li>
                          ))}
                        </ul>
                      )}
                      {x.tip && (
                        <aside className="et-tip">
                          <b>{e.tip}</b>
                          <p>
                            <Latin text={x.tip} fr={fr} />
                          </p>
                        </aside>
                      )}
                      <button className="et-more" type="button" data-more>
                        {L('التفاصيل والنصيحة', 'Détails et conseil')}
                        <Arrow />
                      </button>
                    </li>
                  )
                })}
              </ol>
              <p className="et-note" data-reveal>
                {L('النسب والمدد تقريبية، وتتبدّل من مشروع لمشروع.', e.note)}
              </p>

              {/* قدّاش تاخو الخدمة */}
              <div className="et-time" data-time data-reveal style={v({ '--max': f.max })}>
                <div className="et-time-h">
                  <span className="et-time-ic">
                    <Ic3d name="stopwatch" size={42} />
                  </span>
                  <div className="et-time-t">
                    <h2 id="et-time-t">{L('قدّاش تاخو الخدمة؟', 'Combien de temps ça prend ?')}</h2>
                    <p>{L('من أوّل ورقة في الأرض لآخر مفتاح.', 'Du premier papier du terrain à la dernière clé.')}</p>
                  </div>
                  <div className="et-pace" role="radiogroup" aria-label={L('السرعة', 'Le rythme')}>
                    {[L('بالزربة', 'Rapide'), L('العادة', 'Habituel'), L('على مهلك', 'Tranquille')].map((w, k) => (
                      <button key={k} type="button" role="radio" aria-checked={k === 1} tabIndex={k === 1 ? 0 : -1} data-pace={k}>
                        {w}
                      </button>
                    ))}
                  </div>
                  <p className="et-total" aria-live="polite">
                    <small>{L('المجموع', 'Au total')}</small>
                    <b data-total>{etTotal(Math.round(s), fr)}</b>
                  </p>
                </div>
                <ol className="et-gantt" data-gantt aria-labelledby="et-time-t">
                  {list.map((x, i) => (
                    <li key={x.no} data-g={i}>
                      <span className="et-gl">
                        <bdi className="et-n">{x.num}</bdi>
                        <span>{x.gantt}</span>
                        <small data-gd>{x.ph.t[1]}</small>
                      </span>
                      <span className="et-gt">
                        <i style={v({ '--s': starts[i].toFixed(3), '--w': x.ph.d[1].toFixed(3) })} />
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="et-axis" aria-hidden="true">
                  <span className="et-ax-l">{L('بالأشهر', 'En mois')}</span>
                  <span className="et-ticks">
                    {ticks.map((m) => (
                      <i key={m} style={v({ '--m': m })}>
                        {m}
                      </i>
                    ))}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className="et-end" aria-labelledby="et-end-t" data-animate>
            <div className="container">
              <div className="et-end-card">
                <div className="et-end-art" aria-hidden="true">
                  <span className="et-end-disc" />
                  {/* eslint-disable-next-line @next/next/no-img-element -- رسمة التصميم كيما هي */}
                  <img src="/ds/icons/ai/scene-engineer-460.webp" alt="" width={460} height={460} loading="lazy" decoding="async" />
                </div>
                <div className="et-end-txt">
                  <h2 id="et-end-t" data-up>
                    {L('عرفت الطريق؟ توّا احسب دارك.', 'Vous connaissez le chemin ? Estimez maintenant votre maison.')}
                  </h2>
                  <p data-up style={v({ '--d': '.06s' })}>
                    {L('في دقيقة تعرف قدّاش تكلّفك دارك، ومن بعد تقسّمها على ', 'En une minute, vous savez combien coûte votre maison, puis vous la découpez en ')}
                    <bdi>{LBINA_STAGES}</bdi>
                    {L(' لبنة حسب جيبك.', ' briques selon votre budget.')}
                  </p>
                  <div className="et-end-acts" data-up style={v({ '--d': '.12s' })}>
                    <Link className="et-dark magnetic" href={`/${locale}/simulateur?kind=construction`}>
                      {e.cta}
                      <Arrow />
                    </Link>
                    <Link className="et-light" href={`/${locale}/commencer`}>
                      {t.annuaire.start}
                      <Arrow />
                    </Link>
                    {/* برنامج «لبنة بلبنة» (05/12/2026): المراحل مفصّلة على 20 لبنة بكلفتها */}
                    <Link id="etapes-lbina" className="et-link" href={`/${locale}/brique-par-brique`}>
                      {bdiNums(t.lbina.fromPhases)}
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
      <EtapesScript ph={list.map((x) => x.ph)} fr={fr} kicker={[L('المرحلة', 'Étape'), L(`من ${f.count}`, `sur ${f.count}`)]} />
    </>
  )
}
