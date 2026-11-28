import Link from 'next/link'
import { notFound } from 'next/navigation'
import { METRE_TONE } from '@/components/MetresCard'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import {
  addMetreLineAction,
  deleteMetreLineAction,
  generateDevisAction,
  importMetreAction,
  saveMetreAction,
  saveMetreLineAction,
  validateMetreAction,
} from '@/lib/actions/metres'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getProjectDocuments } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getActiveWorkItems, loadMetre } from '@/lib/metre-queries'
import { METRE_KINDS, METRE_LIMITS, METRE_SOURCES } from '@/lib/metres'
import { cleanScope, inScope } from '@/lib/price-status'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).metres.title }
}

const decimal = (n: number): string => String(n).replace('.', ',')
const SOURCE_TONE = { mesure: 'green', lu: 'blue', estime: 'gray', hypothese: 'amber', bet: 'gold' } as const

/**
 * الميتري — من البلان إلى الديفي، المرحلة الأولى نصف آلية (صاحب المشروع، 20/11/2026): كمّية لكلّ بند
 * من البوردرو مع كيف حُسبت ومن أين جاءت؛ تُكتب أو تُلصق من جدول؛ المسؤول التقني يصادق؛ ثمّ الديفي.
 */
export default async function MetrePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; n?: string; unknown?: string; noqty?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.metres
  const session = await requireStaff(locale, 'estimates.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id)) notFound()

  const loaded = await loadMetre(id)
  if (!loaded) notFound()
  const { metre, lines, project } = loaded
  const draft = metre.status === 'draft'
  // المتري علامة، والديفي منه علامة أخرى (25/11/2026)
  const canEdit = draft && has('estimates.metre')
  const [lots, library, docs, { data: devisVersion }] = await Promise.all([
    getLots(),
    canEdit ? getActiveWorkItems() : Promise.resolve([]),
    getProjectDocuments({ project_id: project.id }),
    metre.estimate_id
      ? sb().from('estimate_versions').select('id').eq('estimate_id', metre.estimate_id).order('version_no', { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const plans = docs.filter((d) => d.kind === 'plan')
  const plan = plans.find((d) => d.id === metre.plan_document_id)
  const units = t.rates.units as Record<string, string>
  const usedLots = lots.filter((l) => lines.some((x) => x.work_category_id === l.id))
  const priced = lines.filter((x) => x.quantity > 0).length
  // الأشغال المطلوبة (26/11/2026): لوط برّاها يقعد في الميتري وما يدخلش للديفي
  const scope = cleanScope(project.work_scope)
  const scopeNames = (scope ?? []).map((p) => t.scope.parts[p]).join(' · ')

  return (
    <>
      <PageHeader
        title={metre.title}
        lede={`${ltr(metre.ref)} · ${m.kinds[metre.kind as keyof typeof m.kinds] ?? metre.kind}`}
        action={<Pill tone={METRE_TONE[metre.status as keyof typeof METRE_TONE] ?? 'gray'}>{(m.statuses as Record<string, string>)[metre.status] ?? metre.status}</Pill>}
      />
      <p className="-mt-3 mb-4 text-sm">
        {m.project}{' '}
        <Link href={`/${locale}/admin/projets/${project.id}?tab=etude#metres`} className="font-semibold text-brand underline-offset-4 hover:underline">
          {project.name}
        </Link>{' '}
        <span className="num text-xs text-muted">{ltr(project.ref)}</span>
      </p>
      <p id="metre-scope" className="-mt-2 mb-4 text-sm">
        <span className="text-muted">{t.scope.title}: </span>
        <span className="font-semibold">{scope ? scopeNames : t.scope.all}</span>
      </p>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {sp.ok === 'metre_imported' && (sp.unknown || sp.noqty) && (
        <div className="mb-4 grid gap-2">
          {sp.n && (
            <Banner tone="ok">
              {m.imported} <span className="num">{ltr(sp.n)}</span>
            </Banner>
          )}
          {sp.unknown && (
            <Banner tone="warn">
              {m.unknown} <span dir="ltr" className="num">{sp.unknown}</span>
            </Banner>
          )}
          {sp.noqty && (
            <Banner tone="info">
              {m.noQuantity} <span dir="ltr" className="num">{sp.noqty}</span>
            </Banner>
          )}
        </div>
      )}
      <div className="mb-4">
        <Banner tone={draft ? 'info' : 'ok'}>
          {draft ? m.draftBanner : m.frozenBanner}
          {metre.validated_at && (
            <span className="block text-xs">
              {m.validatedBy} {metre.validator?.full_name ?? '—'} · <span className="num">{formatDate(metre.validated_at)}</span>
            </span>
          )}
        </Banner>
      </div>

      {/* ── البلان ── */}
      <Card title={m.plan}>
        {plan ? (
          <a href={`/api/files/project/${plan.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
            {plan.title}
          </a>
        ) : (
          <p className="text-sm text-muted">{plans.length === 0 ? m.noPlans : m.noPlan}</p>
        )}
        {canEdit && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-semibold text-brand">{m.settings}</summary>
            <form action={saveMetreAction} className="mt-3 grid gap-3 sm:grid-cols-2 @xl:grid-cols-[1fr_10rem_14rem]">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="metre_id" value={metre.id} />
              <Field label={m.titleLabel}>
                <input id="m-title" name="title" required minLength={2} maxLength={METRE_LIMITS.title} defaultValue={metre.title} className="ui-input" />
              </Field>
              <Field label={m.kind} hint={m.kindHints[metre.kind as keyof typeof m.kindHints]}>
                <select id="m-kind" name="kind" defaultValue={metre.kind} className="ui-input">
                  {METRE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {m.kinds[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={m.plan}>
                <select id="m-plan" name="plan_document_id" defaultValue={metre.plan_document_id ?? ''} className="ui-input">
                  <option value="">{m.noPlan}</option>
                  {plans.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label={m.notes} optional={t.common.optional}>
                  <input id="m-notes" name="notes" maxLength={METRE_LIMITS.notes} defaultValue={metre.notes ?? ''} className="ui-input" />
                </Field>
              </div>
              <div>
                <button type="submit" className={btnGhost}>
                  {t.common.save}
                </button>
              </div>
            </form>
          </details>
        )}
      </Card>

      {/* ── السطور ── */}
      <section id="lines" className="mt-5 scroll-mt-4">
        <Card title={`${m.lines} (${formatQuantity(lines.length)} ${m.linesCount})`}>
          {lines.length === 0 ? (
            <Empty>{m.noLines}</Empty>
          ) : (
            usedLots.map((lot) => (
              <div key={lot.id} className="mb-4">
                <h4 className="mb-1 flex flex-wrap items-center gap-2 bg-brand-soft px-2 py-1 text-sm font-bold text-brand">
                  {nameOf(locale, lot)}
                  {!inScope(lot.stage_part, scope) && (
                    <span id={`lot-${lot.code}-outside`}>
                      <Pill tone="gray">{t.scope.outside}</Pill>
                    </span>
                  )}
                </h4>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th className="ui-th">{m.code}</th>
                        <th className={`${thCls} w-full`}>{m.item}</th>
                        <th className="ui-th">{m.quantity}</th>
                        <th className="ui-th">{m.detail}</th>
                        <th className="ui-th">{m.source}</th>
                        {canEdit && <th className="ui-th" />}
                      </tr>
                    </thead>
                    <tbody>
                      {lines
                        .filter((x) => x.work_category_id === lot.id)
                        .map((x) =>
                          canEdit ? (
                            <tr key={x.id} id={`line-${x.id}`} className="scroll-mt-4">
                              <td className={`${tdCls} num text-xs text-muted`}>{x.code ? ltr(x.code) : ''}</td>
                              <td className={`${tdCls} min-w-48`}>
                                {x.designation}
                                <span className="ms-1 text-xs text-muted">({units[x.unit] ?? x.unit})</span>
                              </td>
                              <td className="ui-td" colSpan={4}>
                                <form className="grid gap-2 @2xl:grid-cols-[7rem_minmax(10rem,1fr)_10rem_auto_auto] sm:items-center">
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="line_id" value={x.id} />
                                  <input name="quantity" inputMode="decimal" dir="ltr" aria-label={`${m.quantity} — ${x.designation}`} defaultValue={decimal(x.quantity)} className={`${inputCls} num`} />
                                  <input name="detail" maxLength={METRE_LIMITS.detail} aria-label={`${m.detail} — ${x.designation}`} defaultValue={x.detail ?? ''} dir="auto" className="ui-input" />
                                  <select name="source" aria-label={`${m.source} — ${x.designation}`} defaultValue={x.source} className="ui-input">
                                    {METRE_SOURCES.map((s) => (
                                      <option key={s} value={s}>
                                        {m.sources[s]}
                                      </option>
                                    ))}
                                  </select>
                                  <button type="submit" formAction={saveMetreLineAction} className={`${btnGhost} ${btnSmall}`}>
                                    {t.common.save}
                                  </button>
                                  <button type="submit" formAction={deleteMetreLineAction} formNoValidate className={`${btnDanger} ${btnSmall}`}>
                                    {m.remove}
                                  </button>
                                </form>
                              </td>
                            </tr>
                          ) : (
                            <tr key={x.id}>
                              <td className={`${tdCls} num text-xs text-muted`}>{x.code ? ltr(x.code) : ''}</td>
                              <td className="ui-td">{x.designation}</td>
                              <td className={`${tdCls} num whitespace-nowrap font-semibold`}>
                                {formatQuantity(x.quantity)} {units[x.unit] ?? x.unit}
                              </td>
                              <td className={`${tdCls} text-xs text-ink-soft`} dir="auto">
                                {x.detail ?? ''}
                              </td>
                              <td className="ui-td">
                                <Pill tone={SOURCE_TONE[x.source as keyof typeof SOURCE_TONE] ?? 'gray'}>{(m.sources as Record<string, string>)[x.source] ?? x.source}</Pill>
                              </td>
                            </tr>
                          )
                        )}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </Card>
      </section>

      {canEdit && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {/* ── بند من المكتبة ── */}
          <section id="add-line" className="scroll-mt-4">
            <Card title={m.addTitle} hint={m.addHint}>
              <form action={addMetreLineAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="metre_id" value={metre.id} />
                <Field label={m.pickItem}>
                  <select id="add-item" name="work_item_id" required defaultValue="" className="ui-input">
                    <option value="" disabled>
                      —
                    </option>
                    {lots.map((lot) => {
                      const items = library.filter((w) => w.work_category_id === lot.id)
                      return items.length === 0 ? null : (
                        <optgroup key={lot.id} label={nameOf(locale, lot)}>
                          {items.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.code} — {nameOf(locale, w)} ({units[w.unit] ?? w.unit})
                            </option>
                          ))}
                        </optgroup>
                      )
                    })}
                  </select>
                </Field>
                <div className="grid gap-3 @lg:grid-cols-[8rem_1fr_11rem]">
                  <Field label={m.quantity}>
                    <input id="add-qty" name="quantity" required inputMode="decimal" dir="ltr" className={`${inputCls} num`} />
                  </Field>
                  <Field label={m.detail} optional={t.common.optional}>
                    <input id="add-detail" name="detail" maxLength={METRE_LIMITS.detail} dir="auto" className="ui-input" />
                  </Field>
                  <Field label={m.source}>
                    <select id="add-source" name="source" defaultValue="mesure" className="ui-input">
                      {METRE_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          {m.sources[s]}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div>
                  <button type="submit" className={btnPrimary}>
                    {m.add}
                  </button>
                </div>
              </form>
            </Card>
          </section>

          {/* ── لصق من جدول ── */}
          <section id="import" className="scroll-mt-4">
            <Card title={m.importTitle} hint={m.importHint}>
              <form action={importMetreAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="metre_id" value={metre.id} />
                <textarea id="import-paste" name="paste" required rows={8} dir="ltr" placeholder={'1.1\t136,16\t8,60 × 14,50\tmesuré\n3.6\t137,70\tpièce par pièce\testimé'} className={`${inputCls} num font-mono text-xs`} />
                <div>
                  <button type="submit" className={btnGhost}>
                    {m.import}
                  </button>
                </div>
              </form>
            </Card>
          </section>
        </div>
      )}

      {/* ── المصادقة والديفي ── */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {draft && has('estimates.validate') && (
          <Card title={m.validate} hint={m.validateHint}>
            <form action={validateMetreAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="metre_id" value={metre.id} />
              <button type="submit" disabled={priced === 0} className={btnPrimary}>
                {m.validate}
              </button>
            </form>
          </Card>
        )}
        {metre.status === 'validated' && (
          <Card title={m.devis} hint={m.devisHint}>
            {devisVersion ? (
              <Link href={`/${locale}/admin/devis/${(devisVersion as { id: string }).id}`} className={btnPrimary}>
                {m.devisOpen}
              </Link>
            ) : (
              has('estimates.prepare') && (
                <form action={generateDevisAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="metre_id" value={metre.id} />
                  <button type="submit" className={btnPrimary}>
                    {m.devis}
                  </button>
                </form>
              )
            )}
          </Card>
        )}
      </div>
    </>
  )
}
