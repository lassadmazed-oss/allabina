'use client'

import { useState } from 'react'

/**
 * نصّ منشور لشبكة وحدة (المنشورات، 30/11/2026): يتصلّح في بلاصتو، بعدّاد الحروف (2200 حدّ إنستغرام وتيك توك)،
 * و«سجّل النصّ» يتفتح كي يتبدّل.
 */
export default function SocialTextEditor({
  action,
  hidden,
  initial,
  max,
  label,
  save,
  chars,
  readOnly = false,
}: {
  action: (form: FormData) => Promise<void>
  hidden: Record<string, string>
  initial: string
  max: number
  label: string
  save: string
  chars: string
  readOnly?: boolean
}) {
  const [text, setText] = useState(initial)
  const over = text.length > max
  return (
    <form action={action} className="grid gap-2">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <textarea
        name="body"
        aria-label={label}
        value={text}
        readOnly={readOnly}
        onChange={(e) => setText(e.target.value)}
        rows={9}
        dir="auto"
        className="w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-[13px] leading-6 text-ink focus:border-brand focus:outline-none"
      />
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={`num ${over ? 'font-bold text-bad' : 'text-muted'}`}>
          {text.length} / {max} {chars}
        </span>
        {!readOnly && (
          <button
            type="submit"
            disabled={text === initial || over || text.trim().length < 10}
            className="min-h-8 rounded-lg border border-line-strong px-3 font-semibold text-ink transition enabled:hover:border-brand enabled:hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"
          >
            {save}
          </button>
        )}
      </div>
    </form>
  )
}
