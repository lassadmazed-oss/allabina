import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import WorkerAdd from '@/components/WorkerAdd'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { Banner, Card, Empty, Field, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls, type Tone } from '@/components/ui'
import { addReportWorkerAction, copyLastCrewAction, recordTransportCostAction, removeReportCostAction, saveCrewAction } from '@/lib/actions/sites'
import { addSiteAdvanceAction, cancelSiteAdvanceAction, decideSiteNeedAction, decideSiteTransportAction } from '@/lib/actions/site-money'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Advance, AdvanceRequest, SiteNeed, SiteTransport } from '@/lib/site-day-queries'
import type { Cost, LaborChoice } from '@/lib/site-queries'
import { ADVANCE_METHODS, ATTENDANCE_CHOICES, workerKey, type FloatState, type KnownWorker, type WorkerLine } from '@/lib/sites'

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
  payHref,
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
  /** «الخدّامة والخلاص» (30/11/2026): قائمة الخدّامة، تسبقاتهم وخلاص السبت */
  payHref?: string
  locale: Locale
  t: Dict
}) {
  const c = t.chantier
  const a = c.attendance
  const today = new Set(lines.filter((l) => l.payee).map((l) => workerKey(l.payee as string)))
  const tradeName = (id: string | null) => nameOf(locale, labor.find((x) => x.id === id))
  // «حضور اليوم» (04/12/2026، الماكيتة V2): كلّ خدّامة الحضيرة اللي يخلصو بالنهار في جدول، ولكلّ واحد نهار كامل /
  // نصّ نهار / غايب. اللي يخلص بالمتر، والسطور القدم بلا خدّام في القائمة، يقعدو سطور وحدهم (أمتارهم تتبدّل كلّ يوم).
  const roster = draft ? known.filter((w): w is KnownWorker & { id: string } => !!w.id && w.unit === 'jour' && labor.some((x) => x.id === w.labor_category_id)) : []
  const onRoster = new Set(roster.map((w) => w.id))
  const others = draft ? lines.filter((l) => !(l.worker_id && onRoster.has(l.worker_id))) : lines
  const lineOf = (w: { id: string; name: string }) => lines.find((l) => l.worker_id === w.id) ?? lines.find((l) => !l.worker_id && l.payee && workerKey(l.payee) === workerKey(w.name))
  // ما تكتب حتّى حضور اليوم: الجدول معبّي كيما آخر نهار؛ وإلّا كيما تسجّل
  const prefill = lines.length === 0 && last ? new Map(last.lines.filter((l) => l.payee && l.unit === 'jour').map((l) => [workerKey(l.payee as string), l.quantity])) : null
  const presence = (w: { id: string; name: string }): number => lineOf(w)?.quantity ?? prefill?.get(workerKey(w.name)) ?? 0
  const prefilled = prefill !== null && roster.some((w) => presence(w) > 0)
  // من خدم من قبل ولم يُكتب اليوم: بضغطة — كان ما فمّاش جدول. من يخلص بالمتر يُزاد من النموذج.
  const quick = roster.length > 0 ? [] : known.filter((w) => !today.has(workerKey(w.name)) && w.unit === 'jour' && labor.some((x) => x.id === w.labor_category_id))
  const copyable = roster.length > 0 ? [] : (last?.lines ?? []).filter((l) => l.payee && !today.has(workerKey(l.payee)))
  const choiceLabel: Record<number, string> = { 1: a.full, 0.5: a.half, 0: a.absent }

  return (
    <Card title={c.crewTitle} hint={c.crewHint}>
      {payHref && (
        <p className="mb-3 text-sm">
          <Link id="crew-pay" href={payHref} className="font-semibold text-brand underline-offset-4 hover:underline">
            {c.pay.crewLink} ←
          </Link>
        </p>
      )}
      {roster.length > 0 && (
        <div id="attendance" className="mb-4">
          <h3 className="text-sm font-bold text-brand">{a.title}</h3>
          {prefilled && last && (
            <p id="attendance-prefilled" className="mt-1 rounded-md bg-gold-soft px-3 py-2 text-xs text-ink">
              {a.fromLast} · {formatDate(last.date)} — {a.fromLastHint}
            </p>
          )}
          <div className="mt-2 overflow-x-auto rounded-lg border border-line">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ui-th">{a.worker}</th>
                  <th className="ui-th">{a.today}</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((w) => {
                  const value = presence(w)
                  return (
                    <tr key={w.id} id={`att-row-${w.id}`}>
                      <td className="ui-td">
                        <label htmlFor={`att-${w.id}`} className="block font-bold break-words text-brand">
                          {w.name}
                        </label>
                        <span className="text-xs text-muted">{tradeName(w.labor_category_id)}</span>
                      </td>
                      <td className="ui-td w-44">
                        <select id={`att-${w.id}`} name={`att_${w.id}`} form="worker-form" defaultValue={String(value)} className="ui-input min-h-11">
                          {(ATTENDANCE_CHOICES as readonly number[]).includes(value) ? null : (
                            <option value={String(value)}>
                              {formatQuantity(value)} {a.days}
                            </option>
                          )}
                          {ATTENDANCE_CHOICES.map((q) => (
                            <option key={q} value={String(q)}>
                              {choiceLabel[q]}
                              {q > 0 ? ` (${formatQuantity(q)})` : ''}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">{a.rule}</p>
          <button id="attendance-save" type="submit" form="worker-form" formNoValidate className={`${btnGhost} mt-2 min-h-11`}>
            {a.save}
          </button>
        </div>
      )}

      {roster.length > 0 && others.length > 0 && <h3 className="mb-2 text-sm font-bold text-brand">{a.others}</h3>}
      {roster.length > 0 && others.length === 0 ? null : others.length === 0 ? (
        <Empty>{c.noWorkers}</Empty>
      ) : (
        <ul id="crew-list" className="grid gap-2">
          {others.map((l) => (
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

          {/* نفس النموذج يسجّل الحضور والخدّام الجديد: «كمّل» ما يضيّع حتّى حاجة مكتوبة (28/11/2026) */}
          <form action={saveCrewAction} id="worker-form" className="grid gap-3 rounded-lg bg-canvas p-3">
            {hidden}
            <h3 className="text-sm font-bold text-brand">{c.workerNew}</h3>
            {roster.length > 0 && <p className="text-xs text-muted">{a.newHint}</p>}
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
        {/* «كمّل» يسجّل الخدّام المكتوب في النموذج قبل ما يعدّي (28/11/2026): فارغ ← يعدّي برك */}
        {draft ? (
          <button id="crew-next" type="submit" form="worker-form" name="then" value="next" formNoValidate className={`${btnPrimary} ${big}`}>
            {c.next}
          </button>
        ) : (
          <Link href={nextHref} className={`${btnPrimary} ${big}`}>
            {c.next}
          </Link>
        )}
      </div>
    </Card>
  )
}

// ───────────────────────────────────────────────── طلب السلعة

const NEED_TONE: Record<string, Tone> = { sent: 'amber', approved: 'green', refused: 'red' }

/** شاشة طلب السلعة وحدو (03/12/2026): الإشعار يهزّ لها، وكلّ طلب في القوائم يتحلّ منها */
export const needHref = (locale: Locale, need: Pick<SiteNeed, 'id' | 'project_id'>): string => `/${locale}/admin/chantiers/${need.project_id}/besoin/${need.id}`

function NeedItem({ need, locale, t, withSite = false, open = false, children }: { need: SiteNeed; locale: Locale; t: Dict; withSite?: boolean; open?: boolean; children?: React.ReactNode }) {
  const n = t.chantier.needs
  return (
    <li id={`need-${need.id}`} className="grid gap-2 rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">
          {open ? (
            <Link href={needHref(locale, need)} className="num font-semibold text-brand underline underline-offset-4">
              {ltr(need.ref)}
            </Link>
          ) : (
            ltr(need.ref)
          )}{' '}
          · {formatDate(need.created_at)} · {n.by} {need.requester}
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


/**
 * compact (admin, 09/12/2026): a worksite card, or the same body folded behind one line with its count — on the worksite
 * page (app/[locale]/admin/chantiers/[id]) every list is a fold. Elsewhere the card is as it was.
 */
export function FoldOrCard({ fold, id, title, count, hint, children }: { fold: boolean; id: string; title: string; count: number; hint?: string; children: React.ReactNode }) {
  return fold ? (
    <details id={id} className="ak-fold open:col-span-2">
      <summary>
        {title} (<span className="num">{count}</span>)
      </summary>
      <div>{children}</div>
    </details>
  ) : (
    <Card title={title} hint={hint} className="mt-5">
      {children}
    </Card>
  )
}

/** في صفحة الحضيرة: طلباتها، وزرّ «اطلب سلعة» لمن أُعطي ذلك (يفتح شاشته) */
export function SiteNeedsCard({ needs, canAsk, askHref, locale, t, fold = false }: { needs: SiteNeed[]; canAsk: boolean; askHref: string; locale: Locale; t: Dict; fold?: boolean }) {
  const n = t.chantier.needs
  return (
    <FoldOrCard fold={fold} id="site-needs" title={n.title} count={needs.length}>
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
              <NeedItem key={need.id} need={need} locale={locale} t={t} open>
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
    </FoldOrCard>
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
              <NeedItem key={need.id} need={need} locale={locale} t={t} withSite open>
                {canDecide && (
                  <Link href={`${needHref(locale, need)}#qui-vend`} className="justify-self-start text-sm font-semibold text-brand underline underline-offset-4">
                    {n.whoSells}
                  </Link>
                )}
                {canDecide && <NeedDecision need={need} locale={locale} t={t} />}
              </NeedItem>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}

/** وافق، ولّا ارفض بسبب. من شاشة الطلب (`detail`) القرار يرجع لشاشة الطلب، النتيجة فوق */
function NeedDecision({ need, locale, t, detail = false }: { need: SiteNeed; locale: Locale; t: Dict; detail?: boolean }) {
  const n = t.chantier.needs
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="need_id" value={need.id} />
      {detail && <input type="hidden" name="from" value="detail" />}
    </>
  )
  return (
    <div className="grid gap-2 border-t border-line pt-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
      <form action={decideSiteNeedAction}>
        {hidden}
        <input type="hidden" name="to" value="approved" />
        <button type="submit" className={`${btnGold} min-h-11`}>
          {n.approve}
        </button>
      </form>
      <form action={decideSiteNeedAction} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        {hidden}
        <input type="hidden" name="to" value="refused" />
        <Field label={n.refuseNote}>
          <input name="note" required minLength={3} maxLength={400} aria-label={`${n.refuseNote} — ${need.ref}`} className="ui-input" />
        </Field>
        <button type="submit" className={btnDanger}>
          {n.refuse}
        </button>
      </form>
    </div>
  )
}

/**
 * شاشة طلب سلعة وحدو (03/12/2026، «كي ننزل على طلب السلعة يهزني طول طلب السلعة»): الطلب كامل بحضيرتو،
 * القرار لمن يصادق (والطلب مازال يستنّى)، «عاود اطلب» لمن يطلب السلعة، و«اعمل طلب شراء» بعد الموافقة.
 */
export function NeedDetailCard({ need, canDecide, againHref, purchaseHref, locale, t }: { need: SiteNeed; canDecide: boolean; againHref: string | null; purchaseHref: string | null; locale: Locale; t: Dict }) {
  const n = t.chantier.needs
  return (
    <Card>
      <ul id="need-detail" className="grid gap-2">
        <NeedItem need={need} locale={locale} t={t} withSite>
          {need.decided_at && (
            <p className="text-xs text-muted">
              {n.decided}: <span className="num">{formatDate(need.decided_at)}</span>
            </p>
          )}
          {canDecide && need.status === 'sent' && <NeedDecision need={need} locale={locale} t={t} detail />}
          {(purchaseHref || againHref) && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-2">
              {purchaseHref && (
                <Link id="need-purchase" href={purchaseHref} className={`${btnGold} min-h-11`}>
                  {n.toPurchase}
                </Link>
              )}
              {againHref && (
                <Link href={againHref} className={`${btnGhost} min-h-11`}>
                  {n.again}
                </Link>
              )}
            </div>
          )}
        </NeedItem>
      </ul>
    </Card>
  )
}

// ───────────────────────────────────────────────── طلب النقلة (25/11/2026)

const TRANSPORT_TONE: Record<string, Tone> = { sent: 'amber', approved: 'green', refused: 'red', done: 'blue' }

/** شاشة طلب النقلة وحدو (03/12/2026) */
export const transportHref = (locale: Locale, x: Pick<SiteTransport, 'id' | 'project_id'>): string => `/${locale}/admin/chantiers/${x.project_id}/transport/${x.id}`

/** المبلغ كما يُكتب في خانة: بالفاصلة، بلا أصفار زائدة */
const asField = (value: number): string => String(value).replace('.', ',')

function TransportItem({ transport: x, locale, t, withSite = false, open = false, children }: { transport: SiteTransport; locale: Locale; t: Dict; withSite?: boolean; open?: boolean; children?: React.ReactNode }) {
  const n = t.chantier.transports
  return (
    <li id={`transport-${x.id}`} className="grid gap-2 rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">
          {open ? (
            <Link href={transportHref(locale, x)} className="num font-semibold text-brand underline underline-offset-4">
              {ltr(x.ref)}
            </Link>
          ) : (
            ltr(x.ref)
          )}{' '}
          · {formatDate(x.created_at)} · {n.by} {x.requester}
        </span>
        <Pill tone={TRANSPORT_TONE[x.status] ?? 'gray'}>{n.status[x.status]}</Pill>
      </div>
      {withSite && x.project && (
        <Link href={`/${locale}/admin/chantiers/${x.project_id}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          <span className="num me-2 text-xs font-normal text-muted">{ltr(x.project.ref)}</span>
          {x.project.name}
        </Link>
      )}
      <p className="text-sm leading-7 whitespace-pre-line text-ink">{x.load}</p>
      <dl className="grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-2">
        <div>
          <dt className="inline font-semibold">{n.pickup} </dt>
          <dd className="inline">{x.pickup}</dd>
        </div>
        {x.dropoff && (
          <div>
            <dt className="inline font-semibold">{n.dropoff} </dt>
            <dd className="inline">{x.dropoff}</dd>
          </div>
        )}
        {x.needed_on && (
          <div>
            <dt className="inline font-semibold">{n.neededOn} </dt>
            <dd className="inline">{formatDate(x.needed_on)}</dd>
          </div>
        )}
        <div>
          <dt className="inline font-semibold">{n.carrier}: </dt>
          <dd className="inline">{x.carrier ?? n.anyCarrier}</dd>
        </div>
        {x.price !== null && (
          <div className="sm:col-span-2">
            <dt className="inline font-semibold">{n.price}: </dt>
            <dd className="num inline font-semibold text-ink">{formatMoney(x.price, locale)}</dd>
            <dd>
              <AmountWords amount={x.price} locale={locale} />
            </dd>
          </div>
        )}
      </dl>
      {x.decision_note && <p className="rounded-md border border-warn/25 bg-warn-soft px-3 py-2 text-sm text-warn">{x.decision_note}</p>}
      {children}
    </li>
  )
}

/** في صفحة الحضيرة: طلبات النقلة، وزرّ «اطلب نقلة» لمن أُعطي ذلك (يفتح شاشته) */
export function SiteTransportsCard({ transports, canAsk, askHref, locale, t, fold = false }: { transports: SiteTransport[]; canAsk: boolean; askHref: string; locale: Locale; t: Dict; fold?: boolean }) {
  const n = t.chantier.transports
  return (
    <FoldOrCard fold={fold} id="site-transports" title={n.title} count={transports.length}>
      <div id="transports" className="scroll-mt-4">
        {canAsk && (
          <div className="mb-4">
            <Link id="transport-ask" href={askHref} className={`${btnPrimary} ${big}`}>
              {n.ask}
            </Link>
          </div>
        )}
        {transports.length === 0 ? (
          <Empty>{n.none}</Empty>
        ) : (
          <ul className="grid gap-2">
            {transports.map((x) => (
              <TransportItem key={x.id} transport={x} locale={locale} t={t} open>
                {canAsk && (
                  <div>
                    <Link href={`${askHref}?again=${x.id}`} className={`${btnGhost} ${btnSmall}`}>
                      {n.again}
                    </Link>
                  </div>
                )}
              </TransportItem>
            ))}
          </ul>
        )}
      </div>
    </FoldOrCard>
  )
}

/** في «الشراءات»: طلبات النقلة التي تنتظر القرار من كلّ الحضائر. يوافق أو يرفض (بسبب) من يقرّر في النقلة. */
export function PendingTransportsCard({ transports, canDecide, locale, t }: { transports: SiteTransport[]; canDecide: boolean; locale: Locale; t: Dict }) {
  const n = t.chantier.transports
  return (
    <Card title={n.pendingTitle} hint={n.pendingHint} className="mb-4">
      <div id="transports" className="scroll-mt-4">
        {transports.length === 0 ? (
          <Empty>{n.noPending}</Empty>
        ) : (
          <ul className="grid gap-2">
            {transports.map((x) => (
              <TransportItem key={x.id} transport={x} locale={locale} t={t} withSite open>
                {canDecide && <TransportDecision transport={x} locale={locale} t={t} />}
              </TransportItem>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}

function TransportDecision({ transport: x, locale, t, detail = false }: { transport: SiteTransport; locale: Locale; t: Dict; detail?: boolean }) {
  const n = t.chantier.transports
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="transport_id" value={x.id} />
      {detail && <input type="hidden" name="from" value="detail" />}
    </>
  )
  return (
    <div className="grid gap-2 border-t border-line pt-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
      <form action={decideSiteTransportAction}>
        {hidden}
        <input type="hidden" name="to" value="approved" />
        <button type="submit" className={`${btnGold} min-h-11`}>
          {n.approve}
        </button>
      </form>
      <form action={decideSiteTransportAction} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        {hidden}
        <input type="hidden" name="to" value="refused" />
        <Field label={n.refuseNote}>
          <input name="note" required minLength={3} maxLength={400} aria-label={`${n.refuseNote} — ${x.ref}`} className="ui-input" />
        </Field>
        <button type="submit" className={btnDanger}>
          {n.refuse}
        </button>
      </form>
    </div>
  )
}

/** شاشة طلب نقلة وحدو (03/12/2026): الطلب كامل، القرار لمن يقرّر (والطلب مازال يستنّى)، و«عاود اطلب» */
export function TransportDetailCard({ transport: x, canDecide, againHref, locale, t }: { transport: SiteTransport; canDecide: boolean; againHref: string | null; locale: Locale; t: Dict }) {
  const n = t.chantier.transports
  return (
    <Card>
      <ul id="transport-detail" className="grid gap-2">
        <TransportItem transport={x} locale={locale} t={t} withSite>
          {x.decided_at && (
            <p className="text-xs text-muted">
              {n.decided}: <span className="num">{formatDate(x.decided_at)}</span>
            </p>
          )}
          {canDecide && x.status === 'sent' && <TransportDecision transport={x} locale={locale} t={t} detail />}
          {againHref && (
            <div className="border-t border-line pt-2">
              <Link href={againHref} className={`${btnGhost} min-h-11`}>
                {n.again}
              </Link>
            </div>
          )}
        </TransportItem>
      </ul>
    </Card>
  )
}

/**
 * تقرير اليوم، خطوة «مصاريف أخرى»: النقلات الموافَق عليها ولم تُسجَّل. ضغطة تكتب سطر «نقل» بالناقل والمبلغ
 * (معمَّر بالسوم المتّفق عليه، ويُبدَّل كان خلّص غيرو).
 */
export function TransportCostsBox({ transports, hidden, locale, t }: { transports: SiteTransport[]; hidden: React.ReactNode; locale: Locale; t: Dict }) {
  const n = t.chantier.transports
  if (transports.length === 0) return null
  return (
    <div id="transport-costs" className="mb-4 grid gap-3 rounded-lg border border-gold/30 bg-gold-soft/40 p-3">
      <div>
        <h3 className="text-sm font-bold text-brand">{n.costTitle}</h3>
        <p className="mt-0.5 text-xs leading-5 text-muted">{n.costHint}</p>
      </div>
      <ul className="grid gap-2">
        {transports.map((x) => (
          <TransportItem key={x.id} transport={x} locale={locale} t={t}>
            <form action={recordTransportCostAction} className="grid gap-2 border-t border-line pt-2 sm:grid-cols-[12rem_auto] sm:items-end">
              {hidden}
              <input type="hidden" name="transport_id" value={x.id} />
              <Field label={n.paid}>
                <input id={`tr-amount-${x.id}`} name="amount" required inputMode="decimal" dir="ltr" defaultValue={x.price === null ? '' : asField(x.price)} className={`${inputCls} num min-h-11`} />
              </Field>
              <button type="submit" className={`${btnPrimary} min-h-11`}>
                {n.record}
              </button>
            </form>
          </TransportItem>
        ))}
      </ul>
    </div>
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
        {state.returned > 0 && (
          <dd className="mt-1 text-xs text-muted">
            {f.returned}: <span className="num">{formatMoney(state.returned, locale)}</span>
          </dd>
        )}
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

/**
 * «عهدتي» في أوّل صفحة الحضيرة (30/11/2026، صاحب المشروع: «يبدا من الفوق قداش عنده فيها فلوس وكيف يصرف حاجة منها
 * تنقص»): الرقم الكبير هو اللي في جيبو توّا، وينقص من أوّل ما يكتب مصروف. «اطلب عهدة» ← شاشة الطلب.
 */
export function MyFloatCard({
  state,
  pending,
  requestHref,
  statementHref = null,
  locale,
  t,
}: {
  state: FloatState
  /** طلبو اللي يستنّى، كان فمّا */
  pending: AdvanceRequest | null
  /** شاشة «اطلب عهدة»: لمن يسيّر الحضيرة وهو في فريقها */
  requestHref: string | null
  /** «كشف حسابي» (05/12/2026): العهدة بالسطور والفرقة من الأوّل */
  statementHref?: string | null
  locale: Locale
  t: Dict
}) {
  const f = t.chantier.float
  const over = state.left < 0
  const empty = state.given === 0 && state.spent === 0 && state.pending === 0
  return (
    <section id="ma-caisse" className={`mb-4 scroll-mt-4 rounded-xl border p-4 sm:p-5 ${over ? 'border-warn/40 bg-warn-soft' : 'border-brand/20 bg-surface'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-muted">{over ? f.inHandOver : f.inHand}</p>
          {empty ? (
            <p className="mt-1 text-sm text-ink-soft">{f.inHandNone}</p>
          ) : (
            <p className={`num display mt-1 text-3xl font-extrabold ${over ? 'text-warn' : 'text-brand'}`}>
              {formatMoney(Math.abs(state.left), locale)}
              <AmountWords amount={Math.abs(state.left)} locale={locale} />
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statementHref && (
            <Link id="ma-caisse-kashf" href={statementHref} className={`${btnGhost} min-h-11`}>
              {t.chantier.pay.mine.open}
            </Link>
          )}
          {requestHref && !pending && (
            <Link id="ahda-request" href={requestHref} className={`${btnGold} min-h-11`}>
              {f.request}
            </Link>
          )}
        </div>
      </div>
      {!empty && (
        <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">{f.given}</dt>
            <dd className="num text-sm font-semibold text-ink">
              {formatMoney(state.given, locale)}
              <AmountWords amount={state.given} locale={locale} />
            </dd>
          </div>
          {state.returned > 0 && (
            <div>
              <dt className="text-xs text-muted">{f.returned}</dt>
              <dd className="num text-sm font-semibold text-ink">
                {formatMoney(state.returned, locale)}
                <AmountWords amount={state.returned} locale={locale} />
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-muted">{f.spent}</dt>
            <dd className="num text-sm font-semibold text-ink">
              {formatMoney(state.spent + state.pending, locale)}
              <AmountWords amount={state.spent + state.pending} locale={locale} />
            </dd>
          </div>
          {state.pending > 0 && (
            <div>
              <dt className="text-xs text-muted">{f.ofWhichDraft}</dt>
              <dd className="num text-sm text-ink-soft">
                {formatMoney(state.pending, locale)}
                <AmountWords amount={state.pending} locale={locale} />
              </dd>
            </div>
          )}
        </dl>
      )}
      {pending && (
        <Link href={requestHref ?? '#'} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#f2d77e] bg-gold-soft px-3 py-2 text-sm">
          <span className="font-semibold text-gold">
            {f.requestPending}: <span className="num">{formatMoney(pending.amount, locale)}</span>
            <AmountWords amount={pending.amount} locale={locale} />
          </span>
          <span className="num text-xs text-muted">{ltr(pending.ref)}</span>
        </Link>
      )}
    </section>
  )
}

/** «العهدة» في صفحة الميزانية: من سُلّم له، كم صرف، وما بقي عنده — ونموذج التسليم لمن يسجّل العهدة، والإلغاء لمن يلغي سطور المال */
export function AdvancesCard({
  projectId,
  advances,
  floats,
  members,
  requests = [],
  canGive,
  canCancel,
  today,
  locale,
  t,
  fold = false,
}: {
  projectId: string
  advances: Advance[]
  floats: Map<string, FloatState>
  members: { user_id: string; full_name: string }[]
  /** طلبات العهدة اللي تستنّى (30/11/2026): كلّ واحد ← شاشة القرار */
  requests?: AdvanceRequest[]
  canGive: boolean
  canCancel: boolean
  today: string
  locale: Locale
  t: Dict
  /** the budget page (admin compact, 08/12): the same content folded behind one line with its count, open when a request waits */
  fold?: boolean
}) {
  const f = t.chantier.float
  const nameOfUser = (id: string) => members.find((m) => m.user_id === id)?.full_name ?? advances.find((a) => a.user_id === id)?.holder ?? '—'
  const holders = [...floats.entries()].filter(([, s]) => s.given > 0 || s.spent > 0 || s.pending > 0)
  const waiting = requests.filter((r) => r.status === 'pending')
  const frame = (body: React.ReactNode) =>
    fold ? (
      <details id="avances-fold" className="ak-fold" open={waiting.length > 0}>
        <summary>
          {f.title} (<span className="num">{advances.length}</span>)
        </summary>
        {body}
      </details>
    ) : (
      <Card title={f.title} hint={f.hint} className="mt-5">
        {body}
      </Card>
    )

  return frame(
      <div id="avances" className="scroll-mt-4 grid gap-4">
        {waiting.length > 0 && (
          <div id="ahda-requests" className="grid gap-2 rounded-lg border border-[#f2d77e] bg-gold-soft p-3">
            <p className="text-sm font-bold text-gold">{f.requestsTitle}</p>
            <ul className="grid gap-2">
              {waiting.map((r) => (
                <li key={r.id}>
                  <Link href={`/${locale}/admin/projets/${projectId}/budget/ahda/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2 hover:border-gold-light">
                    <span className="min-w-0 text-sm text-ink">
                      <span className="num me-2 text-xs text-muted">{ltr(r.ref)}</span>
                      <strong>{r.requester}</strong>
                      {r.reason ? <span className="text-ink-soft"> · {r.reason}</span> : null}
                    </span>
                    <span className="num text-base font-bold text-ink">
                      {formatMoney(r.amount, locale)}
                      <AmountWords amount={r.amount} locale={locale} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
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
                  <form id={`advance-cancel-${a.id}`} action={cancelSiteAdvanceAction} className="grid gap-2 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="project_id" value={projectId} />
                    <input type="hidden" name="advance_id" value={a.id} />
                    <FieldMessages messages={{ reason: t.err.reason_required }} fallback={t.err.generic} />
                    <Field label={f.cancelReason}>
                      <input name="reason" required minLength={3} maxLength={300} aria-label={`${f.cancelReason} — ${a.ref}`} className="ui-input" />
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
                <select id="adv-user" name="user_id" required defaultValue={members[0]?.user_id ?? ''} className="ui-input">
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
                <input id="adv-date" name="given_on" type="date" dir="ltr" required max={today} defaultValue={today} className="ui-input" />
              </Field>
              <Field label={f.method}>
                <select id="adv-method" name="method" defaultValue="especes" className="ui-input">
                  {ADVANCE_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {(f.methods as Record<string, string>)[m]}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label={f.note} optional={t.common.optional}>
                  <input id="adv-note" name="note" maxLength={300} className="ui-input" />
                </Field>
              </div>
              <div className="flex items-end">
                <button type="submit" className={btnPrimary}>
                  {f.give}
                </button>
              </div>
            </form>
          ))}
      </div>,
  )
}
