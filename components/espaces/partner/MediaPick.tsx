'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import Icon from '@/components/Icon'

export type MediaPickWords = { save: string; cancel: string; saving: string }

/**
 * The owner's one way to change the logo or the banner, for every partner (09/12/2026: «tap the logo or banner → pick
 * a photo → see it → save, from the page where it shows»). The picture itself is the button: a tap opens the phone's
 * photos; the chosen one shows in its place at once, with «save» and «cancel» under it. Nothing is sent before «save»;
 * the server checks the file again (type from its bytes, size), and the page's own upload guard shrinks big photos.
 * The form is `display: contents` (company-space.css, .cs-pick): its picture and its bar sit in the card's own grid.
 */
export default function MediaPick({
  id,
  action,
  field,
  hidden,
  label,
  words,
  note,
  className = '',
  children,
}: {
  id: string
  action: (form: FormData) => Promise<void>
  /** the file field the action reads (`logo`, `cover`) */
  field: string
  hidden: Record<string, string>
  /** what a tap does, said to screen readers and on the picture's chip («Changer le logo») */
  label: string
  words: MediaPickWords
  /** under the buttons while a photo waits (e.g. «it replaces the current banner») */
  note?: string
  className?: string
  /** the picture as it shows now */
  children: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const choose = () => {
    const file = input.current?.files?.[0]
    setPreview(file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null)
  }
  const cancel = () => {
    if (input.current) input.current.value = ''
    setPreview(null)
  }

  return (
    <form id={id} action={action} className={`cs-pick ${preview ? 'is-ready' : ''} ${className}`.trim()}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="cs-pick-face" title={label}>
        <input ref={input} id={`${id}-file`} type="file" name={field} accept="image/jpeg,image/png,image/webp" required onChange={choose} aria-label={label} className="sr-only" />
        {/* eslint-disable-next-line @next/next/no-img-element -- the photo just chosen, from the phone (a blob URL) */}
        {preview ? <img src={preview} alt="" /> : children}
        <span className="cs-pick-chip" aria-hidden="true">
          <Icon name="camera" className="size-4" />
          <span className="cs-label">{label}</span>
        </span>
      </label>
      {preview && (
        <span className="cs-pick-bar" aria-live="polite">
          <Save words={words} />
          <button type="button" onClick={cancel} className="es-btn es-btn-line es-btn-sm">
            {words.cancel}
          </button>
          {note && <small>{note}</small>}
        </span>
      )}
    </form>
  )
}

function Save({ words }: { words: MediaPickWords }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} className="es-btn es-btn-yellow es-btn-sm">
      {pending ? words.saving : words.save}
    </button>
  )
}
