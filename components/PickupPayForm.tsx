'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import AmountWords from '@/components/AmountWords'
import { payPickupFromFloatAction } from '@/lib/actions/need-pickup'
import { formatMoney, formatQuantity, parseDecimal } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { shrinkBatch } from '@/lib/photo-shrink'

/**
 * «أخذت السلعة وخلّصت من عهدتي» — الشراءات 3ب-1 (11/12/2026). الشيف يعمّر الكمّيات اللي خذاها (معمّرة بالباقي)،
 * المبلغ اللي خلّصو (معمّر بمجموع الطلبية، وبالحروف تحتو)، نمرة البون، النهار، وتصويرة الفاتورة ولّا البون (لازمة).
 * التصويرة تتصغّر هنا قبل ما تتبعث (كيما وصل التسليم: البون يتقرا)؛ الخادم يفحصها من جديد.
 * المبلغ فوق العهدة: يبان «ناقص X» ورابط «اطلب عهدة» قبل ما يبعث (والخادم يمنعو زادة).
 */

type Line = { id: string; name: string; unit: string; ordered: number; received: number; remaining: number }
type Labels = {
  lines: string
  ordered: string
  received: string
  taken: string
  amount: string
  amountHint: string
  invoiceNo: string
  date: string
  photo: string
  photoPick: string
  photoChosen: string
  floatLeft: string
  floatShort: string
  askFloat: string
  notTwice: string
  send: string
  preparing: string
  sending: string
  optional: string
}

const decimal = (n: number): string => String(n).replace('.', ',')

export default function PickupPayForm({
  locale,
  projectId,
  needId,
  orderId,
  requestKey,
  lines,
  total,
  left,
  today,
  earliest,
  askHref,
  donePath,
  labels,
  errors,
}: {
  locale: Locale
  projectId: string
  needId: string
  orderId: string
  requestKey: string
  lines: Line[]
  /** مجموع اللي باقي في الطلبية بالأداء: المبلغ يبدا بيه */
  total: number
  /** اللي قاعد في عهدتو توّا */
  left: number
  today: string
  earliest?: string
  askHref: string | null
  donePath: string
  labels: Labels
  errors: Record<string, string>
}) {
  const router = useRouter()
  const [amount, setAmount] = useState(total > 0 ? decimal(total) : '')
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const value = parseDecimal(amount)
  const short = value !== null && value > 0 ? Math.round(value * 1000) - Math.round(left * 1000) : 0

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (!photo) {
      setError(errors.pickup_photo ?? errors.generic)
      return
    }
    const form = new FormData(event.currentTarget)
    form.delete('photo')
    setBusy(labels.preparing)
    // البون يتقرا: مقاس أكبر من صور الحضيرة (كيما DeliveryNoteInput)
    const parts = await shrinkBatch([photo], [
      [2000, 0.82],
      [1600, 0.7],
      [1280, 0.6],
    ])
    const small = parts?.[0]?.[0]
    if (!small) {
      setBusy('')
      setError(errors.file_too_big ?? errors.generic)
      return
    }
    form.set('photo', small)
    setBusy(labels.sending)
    const result = await payPickupFromFloatAction(form).catch(() => ({ ok: false, error: 'generic' }) as { ok: boolean; error?: string })
    if (!result.ok) {
      setBusy('')
      setError(errors[result.error ?? 'generic'] ?? errors.generic)
      return
    }
    router.replace(donePath)
    router.refresh()
  }

  return (
    <form id="pay-form" onSubmit={send} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="need_id" value={needId} />
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="request_key" value={requestKey} />

      <fieldset id="pay-lines" className="grid gap-2">
        <legend className="mb-1 text-sm font-bold text-brand">{labels.lines}</legend>
        {lines.map((l) => (
          <div key={l.id} className="grid grid-cols-[1fr_8rem] items-end gap-3 rounded-lg border border-line bg-canvas px-3 py-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{l.name}</p>
              <p className="text-xs text-muted">
                {labels.ordered} <span className="num">{formatQuantity(l.ordered)}</span> {l.unit}
                {l.received > 0 && (
                  <>
                    {' · '}
                    {labels.received} <span className="num">{formatQuantity(l.received)}</span>
                  </>
                )}
              </p>
            </div>
            <label className="grid gap-1 text-xs font-semibold text-muted">
              {labels.taken} ({l.unit})
              <input
                id={`pay-q-${l.id}`}
                name={`qty:${l.id}`}
                inputMode="decimal"
                dir="ltr"
                defaultValue={decimal(l.remaining)}
                className="ui-input num min-h-11 text-base font-bold"
              />
            </label>
          </div>
        ))}
      </fieldset>

      <div className="grid gap-1">
        <label htmlFor="pay-amount" className="text-sm font-bold text-ink">
          {labels.amount}
        </label>
        <input
          id="pay-amount"
          name="amount"
          required
          inputMode="decimal"
          dir="ltr"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="ui-input num min-h-12 text-lg font-bold"
        />
        <AmountWords amount={value} locale={locale} />
        <p className="text-xs text-muted">{labels.amountHint}</p>
      </div>

      <div id="pay-float" className={`rounded-lg px-3 py-2 text-sm ${short > 0 ? 'bg-warn-soft' : 'bg-ok-soft'}`}>
        <p className="text-ink">
          {labels.floatLeft} <span className="num font-bold">{formatMoney(left, locale)}</span>
        </p>
        <AmountWords amount={left} locale={locale} />
        {short > 0 && (
          <p className="mt-1 font-semibold text-warn">
            {labels.floatShort} <span className="num">{formatMoney(short / 1000, locale)}</span>
            {askHref && (
              <>
                {' · '}
                <a href={askHref} className="text-brand underline underline-offset-4">
                  {labels.askFloat}
                </a>
              </>
            )}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold text-ink">
          <span>
            {labels.invoiceNo} <span className="text-xs font-normal text-muted">({labels.optional})</span>
          </span>
          <input id="pay-no" name="invoice_no" dir="ltr" maxLength={60} className="ui-input min-h-11" />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-ink">
          {labels.date}
          <input id="pay-date" name="received_on" type="date" dir="ltr" required max={today} min={earliest} defaultValue={today} className="ui-input min-h-11" />
        </label>
      </div>

      <div className="grid gap-1">
        <span className="text-sm font-bold text-ink">{labels.photo}</span>
        <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong bg-canvas px-4 py-5 text-center transition hover:border-brand">
          <span className="display text-base font-bold text-brand">{labels.photoPick}</span>
          {photo && (
            <span className="text-sm text-ink-soft">
              {labels.photoChosen} <bdi>{photo.name}</bdi>
            </span>
          )}
          <input
            id="pay-photo"
            name="photo"
            type="file"
            data-own-size=""
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              setError('')
              setPhoto(e.target.files?.[0] ?? null)
            }}
          />
        </label>
      </div>

      <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-muted">{labels.notTwice}</p>

      {error && (
        <p role="alert" className="rounded-lg border border-bad/25 bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy !== '' || short > 0}
        className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-4 text-base font-semibold text-white transition hover:bg-brand-deep disabled:opacity-50"
      >
        {busy || labels.send}
      </button>
    </form>
  )
}
