'use client'

/** زرّ الطباعة — نافذة المتصفّح نفسها تحفظ الصفحة ملفّ PDF */
export default function PrintButton({ label, className }: { label: string; className: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      {label}
    </button>
  )
}
