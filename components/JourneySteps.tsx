import Link from 'next/link'
import { ltr } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import type { JourneyStep } from '@/lib/journey'

/**
 * شريط خطوات «ابدأ مشروعك» — مسار واحد (صاحب المشروع، 21/11/2026): نفس الشريط في «ابدأ مشروعك»،
 * في المحاكي، وفي الكاتالوج. الخطوة المفتوحة معلَّمة، ما فات مذهَّب ويُرجع إليه بضغطة، وما هو آتٍ رمادي.
 * على الهاتف الخمس في سطر واحد (حشو أصغر).
 * `scroll-mt-20`: النماذج تفتح عليه («#sim-steps») تحت الرأس الثابت، والنتيجة تحته مباشرة.
 */
export default function JourneySteps({
  t,
  steps,
  current,
  hrefs = {},
  id = 'journey-steps',
  className = 'mt-3',
}: {
  t: Dict
  steps: readonly JourneyStep[]
  current: JourneyStep
  /** الخطوات التي يُرجع إليها (أو يُتقدَّم إليها) بضغطة */
  hrefs?: Partial<Record<JourneyStep, string | null>>
  id?: string
  className?: string
}) {
  const at = steps.indexOf(current)
  return (
    <ol id={id} aria-label={t.journey.stepsLabel} className={`${className} flex scroll-mt-20 flex-wrap items-center gap-1 text-[11px] font-semibold sm:gap-1.5 sm:text-xs`}>
      {steps.map((step, i) => {
        const on = i === at
        const href = on ? null : (hrefs[step] ?? null)
        const tone = on ? 'border-brand bg-brand text-white' : i < at ? 'border-gold-light bg-gold-soft text-brand-deep' : 'border-line bg-surface text-muted'
        // الحشو على الهاتف محسوب: الخمس («… التشطيبات، ابعثلنا») في سطر واحد حتّى في عرض 360
        const cls = `inline-flex min-h-11 items-center gap-0.5 rounded-full border px-1.5 sm:min-h-8 sm:gap-1 sm:px-3 ${tone}`
        const body = (
          <>
            <span className="num">{ltr(String(i + 1))}</span> {t.journey.steps[step]}
          </>
        )
        return (
          <li key={step} aria-current={on ? 'step' : undefined}>
            {href ? (
              <Link href={href} className={`${cls} hover:border-brand hover:text-brand`}>
                {body}
              </Link>
            ) : (
              <span className={cls}>{body}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
