import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Banner, Card, Empty, Field, btnDanger, btnGhost, btnSmall } from '@/components/ui'
import { addInstallmentAction, removeInstallmentAction } from '@/lib/actions/projects'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatMoney, formatNumber, formatPercent, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { cleanScope } from '@/lib/price-status'
import { INSTALLMENT_UNITS, installmentsSummary, type ContractAmounts } from '@/lib/project-card'
import type { Installment, ProjectClient } from '@/lib/project-queries'

/**
 * بطاقة المشروع (24/11/2026): ما يُقرأ من المشروع في أوّل صفحته — الخدمة، الحريف، المكان، الرزنامة —
 * ثمّ العقد بأرقامه الثلاثة وأقساطه. كلّ مبلغ تحته حروفه («بلسان القلم»، 21/11/2026).
 */

type Named = { name_ar: string; name_fr: string }

export type ProjectFactsData = {
  address: string | null
  built_area_m2: number | null
  floors: number | null
  dwellings: number | null
  land_reference: string | null
  planned_start: string | null
  planned_end: string | null
  notes: string | null
  /** من المطلب (26/11/2026): الأشغال المطلوبة ومعطيات كانت تضيع */
  work_scope?: string[] | null
  budget_amount?: number | null
  linear_meters?: number | null
  space_kind?: string | null
  rooms?: number | null
  bathrooms?: number | null
}

function Fact({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'sm:col-span-2 lg:col-span-3' : ''}>
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm leading-6 text-ink">{children}</dd>
    </div>
  )
}

/** معطيات المشروع للقراءة. الخانة الفارغة لا تُعرض: سورٌ لا يُكتب له «طوابق: —». */
export function ProjectFacts({
  project,
  type,
  governorate,
  level,
  method,
  lead,
  client,
  locale,
  t,
}: {
  project: ProjectFactsData
  type: Named | null
  governorate: Named | null
  level: Named | null
  method: Named | null
  lead: string
  /** الحريف — null: لم يُكتب، أو لا يحقّ لهذا الحساب أن يراه */
  client: ProjectClient | null
  locale: Locale
  t: Dict
}) {
  const p = t.projects
  const area = project.built_area_m2
  return (
    <Card title={p.card}>
      <dl id="project-facts" className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        <Fact label={p.type}>{nameOf(locale, type) || '—'}</Fact>
        <Fact label={p.cardClient}>
          {client ? (
            <>
              <span className="font-semibold">{client.name}</span>
              {client.phone && (
                <a href={`tel:+216${client.phone}`} className="num ms-2 text-brand underline-offset-4 hover:underline">
                  {ltr(displayPhone(client.phone))}
                </a>
              )}
              {client.request && (
                <Link href={`/${locale}/admin/demandes/${client.request.id}`} className="ms-2 text-xs text-brand underline-offset-4 hover:underline">
                  {p.fromRequest} {ltr(client.request.ref)}
                </Link>
              )}
            </>
          ) : (
            <span className="text-faint">—</span>
          )}
        </Fact>
        <Fact label={p.place}>{[nameOf(locale, governorate), project.address].filter(Boolean).join(' · ') || '—'}</Fact>
        <Fact label={p.cardCalendar}>
          {project.planned_start || project.planned_end ? (
            <>
              {/* السهم مع اتّجاه القراءة: من البداية إلى النهاية */}
              {formatDate(project.planned_start)} {locale === 'fr' ? '→' : '←'} {formatDate(project.planned_end)}
            </>
          ) : (
            <span className="text-faint">—</span>
          )}
        </Fact>
        <Fact label={p.lead}>{lead}</Fact>
        {area !== null && (
          <Fact label={p.area}>
            <span className="num">
              {formatNumber(area, Number.isInteger(area) ? 0 : 2)} {p.squareMeters}
            </span>
          </Fact>
        )}
        {project.floors !== null && <Fact label={p.floors}>{formatNumber(project.floors)}</Fact>}
        {project.dwellings !== null && <Fact label={p.dwellings}>{formatNumber(project.dwellings)}</Fact>}
        {level && <Fact label={p.level}>{nameOf(locale, level)}</Fact>}
        {method && (project.floors !== null || area !== null) && <Fact label={t.build.label}>{nameOf(locale, method)}</Fact>}
        {project.land_reference && <Fact label={p.land}>{project.land_reference}</Fact>}
        {/* الأشغال المطلوبة (26/11/2026): الديفي ياخو كان لوطاتها */}
        <Fact label={t.scope.title}>
          <span id="project-scope">
            {cleanScope(project.work_scope)
              ?.map((part) => t.scope.parts[part])
              .join(' · ') ?? <span className="text-faint">{t.scope.all}</span>}
          </span>
        </Fact>
        {project.budget_amount !== null && project.budget_amount !== undefined && (
          <Fact label={t.scope.budget}>
            <span className="num">{formatMoney(project.budget_amount, locale)}</span>
            <AmountWords amount={project.budget_amount} locale={locale} />
          </Fact>
        )}
        {project.linear_meters !== null && project.linear_meters !== undefined && (
          <Fact label={t.scope.linearMeters}>
            <span className="num">
              {formatNumber(project.linear_meters, Number.isInteger(project.linear_meters) ? 0 : 2)} {t.scope.meters}
            </span>
          </Fact>
        )}
        {project.space_kind && <Fact label={t.scope.spaceKind}>{(t.works.spaces as Record<string, string>)[project.space_kind] ?? project.space_kind}</Fact>}
        {project.rooms !== null && project.rooms !== undefined && <Fact label={t.scope.rooms}>{formatNumber(project.rooms)}</Fact>}
        {project.bathrooms !== null && project.bathrooms !== undefined && <Fact label={t.scope.bathrooms}>{formatNumber(project.bathrooms)}</Fact>}
        {project.notes && (
          <Fact label={p.notes} wide>
            <span className="whitespace-pre-line">{project.notes}</span>
          </Fact>
        )}
      </dl>
    </Card>
  )
}

function Amount({ label, value, locale, strong = false }: { label: string; value: number; locale: Locale; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3">
      <span className="block text-xs font-semibold text-muted">{label}</span>
      <span className={`num mt-1 block ${strong ? 'display text-xl font-extrabold text-brand' : 'text-base font-bold text-ink'}`}>{formatMoney(value, locale)}</span>
      <AmountWords amount={value} locale={locale} />
    </div>
  )
}

/** العقد: دون أداء · الأداء · بالأداء، وتاريخه ومرجعه. بلا مبلغ: يُقال ذلك، ولا صفر يُعرض. */
export function ContractCard({
  contract,
  vatRate,
  signedOn,
  contractRef,
  fromOffer = null,
  broughtBy,
  editHref,
  locale,
  t,
}: {
  contract: ContractAmounts | null
  vatRate: number
  signedOn: string | null
  contractRef: string | null
  /** مرجع العرض المقبول اللي تعمّر منو المبلغ (30/11/2026) — ما دام المبلغ هو نفسو */
  fromOffer?: string | null
  /** «جابو» (البريم، القطعة 2): اسم اللي جاب الحريف، null = جا وحدو من الموقع؛ undefined = ما يتعرضش */
  broughtBy?: string | null
  /** رابط «عدّل البطاقة» لمن يحقّ له */
  editHref: string | null
  locale: Locale
  t: Dict
}) {
  const p = t.projects
  return (
    <Card title={p.cardContract} className="mt-5">
      {contract ? (
        <>
          <div id="contract-amounts" className="grid gap-3 sm:grid-cols-3">
            <Amount label={t.expenses.colHt} value={contract.ht} locale={locale} />
            <Amount label={`${t.expenses.colVat} ${formatPercent(vatRate)}`} value={contract.vat} locale={locale} />
            <Amount label={t.expenses.colTtc} value={contract.ttc} locale={locale} strong />
          </div>
          {fromOffer && (
            <p id="contract-from-offer" className="mt-3 text-sm text-ink-soft">
              {p.contractFromOffer} <span className="num font-semibold text-brand">{ltr(fromOffer)}</span>
            </p>
          )}
          {(signedOn || contractRef) && (
            <p className="mt-3 text-sm text-muted">
              {signedOn && (
                <>
                  {p.contractSignedOn}: {formatDate(signedOn)}
                </>
              )}
              {signedOn && contractRef && ' · '}
              {contractRef && (
                <>
                  {p.contractRef}: {ltr(contractRef)}
                </>
              )}
            </p>
          )}
        </>
      ) : (
        <Empty>
          {p.noContract}
          {editHref && (
            <>
              {' '}
              <Link href={editHref} className="font-semibold text-brand underline-offset-4 hover:underline">
                {p.editCard}
              </Link>
            </>
          )}
        </Empty>
      )}
      {broughtBy !== undefined && (
        <p id="contract-brought-by" className="mt-3 text-sm text-muted">
          {broughtBy ? (
            <>
              {p.broughtByLine}: <span className="font-semibold text-ink">{broughtBy}</span>
            </>
          ) : (
            p.broughtBySite
          )}
        </p>
      )}
    </Card>
  )
}

/**
 * الأقساط: ما اتُّفق عليه مع الحريف. المجموع يُقارَن بمبلغ العقد بالأداء: «بقي بلا قسط» أو «فاتت العقد»
 * (يقع إن نُقص مبلغ العقد بعد كتابتها). ما قُبض فعلاً ليس هنا: يُسجَّل في «وش دخل».
 */
export function InstallmentsCard({
  projectId,
  rows,
  contractTtc,
  phases,
  canManage,
  locale,
  t,
}: {
  projectId: string
  rows: Installment[]
  contractTtc: number | null
  phases: ({ code: string } & Named)[]
  canManage: boolean
  locale: Locale
  t: Dict
}) {
  const p = t.projects
  const summary = installmentsSummary(contractTtc, rows.map((r) => r.amount))
  const phaseName = (code: string | null) => (code ? nameOf(locale, phases.find((x) => x.code === code)) : '')

  return (
    <Card title={p.installments} hint={p.installmentsHint} className="mt-5">
      <div id="echeancier" className="scroll-mt-4">
        {rows.length === 0 ? (
          <Empty>{p.noInstallments}</Empty>
        ) : (
          <>
            {/* بطاقة لكلّ قسط، لا جدول: على الهاتف المبلغ وحروفه يُقرآن كاملين، بلا تمرير أفقي ولا نصّ مقصوص */}
            <ol id="installments-list" className="grid gap-2">
              {rows.map((r, i) => {
                const when = [r.due_date ? formatDate(r.due_date) : '', phaseName(r.phase_code)].filter(Boolean).join(' · ')
                return (
                  <li key={r.id} className="grid gap-x-4 gap-y-2 rounded-lg border border-line p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">
                        <span className="num me-2 text-xs font-normal text-faint">{ltr(String(i + 1))}</span>
                        {r.label}
                      </p>
                      {when && <p className="mt-0.5 text-xs text-muted">{when}</p>}
                    </div>
                    <div className="min-w-0 sm:text-end">
                      <span className="num text-base font-bold text-ink">{formatMoney(r.amount, locale)}</span>
                      {r.percent !== null && <span className="num ms-2 text-xs text-muted">{formatPercent(r.percent)}</span>}
                      <AmountWords amount={r.amount} locale={locale} />
                    </div>
                    {canManage && (
                      <form action={removeInstallmentAction} className="sm:col-span-2">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="project_id" value={projectId} />
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className={`${btnDanger} ${btnSmall}`} aria-label={`${t.common.remove}: ${r.label}`}>
                          {t.common.remove}
                        </button>
                      </form>
                    )}
                  </li>
                )
              })}
            </ol>

            <dl id="installments-total" className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-line bg-canvas p-3">
                <dt className="text-xs font-semibold text-muted">{p.installmentsTotal}</dt>
                <dd className="num mt-1 text-base font-bold text-ink">
                  {formatMoney(summary.total, locale)}
                  <AmountWords amount={summary.total} locale={locale} />
                </dd>
              </div>
              {contractTtc !== null && summary.rest > 0 && (
                <div className="rounded-lg border border-warn/25 bg-warn-soft p-3">
                  <dt className="text-xs font-semibold text-warn">{p.installmentsRest}</dt>
                  <dd className="num mt-1 text-base font-bold text-ink">
                    {formatMoney(summary.rest, locale)}
                    <AmountWords amount={summary.rest} locale={locale} />
                  </dd>
                </div>
              )}
            </dl>
            {summary.complete && (
              <div className="mt-3">
                <Banner tone="ok">{p.installmentsComplete}</Banner>
              </div>
            )}
            {summary.over > 0 && (
              <div className="mt-3">
                <Banner tone="bad">
                  {p.installmentsOver} <span className="num">{formatMoney(summary.over, locale)}</span>
                </Banner>
              </div>
            )}
          </>
        )}

        {canManage &&
          (contractTtc === null ? (
            <p className="mt-4 border-t border-line pt-4 text-sm text-muted">{p.installmentsNeedContract}</p>
          ) : (
            <form action={addInstallmentAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="project_id" value={projectId} />
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label={p.installment} hint={p.installmentLabelHint}>
                  <input id="ins-label" name="label" required minLength={2} maxLength={120} list="ins-ideas" className="ui-input" />
                </Field>
                <datalist id="ins-ideas">
                  {p.installmentIdeas.map((idea) => (
                    <option key={idea} value={idea} />
                  ))}
                </datalist>
              </div>
              <Field label={p.installmentValue}>
                <input id="ins-value" name="value" required inputMode="decimal" dir="ltr" maxLength={20} className="ui-input" />
              </Field>
              <Field label={p.installmentUnit}>
                <select id="ins-unit" name="unit" defaultValue="amount" className="ui-input">
                  {INSTALLMENT_UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {p.installmentUnits[unit]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={p.installmentDue} optional={t.common.optional}>
                <input id="ins-due" name="due_date" type="date" dir="ltr" className="ui-input" />
              </Field>
              <Field label={p.phase} optional={t.common.optional} hint={p.installmentPhaseHint}>
                <select id="ins-phase" name="phase_code" defaultValue="" className="ui-input">
                  <option value="">—</option>
                  {phases.map((x) => (
                    <option key={x.code} value={x.code}>
                      {nameOf(locale, x)}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="flex items-end">
                <button type="submit" className={btnGhost}>
                  {p.addInstallment}
                </button>
              </div>
            </form>
          ))}
      </div>
    </Card>
  )
}
