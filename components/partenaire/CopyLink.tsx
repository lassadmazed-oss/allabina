'use client'

import { useState } from 'react'
import { btnGhost, btnSmall } from '@/components/ui'

/**
 * الرابط العمومي في خانة تتقرا (P1، P5): «انسخ الرابط» يحطّو في الحافظة. بلا جافاسكريبت الخانة تقعد وتتنسخ باليد.
 */
export default function CopyLink({ id, url, label, done }: { id: string; url: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input id={id} readOnly value={url} dir="ltr" aria-label={label} onFocus={(e) => e.currentTarget.select()} className="ui-input min-w-0 flex-1 text-xs" />
      <button
        type="button"
        className={`${btnGhost} ${btnSmall}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 2500)
          } catch {
            document.getElementById(id)?.focus()
          }
        }}
      >
        {copied ? done : label}
      </button>
    </div>
  )
}
