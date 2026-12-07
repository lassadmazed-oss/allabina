'use client'

import { useEffect, useState } from 'react'
import { SheetOpen } from '@/components/espaces/Sheet'

/** One piece of the known line; `of` = the form field it shows, so a change in «بدّل» shows here at once */
export type KnownPart = { text: string; of?: string; unit?: string; prefix?: string }

function readPart(form: HTMLFormElement, part: KnownPart): string {
  if (!part.of) return part.text
  const field = form.elements.namedItem(part.of)
  if (field instanceof HTMLSelectElement) {
    const label = field.selectedOptions[0]?.text ?? ''
    return field.value ? `${part.prefix ?? ''}${label}` : label
  }
  if (field instanceof HTMLInputElement) {
    const value = field.value.trim()
    return value ? `${value}${part.unit ? ` ${part.unit}` : ''}` : ''
  }
  return part.text
}

/**
 * «ابعثلنا», order F (owner, 07/12/2026: "Yes, only what's missing"): what the page already knows on ONE line —
 * «دار · 180 م² · طابقين · صفاقس · يبدا مارس 2027» — and «بدّل», which opens the sheet holding those same fields.
 * The line follows the fields as they change. A required field left empty inside the closed sheet (or the closed
 * «زيد تفاصيل») opens it, so the browser can show what is missing instead of refusing silently.
 */
export default function KnownLine({ formId, parts, sheet, change, id }: { formId: string; parts: KnownPart[]; sheet: string; change: string; id?: string }) {
  const [texts, setTexts] = useState(() => parts.map((p) => p.text))
  useEffect(() => {
    const form = document.getElementById(formId)
    if (!(form instanceof HTMLFormElement)) return
    const read = () => setTexts(parts.map((p) => readPart(form, p)))
    const invalid = (event: Event) => {
      const target = event.target as Element
      const dialog = target.closest('dialog')
      if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal()
      const details = target.closest('details')
      if (details && !details.open) details.open = true
    }
    form.addEventListener('change', read)
    form.addEventListener('input', read)
    form.addEventListener('invalid', invalid, true)
    return () => {
      form.removeEventListener('change', read)
      form.removeEventListener('input', read)
      form.removeEventListener('invalid', invalid, true)
    }
  }, [formId, parts])
  return (
    <p id={id} className="es-known">
      <b>{texts.filter(Boolean).join(' · ')}</b>
      <SheetOpen id={id ? `${id}-change` : undefined} target={sheet} className="es-known-change">
        {change}
      </SheetOpen>
    </p>
  )
}
