'use client'

import { useFormStatus } from 'react-dom'
import { btn, type BtnKind } from './Bits'

/**
 * The submit button of a kit form: disabled while the server action runs, with its "saving…" label, so nobody clicks twice.
 * `formAction`: a second action on the same form (e.g. "save and close").
 */
export default function Submit({
  children,
  pending: pendingLabel,
  kind = 'primary',
  size = 'md',
  form,
  name,
  value,
  formAction,
}: {
  children: React.ReactNode
  pending?: string
  kind?: BtnKind
  size?: 'sm' | 'md'
  form?: string
  name?: string
  value?: string
  formAction?: (formData: FormData) => void | Promise<void>
}) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" className={btn(kind, size)} disabled={pending} aria-busy={pending || undefined} form={form} name={name} value={value} formAction={formAction}>
      {pending ? <span className="ak-spin" aria-hidden="true" /> : null}
      <span>{pending && pendingLabel ? pendingLabel : children}</span>
    </button>
  )
}
