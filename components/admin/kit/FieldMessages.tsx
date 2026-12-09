'use client'

import { useEffect, useRef } from 'react'

/**
 * Never a silent «nothing happens» (owner 09/12/2026: «adding expenses doesn't work at all»). When a required or wrongly
 * typed field stops a form, the browser shows a small bubble of its own, which a phone hides or a sheet covers: the form
 * just seems dead. This writes the message in the page instead, in our words, right under the field; opens the fold that
 * hides it; takes the cursor there; and clears it as soon as the field is right.
 *
 * Put it anywhere inside the <form>. `messages` by field name; `fallback` for any other field.
 */
export default function FieldMessages({ messages, fallback }: { messages: Record<string, string>; fallback: string }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const form = ref.current?.closest('form')
    if (!form) return
    let focused = false
    const idOf = (name: string) => `${form.id || 'form'}-msg-${name.replace(/[^\w-]/g, '_')}`

    const onInvalid = (event: Event) => {
      const field = event.target
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return
      event.preventDefault()
      const details = field.closest('details')
      if (details && !details.open) details.open = true
      const id = idOf(field.name)
      let note = document.getElementById(id)
      if (!note) {
        note = document.createElement('span')
        note.id = id
        note.className = 'ak-field-err ak-field-msg mt-1 block'
        note.setAttribute('role', 'alert')
        // a group of boxes (<OneChecked>): under the whole group, not inside its first box's label
        const group = field.type === 'checkbox' || field.type === 'radio' ? field.closest('fieldset') : null
        ;(group ?? field.closest('label, .ak-field') ?? field.parentElement ?? form).appendChild(note)
      }
      // a check of the page's own (<RangeCheck>: low ≤ high) brings its words; the browser's rules take ours
      note.textContent = field.validity.customError ? field.validationMessage : (messages[field.name] ?? fallback)
      field.setAttribute('aria-invalid', 'true')
      field.setAttribute('aria-describedby', id)
      // the browser checks every field at once: the cursor goes to the first one only
      if (!focused) {
        focused = true
        field.focus()
        setTimeout(() => (focused = false), 0)
      }
    }

    const onFix = (event: Event) => {
      const field = event.target
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return
      // `validity`, not checkValidity(): that fires «invalid», which wrote the note at the first typed letter and pulled
      // the cursor back into a field still too short when one left it (found 09/12, settings sweep B)
      if (!field.name || !field.validity.valid) return
      document.getElementById(idOf(field.name))?.remove()
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
    }

    form.addEventListener('invalid', onInvalid, true)
    form.addEventListener('input', onFix)
    form.addEventListener('change', onFix)
    // boxes that belong to the form from outside it (`form="roles-form"`, /admin/emails): their events never reach it
    const outside = [...form.elements].filter((el) => !form.contains(el))
    for (const el of outside) {
      el.addEventListener('invalid', onInvalid)
      el.addEventListener('input', onFix)
      el.addEventListener('change', onFix)
    }
    return () => {
      form.removeEventListener('invalid', onInvalid, true)
      form.removeEventListener('input', onFix)
      form.removeEventListener('change', onFix)
      for (const el of outside) {
        el.removeEventListener('invalid', onInvalid)
        el.removeEventListener('input', onFix)
        el.removeEventListener('change', onFix)
      }
    }
  }, [messages, fallback])

  return <span ref={ref} hidden />
}
