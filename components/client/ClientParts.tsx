import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Ai } from '@/components/espaces/Ai'
import { COMPANY, companyPhoneLabel } from '@/lib/company'
import { paidShare, type StageView, type Statement } from '@/lib/client-space-calc'
import type { ClientProject, ProjectLead } from '@/lib/client-space'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import type { Phase } from '@/lib/site-queries'

/**
 * قطع فضاء الحريف (07/12/2026، «استوديو التصميم» C1 · C3): الأرقام الثلاثة، شريط المراحل، كشف الدفعات، ومسؤول
 * المشروع. كلّ مبلغ تحتو بالحروف.
 *
 * Compact (owner, 08/12/2026: «show more on the screen without scrolling»): the three figures in one box, the stages
 * as one bar with the current one named (all of them fold), the payments fold behind one line, the project lead on one
 * row. Styles: styles/v4/client-space.css («صور الورشة»).
 */

/** C1: الميزانية المتّفق عليها · المدفوع إلى اليوم · نسبة التقدّم */
export function ClientKpis({ project, paid, progress, locale, t }: { project: ClientProject; paid: number; progress: number; locale: Locale; t: Dict }) {
  const d = t.clientSpace
  const share = paidShare(paid, project.contractTtc)
  return (
    <div id="client-kpis" className="cx-box cx-kpis">
      <div className="cx-kpi is-budget">
        <small>{d.budget}</small>
        {project.contractTtc !== null ? (
          <>
            <b id="kpi-budget" className="num">
              {formatMoney(project.contractTtc, locale)}
            </b>
            <AmountWords amount={project.contractTtc} locale={locale} className="cx-words" />
          </>
        ) : (
          <b className="num">—</b>
        )}
        <span className={`cx-state ${project.contractSignedOn ? 'is-accepted' : 'is-sent'}`}>{project.contractSignedOn ? d.contractOn : d.contractNone}</span>
      </div>
      <div className="cx-kpi">
        <small>{d.paid}</small>
        <b id="kpi-paid" className="num">
          {formatMoney(paid, locale)}
        </b>
        <AmountWords amount={paid} locale={locale} className="cx-words" />
        <span className={`cx-state ${paid > 0 ? 'is-accepted' : 'is-sent'}`}>{paid > 0 ? (share !== null ? fill(d.paidShare, { n: share }) : d.paid) : d.paidNone}</span>
      </div>
      <div className="cx-kpi">
        <small>{d.progress}</small>
        <b id="kpi-progress" className="num">
          {ltr(`${progress}%`)}
        </b>
        <span className="cx-bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={d.progress}>
          <span style={{ width: `${progress}%` }} />
        </span>
      </div>
    </div>
  )
}

/** شريط المراحل: one segment per stage (done ink, current gold, next grey), the current one named; all of them fold */
export function StageStrip({ stages, locale, t }: { stages: StageView<Phase>[]; locale: Locale; t: Dict }) {
  const d = t.clientSpace
  if (stages.length === 0) return null
  const at = stages.findIndex((s) => s.state === 'current')
  const now = at >= 0 ? stages[at] : stages[stages.length - 1]
  const n = at >= 0 ? at + 1 : stages.length
  return (
    <div id="client-stages" className="cx-stages">
      <p className="cx-stage-now">
        <span className="cx-fold-n num" dir="ltr">
          {formatNumber(n)}/{formatNumber(stages.length)}
        </span>
        <b>{nameOf(locale, now)}</b>
        <span className={`cx-state ${now.state === 'done' ? 'is-accepted' : 'is-sent'}`}>
          {d.stageStates[now.state]}
          {now.state === 'current' && now.progress > 0 && <span className="num">{ltr(`${now.progress}%`)}</span>}
        </span>
      </p>
      <ol className="cx-segs" aria-label={d.stagesTitle} style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map((s) => (
          <li key={s.code} data-stage={s.state} className={`is-${s.state}`} aria-current={s.state === 'current' ? 'step' : undefined}>
            <span>
              {nameOf(locale, s)} · {d.stageStates[s.state]}
            </span>
          </li>
        ))}
      </ol>
      <details className="cx-meet">
        <summary>
          {d.stagesTitle} <span className="num">({formatNumber(stages.length)})</span>
        </summary>
        <ol className="cx-stage-list">
          {stages.map((s, i) => (
            <li key={s.code} className={`is-${s.state}`}>
              <span className="num">{ltr(String(i + 1))}</span>
              <b>{nameOf(locale, s)}</b>
              <small>
                {d.stageStates[s.state]}
                {s.state === 'current' && s.progress > 0 && <span className="num"> {ltr(`${s.progress}%`)}</span>}
              </small>
            </li>
          ))}
        </ol>
      </details>
    </div>
  )
}

/** C3: كشف الدفعات — كلّ قسط، المدفوع منه، والباقي؛ ثمّ المجاميع. Folded behind one line. */
export function PaymentsStatement({ statement, locale, t }: { statement: Statement; locale: Locale; t: Dict }) {
  const d = t.clientSpace
  const money = (v: number) => (
    <>
      <b className="num">{formatMoney(v, locale)}</b>
      <AmountWords amount={v} locale={locale} className="cx-words" />
    </>
  )
  const count = statement.lines.length + statement.loose.length
  return (
    <details className="cx-fold" id="client-statement-fold">
      <summary>
        <Ai name="wallet" size={26} />
        <b>{d.statementTitle}</b>
        {count > 0 && <span className="cx-fold-n num">{formatNumber(count)}</span>}
      </summary>
      <div id="client-statement" className="cx-fold-in">
        {count === 0 ? (
          <p className="cx-dquiet">{d.noInstallments}</p>
        ) : (
          <ol className="cx-pays">
            {statement.lines.map((l) => (
              <li key={l.id} data-installment={l.state}>
                <p className="cx-pay-what">
                  <b>{l.label}</b>
                  <small>
                    {l.due_date ? <span className="num">{formatDate(l.due_date)}</span> : null}
                    <span className={`cx-state ${l.state === 'paid' ? 'is-accepted' : l.state === 'partial' ? 'is-sent' : 'is-open'}`}>{d.payState[l.state]}</span>
                  </small>
                </p>
                <div>
                  <small>{d.colAmount}</small>
                  {money(l.amount)}
                </div>
                <div>
                  <small>{d.colPaid}</small>
                  {money(l.paid)}
                </div>
                <div>
                  <small>{d.colRest}</small>
                  {money(l.rest)}
                </div>
              </li>
            ))}
            {statement.loose.map((p) => (
              <li key={p.id} className="is-loose">
                <p className="cx-pay-what">
                  <b>{d.loose}</b>
                  <small>
                    <span className="num">{formatDate(p.paid_on)}</span> · {(d.methods as Record<string, string>)[p.method] ?? p.method}
                  </small>
                </p>
                <div>{money(p.amount)}</div>
              </li>
            ))}
          </ol>
        )}
        <dl className="cx-pay-totals">
          {/* «المتّفق عليه» is the sum of the installments: shown once there are some (the contract is in the box above) */}
          {statement.lines.length > 0 && (
            <div>
              <dt>{d.totalAgreed}</dt>
              <dd>{money(statement.agreed)}</dd>
            </div>
          )}
          <div className="is-paid">
            <dt>{d.totalPaid}</dt>
            <dd>{money(statement.paid)}</dd>
          </div>
          <div className="is-rest">
            <dt>{d.totalRest}</dt>
            <dd>{money(statement.rest)}</dd>
          </div>
        </dl>
      </div>
    </details>
  )
}

/** «عندك سؤال على الورشة؟»: مسؤول المشروع بالاسم، ونطلبوه (هاتفو، وإلّا هاتف الشركة) ولّا نكتبولو — on one row */
export function LeadCard({ lead, subject, t }: { lead: ProjectLead | null; subject: string; t: Dict }) {
  const d = t.clientSpace
  const own = !!lead?.phone && /^[2-9]\d{7}$/.test(lead.phone)
  const phone = own ? (lead?.phone as string) : COMPANY.phone
  const label = own ? displayPhone(phone) : companyPhoneLabel()
  return (
    <div id="client-lead" className="cx-box cx-lead">
      <Ai name="headset" size={34} />
      <p>
        <b>{d.leadTitle}</b>
        <small>{lead?.name ? lead.name : d.leadBody}</small>
      </p>
      <div className="cx-lead-acts">
        <a id="client-lead-call" href={`tel:+216${phone}`} className="es-btn es-btn-ink es-btn-sm" aria-label={`${d.leadCall} ${label}`}>
          <Ai name="phone" size={20} />
          <span className="num" dir="ltr">
            {label}
          </span>
        </a>
        <a href={`mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}`} className="es-btn es-btn-line es-btn-sm cx-lead-mail" aria-label={d.leadMail}>
          <Ai name="mail" size={20} />
        </a>
      </div>
    </div>
  )
}

/** الخطوة الجاية وحدها («مشروعك ما بداش» / «ابدا بمطلب»): جملة وزرّ واحد */
export function NextStepCard({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="cx-rq-do">
      <span>
        <b>{title}</b>
        <small>{body}</small>
      </span>
      <Link href={href} className="es-btn es-btn-yellow es-btn-sm">
        {cta}
      </Link>
    </div>
  )
}
