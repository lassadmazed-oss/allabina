'use client'

import { useState } from 'react'

/** نسخ نصّ جاهز (السوشيال ميديا، الواتساب): النصّ يبان كاملاً، والزرّ ينسخو — ما يتبعث حتّى شيء من هنا */
export default function CopyText({ id, text, label, done }: { id: string; text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="grid gap-2">
      <textarea id={id} readOnly value={text} rows={Math.min(10, text.split('\n').length + 1)} className="ui-input min-h-28 text-sm leading-6" />
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(
            () => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2500)
            },
            () => undefined
          )
        }}
        className="inline-flex min-h-10 w-fit cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-ink/20 bg-white px-4 font-display text-xs font-medium text-ink transition hover:border-ink"
      >
        {copied ? done : label}
      </button>
    </div>
  )
}
