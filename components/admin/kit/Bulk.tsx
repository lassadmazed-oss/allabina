'use client'

import { useRef, useState } from 'react'

/**
 * Select mode for bulk actions (assign an owner to 12 partners at once): wrap a list whose rows have `select` (Table) or
 * <input type="checkbox" name="ids" data-ak-bulk> in <BulkForm>. When something is picked, a bar comes up at the bottom
 * with the count, "clear", and your buttons (`bar`: <Submit formAction={…}> buttons — they post the picked `ids`).
 * A form can't hold another form: inline row actions inside a BulkForm are links or buttons with `formAction`.
 */
export default function BulkForm({
  action,
  bar,
  words,
  children,
}: {
  action?: (formData: FormData) => void | Promise<void>
  bar: React.ReactNode
  words: { selected: string; clear: string; selectAll: string }
  children: React.ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)
  const [{ n, total }, setCount] = useState({ n: 0, total: 0 })
  const boxes = () => Array.from(ref.current?.querySelectorAll<HTMLInputElement>('input[data-ak-bulk]') ?? [])
  const recount = () => {
    const all = boxes()
    setCount({ n: all.filter((b) => b.checked).length, total: all.length })
  }
  const setAll = (on: boolean) => {
    for (const b of boxes()) b.checked = on
    recount()
  }
  return (
    <form ref={ref} action={action} onChange={recount} className="ak-bulk">
      <div className="ak-bulk-top">
        <label className="ak-check">
          <input type="checkbox" onChange={(e) => setAll(e.currentTarget.checked)} checked={n > 0 && n === total} />
          <span>{words.selectAll}</span>
        </label>
      </div>
      {children}
      {n > 0 ? (
        <div className="ak-bulkbar" role="region" aria-label={words.selected.replace('{n}', String(n))}>
          <b className="num">{words.selected.replace('{n}', String(n))}</b>
          <button type="button" className="ak-btn ak-btn--quiet ak-btn--sm" onClick={() => setAll(false)}>
            {words.clear}
          </button>
          <span className="ak-bulkbar-act">{bar}</span>
        </div>
      ) : null}
    </form>
  )
}
