'use client'

import { useEffect } from 'react'

/** a folded `<details>` the print must show whole: opened first */
function openFold(id: string | undefined) {
  const fold = id ? document.getElementById(id) : null
  if (fold instanceof HTMLDetailsElement) fold.open = true
}

/**
 * زرّ الطباعة — نافذة المتصفّح نفسها تحفظ الصفحة ملفّ PDF. `opens` (10/12/2026): the id of a folded `<details>` (the
 * client's offer detail) that this button, and the browser's own print, open before printing: the paper stays whole.
 */
export default function PrintButton({ label, className, opens }: { label: string; className: string; opens?: string }) {
  useEffect(() => {
    if (!opens) return
    const before = () => openFold(opens)
    window.addEventListener('beforeprint', before)
    return () => window.removeEventListener('beforeprint', before)
  }, [opens])
  return (
    <button
      type="button"
      onClick={() => {
        openFold(opens)
        window.print()
      }}
      className={className}
    >
      {label}
    </button>
  )
}
