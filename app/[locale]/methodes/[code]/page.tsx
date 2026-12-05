import Link from 'next/link'
import { notFound } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import { Pill, btnGhost, btnGold, tdCls } from '@/components/ui'
import { dimensionsCm, isSameCost } from '@/lib/construction'
import StoryCard from '@/components/StoryCard'
import { formatDate, formatNumber, formatPercent, formatQuantity, isolateNumbers, ltr } from '@/lib/format'
import { CODE_PATTERN } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicMethodDetail, publicStoriesByMethod } from '@/lib/public-cache'
import { methodDescription, pageSeo } from '@/lib/seo'
import { textIn } from '@/lib/french-text'
import DirArrow from '@/components/DirArrow'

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

/**
 * طريقة بناء بتفاصيلها — «المصنّعين … جيبهم، وثائقهم الفنّية وتاريخهم» (19/11/2026).
 *
 * ما يُعرض منقول من الموقع القديم بقاعدته: كلّ رقم هو رقم مصنّع بعينه في وثيقة بعينها، ومرجعها
 * مكتوب بجانبه. المنصّة تعرض؛ المهندس يقرّر في كلّ مشروع. وعرضٌ لم تكتمل وثائقه لا يظهر.
 */
export default async function MethodPage({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale: rawLocale, code } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const b = t.build
  if (!CODE_PATTERN.test(code)) notFound()
  const [detail, stories] = await Promise.all([publicMethodDetail(code), publicStoriesByMethod(code)])
  if (!detail) notFound()
  const { method, history, constraints, offerings } = detail

  const principle = locale === 'fr' ? method.principle_fr : method.principle_ar
  const timeNote = locale === 'fr' ? method.time_note_fr : method.time_note_ar
  const series = (list: number[] | undefined) => (list && list.length > 0 ? `${list.map((n) => formatNumber(n)).join(' · ')} ${b.cm}` : null)
  const facts: [string, string][] = (
    [
      [b.fire, constraints.fire_resistance_hours ? `${formatNumber(constraints.fire_resistance_hours)} ${b.hours}` : null],
      [b.fireClass, constraints.fire_reaction_class ? ltr(constraints.fire_reaction_class) : null],
      [b.bearing, series(constraints.load_bearing_series_cm)],
      [b.partition, series(constraints.partition_series_cm)],
      [b.stiffener, constraints.raidisseur_spacing_m ? `${formatQuantity(constraints.raidisseur_spacing_m)} ${b.meter}` : null],
      [b.render, constraints.enduit_exterieur_mm ? `${formatNumber(constraints.enduit_exterieur_mm)} ${b.mm}` : null],
      [b.standards, constraints.standards && constraints.standards.length > 0 ? constraints.standards.map((s) => ltr(s)).join(' · ') : null],
    ] as [string, string | null][]
  ).filter((f): f is [string, string] => f[1] !== null)
  const makers = offerings.filter((o) => o.manufacturer)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path={`/methodes/${method.code}`} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        <Link href={`/${locale}/methodes`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          <DirArrow /> {b.title}
        </Link>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {method.discount_rate > 0 && (
            <Pill tone="gold">
              {b.cheaper} {formatPercent(method.discount_rate)}
            </Pill>
          )}
          {isSameCost(method) && <Pill tone="gold">{b.sameCost}</Pill>}
          {(method.duration_gain_rate !== null || timeNote) && <Pill tone="green">{method.duration_gain_rate !== null ? `${b.fasterBy} ${formatPercent(method.duration_gain_rate)}` : b.faster}</Pill>}
        </div>
        <h1 className="display mt-2 text-3xl font-extrabold text-brand sm:text-4xl">{nameOf(locale, method)}</h1>
        <p className="mt-3 max-w-3xl text-base leading-8 text-ink">{locale === 'fr' ? method.summary_fr : method.summary_ar}</p>
        {timeNote && <p className="mt-1 text-sm leading-7 text-ok">{timeNote}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={`/${locale}/simulateur?method=${method.code}`} className={`${btnGold} min-h-12 px-6 text-base`}>
            {b.simulate}
          </Link>
          <Link href={`/${locale}/methodes#compare`} className={`${btnGhost} min-h-12 px-6 text-base`}>
            {b.compare}
          </Link>
        </div>

        {principle && (
          <section className="mt-8">
            <h2 className="display text-lg font-bold text-brand">{b.principle}</h2>
            <p className="mt-2 max-w-3xl text-sm leading-8 whitespace-pre-line text-ink-soft">{principle}</p>
          </section>
        )}

        {/* العرض الحقيقي: حضائر بُنيت بهذه الطريقة، بصورها مرحلةً مرحلة */}
        <section id="demo" className="mt-8">
          <h2 className="display text-xl font-bold text-brand">{b.storiesTitle}</h2>
          <p className="mt-1 text-sm text-ink-soft">{b.storiesLede}</p>
          {stories.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3 text-sm text-muted">{b.storiesEmpty}</p>
          ) : (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {stories.map((s) => (
                <StoryCard key={s.project_id} story={s} locale={locale} t={t} />
              ))}
            </div>
          )}
        </section>

        {/* ── من أين جاءت: كلّ محطّة بمرجعها ── */}
        {history.length > 0 && (
          <section id="history" className="mt-8">
            <h2 className="display text-lg font-bold text-brand">{b.history}</h2>
            <ol className="mt-3 grid gap-4">
              {history.map((h, i) => (
                <li key={i} className="border-s-2 border-gold-light ps-4">
                  <p className="num text-sm font-extrabold text-gold">{/* «1975–2024» كان يبان «2024–1975» (أوديت 05/12/2026) */}{isolateNumbers(locale === 'fr' ? (h.year_fr ?? h.year) : h.year)}</p>
                  <p className="mt-1 text-sm leading-7 text-ink-soft">{locale === 'fr' ? (h.fr ?? h.ar) : h.ar}</p>
                  {h.src && (
                    <p className="mt-1 text-xs text-faint">
                      {b.source}: <span dir="ltr">{h.src}</span>
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        {facts.length > 0 && (
          <section id="technical" className="mt-8">
            <h2 className="display text-lg font-bold text-brand">{b.technical}</h2>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {facts.map(([label, value]) => (
                <div key={label} className="rounded-xl border border-line bg-surface px-4 py-3">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="num mt-0.5 text-sm font-bold text-brand">{value}</dd>
                </div>
              ))}
            </dl>
            {(locale === 'fr' ? constraints.excluded_reason_fr : constraints.excluded_reason_ar) && (
              <p className="mt-3 text-xs leading-6 text-ink-soft">{locale === 'fr' ? constraints.excluded_reason_fr : constraints.excluded_reason_ar}</p>
            )}
          </section>
        )}

        {/* ── المصنّعون، وثائقهم وعناصرهم ── */}
        {makers.length > 0 && (
          <section id="makers" className="mt-8">
            <h2 className="display text-lg font-bold text-brand">{b.makers}</h2>
            <p className="mt-1 text-xs leading-6 text-muted">{b.engineerNote}</p>
            <div className="mt-3 grid gap-4">
              {makers.map((o) => (
                <article key={o.id} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="display text-base font-bold text-brand">
                      {b.scopes[o.element_scope]} — {nameOf(locale, o.manufacturer)}
                    </h3>
                    <span className="text-xs text-muted">
                      {nameOf(locale, o.manufacturer?.governorates)}
                      {o.manufacturer?.website && (
                        <>
                          {' · '}
                          <a href={o.manufacturer.website} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="font-semibold text-brand underline underline-offset-4">
                            {o.manufacturer.website.replace(/^https?:\/\//, '')}
                          </a>
                        </>
                      )}
                    </span>
                  </div>

                  {o.documents.length > 0 && (
                    <ul className="mt-3 grid gap-2">
                      {o.documents.map((d) => (
                        <li key={d.id} className="rounded-lg bg-canvas px-3 py-2 text-sm">
                          <span className="font-semibold text-ink">{(b.docKinds as Record<string, string>)[d.doc_kind] ?? d.doc_kind}</span>
                          {d.ref_code && (
                            <span dir="ltr" className="ms-2 font-mono text-xs text-brand">
                              {d.ref_code}
                            </span>
                          )}
                          <span dir="ltr" className="block text-xs text-ink-soft">
                            {d.title}
                          </span>
                          {d.issued_on && (
                            <span className="block text-xs text-faint">
                              {b.issued} {formatDate(d.issued_on)}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {o.components.length > 0 && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-brand">
                        {b.catalogue} <span className="num text-gold">{formatNumber(o.components.length)}</span>
                      </summary>
                      <div className="table-wrap mt-2">
                        <table>
                          <thead>
                            <tr>
                              <th className="ui-th">{b.ref}</th>
                              <th className="ui-th">{b.element}</th>
                              <th className="ui-th">{b.dims}</th>
                              <th className="ui-th">{b.role}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {o.components.map((c) => (
                              <tr key={c.id}>
                                <td className={`${tdCls} font-mono text-xs`} dir="ltr">
                                  {c.ref_fabricant}
                                </td>
                                <td className="ui-td">
                                  {textIn(locale, c.name_ar, c.name_fr)}
                                  {c.is_load_bearing && <span className="ms-2 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand">{b.bearingYes}</span>}
                                </td>
                                <td className={`${tdCls} num`}>{dimensionsCm(c) ? ltr(dimensionsCm(c)) : '—'}</td>
                                <td className={`${tdCls} text-xs text-ink-soft`}>{(locale === 'fr' ? c.role_fr || c.role_ar : c.role_ar) ?? '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}

                  {o.spans.length > 0 && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-brand">{b.spans}</summary>
                      <div className="table-wrap mt-2">
                        <table>
                          <thead>
                            <tr>
                              <th className="ui-th">{b.usage}</th>
                              <th className="ui-th">{b.load}</th>
                              <th className="ui-th">{b.assembly}</th>
                              <th className="ui-th">{b.span}</th>
                              <th className="ui-th">{b.reinforcement}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {o.spans.map((s) => (
                              <tr key={s.id}>
                                <td className="ui-td">{textIn(locale, s.usage_ar, s.usage_fr)}</td>
                                <td className={`${tdCls} num`}>{ltr(`${formatQuantityPlain(s.load_kn_m2)} kN/m²`)}</td>
                                <td className={`${tdCls} num`}>{ltr(s.assembly_code)}</td>
                                <td className={`${tdCls} num font-bold`}>
                                  {formatQuantity(s.span_max_m)} {b.meter}
                                </td>
                                <td className={`${tdCls} num`}>{s.reinforcement ? ltr(s.reinforcement) : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}

                  {o.rules.length > 0 && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-brand">{b.rules}</summary>
                      <ul className="mt-2 grid gap-1.5 text-sm">
                        {o.rules.map((r) => (
                          <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-lg bg-canvas px-3 py-2">
                            <span className="text-ink-soft">
                              {/* القاعدة باسمها لا برمزها؛ رمزٌ غير معروف يُعرض كما هو */}
                              <span className="font-semibold text-ink">{(b.ruleKeys as Record<string, string>)[r.rule_key] ?? r.rule_key}</span>
                              {r.variant && (
                                <span className="ms-2 text-xs text-muted">
                                  {b.thickness} <span className="num">{ltr(r.variant)}</span> {b.cm}
                                </span>
                              )}
                              {(locale === 'fr' ? r.condition_fr : r.condition_ar) && <span className="ms-2 text-xs text-faint">{locale === 'fr' ? r.condition_fr : r.condition_ar}</span>}
                            </span>
                            <span className="num font-bold text-ink">
                              {formatQuantity(r.value)} <span className="text-xs font-normal text-muted">{textIn(locale, r.unit_ar, r.unit_fr)}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        {/* «النسبة على الأشغال الكبرى وحدها»: كان عند الطريقة هاذي نسبة برك (البلوك نفس الكلفة من 05/12/2026) */}
        {method.discount_rate > 0 && <p className="mt-8 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{b.applies}</p>}
      </main>
    </div>
  )
}

/** «1,5» بلا عزل اتّجاهي: يُعزل مع وحدته اللاتينية كلّها في مقطع واحد */
const formatQuantityPlain = (v: number): string => String(v).replace('.', ',')
