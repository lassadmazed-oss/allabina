'use client'

import { useEffect, useRef } from 'react'

/**
 * «At least one» for a group of checkboxes (manager 09/12, settings sweep B: a new staff account needs a role). The
 * browser has no such rule, so the form left the page and came back empty. This marks the group's first box as wrong
 * while none is ticked: the browser stops the form, and <FieldMessages> writes `message` under the group.
 *
 * Put it inside the <form>. It checks on load, on every tick, and right before a send (answers put back by
 * <KeepAnswers> tick boxes without an event).
 */
export default function OneChecked({ name, message }: { name: string; message: string }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const form = ref.current?.closest('form')
    if (!form) return
    const boxes = () => [...form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].filter((b) => b.name === name)

    const check = () => {
      const all = boxes()
      const first = all[0]
      if (!first) return
      const wrong = !all.some((b) => b.checked)
      const was = first.validity.customError
      first.setCustomValidity(wrong ? message : '')
      // right again: <FieldMessages> takes its note away on the field's change
      if (was && !wrong) first.dispatchEvent(new Event('change', { bubbles: true }))
    }

    const onChange = (event: Event) => {
      if (event.target instanceof HTMLInputElement && event.target.name === name) check()
    }
    const onClick = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('button[type="submit"], input[type="submit"]')) check()
    }

    check()
    // capture: before <FieldMessages> looks at the box
    form.addEventListener('change', onChange, true)
    form.addEventListener('click', onClick, true)
    return () => {
      form.removeEventListener('change', onChange, true)
      form.removeEventListener('click', onClick, true)
    }
  }, [name, message])

  return <span ref={ref} hidden />
}
