'use client'

import { useEffect } from 'react'
import { screenOf } from '@/lib/back'
import { SKIPPED_TYPES, keepKey, parseKept, restorable, resync, shouldRestore, type Answers, type Kept } from '@/lib/keep-answers'

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

/** خانات النموذج اللي تتحفظ (lib/keep-answers.ts: بلا كلمة سرّ، ملفّ، مخفيّة، ولا أزرار) */
function fieldsOf(form: HTMLFormElement): Field[] {
  return [...form.elements].filter(
    (el): el is Field =>
      (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) &&
      el.name !== '' &&
      !SKIPPED_TYPES.includes(el.type) &&
      el.dataset.keep !== 'no',
  )
}

/** الأجوبة توّا، ولّا اللي الخادم يعرضو (`initial`) */
function readForm(form: HTMLFormElement, initial: boolean): Answers {
  const out: Answers = {}
  for (const el of fieldsOf(form)) {
    const list = (out[el.name] ??= [])
    if (el instanceof HTMLSelectElement) {
      for (const option of el.options) if (initial ? option.defaultSelected : option.selected) list.push(option.value)
    } else if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
      if (initial ? el.defaultChecked : el.checked) list.push(el.value)
    } else {
      list.push(initial ? el.defaultValue : el.value)
    }
  }
  return out
}

function writeForm(form: HTMLFormElement, answers: Answers): void {
  for (const el of fieldsOf(form)) {
    const value = answers[el.name]
    if (!value) continue
    if (el instanceof HTMLSelectElement) {
      for (const option of el.options) option.selected = value.includes(option.value)
    } else if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
      el.checked = value.includes(el.value)
    } else {
      el.value = value[0] ?? ''
    }
  }
}

/**
 * «كي نحبّ نرجع … ما يرجّعنيش وين كنت» (05/12/2026): النموذج يحفظ أجوبتو في التبويب وهو يكتب، ويرجّعها كي
 * يرجعلو (الفلاش، ولّا «اختارو معماري مشروعي» من صفحة المعماري). الحساب في lib/keep-answers.ts.
 * يترسم داخل النموذج ولا يرسم شيء.
 */
export default function KeepAnswers({
  formId,
  screen,
}: {
  formId: string
  /** the page's key, when a refusal comes back with another query (`?open=<sheet>`, lib/form.ts withOpen) */
  screen?: string
}) {
  useEffect(() => {
    const form = document.getElementById(formId)
    if (!(form instanceof HTMLFormElement)) return
    let storage: Storage
    try {
      storage = window.sessionStorage
    } catch {
      // تخزين مغلق: النموذج يخدم كيف قبل
      return
    }
    const key = keepKey(formId, screen ?? screenOf(window.location.pathname + window.location.search))
    const defaults = readForm(form, true)
    const store = (next: Kept) => {
      try {
        storage.setItem(key, JSON.stringify(next))
      } catch {
        // التخزين مليان: ما يتحفظش، والنموذج يخدم
      }
    }
    const kept = parseKept(storage.getItem(key))
    if (kept && shouldRestore(kept, new URLSearchParams(window.location.search).has('err'))) {
      writeForm(form, restorable(kept, defaults))
      // المرجع يولّي اللي يعرضو الخادم توّا (lib/keep-answers.ts، `resync`)
      store(resync(kept, defaults))
    } else if (kept) storage.removeItem(key)

    const save = (sent: boolean) => store({ values: readForm(form, false), defaults, sent })
    const onEdit = () => save(false)
    const onSend = () => save(true)
    form.addEventListener('input', onEdit)
    form.addEventListener('change', onEdit)
    form.addEventListener('submit', onSend)
    return () => {
      form.removeEventListener('input', onEdit)
      form.removeEventListener('change', onEdit)
      form.removeEventListener('submit', onSend)
    }
  }, [formId, screen])
  return null
}
