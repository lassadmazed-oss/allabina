'use client'

import { useEffect, useState } from 'react'
import { formatQuantity } from '@/lib/format'
import '@/styles/v4/sim-legacy.css'

type Row =
  | { name: string; label: string; kind: 'choice'; options: Record<string, string> }
  | { name: string; label: string; kind: 'area'; unit: string }
  | { name: string; label: string; kind: 'floors'; ground: string; plus: string }

/**
 * «ملخّص مشروعك» جنب النموذج (الهويّة الصفراء، 05/12/2026، من ملفّ صاحب المشروع): يتبدّل مع كلّ اختيار. بلا أرقام
 * فلوس: التقدير يتحسب في الخادم ويبان في الشاشة الجاية (والباب بالتليفون قبلو للزائر) — هنا برك ما اختارو.
 * بلا جافاسكريبت يبقى ملخّص القيم الأولى، والنموذج يخدم كيف قبل.
 */
export default function SimSummary({ formId, rows, initial }: { formId: string; rows: Row[]; initial: Record<string, string> }) {
  const [values, setValues] = useState(initial)

  useEffect(() => {
    const form = document.getElementById(formId)
    if (!(form instanceof HTMLFormElement)) return
    const read = () => {
      const data = new FormData(form)
      const next: Record<string, string> = {}
      for (const row of rows) next[row.name] = String(data.get(row.name) ?? '')
      setValues(next)
    }
    // «sim:change»: المساحة تتبدّل بالشريط ولا بالأمثلة (SimAreaInput)
    const events = ['input', 'change', 'sim:change']
    for (const e of events) form.addEventListener(e, read)
    return () => {
      for (const e of events) form.removeEventListener(e, read)
    }
  }, [formId, rows])

  return (
    <dl className="sim-sum">
      {rows.map((row) => {
        const raw = values[row.name] ?? ''
        let shown: React.ReactNode = raw
        if (row.kind === 'choice') shown = row.options[raw] ?? ''
        if (row.kind === 'area') {
          const n = Number(raw.replace(',', '.'))
          shown = Number.isFinite(n) && n > 0 ? (
            <>
              <span className="num">{formatQuantity(n)}</span> {row.unit}
            </>
          ) : (
            ''
          )
        }
        if (row.kind === 'floors') {
          const n = Number(raw)
          shown = n === 1 ? row.ground : n > 1 ? <span className="num">{`${row.plus} ${n - 1}`}</span> : ''
        }
        return (
          <div key={row.name}>
            <dt>{row.label}</dt>
            <dd>{shown}</dd>
          </div>
        )
      })}
    </dl>
  )
}
