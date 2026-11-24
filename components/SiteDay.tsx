import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import WorkerAdd from '@/components/WorkerAdd'
import { Banner, Card, Empty, Field, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls, type Tone } from '@/components/ui'
import { addReportWorkerAction, copyLastCrewAction, removeReportCostAction } from '@/lib/actions/sites'
import { addSiteAdvanceAction, cancelSiteAdvanceAction, decideSiteNeedAction } from '@/lib/actions/site-money'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Advance, SiteNeed } from '@/lib/site-day-queries'
import type { Cost, LaborChoice } from '@/lib/site-queries'
import { ADVANCE_METHODS, workerKey, type FloatState, type KnownWorker, type WorkerLine } from '@/lib/sites'

/**
 * نهار رئيس المشروع (24/11/2026) — «خلّي له تجربة سهلة، حاجة معمّرة … ما ياخذش برشا وقت … لمّا باش
 * يخدم على الأبليكاسيون مش هاذيك خدمته». كلّ شيء هنا يُفعل بضغطة متى أمكن: الخدّام الذي خدم من قبل
 * يُزاد بضغطة على اسمه، وخدّامة آخر نهار يُنسخون بضغطة.
 */

const big = 'min-h-12 w-full text-base sm:w-auto sm:px-8'

// ───────────────────────────────────────────────── خطوة الخدّامة

export function WorkersStep({
  lines,
  labor,
  known,
  last,
  draft,
  total,
  hidden,
  nextHref,
  locale,
  t,
}: {
  /** سطور اليد العاملة لهذا اليوم */
  lines: Cost[]
  labor: LaborChoice[]
  known: KnownWorker[]
  last: { date: string; lines: WorkerLine[] } | null
  draft: boolean
  total: number
  /** خانات النموذج المخفيّة (اللغة، المشروع، التاريخ) */
  hidden: React.ReactNode
  nextHref: string
  locale: Locale
  t: Dict
}) {
  const c = t.chantier
  const today = new Set(lines.filter((l) => l.payee).map((l) => workerKey(l.payee as string)))
  const tradeName = (id: string | null) => nameOf(locale, labor.find((x) => x.id === id))
  // من خدم من قبل ولم يُكتب اليوم: بضغطة. من يخلص بالمتر يُزاد من النموذج (أمتاره تتبدّل كلّ يوم).
  const quick = known.filter((w) => !today.has(workerKey(w.name)) && w.unit === 'jour' && labor.some((x) => x.id === w.labor_category_id))
  const copyable = (last?.lines ?? []).filter((l) => l.payee && !today.has(workerKey(l.payee)))

  return (
    <Card title={c.crewTitle} hint={c.crewHint}>
      {lines.length === 0 ? (
        <Empty>{c.noWorkers}</Empty>
      ) : (
        <ul id="crew-list" className="grid gap-2">
          {lines.map((l) => (
            // على الهاتف: الاسم سطر، والمبلغ تحته — عمودان جنباً لجنب يكسّران الاسم حرفاً حرفاً على شاشة ضيّقة
            <li key={l.id} className="grid gap-x-3 gap-y-1 rounded-lg border border-brand/30 bg-brand-soft p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] sm:items-start">
              <span className="min-w-0">
                <span className="block text-base font-bold break-words text-brand">{l.payee ?? tradeName(l.labor_category_id)}</span>
                <span className="text-xs text-muted">
                  {l.payee ? `${tradeName(l.labor_category_id)} · ` : ''}
                  <span className="num">{formatQuantity(l.quantity)}</span> {(c.units as Record<string, string>)[l.unit] ?? ''} × <span className="num">{formatMoney(l.unit_amount, locale)}</span>
                </span>
              </span>
              <span className="min-w-0 sm:text-end">
                <span className="num text-base font-bold text-ink">{formatMoney(l.amount, locale)}</span>
                <AmountWords amount={l.amount} locale={locale} />
              </span>
              {draft && (
                <form action={removeReportCostAction} className="sm:col-span-2">
                  {hidden}
                  <input type="hidden" name="cost_id" value={l.id} />
                  <button type="submit" className={`${btnDanger} ${btnSmall}`} aria-label={`${t.common.remove}: ${l.payee ?? tradeName(l.labor_category_id)}`}>
                    {t.common.remove}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {lines.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-canvas px-4 py-3 text-sm">
          <span className="font-semibold">{c.crewTotal}</span>
          <span className="text-end">
            <span className="num display text-lg font-extrabold text-brand">{formatMoney(total, locale)}</span>
            <AmountWords amount={total} locale={locale} />
          </span>
        </p>
      )}

      {draft && (
        <div className="mt-4 grid gap-4 border-t border-line pt-4">
          {copyable.length > 0 && last && (
            <form action={copyLastCrewAction}>
              {hidden}
              <button id="crew-copy" type="submit" className={`${btnGold} ${big}`}>
                {c.crewLast} · {formatDate(last.date)}
              </button>
            </form>
          )}

          {quick.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-brand">{c.crewKnown}</h3>
              <p className="mb-2 text-xs text-muted">{c.crewKnownHint}</p>
              <ul id="crew-known" className="flex flex-wrap gap-2">
                {quick.map((w) => (
                  <li key={w.name}>
                    <form action={addReportWorkerAction}>
                      {hidden}
                      <input type="hidden" name="worker_name" value={w.name} />
                      <input type="hidden" name="labor_category_id" value={w.labor_category_id ?? ''} />
                      <input type="hidden" name="rate" value={String(w.unit_amount).replace('.', ',')} />
                      <button type="submit" className="inline-flex min-h-11 cursor-pointer flex-col items-start justify-center rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-start transition hover:border-brand">
                        <span className="text-sm font-bold text-brand">+ {w.name}</span>
                        <span className="text-xs text-muted">
                          {tradeName(w.labor_category_id)} · <span className="num">{formatMoney(w.unit_amount, locale)}</span>
                        </span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <form action={addReportWorkerAction} id="worker-form" className="grid gap-3 rounded-lg bg-canvas p-3">
            {hidden}
            <h3 className="text-sm font-bold text-brand">{c.workerNew}</h3>
            <WorkerAdd
              trades={labor.map((x) => ({ id: x.id, name: nameOf(locale, x), unit: x.unit, amount: x.amount }))}
              known={known.map((w) => ({ name: w.name, labor_category_id: w.labor_category_id, unit_amount: w.unit_amount }))}
              inputCls={inputCls}
              labels={{ name: c.workerName, trade: c.workerTrade, days: c.workerDays, meters: c.meters, dayRate: c.dayRate, meterRate: c.meterRate }}
            />
            <div>
              <button type="submit" className={`${btnGhost} min-h-11`}>
                {c.workerAdd}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="mt-4">
        <Link href={nextHref} className={`${btnPrimary} ${big}`}>
          {c.next}
        </Link>
      </div>
    </Card>
  )
}

// ───────────────────────────────────────────────── طلب السلعة

const NEED_TONE: Record<string, Tone> = { sent: 'amber', approved: 'green', refused: 'red' }

function NeedItem({ need, locale, t, withSite = false, children }: { need: SiteNeed; locale: Locale; t: Dict; withSite?: boolean; children?: React.ReactNode }) {
  const n = t.chantier.needs
  return (
    <li className="grid gap-2 rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">
          {ltr(need.ref)} · {formatDate(need.created_at)} · {n.by} {need.requester}
        </span>
        <Pill tone={NEED_TONE[need.status] ?? 'gray'}>{n.status[need.status]}</Pill>
      </div>
      {withSite && need.project && (
        <Link href={`/${locale}/admin/chantiers/${need.project_id}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          <span className="num me-2 text-xs font-normal text-muted">{ltr(need.project.ref)}</span>
          {need.project.name}
        </Link>
      )}
      <p className="text-sm leading-7 whitespace-pre-line text-ink">{need.need}</p>
      <dl className="grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-3">
        <div>
          <dt className="inline font-semibold">{n.supplier}: </dt>
          <dd className="inline">{need.supplier ?? n.anySupplier}</dd>
        </div>
        {need.delivery_address && (
          <div>
            <dt className="inline font-semibold">{n.address}: </dt>
            <dd className="inline">{need.delivery_address}</dd>
          </div>
        )}
        {need.needed_on && (
          <div>
            <dt className="inline font-semibold">{n.neededOn}: </dt>
            <dd className="inline">{formatDate(need.needed_on)}</dd>
          </div>
        )}
      </dl>
      {need.decision_note && <p className="rounded-md border border-warn/25 bg-warn-soft px-3 py-2 text-sm text-warn">{need.decision_note}</p>}
      {children}
    </li>
  )
}

/** في صفحة الحضيرة: طلباتها، وزرّ «اطلب سلعة» لمن أُعطي ذلك (يفتح شاشته) */
export function SiteNeedsCard({ needs, canAsk, askHref, locale, t }: { needs: SiteNeed[]; canAsk: boolean; askHref: string; locale: Locale; t: Dict }) {
  const n = t.chantier.needs
  return (
    <Card title={n.title} className="mt-5">
      <div id="besoins" className="scroll-mt-4">
        {canAsk && (
          <div className="mb-4">
            <Link id="need-ask" href={askHref} className={`${btnPrimary} ${big}`}>
              {n.ask}
            </Link>
          </div>
        )}
        {needs.length === 0 ? (
          <Empty>{n.none}</Empty>
        ) : (
          <ul className="grid gap-2">
            {needs.map((need) => (
              <NeedItem key={need.id} need={need} locale={locale} t={t}>
                {canAsk && (
                  <div>
                    <Link href={`${askHref}?again=${need.id}`} className={`${btnGhost} ${btnSmall}`}>
                      {n.again}
                    </Link>
                  </div>
                )}
              </NeedItem>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}

/** في «الشراءات»: ما ينتظر القرار من كلّ الحضائر. يوافق أو يرفض (بسبب) من يصادق على الشراءات. */
export function PendingNeedsCard({ needs, canDecide, locale, t }: { needs: SiteNeed[]; canDecide: boolean; locale: Locale; t: Dict }) {
  const n = t.chantier.needs
  return (
    <Card title={n.pendingTitle} hint={n.pendingHint} className="mb-4">
      <div id="besoins" className="scroll-mt-4">
        {needs.length === 0 ? (
          <Empty>{n.noPending}</Empty>
        ) : (
          <ul className="grid gap-2">
            {needs.map((need) => (
              <NeedItem key={need.id} need={need} locale={locale} t={t} withSite>
                {canDecide && (
                  <div className="grid gap-2 border-t border-line pt-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
                    <form action={decideSiteNeedAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="need_id" value={need.id} />
                      <input type="hidden" name="to" value="approved" />
                      <button type="submit" className={`${btnGold} min-h-11`}>
                        {n.approve}
                      </button>
                    </form>
                    <form action={decideSiteNeedAction} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="need_id" value={need.id} />
                      <input type="hidden" name="to" value="refused" />
                      <Field label={n.refuseNote}>
                        <input name="note" required minLength={3} maxLength={400} aria-label={`${n.refuseNote} — ${need.ref}`} className={inputCls} />
                      </Field>
                      <button type="submit" className={btnDanger}>
                        {n.refuse}
                      </button>
                    </form>
                  </div>
                )}
              </NeedItem>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}

// ───────────────────────────────────────────────── العهدة

function FloatFigures({ state, leftLabel, overLabel, locale, t }: { state: FloatState; leftLabel: string; overLabel: string; locale: Locale; t: Dict }) {
  const f = t.chantier.float
  const cell = 'rounded-lg border border-line bg-canvas p-3'
  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      <div className={cell}>
        <dt className="text-xs font-semibold text-muted">{f.given}</dt>
        <dd className="num mt-1 text-base font-bold text-ink">
          {formatMoney(state.given, locale)}
          <AmountWords amount={state.given} locale={locale} />
        </dd>
      </div>
      <div className={cell}>
        <dt className="text-xs font-semibold text-muted">{f.spent}</dt>
        <dd className="num mt-1 text-base font-bold text-ink">
          {formatMoney(state.spent, locale)}
          <AmountWords amount={state.spent} locale={locale} />
        </dd>
        {state.pending > 0 && (
          <dd className="mt-1 text-xs text-muted">
            {f.pending}: <span className="num">{formatMoney(state.pending, locale)}</span>
          </dd>
        )}
      </div>
      {/* صرف أكثر ممّا سُلّم له: لا رقم سالب (علامة تنقلب، وحروف بلا «ناقص») — الخانة تقول ذلك بكلماتها والمبلغ موجب */}
      <div className={`${cell} ${state.left < 0 ? 'border-warn/30 bg-warn-soft' : ''}`}>
        <dt className="text-xs font-semibold text-muted">{state.left < 0 ? overLabel : leftLabel}</dt>
        <dd className={`num display mt-1 text-xl font-extrabold ${state.left < 0 ? 'text-warn' : 'text-brand'}`}>
          {formatMoney(Math.abs(state.left), locale)}
          <AmountWords amount={Math.abs(state.left)} locale={locale} />
        </dd>
      </div>
    </dl>
  )
}

/** «عهدتي» في صفحة الحضيرة: لمن يكتب خدّامتها أو مصاريفها */
export function MyFloatCard({ state, locale, t }: { state: FloatState; locale: Locale; t: Dict }) {
  const f = t.chantier.float
  return (
    <Card title={f.mine} hint={f.mineHint} className="mt-5">
      <div id="ma-caisse">
        <FloatFigures state={state} leftLabel={f.leftMine} overLabel={f.overMine} locale={locale} t={t} />
      </div>
    </Card>
  )
}

/** «العهدة» في صفحة الميزانية: من سُلّم له، كم صرف، وما بقي عنده — ونموذج التسليم لمن يسجّل العهدة، والإلغاء لمن يلغي سطور المال */
export function AdvancesCard({
  projectId,
  advances,
  floats,
  members,
  canGive,
  canCancel,
  today,
  locale,
  t,
}: {
  projectId: string
  advances: Advance[]
  floats: Map<string, FloatState>
  members: { user_id: string; full_name: string }[]
  canGive: boolean
  canCancel: boolean
  today: string
  locale: Locale
  t: Dict
}) {
  const f = t.chantier.float
  const nameOfUser = (id: string) => members.find((m) => m.user_id === id)?.full_name ?? advances.find((a) => a.user_id === id)?.holder ?? '—'
  const holders = [...floats.entries()].filter(([, s]) => s.given > 0 || s.spent > 0 || s.pending > 0)

  return (
    <Card title={f.title} hint={f.hint} className="mt-5">
      <div id="avances" className="scroll-mt-4 grid gap-4">
        {holders.length === 0 ? (
          <Empty>{f.none}</Empty>
        ) : (
          holders.map(([user, state]) => (
            <div key={user}>
              <h3 className="mb-2 text-sm font-bold text-brand">{nameOfUser(user)}</h3>
              <FloatFigures state={state} leftLabel={f.left} overLabel={f.over} locale={locale} t={t} />
            </div>
          ))
        )}

        {advances.length > 0 && (
          <ul className="grid gap-2">
            {advances.map((a) => (
              <li key={a.id} className={`grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start ${a.cancelled_at ? 'opacity-60' : ''}`}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    <span className="num me-2 text-xs font-normal text-muted">{ltr(a.ref)}</span>
                    {a.holder}
                  </p>
                  <p className="text-xs text-muted">
                    {formatDate(a.given_on)} · {(f.methods as Record<string, string>)[a.method] ?? a.method}
                    {a.note ? ` · ${a.note}` : ''}
                  </p>
                  {a.cancelled_at && (
                    <p className="mt-1 text-xs text-bad">
                      {f.cancelled}: {a.cancel_reason}
                    </p>
                  )}
                </div>
                <div className="sm:text-end">
                  <span className={`num text-base font-bold ${a.cancelled_at ? 'text-muted line-through' : 'text-ink'}`}>{formatMoney(a.amount, locale)}</span>
                  {!a.cancelled_at && <AmountWords amount={a.amount} locale={locale} />}
                </div>
                {canCancel && !a.cancelled_at && (
                  <form action={cancelSiteAdvanceAction} className="grid gap-2 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="project_id" value={projectId} />
                    <input type="hidden" name="advance_id" value={a.id} />
                    <Field label={f.cancelReason}>
                      <input name="reason" required minLength={3} maxLength={300} aria-label={`${f.cancelReason} — ${a.ref}`} className={inputCls} />
                    </Field>
                    <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                      {f.cancel}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {canGive &&
          (members.length === 0 ? (
            <Banner tone="info">{f.noMembers}</Banner>
          ) : (
            <form action={addSiteAdvanceAction} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="project_id" value={projectId} />
              <Field label={f.who}>
                <select id="adv-user" name="user_id" required defaultValue={members[0]?.user_id ?? ''} className={inputCls}>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={f.amount}>
                <input id="adv-amount" name="amount" required inputMode="decimal" dir="ltr" className={`${inputCls} num`} />
              </Field>
              <Field label={f.date}>
                <input id="adv-date" name="given_on" type="date" dir="ltr" required max={today} defaultValue={today} className={inputCls} />
              </Field>
              <Field label={f.method}>
                <select id="adv-method" name="method" defaultValue="especes" className={inputCls}>
                  {ADVANCE_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {(f.methods as Record<string, string>)[m]}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label={f.note} optional={t.common.optional}>
                  <input id="adv-note" name="note" maxLength={300} className={inputCls} />
                </Field>
              </div>
              <div className="flex items-end">
                <button type="submit" className={btnPrimary}>
                  {f.give}
                </button>
              </div>
            </form>
          ))}
      </div>
    </Card>
  )
}
