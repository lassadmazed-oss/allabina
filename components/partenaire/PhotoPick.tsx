'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * مربّع التصويرة في «زيد قطعة في 30 ثانية» (P3): نقرة تختار التصويرة وتبان صغيرة في بلاصتها. ما تتبعثش وحدها
 * (كيما الشعار): تمشي مع القطعة كي يضغط «انشر» ولّا «مسودّة». النموذج يتفرّغ ← المربّع يرجع فارغ.
 */
export default function PhotoPick({ id, name, label, icon }: { id: string; name: string; label: string; icon: React.ReactNode }) {
  const [url, setUrl] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const form = input.current?.form
    if (!form) return
    const clear = () => setUrl(null)
    form.addEventListener('reset', clear)
    return () => form.removeEventListener('reset', clear)
  }, [])
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  return (
    <label htmlFor={id} className="relative grid size-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-[14px] border-[1.5px] border-dashed border-line-strong bg-white text-muted transition hover:border-ink sm:size-12">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- معاينة محلّية للتصويرة المختارة (blob:)، قبل الرفع
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        icon
      )}
      <span className="sr-only">{label}</span>
      <input
        ref={input}
        id={id}
        name={name}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          setUrl(file ? URL.createObjectURL(file) : null)
        }}
      />
    </label>
  )
}
