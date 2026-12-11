'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import AmountWords from '@/components/AmountWords'
import { enterOfficeQuoteAction } from '@/lib/actions/need-office-quote'
import { formatMoney, formatQuantity, parseDecimal } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { shrinkBatch } from '@/lib/photo-shrink'

/**
 * «عمّر السوم اللي عطاتهولنا الشركة» — الشراءات 3ب-2 (11/12/2026). سطور طلب الديفي بكمّياتها، وقدّام كلّ سطر سوم
 * الوحدة بالأداء (الفارغ = ما عطاتش فيه سوم)، المجموع بالحروف يتحسب وانت تكتب، مدّة التسليم، ملاحظة، وديفي الشركة
 * (تصويرة ولّا PDF، ماهوش لازم). التصويرة تتصغّر هنا قبل ما تتبعث؛ الـPDF يمشي كيما هو (حتّى 4 MB).
 */

type Line = { id: string; name: string; unit: string; quantity: number; price: number | null }
type Labels = {
  lines: string
  qty: string
  unitPrice: string
  total: string
  totalHint: string
  days: string
  note: string
  notePlaceholder: string
  doc: string
  docPick: string
  docChosen: string
  send: string
  preparing: string
  sending: string
  optional: string
}

const PDF_MAX = 4 * 1024 * 1024
const decimal = (n: number): string => String(n).replace('.', ',')

export default function OfficeQuoteForm({
  locale,
  needId,
  supplierId,
  lines,
  days,
  note,
  donePath,
  labels,
  errors,
}: {
  locale: Locale
  needId: string
  supplierId: string
  lines: Line[]
  days: number | null
  note: string | null
  donePath: string
  labels: Labels
  errors: Record<string, string>
}) {
  const router = useRouter()
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.id, l.price !== null ? decimal(l.price) : ''])))
  const [doc, setDoc] = useState<File | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const totalMillimes = lines.reduce((sum, l) => {
    const p = parseDecimal(prices[l.id])
    return p !== null && p > 0 ? sum + Math.round(l.quantity * p * 1000) : sum
  }, 0)
  const total = totalMillimes / 1000

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    const form = new FormData(event.currentTarget)
    form.delete('photo')
    if (doc) {
      if (doc.type === 'application/pdf') {
        if (doc.size > PDF_MAX) {
          setError(errors.file_too_big ?? errors.generic)
          return
        }
        form.set('photo', doc)
      } else {
        setBusy(labels.preparing)
        // الديفي يتقرا: نفس مقاس وصل التسليم
        const parts = await shrinkBatch([doc], [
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
      }
    }
    setBusy(labels.sending)
    const result = await enterOfficeQuoteAction(form).catch(() => ({ ok: false, error: 'generic' }) as { ok: boolean; error?: string })
    if (!result.ok) {
      setBusy('')
      setError(errors[result.error ?? 'generic'] ?? errors.generic)
      return
    }
    router.replace(donePath)
    router.refresh()
  }

  return (
    <form id="oq-form" onSubmit={send} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="need_id" value={needId} />
      <input type="hidden" name="supplier_id" value={supplierId} />

      <fieldset id="oq-lines" className="grid gap-2">
        <legend className="mb-1 text-sm font-bold text-brand">{labels.lines}</legend>
        {lines.map((l) => {
          const p = parseDecimal(prices[l.id])
          const lineTotal = p !== null && p > 0 ? Math.round(l.quantity * p * 1000) / 1000 : null
          return (
            <div key={l.id} className="grid grid-cols-[1fr_9rem] items-end gap-3 rounded-lg border border-line bg-canvas px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{l.name}</p>
                <p className="text-xs text-muted">
                  {labels.qty} <span className="num">{formatQuantity(l.quantity)}</span> {l.unit}
                  {lineTotal !== null && (
                    <>
                      {' · '}
                      <span className="num font-semibold text-ink">{formatMoney(lineTotal, locale)}</span>
                    </>
                  )}
                </p>
              </div>
              <label className="grid gap-1 text-xs font-semibold text-muted">
                {labels.unitPrice}
                <input
                  id={`oq-p-${l.id}`}
                  name={`price_${l.id}`}
                  inputMode="decimal"
                  dir="ltr"
                  value={prices[l.id] ?? ''}
                  onChange={(e) => setPrices((cur) => ({ ...cur, [l.id]: e.target.value }))}
                  className="ui-input num min-h-11 text-base font-bold"
                />
              </label>
            </div>
          )
        })}
      </fieldset>

      <div id="oq-total" className="rounded-lg bg-canvas px-3 py-2 text-sm">
        <p className="text-ink">
          {labels.total} <span className="num font-bold">{formatMoney(total, locale)}</span>
        </p>
        <AmountWords amount={total} locale={locale} />
        <p className="mt-1 text-xs text-muted">{labels.totalHint}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold text-ink">
          <span>
            {labels.days} <span className="text-xs font-normal text-muted">({labels.optional})</span>
          </span>
          <input id="oq-days" name="delivery_days" inputMode="numeric" dir="ltr" maxLength={3} defaultValue={days ?? ''} className="ui-input num min-h-11" />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-ink">
          <span>
            {labels.note} <span className="text-xs font-normal text-muted">({labels.optional})</span>
          </span>
          <input id="oq-note" name="note" maxLength={1000} defaultValue={note ?? ''} placeholder={labels.notePlaceholder} className="ui-input min-h-11" />
        </label>
      </div>

      <div className="grid gap-1">
        <span className="text-sm font-bold text-ink">
          {labels.doc} <span className="text-xs font-normal text-muted">({labels.optional})</span>
        </span>
        <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong bg-canvas px-4 py-4 text-center transition hover:border-brand">
          <span className="display text-base font-bold text-brand">{labels.docPick}</span>
          {doc && (
            <span className="text-sm text-ink-soft">
              {labels.docChosen} <bdi>{doc.name}</bdi>
            </span>
          )}
          <input
            id="oq-doc"
            name="photo"
            type="file"
            data-own-size=""
            accept="image/*,application/pdf"
            className="sr-only"
            onChange={(e) => {
              setError('')
              setDoc(e.target.files?.[0] ?? null)
            }}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-bad/25 bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy !== '' || totalMillimes === 0}
        className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-4 text-base font-semibold text-white transition hover:bg-brand-deep disabled:opacity-50"
      >
        {busy || labels.send}
      </button>
    </form>
  )
}
