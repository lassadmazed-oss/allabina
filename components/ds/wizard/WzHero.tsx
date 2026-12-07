import Link from 'next/link'
import type { ReactNode } from 'react'
import { Ic3d, Ico, v } from '@/components/ds/parts'

/**
 * واجهة المعالجين (simulateur.html و devis.html في التصميم، 07/12/2026): مراحل الطلب فوق (`st-steps wz-steps`) — اللي
 * فاتت ذهبية بعلامة وترجعلها بضغطة، الحالية صفراء تنبض، والجاية رمادية — ثمّ كبسولة المشروع (`wz-chip`) والعنوان.
 *
 * كلّ مرحلة: رابط (`href`)، ولّا زرّ يبعث نموذج في الصفحة (`form`، مثلاً «التشطيبات» تمشي بداره للكاتالوج)، ولّا زرّ مسكّر.
 */
export type WzStep = { key: string; label: string; state: 'done' | 'on' | 'todo'; href?: string | null; form?: string | null; onClick?: (() => void) | null }

function StepBody({ n, label }: { n: number; label: string }) {
  return (
    <>
      <b>
        <em>{n}</em>
        <Ico id="check" className="i" />
      </b>
      <span>{label}</span>
    </>
  )
}

export function WzSteps({ steps, label }: { steps: WzStep[]; label: string }) {
  return (
    <ol className="st-steps wz-steps" aria-label={label} data-up="">
      {steps.map((s, i) => (
        <li key={s.key} className={s.state === 'done' ? 'is-done' : s.state === 'on' ? 'is-on' : undefined} data-v={s.key} aria-current={s.state === 'on' ? 'step' : undefined}>
          {s.state !== 'on' && s.href ? (
            <Link className="wz-step" href={s.href}>
              <StepBody n={i + 1} label={s.label} />
            </Link>
          ) : s.state !== 'on' && s.onClick ? (
            <button className="wz-step" type="button" onClick={s.onClick}>
              <StepBody n={i + 1} label={s.label} />
            </button>
          ) : s.state !== 'on' && s.form ? (
            <button className="wz-step" type="submit" form={s.form}>
              <StepBody n={i + 1} label={s.label} />
            </button>
          ) : (
            <button className="wz-step" type="button" disabled>
              <StepBody n={i + 1} label={s.label} />
            </button>
          )}
        </li>
      ))}
    </ol>
  )
}

export function WzHero({ steps, stepsLabel, chipIcon, chipSize = 36, chip, chipTag, title, titleId = 'wz-title' }: { steps: WzStep[]; stepsLabel: string; chipIcon: string; chipSize?: number; chip: ReactNode; chipTag?: ReactNode; title: ReactNode; titleId?: string }) {
  return (
    <section className="st-hero wz-hero" aria-labelledby={titleId} data-animate="">
      <div className="container">
        <WzSteps steps={steps} label={stepsLabel} />
        <p className="wz-chip" data-up="" style={v({ '--d': '.05s' })}>
          <span className="wz-chip-ic">
            <Ic3d name={chipIcon} size={chipSize} eager />
          </span>
          <span data-kind-name="">{chip}</span>
          {chipTag && <small>{chipTag}</small>}
        </p>
        <h1 id={titleId} data-up="" style={v({ '--d': '.1s' })}>
          {title}
        </h1>
      </div>
    </section>
  )
}
