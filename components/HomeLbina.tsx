import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon from '@/components/Icon'
import { btnGold } from '@/components/ui'
import '@/styles/v4/home-legacy.css'
import '@/styles/v4/sim-legacy.css'
import { formatNumber } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { LBINA_STAGES, checkpointCount, lbinaPlan, stageNo, type LbinaParams } from '@/lib/lbina'
import { labelOf, tpl } from '@/lib/lbina-text'

/**
 * بلوك برنامج «لبنة بلبنة» في الصفحة الرئيسية (05/12/2026، «زيد بلوك للبرنامج في الصفحة الرئيسية»): تحت «مراحل
 * الأشغال»، بنفس الفحمي والأصفر. جملتو وشرحو هوما متاع ملفّو (20.html)، والأرقام من إعداد الإدارة: عدد المحطّات،
 * والمثال = الحالة اللي تتحلّ بيها حاسبة «حسب جيبك» (المساحة الأصلية، أوّل مستوى، الفلوس الأصلية) — يعني اللي
 * يضغط يلقى نفس الأرقام في الصفحة.
 *
 * الحيط: 20 لبنة مرصوفة من تحت لفوق، المموّلة بالأصفر والجاية معبّية بنسبتها. زينة برك (aria-hidden): الجملة تحتو
 * تقول نفس الحاجة بالكلام. بلا تصاور وبلا JavaScript: الصفحة الرئيسية ما تثقالش.
 */
export default function HomeLbina({ locale, t, params }: { locale: Locale; t: Dict; params: LbinaParams }) {
  const h = t.lbina.home
  const standing = params.standings[0]
  const plan = lbinaPlan(params, { area: params.defaultArea, rate: standing.rate, cash: params.cash.start, monthly: params.monthly.start })
  // كلّ رقم يتعبّى في جملة يجي معزول من formatNumber: ما ينقلبش وسط العربي
  const base = { stages: formatNumber(LBINA_STAGES), stops: formatNumber(checkpointCount(params.stages)) }
  const page = `/${locale}/brique-par-brique`
  // أربع صفوف بخمس لبنات: الصفّ الأوّل (1–5) يتحطّ لوطة — الحيط يتبنى من تحت (column-reverse في الـ CSS)
  const rows = [0, 1, 2, 3].map((row) => params.stages.slice(row * 5, row * 5 + 5))
  const partial = plan.next && plan.next.pct > 0 ? plan.next : null

  return (
    <section id="home-lbina" aria-labelledby="home-lbina-title" className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12">
      <div className="home-lbina sim-dark">
        <div className="min-w-0">
          <p className="lbina-eyebrow">
            <Icon name="bricks" className="size-4 shrink-0" />
            {h.eyebrow}
          </p>
          <h2 id="home-lbina-title" className="display mt-4 text-2xl leading-tight font-extrabold text-white sm:text-3xl lg:text-4xl">
            {tpl(h.title)} <span className="hero-hl block">{h.titleHl}</span>
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-7 text-white/80 sm:text-base sm:leading-8">{tpl(t.lbina.lede, base)}</p>
          <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap">
            <Link id="home-lbina-cta" href={`${page}#pocket-config`} className={`${btnGold} min-h-12 gap-2`}>
              <Icon name="calc" className="size-5" />
              {h.cta}
            </Link>
            <Link id="home-lbina-stages" href={`${page}#roadmap-20`} className="lbina-btn-dark">
              <Icon name="layers" className="size-5" />
              {tpl(h.ctaStages, base)}
            </Link>
          </div>
        </div>

        <div className="home-lbina-side">
          <div className="home-lbina-wall" aria-hidden="true">
            {rows.map((row, r) => (
              <div key={r} className="home-lbina-row">
                {row.map((s) => {
                  const state = s.id <= plan.unlocked ? 'is-funded' : partial?.stage === s.id ? 'is-partial' : ''
                  return (
                    <span
                      key={s.id}
                      className={`home-lbina-brick ${state}${s.checkpoint ? ' is-stop' : ''}`}
                      style={state === 'is-partial' && partial ? ({ '--fill': `${Math.min(100, Math.max(0, partial.pct))}%` } as React.CSSProperties) : undefined}
                    >
                      {stageNo(s.id)}
                    </span>
                  )
                })}
              </div>
            ))}
          </div>
          {plan.unlocked > 0 && (
            <p id="home-lbina-example" className="mt-4 text-sm leading-7 font-bold text-white">
              {tpl(h.example, { ...base, cash: formatNumber(plan.cash), n: formatNumber(plan.unlocked) })}
              <AmountWords amount={plan.cash} locale={locale} className="font-normal text-white/65" />
            </p>
          )}
          <p className="text-xs leading-6 text-white/65">{tpl(h.exampleModel, { area: formatNumber(plan.area), standing: labelOf(standing, locale) })}</p>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-6 text-white/80">
            <li className="flex items-center gap-1.5">
              <span className="home-lbina-key is-funded" aria-hidden="true" />
              {h.legendFunded}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="home-lbina-key is-stop" aria-hidden="true" />
              {tpl(h.legendStop, base)}
            </li>
          </ul>
        </div>
      </div>
    </section>
  )
}
