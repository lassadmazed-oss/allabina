import { FLOW_STEPS, stepNumber, type FlowExit, type FlowStep } from './flow'

/**
 * V4 (agent 4): the partner's 5 steps on one board row: five short bars, the done ones ink, the current one yellow, and
 * the step's name. Out of the flow (postponed, refused, rejected, suspended): grey bars and the reason.
 * The partner file uses the kit's full <Steps>.
 */
export default function FlowDots({
  step,
  exit,
  words,
}: {
  step: FlowStep | null
  exit: FlowExit | null
  words: { label: string; steps: Record<FlowStep, string>; exits: Record<FlowExit, string> }
}) {
  const n = step ? stepNumber(step) : 0
  const text = exit ? words.exits[exit] : step ? words.steps[step] : ''
  return (
    <span className={`aa-dots${exit ? ' aa-dots--out' : ''}`} title={`${words.label}: ${text}`}>
      <span className="aa-dots-bars" aria-hidden="true">
        {FLOW_STEPS.map((s, i) => (
          <i key={s} className={i + 1 < n ? 'is-done' : i + 1 === n ? 'is-now' : undefined} />
        ))}
      </span>
      <span className="aa-dots-txt">{text}</span>
    </span>
  )
}
