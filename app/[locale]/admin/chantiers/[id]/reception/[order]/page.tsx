import { notFound } from 'next/navigation'
import DeliveryNoteInput from '@/components/DeliveryNoteInput'
import { ORDER_TONE } from '@/components/SiteReception'
import { Banner, Card, Empty, Field, Pill, btnPrimary, inputCls } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { recordSiteDeliveryAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { isUuid, withFlash } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits } from '@/lib/queries'
import { getSiteOrder } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { BACKFILL_DAYS, DELIVERY_NOTES_PER_ORDER, DELIVERY_NOTES_PER_UPLOAD, isAwaiting, tunisToday } from '@/lib/sites'
import '@/styles/v4/admin-fit.css'
import KeepFold from '@/components/admin/kit/KeepFold'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.goods.screenTitle }
}

const decimal = (n: number): string => String(n).replace('.', ',')

/**
 * «سجّل الاستلام» — شاشة وحدها (قاعدته: كلّ زرّ شاشة، والنتيجة في الأعلى). «باهي كمّل استلام السلعة من صفحة
 * الحضيرة» (25/11/2026).
 * معمَّرة قدّ ما يمكن: كلّ سطر بالباقي منه — وصل الكلّ؟ ضغطة واحدة. وصل ناقص؟ يبدّل الرقم.
 * لا ثمن ولا مبلغ في هذه الشاشة: من يستلم السلعة لا يرى كلفتها.
 */
export default async function SiteReceptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; order: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id, order: orderId } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id) && isUuid(orderId)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getSiteOrder(id, orderId), getAllUnits()]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.receive')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  // الطلبية من طلبيات هذه الحضيرة وحدها: معرّف طلبية حضيرة أخرى في العنوان لا يفتح شيئاً
  const [project, order, units] = (await dataRead)!
  if (!project || !order) notFound()

  const g = t.chantier.goods
  const today = tunisToday()
  const here = `/${locale}/admin/chantiers/${id}/reception/${orderId}`
  const open = order.lines.filter((l) => l.remaining > 0)
  const canRecord = isAwaiting(order.status) && open.length > 0 && project.status !== 'archived'
  // من يسيّر الحضائر كلّها يكتب يوماً قديماً؛ غيره يرجع أيّاماً قليلة (كتقرير اليوم)
  const earliest = access.all ? undefined : new Date(Date.parse(`${today}T00:00:00Z`) - BACKFILL_DAYS * 86_400_000).toISOString().slice(0, 10)
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }
  const lineName = (itemId: string) => nameOf(locale, order.lines.find((l) => l.id === itemId)?.material)
  const lineUnit = (itemId: string) => unitName(order.lines.find((l) => l.id === itemId)?.unit_code ?? '')

  return (
    <>
      <PageHead title={g.screenTitle} sub={`${order.supplier} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div id="reception-status" className="mb-3 flex flex-wrap items-center gap-3">
        <Pill tone={ORDER_TONE[order.status] ?? 'gray'}>{(g.status as Record<string, string>)[order.status] ?? order.status}</Pill>
        <span className="num text-xs text-muted">{ltr(order.ref)}</span>
        {order.expected_date && (
          <span className="text-xs text-muted">
            {g.expected}: {formatDate(order.expected_date)}
          </span>
        )}
      </div>

      {!canRecord ? (
        <Banner tone={order.status === 'received' ? 'ok' : 'info'}>{order.status === 'received' ? g.complete : g.closed}</Banner>
      ) : (
        <Card title={g.formTitle} hint={g.screenHint}>
          <form id="reception-form" action={recordSiteDeliveryAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="project_id" value={id} />
            <input type="hidden" name="order_id" value={orderId} />
            <Fit min={160} label={g.formTitle}>
              <ul className="grid gap-3">
                {open.map((l) => (
                  <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-end gap-2 rounded-lg border border-line p-3 sm:grid-cols-[minmax(0,1fr)_13rem]">
                    <div className="min-w-0">
                      <p className="text-base font-bold break-words text-brand">{nameOf(locale, l.material)}</p>
                      <p className="text-xs text-muted">
                        {g.ordered}: <span className="num">{formatQuantity(l.ordered)}</span> {unitName(l.unit_code)}
                        {l.received > 0 && (
                          <>
                            {' '}
                            · {g.received}: <span className="num">{formatQuantity(l.received)}</span>
                          </>
                        )}
                      </p>
                    </div>
                    <Field label={`${g.arrived} (${unitName(l.unit_code)})`}>
                      <input id={`rq-${l.id}`} name={`qty:${l.id}`} inputMode="decimal" dir="ltr" defaultValue={decimal(l.remaining)} className={`${inputCls} num min-h-12 text-lg font-bold`} />
                    </Field>
                  </li>
                ))}
              </ul>
            </Fit>
            {/* admin compact (09/12/2026): the date, the note and the button on one row on a computer */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 @4xl:grid-cols-[repeat(3,minmax(0,1fr))_auto] @4xl:items-end">
              <div className="col-span-2 sm:col-span-1">
                <Field label={g.date}>
                  <input id="r-date" name="received_on" type="date" dir="ltr" required max={today} min={earliest} defaultValue={today} className={`${inputCls} min-h-11`} />
                </Field>
              </div>
              <Field label={g.noteNo} optional={t.common.optional}>
                <input id="r-no" name="delivery_note_no" dir="ltr" maxLength={60} className={`${inputCls} min-h-11`} />
              </Field>
              <Field label={g.note} optional={t.common.optional}>
                <input id="r-note" name="note" maxLength={300} className={`${inputCls} min-h-11`} />
              </Field>
              <div className="col-span-2 sm:col-span-3 @4xl:col-span-1">
                <button type="submit" className={`${btnPrimary} min-h-12 w-full text-base sm:w-auto sm:px-8`}>
                  {g.record}
                </button>
              </div>
            </div>
          </form>
        </Card>
      )}

      {/* admin compact (09/12/2026): the photo of the delivery note and the history, two lines with a count side by side;
          once nothing is left to receive they open, since they are all the screen holds */}
      <div className="ak-folds mt-3 items-start @4xl:grid-cols-2">
        {/* ── صورة وصل التسليم: بعد أوّل استلام ── */}
        {order.receipts.length > 0 && (
          <details id="reception-photo" className="ak-fold" open={!canRecord && order.notes === 0}>
            <summary>
              {g.photoTitle} (<span className="num">{formatNumber(order.notes)}</span>)
            </summary>
            <div id="bon-livraison" className="grid gap-3">
              <p className="text-xs text-muted">{g.photoHint}</p>
              {order.notes > 0 && (
                <p className="text-sm text-ink-soft">
                  {g.photoCount}: <span className="num font-bold text-ink">{formatNumber(order.notes)}</span>
                </p>
              )}
              {order.notes < DELIVERY_NOTES_PER_ORDER && (
                <DeliveryNoteInput
                  locale={locale}
                  projectId={id}
                  orderId={orderId}
                  perUpload={DELIVERY_NOTES_PER_UPLOAD}
                  donePath={withFlash(here, 'ok', 'delivery_note_added')}
                  labels={{ pick: g.photoPick, send: g.photoSend, preparing: t.chantier.preparing, sending: t.chantier.sending, chosen: t.chantier.photosChosen }}
                  errors={{
                    generic: t.err.generic,
                    not_found: t.err.not_found,
                    file_missing: t.err.file_missing,
                    file_too_big: t.err.file_too_big,
                    file_type: t.err.file_type,
                    too_many_files: t.err.too_many_files,
                  }}
                />
              )}
            </div>
          </details>
        )}

        {/* ── ما سُجّل من قبل ── */}
        <details id="reception-history" className="ak-fold" open={!canRecord}>
          <summary>
            {g.historyTitle} (<span className="num">{formatNumber(order.receipts.length)}</span>)
          </summary>
          <div>
            {order.receipts.length === 0 ? (
              <Empty>{g.noHistory}</Empty>
            ) : (
              <Fit min={200} label={g.historyTitle}>
                <ul id="receptions" className="grid gap-2">
                  {order.receipts.map((r) => (
                    <li key={r.id} className="grid gap-1 rounded-lg border border-line p-3">
                      <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-semibold text-ink">
                          <span className="num me-2 text-xs font-normal text-muted">{ltr(r.ref)}</span>
                          {formatDate(r.received_on)}
                        </span>
                        {r.receiver && (
                          <span className="text-xs text-muted">
                            {g.by} {r.receiver}
                          </span>
                        )}
                      </p>
                      <ul className="grid gap-0.5 text-sm text-ink-soft">
                        {r.lines.map((x) => (
                          <li key={x.order_item_id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                            <span className="min-w-0 break-words">{lineName(x.order_item_id)}</span>
                            <span>
                              <span className="num font-bold text-ink">{formatQuantity(x.quantity)}</span> {lineUnit(x.order_item_id)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {r.delivery_note_no && (
                        <p className="text-xs text-muted">
                          {g.noteNo}: <span className="num">{ltr(r.delivery_note_no)}</span>
                        </p>
                      )}
                      {r.note && <p className="rounded-md bg-canvas px-3 py-2 text-sm text-ink">{r.note}</p>}
                    </li>
                  ))}
                </ul>
              </Fit>
            )}
          </div>
        </details>
      </div>
    </>
  )
}
