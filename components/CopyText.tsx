'use client'

import { useState } from 'react'

/** زرّ «انسخ»: يحطّ النصّ في الحافظة باش الفريق يلصقو في واتساب ولّا في إيميلو */
export default function CopyText({ text, label, done, className }: { text: string; label: string; done: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? done : label}
    </button>
  )
}
