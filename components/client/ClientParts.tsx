import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon from '@/components/Icon'
import { Card, Empty, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { COMPANY, companyPhoneLabel } from '@/lib/company'
import { paidShare, type StageView, type Statement } from '@/lib/client-space-calc'
import type { ClientProject, ProjectLead } from '@/lib/client-space'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import type { Phase } from '@/lib/site-queries'

/**
 * قطع فضاء الحريف (07/12/2026، «استوديو التصميم» C1 · C3): الأرقام الثلاثة، شريط المراحل، كشف الدفعات، ومسؤول
 * المشروع. كلّ مبلغ تحتو بالحروف.
 */

/** C1: الميزانية المتّفق عليها · المدفوع إلى اليوم · نسبة التقدّم */
export function ClientKpis({ project, paid, progress, locale, t }: { project: ClientProject; paid: number; progress: number; locale: Locale; t: Dict }) {
  const d = t.clientSpace
  const share = paidShare(paid, project.contractTtc)
  return (
    <div id="client-kpis" className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <p className="text-xs font-semibold text-muted">{d.budget}</p>
        {project.contractTtc !== null ? (
          <>
            <p id="kpi-budget" className="num display mt-1 text-2xl font-extrabold text-ink">
              {formatMoney(project.contractTtc, locale)}
            </p>
            <AmountWords amount={project.contractTtc} locale={locale} className="text-xs text-ink-soft" />
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">—</p>
        )}
        <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${project.contractSignedOn ? 'bg-brand text-white' : 'bg-canvas text-muted'}`}>
          {project.contractSignedOn ? d.contractOn : d.contractNone}
        </span>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <p className="text-xs font-semibold text-muted">{d.paid}</p>
        <p id="kpi-paid" className="num display mt-1 text-2xl font-extrabold text-ink">
          {formatMoney(paid, locale)}
        </p>
        <AmountWords amount={paid} locale={locale} className="text-xs text-ink-soft" />
        <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${paid > 0 ? 'bg-ok-soft text-ok' : 'bg-canvas text-muted'}`}>
          {paid > 0 ? (share !== null ? fill(d.paidShare, { n: share }) : d.paid) : d.paidNone}
        </span>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <p className="text-xs font-semibold text-muted">{d.progress}</p>
        <p id="kpi-progress" className="num display mt-1 text-2xl font-extrabold text-ink">
          {ltr(`${progress}%`)}
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={d.progress}>
          <span className="block h-full rounded-full bg-gold" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  )
}

/** شريط المراحل: المكتملة بالأخضر · الجارية بالذهبي · القادمة بالرمادي */
export function StageStrip({ stages, locale, t }: { stages: StageView<Phase>[]; locale: Locale; t: Dict }) {
  const d = t.clientSpace
  if (stages.length === 0) return null
  return (
    <ol id="client-stages" className="grid gap-2 sm:grid-cols-4 lg:grid-cols-8" aria-label={d.stagesTitle}>
      {stages.map((s, i) => (
        <li
          key={s.code}
          data-stage={s.state}
          className={`rounded-[14px] border-[1.5px] px-3 py-2 text-xs ${
            s.state === 'done' ? 'border-ok/30 bg-ok-soft text-ok' : s.state === 'current' ? 'border-gold-light bg-gold-soft font-display font-semibold text-ink' : 'border-line bg-canvas text-muted'
          }`}
        >
          <span className="num me-1 opacity-70">{ltr(String(i + 1))}</span>
          {nameOf(locale, s)}
          <span className="mt-1 block text-[11px] font-semibold">
            {d.stageStates[s.state]}
            {s.state === 'current' && s.progress > 0 && <span className="num ms-1">{ltr(`${s.progress}%`)}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** C3: كشف الدفعات — كلّ قسط، المدفوع منه، والباقي؛ ثمّ المجاميع */
export function PaymentsStatement({ statement, locale, t }: { statement: Statement; locale: Locale; t: Dict }) {
  const d = t.clientSpace
  const money = (v: number) => (
    <>
      <span className="num font-bold text-ink">{formatMoney(v, locale)}</span>
      <AmountWords amount={v} locale={locale} className="text-[11px] text-ink-soft" />
    </>
  )
  return (
    <Card title={d.statementTitle} hint={d.statementLede}>
      <div id="client-statement">
        {statement.lines.length === 0 && statement.loose.length === 0 ? (
          <Empty>{d.noInstallments}</Empty>
        ) : (
          <ol className="grid gap-2">
            {statement.lines.map((l) => (
              <li key={l.id} data-installment={l.state} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] sm:items-start">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{l.label}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {l.due_date ? formatDate(l.due_date) : ''}
                    <span className={`ms-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${l.state === 'paid' ? 'bg-ok-soft text-ok' : l.state === 'partial' ? 'bg-gold-soft text-ink' : 'bg-canvas text-muted'}`}>
                      {d.payState[l.state]}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted">{d.colAmount}</p>
                  {money(l.amount)}
                </div>
                <div>
                  <p className="text-[11px] text-muted">{d.colPaid}</p>
                  {money(l.paid)}
                </div>
                <div>
                  <p className="text-[11px] text-muted">{d.colRest}</p>
                  {money(l.rest)}
                </div>
              </li>
            ))}
            {statement.loose.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-dashed border-line p-3">
                <p className="text-sm text-ink-soft">
                  {d.loose} · {formatDate(p.paid_on)} · {(d.methods as Record<string, string>)[p.method] ?? p.method}
                </p>
                <div className="text-end">{money(p.amount)}</div>
              </li>
            ))}
          </ol>
        )}
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-canvas p-3">
            <dt className="text-xs font-semibold text-muted">{d.totalAgreed}</dt>
            <dd className="mt-1">{money(statement.agreed)}</dd>
          </div>
          <div className="rounded-xl bg-ok-soft p-3">
            <dt className="text-xs font-semibold text-ok">{d.totalPaid}</dt>
            <dd className="mt-1">{money(statement.paid)}</dd>
          </div>
          <div className="rounded-xl bg-gold-soft p-3">
            <dt className="text-xs font-semibold text-ink">{d.totalRest}</dt>
            <dd className="mt-1">{money(statement.rest)}</dd>
          </div>
        </dl>
      </div>
    </Card>
  )
}

/** «عندك سؤال على الورشة؟»: مسؤول المشروع بالاسم، ونطلبوه (هاتفو، وإلّا هاتف الشركة) ولّا نكتبولو */
export function LeadCard({ lead, subject, t }: { lead: ProjectLead | null; subject: string; t: Dict }) {
  const d = t.clientSpace
  const own = !!lead?.phone && /^[2-9]\d{7}$/.test(lead.phone)
  const phone = own ? (lead?.phone as string) : COMPANY.phone
  const label = own ? displayPhone(phone) : companyPhoneLabel()
  return (
    <div id="client-lead" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-xs">
      <div className="min-w-0">
        <p className="display font-extrabold text-ink">{d.leadTitle}</p>
        <p className="text-sm text-ink-soft">
          {d.leadBody}
          {lead?.name && <span className="ms-1 font-semibold text-ink">{lead.name}</span>}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a id="client-lead-call" href={`tel:+216${phone}`} className={`${btnPrimary} ${btnSmall}`}>
          <Icon name="phone" className="size-4" />
          {d.leadCall} <span className="num">{ltr(label)}</span>
        </a>
        <a href={`mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}`} className={`${btnGhost} ${btnSmall}`}>
          <Icon name="mail" className="size-4" />
          {d.leadMail}
        </a>
      </div>
    </div>
  )
}

/** الخطوة الجاية وحدها («مشروعك ما بداش» / «ابدا بمطلب»): جملة وزرّ واحد */
export function NextStepCard({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-light bg-gold-soft p-4">
      <div className="min-w-0">
        <p className="display font-extrabold text-ink">{title}</p>
        <p className="text-sm leading-6 text-ink-soft">{body}</p>
      </div>
      <Link href={href} className={`${btnPrimary} ${btnSmall}`}>
        {cta}
      </Link>
    </div>
  )
}
