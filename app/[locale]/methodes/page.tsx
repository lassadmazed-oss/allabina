import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import BlockVsBrick from '@/components/ds/BlockVsBrick'
import { Ic3d, Ico, v } from '@/components/ds/parts'
import { Swoosh, Words } from '@/components/ds/methodes/MxParts'
import { DEFAULT_METHOD, extraRate, isFaster, isSameCost, type ConstructionMethod } from '@/lib/construction'
import { priceDoor } from '@/lib/ds/build-way'
import { designOr, nb3 } from '@/lib/ds/copy'
import { MT_CARD, designed, mxKind, originalOf } from '@/lib/ds/methods-design'
import { formatPercent } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { runSimulation } from '@/lib/simulator-data'
import { publicMethods } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/methodes.css'
import '@/styles/ds-b3.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/methodes', t), title: t.build.title }
}

/** الدار التي يُضرب بها المثل في جدول المقارنة: منزل فردي بطابق أرضي */
const EXAMPLE_AREA = 120

/**
 * «طرق البناء» = methodes.html متاع التصميم كيما هو (07/12/2026، «استعمل كلّ تصميم عملتو كيما هو»): الطريقتين وجهاً
 * لوجه، «نفس السوم، والبلوك أسرع» بالأرقام، ومنين يتكوّن المبلغ.
 *
 * طلب صاحب المشروع (19/11/2026): «نحبّو نورّيو باش ياخذ هذه بسوم وهذه بسوم، ينجّم يلقى الفرق». ثمّ (05/12/2026): «خليه
 * لي فرد تكلفه اما اسرع وبرا» — النسبة صفر في القاعدة، فالبلوك «نفس الكلفة · أسرع». كي ترجع نسبة في اللوحة، يرجع «أقلّ
 * بنسبة» وتطيح «=» و«نفس السوم» وحدهم (الأرقام هي اللي تقرّر).
 *
 * لا رقم مكتوب هنا: النسبة من القاعدة، والمثال يُحسب بالمحاكي نفسه (المبلغ بحروفو تحتو). التشطيبات «حسب اختياراتك».
 */
export default async function MethodsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const b = t.build
  const fr = locale === 'fr'
  const L = (ar: string, frText: string) => (fr ? frText : ar)
  const [methods] = await Promise.all([publicMethods()])

  // نفس الدار بكلّ طريقة، بحساب المحاكي — إن كان منشوراً
  const runs = await Promise.all(methods.map((m) => runSimulation({ type: 'maison', stage: 'semi_fini', area: EXAMPLE_AREA, floors: 1, choices: {}, method: m.code })))
  const example = methods.map((m, i) => ({ method: m, run: runs[i] })).filter((x): x is { method: ConstructionMethod; run: Extract<(typeof runs)[number], { ok: true }> } => x.run.ok)
  const discounted = methods.some((m) => m.discount_rate !== 0)
  const totalOf = (x: (typeof example)[number]) => x.run.result.gros_oeuvre + x.run.result.second_oeuvre
  const ref = example.find((x) => x.method.code === DEFAULT_METHOD) ?? example[0]
  // «نفس السوم»: كي المجموع هو بيدو للمليم في الطرق الكلّ (موش كلام مكتوب)
  const same = example.length > 1 && example.every((x) => Math.round(totalOf(x) * 1000) === Math.round(totalOf(example[0]) * 1000))
  // التصميم مرسوم لزوز طرق: التقليدي والبلوك. طريقة أخرى من الإدارة ← العنوان والكلام العامّ من القاموس
  const duo = methods.length === 2 && methods.every((m) => designed(m.code))
  const other = methods.find((m) => m.code !== DEFAULT_METHOD)
  const sameFaster = duo && !!other && isSameCost(other) && isFaster(other)
  // كي تكون طريقة أرخص وأسرع (البلوك من 08 لـ22/12/2026): النسبة من القاعدة
  const cheaperFaster = duo && !!other && other.discount_rate > 0 && isFaster(other)
  // البلوك أغلى بـ5 % في النصف جاهز وأسرع برشا (سيف 22/12/2026: «اما نركزوا كان على انه اسرع»): السرعة في الأوّل، والفرق في الأرقام
  const dearerFaster = duo && !!other && extraRate(other) > 0 && isFaster(other)
  const go = (cls: string) => (
    <span className={cls} aria-hidden="true">
      <Ico id="arrow" className="i" />
    </span>
  )
  const cur = L('د.ت', 'DT')
  const shortOf = (m: ConstructionMethod) => (designed(m.code) ? L(...MT_CARD[m.code].short) : nameOf(locale, m))
  const paceOf = (m: ConstructionMethod) =>
    m.code === DEFAULT_METHOD ? b.referenceShort : isFaster(m) ? (m.duration_gain_rate !== null ? `${b.fasterBy} ${formatPercent(m.duration_gain_rate)}` : b.faster) : '—'
  // منين يتكوّن المبلغ: بالطريقة المرجعية (هي بيدها في الطرق الكلّ كي «نفس السوم»)
  const gros = ref ? ref.run.result.gros_oeuvre : 0
  const second = ref ? ref.run.result.second_oeuvre : 0
  const pa = gros + second > 0 ? (gros * 100) / (gros + second) : 50
  const na = Math.min(99, Math.max(1, Math.round(pa)))
  const pct = (n: number) => (fr ? `${n} %` : `${n}٪`)

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/methodes" overlay solid />
      <div className="ds ds-c-methodes">
        <main id="main" className="mt">
          {/* ============ TWO WAYS TO BUILD ============ */}
          <section className="mt-hero" aria-labelledby="mt-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container mt-hero-in">
              <p className="pt-chip" data-up>
                <Ic3d name="crane" size={36} eager />
                {L('طرق البناء', 'Méthodes de construction')}
              </p>
              <h1 id="mt-title" data-up style={v({ '--d': '.06s' })}>
                {duo ? (
                  <>
                    {L('بالآجر ولّا ', 'En briques ou ')}
                    <span className="pt-gold">
                      {L('بالبلوك؟', 'en blocs ?')}
                      <Swoosh />
                    </span>
                  </>
                ) : (
                  b.title
                )}
              </h1>
              <p className="mt-lead" data-up style={v({ '--d': '.12s' })}>
                {sameFaster ? (
                  L(
                    'نبنيو بزوز طرق: التقليدية اللي يعرفها الكلّ، والبلوك اللي يوصل أسرع بنفس الكلفة. اختار اللي تمشي مع أرضك ووقتك.',
                    'Nous construisons de deux façons : la traditionnelle que tout le monde connaît, et les blocs, plus rapides pour le même coût. Choisissez celle qui va avec votre terrain et votre calendrier.'
                  )
                ) : cheaperFaster && other ? (
                  <>
                    {L('نبنيو بزوز طرق: التقليدية اللي يعرفها الكلّ، والبلوك اللي يوصل أسرع، وأشغالو الكبرى أقلّ بـ', 'Nous construisons de deux façons : la traditionnelle que tout le monde connaît, et les blocs, plus rapides, avec un gros œuvre moins cher de ')}
                    {formatPercent(other.discount_rate)}
                    {L('. اختار اللي تمشي مع أرضك ووقتك.', '. Choisissez celle qui va avec votre terrain et votre calendrier.')}
                  </>
                ) : dearerFaster ? (
                  L(
                    'نبنيو بزوز طرق: التقليدية اللي يعرفها الكلّ، والبلوك الأسرع برشا: دار نصف جاهزة بين 60 و90 يوم. اختار اللي تمشي مع أرضك ووقتك.',
                    'Nous construisons de deux façons : la traditionnelle que tout le monde connaît, et les blocs, beaucoup plus rapides : une maison semi-finie en 60 à 90 jours. Choisissez celle qui va avec votre terrain et votre calendrier.'
                  )
                ) : (
                  b.lede
                )}
              </p>
            </div>
            {methods.length > 0 && (
              <div className="container">
                <div className="mt-duel">
                  {methods.map((x) => {
                    const k = mxKind(x)
                    const card = designed(x.code) ? MT_CARD[x.code] : null
                    const o = originalOf(x.code)
                    const desc = card && o ? L(designOr(x.summary_ar, o.summary_ar, card.desc[0]), designOr(x.summary_fr, o.summary_fr, card.desc[1])) : L(x.summary_ar, x.summary_fr)
                    const note = L(x.time_note_ar ?? '', x.time_note_fr ?? '')
                    const plus = note && card && o ? L(designOr(x.time_note_ar, o.time_note_ar ?? '', card.plus[0]), designOr(x.time_note_fr, o.time_note_fr ?? '', card.plus[1])) : note
                    return (
                      <article key={x.code} className={`mt-card ${k === 'bloc' ? 'mt-card--bloc' : 'mt-card--trad'}`} data-reveal>
                        <span className="mt-card-ic" aria-hidden="true">
                          <Ic3d name={MT_CARD[k].icon} size={78} eager />
                        </span>
                        <ul className="mt-tags">
                          {x.code === DEFAULT_METHOD && <li className="mt-tag">{b.referenceShort}</li>}
                          {x.discount_rate > 0 && (
                            <li className="mt-tag mt-tag--y">
                              {b.cheaper} {formatPercent(x.discount_rate)}
                            </li>
                          )}
                          {isSameCost(x) && <li className="mt-tag mt-tag--y">{b.sameCost}</li>}
                          {isFaster(x) && <li className="mt-tag mt-tag--y">{x.duration_gain_rate !== null ? `${b.fasterBy} ${formatPercent(x.duration_gain_rate)}` : b.faster}</li>}
                          {extraRate(x) > 0 && (
                            <li className="mt-tag">
                              {b.dearer} {formatPercent(extraRate(x))}
                            </li>
                          )}
                        </ul>
                        <h2 className="mt-name">{nameOf(locale, x)}</h2>
                        <p className="mt-desc">{desc}</p>
                        {x.code === DEFAULT_METHOD && <p className="mt-plus">
                            <Ico id="star" />
                            <span>{L(...MT_CARD.traditionnel.plus)}</span>
                          </p>}
                        {x.code !== DEFAULT_METHOD && plus && (
                          <p className="mt-plus">
                            <Ico id="star" />
                            <span>{plus}</span>
                          </p>
                        )}
                        <div className="mt-acts">
                          {/* الحاسبة بالتقليدي برك (18/12/2026): البلوك يتحسب في «المنزل الاقتصادي السريع» */}
                          <Link className="mt-go" href={`/${locale}${priceDoor(x.code)}`}>
                            {x.code === 'bloc' ? L('شوف الديار بأسوامها', 'Voir les maisons et leurs prix') : L('احسب بيها', 'Calculer avec')}
                            <Ico id="arrow" className="i" />
                          </Link>
                          <Link className="mt-more" href={`/${locale}/methodes/${x.code}`}>
                            {L('تفاصيلها', 'Détails')}
                          </Link>
                        </div>
                      </article>
                    )
                  })}
                  {methods.length === 2 && (
                    <span className="mt-vs" aria-hidden="true">
                      {L('ولّا', 'ou')}
                    </span>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* ============ bloc ou brique (Saif 22/12/2026) ============ */}
          {duo && other?.code === 'bloc' && <BlockVsBrick locale={locale} rate={extraRate(other)} faster={isFaster(other)} />}

          {/* ============ the difference, in dinars ============ */}
          {example.length > 1 && ref && (
            <section className="mt-nums" id="compare" aria-labelledby="mt-nums-title">
              <div className="container">
                <div className="mt-nums-head" data-reveal>
                  <p className="pt-chip">
                    <Ic3d name="coins" size={36} />
                    {L('بالأرقام', 'En chiffres')}
                  </p>
                  <h2 id="mt-nums-title">
                    {same && sameFaster ? (
                      <>
                        {L('نفس السوم، ', 'Même prix, ')}
                        <span className="pt-gold">
                          {L('والبلوك أسرع', 'et les blocs vont plus vite')}
                          <Swoosh />
                        </span>
                      </>
                    ) : (
                      b.compareTitle
                    )}
                  </h2>
                  <p className="mt-nums-lead">
                    {same && sameFaster
                      ? L('حسبنا نفس الدار بالطريقتين: الكلفة طلعت هي بيدها حتى للمليم، والبلوك يربّحك في الوقت.', 'Nous avons calculé la même maison avec les deux méthodes : le coût est identique au millime près, et les blocs vous font gagner du temps.')
                      : L('حسبنا نفس الدار بكلّ طريقة، بنفس الحساب اللي في السيمولاتور.', 'Nous avons calculé la même maison avec chaque méthode, avec le calcul même du simulateur.')}
                  </p>
                </div>

                <div className="mt-cmp" data-reveal>
                  <ul className="mt-case" aria-label={L('المثال اللي حسبناه', 'L’exemple calculé')}>
                    <li>
                      <Ic3d name="house" size={28} />
                      {L('المثال: دار فردية', 'Exemple : maison individuelle')}
                    </li>
                    <li>{L('طابق أرضي', 'Plain-pied')}</li>
                    <li>
                      <bdi dir="ltr">{EXAMPLE_AREA}</bdi>&nbsp;{L('م²', 'm²')}
                    </li>
                    <li>{L('موادّ ويد عاملة', 'Matériaux et main-d’œuvre')}</li>
                    <li>{L('بلا أداءات', 'Hors taxes')}</li>
                  </ul>

                  <div className="mt-tks">
                    {example.map((x) => {
                      const k = mxKind(x.method)
                      const fast = x.method.code !== DEFAULT_METHOD && isFaster(x.method)
                      return (
                        <article key={x.method.code} className={k === 'bloc' ? 'mt-tk mt-tk--bloc' : 'mt-tk'}>
                          <span className="mt-tk-ic" aria-hidden="true">
                            <Ic3d name={MT_CARD[k].icon} size={56} />
                          </span>
                          <h3>{shortOf(x.method)}</h3>
                          {designed(x.method.code) && <p className="mt-tk-s">{L(...MT_CARD[x.method.code].sub)}</p>}
                          <p className="mt-tk-l">{L('الكلفة بلا تشطيبات', 'Coût hors finitions')}</p>
                          <p className="mt-tk-v">
                            <bdi dir="ltr">{nb3(totalOf(x))}</bdi>
                            <small>{cur}</small>
                          </p>
                          <Words n={totalOf(x)} locale={locale} />
                          {x.method.discount_rate > 0 && (
                            <p className="mt-tk-t">
                              <span>{b.cheaper}</span>
                              <b className="mt-pace mt-pace--fast">{formatPercent(x.method.discount_rate)}</b>
                            </p>
                          )}
                          {extraRate(x.method) > 0 && totalOf(x) > totalOf(ref) && (
                            <>
                              <p className="mt-tk-t">
                                <span>{b.difference}</span>
                                <b className="mt-pace">
                                  <bdi dir="ltr">+{nb3(totalOf(x) - totalOf(ref))}</bdi>&nbsp;{cur}
                                </b>
                              </p>
                              <Words n={totalOf(x) - totalOf(ref)} locale={locale} />
                            </>
                          )}
                          {x.run.saving > 0 && (
                            <>
                              <p className="mt-tk-t">
                                <span>{b.saving}</span>
                                <b className="mt-pace mt-pace--fast">
                                  <bdi dir="ltr">{nb3(x.run.saving)}</bdi>&nbsp;{cur}
                                </b>
                              </p>
                              <Words n={x.run.saving} locale={locale} />
                            </>
                          )}
                          <p className="mt-tk-t">
                            <span>{b.time}</span>
                            <b className={fast ? 'mt-pace mt-pace--fast' : 'mt-pace'}>
                              {fast && <Ic3d name="stopwatch" size={32} />}
                              {paceOf(x.method)}
                            </b>
                          </p>
                        </article>
                      )
                    })}
                    {same && example.length === 2 && (
                      <p className="mt-eq" aria-hidden="true">
                        <b>=</b>
                        <span>{L('نفس السوم', 'Même prix')}</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-split">
                    <p className="mt-split-h">
                      <b>{L('منين يتكوّن المبلغ؟', 'De quoi se compose le montant ?')}</b>
                      <span>{same ? L('نفس التقسيم في الطريقتين', 'La même répartition pour les deux méthodes') : `${L('بالطريقة المرجعية:', 'Méthode de référence :')} ${nameOf(locale, ref.method)}`}</span>
                    </p>
                    <div
                      className="mt-parts"
                      role="img"
                      style={v({ '--pa': `${pa.toFixed(2)}fr`, '--pb': `${(100 - pa).toFixed(2)}fr`, '--na': na, '--nb': 100 - na, '--nb0': na + 1 })}
                      aria-label={L(
                        `الأشغال الكبرى ${nb3(gros)} د.ت، يعني ${pct(na)} من المجموع. الأشغال الثانوية ${nb3(second)} د.ت، يعني ${pct(100 - na)}.`,
                        `Gros œuvre ${nb3(gros)} DT, soit ${pct(na)} du total. Second œuvre ${nb3(second)} DT, soit ${pct(100 - na)}.`
                      )}
                    >
                      <div className="mt-part mt-part--a">
                        <span className="mt-blk">{pct(na)}</span>
                        <p className="mt-lgd">
                          <i className="mt-sw" />
                          <span>
                            <b>{L('الأشغال الكبرى', 'Gros œuvre')}</b>
                            <small>{L('أساسات، هيكل وسقف', 'Fondations, structure et plancher')}</small>
                            <span className="mt-lgd-v">
                              <bdi dir="ltr">{nb3(gros)}</bdi> <small>{cur}</small>
                            </span>
                            <Words n={gros} locale={locale} />
                          </span>
                        </p>
                      </div>
                      <div className="mt-part mt-part--b">
                        <span className="mt-blk">{pct(100 - na)}</span>
                        <p className="mt-lgd">
                          <i className="mt-sw" />
                          <span>
                            <b>{L('الأشغال الثانوية', 'Second œuvre')}</b>
                            <small>{L('الشبكات، اللّياسة والتجهيز', 'Réseaux, enduits et équipements')}</small>
                            <span className="mt-lgd-v">
                              <bdi dir="ltr">{nb3(second)}</bdi> <small>{cur}</small>
                            </span>
                            <Words n={second} locale={locale} />
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* «النسبة على الأشغال الكبرى وحدها»: تبان كان فمّا نسبة */}
                  {discounted && <p className="mt-applies">{b.applies}</p>}

                  <div className="mt-finish">
                    <span className="mt-finish-ic" aria-hidden="true">
                      <Ic3d name="paint" size={48} />
                    </span>
                    <p>
                      <b>{L('التشطيبات برّا الحساب.', 'Les finitions ne sont pas comptées.')}</b> {L('أبواب، دهن، كوجينة، صحّي… سومها يتبع اختياراتك انت.', 'Portes, peinture, cuisine, sanitaires… leur prix dépend de vos choix.')}
                    </p>
                    <Link className="mt-btn mt-btn--dark" href={`/${locale}/choix`}>
                      <span>{L('اختار شنوّة تحبّ في دارك', 'Choisir ce que j’aime chez moi')}</span>
                      {go('mt-btn-ar')}
                    </Link>
                  </div>

                  <div className="sr-only">
                    <table>
                      <caption>
                        {L(
                          `مقارنة الكلفة والمدّة بين طرق البناء، لدار فردية بطابق أرضي مساحتها ${EXAMPLE_AREA} م²، بالموادّ واليد العاملة وبلا الأداءات`,
                          `Comparaison du coût et du délai entre les méthodes, pour une maison individuelle de plain-pied de ${EXAMPLE_AREA} m², matériaux et main-d’œuvre compris, hors taxes`
                        )}
                      </caption>
                      <thead>
                        <tr>
                          <td></td>
                          {example.map((x) => (
                            <th key={x.method.code} scope="col">
                              {shortOf(x.method)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th scope="row">{t.sim.grosOeuvre}</th>
                          {example.map((x) => (
                            <td key={x.method.code}>
                              {nb3(x.run.result.gros_oeuvre)} {cur}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <th scope="row">{t.sim.secondOeuvre}</th>
                          {example.map((x) => (
                            <td key={x.method.code}>
                              {nb3(x.run.result.second_oeuvre)} {cur}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <th scope="row">{L('المجموع بلا تشطيبات', 'Total hors finitions')}</th>
                          {example.map((x) => (
                            <td key={x.method.code}>
                              {nb3(totalOf(x))} {cur}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <th scope="row">{t.sim.finitions}</th>
                          {example.map((x) => (
                            <td key={x.method.code}>{b.byChoices}</td>
                          ))}
                        </tr>
                        <tr>
                          <th scope="row">{b.time}</th>
                          {example.map((x) => (
                            <td key={x.method.code}>{paceOf(x.method)}</td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ============ next step ============ */}
          <section className="mt-next" aria-labelledby="mt-next-title">
            <div className="container">
              <div className="mt-next-card" data-reveal>
                <span className="mt-next-ic" aria-hidden="true">
                  <Ic3d name="calculator" size={80} />
                </span>
                <div className="mt-next-txt">
                  <h2 id="mt-next-title">{L('قدّاش تتكلّف دارك انت؟', 'Combien coûterait votre maison ?')}</h2>
                  <p>{L('حطّ المساحة والطوابق في السيمولاتور، وفي خطوة الهيكل اختار الطريقة.', 'Indiquez la surface et les étages dans le simulateur, puis choisissez la méthode à l’étape de la structure.')}</p>
                </div>
                <div className="mt-next-acts">
                  <Link className="mt-btn mt-btn--yellow magnetic" href={`/${locale}/simulateur?kind=construction`}>
                    <span>{L('احسب كلفة دارك', 'Calculer le coût de ma maison')}</span>
                    {go('mt-btn-ar')}
                  </Link>
                  <Link className="mt-btn mt-btn--ghost" href={`/${locale}/commencer`}>
                    {L('ابدأ مشروعك', 'Démarrer mon projet')}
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
