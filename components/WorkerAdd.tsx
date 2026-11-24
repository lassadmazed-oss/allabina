'use client'

import { useState } from 'react'

type Trade = { id: string; name: string; unit: string; amount: number }
type Known = { name: string; labor_category_id: string | null; unit_amount: number }

const asField = (value: number): string => String(value).replace('.', ',')

/**
 * خانات «خدّام جديد» في تقرير اليوم — تتعمّر وحدها (24/11/2026: «حاجة معمّرة … ما ياخذش برشا وقت»):
 * اختيار الصنعة يحطّ أجرها، واسمٌ خدم من قبل في هذه الحضيرة يجيب صنعته وأجره الأخيرين.
 * الخانات عادية داخل نموذج الصفحة: الخادم يفحص كلّ شيء، وبلا جافاسكربت تُكتب باليد.
 */
export default function WorkerAdd({
  trades,
  known,
  inputCls,
  labels,
}: {
  trades: Trade[]
  known: Known[]
  inputCls: string
  labels: { name: string; trade: string; days: string; meters: string; dayRate: string; meterRate: string }
}) {
  const [tradeId, setTradeId] = useState(trades[0]?.id ?? '')
  const [rate, setRate] = useState(trades[0] ? asField(trades[0].amount) : '')
  const trade = trades.find((x) => x.id === tradeId)
  const perMeter = trade?.unit === 'm2'

  const pickTrade = (id: string) => {
    setTradeId(id)
    const next = trades.find((x) => x.id === id)
    if (next) setRate(asField(next.amount))
  }
  const typed = (name: string) => {
    const key = name.replace(/\s+/g, ' ').trim().toLocaleLowerCase()
    const before = known.find((w) => w.name.toLocaleLowerCase() === key)
    if (!before) return
    if (before.labor_category_id && trades.some((x) => x.id === before.labor_category_id)) setTradeId(before.labor_category_id)
    setRate(asField(before.unit_amount))
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="block sm:col-span-2 lg:col-span-1">
        <span className="mb-1 block text-xs font-semibold text-ink-soft">{labels.name}</span>
        <input id="worker-name" name="worker_name" required minLength={2} maxLength={80} list="worker-names" autoComplete="off" onChange={(e) => typed(e.target.value)} className={`${inputCls} min-h-11 text-base`} />
        <datalist id="worker-names">
          {known.map((w) => (
            <option key={w.name} value={w.name} />
          ))}
        </datalist>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-ink-soft">{labels.trade}</span>
        <select id="worker-trade" name="labor_category_id" required value={tradeId} onChange={(e) => pickTrade(e.target.value)} className={`${inputCls} min-h-11`}>
          {trades.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-ink-soft">{perMeter ? labels.meters : labels.days}</span>
        <input id="worker-quantity" name="quantity" inputMode="decimal" dir="ltr" defaultValue="1" className={`${inputCls} num min-h-11`} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-ink-soft">{perMeter ? labels.meterRate : labels.dayRate}</span>
        <input id="worker-rate" name="rate" inputMode="decimal" dir="ltr" value={rate} onChange={(e) => setRate(e.target.value)} className={`${inputCls} num min-h-11`} />
      </label>
    </div>
  )
}
