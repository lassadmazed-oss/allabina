'use client'

import { useEffect, useState } from 'react'
import Submit from '@/components/admin/kit/Submit'

const FORM = 'articles-bulk'
const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][form="${FORM}"][name="ids"]`))

/**
 * «صادق على برشا مع بعضهم» (سيف، 22/12/2026): سطر فوق القائمة. خانات القائمة تتبع هالاستمارة بـ `form="articles-bulk"`،
 * خاطر كلّ سطر عندو استماراتو هو (صادق، ردّ بسبب) والاستمارة ما تدخلش في استمارة (kit/Bulk.tsx).
 * `list`: معرّفات القائمة — كي تتبدّل بعد المصادقة، العدد يتعاود يتحسب.
 */
export default function ArticlesBulk({
  action,
  locale,
  list,
  words,
}: {
  action: (formData: FormData) => Promise<void>
  locale: string
  list: string
  words: { all: string; picked: string; publish: string }
}) {
  const [{ n, total }, setCount] = useState({ n: 0, total: 0 })
  const recount = () => {
    const all = boxes()
    setCount({ n: all.filter((b) => b.checked).length, total: all.length })
  }
  useEffect(() => {
    recount()
    const onChange = (event: Event) => {
      if ((event.target as HTMLInputElement | null)?.getAttribute?.('form') === FORM) recount()
    }
    document.addEventListener('change', onChange)
    return () => document.removeEventListener('change', onChange)
  }, [list])

  return (
    <form id={FORM} action={action} className="mb-2.5 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
      <input type="hidden" name="locale" value={locale} />
      <label className="ak-check">
        <input
          id="articles-all"
          type="checkbox"
          checked={n > 0 && n === total}
          onChange={(event) => {
            for (const box of boxes()) box.checked = event.currentTarget.checked
            recount()
          }}
        />
        <span>{words.all}</span>
      </label>
      {n > 0 && (
        <span className="ms-auto flex items-center gap-3">
          <b className="num text-sm">{words.picked.replace('{n}', String(n))}</b>
          <Submit kind="gold" size="sm">
            {words.publish}
          </Submit>
        </span>
      )}
    </form>
  )
}
