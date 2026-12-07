'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { uploadStoryPhotosAction } from '@/lib/actions/story-media'
import { shrinkBatch } from '@/lib/photo-shrink'
import { SpaceIcon } from '@/components/SpaceIcon'

/**
 * تصاور لقصّة النجاح — «ما عندوش لا تحمل صور ولا عنده الكاميرا» (صاحب المشروع، 24/11/2026). زوز أبواب:
 * «صوّر توّا» تحلّ كاميرا التليفون (تنجم تعاود وتزيد)، و«اختار من التليفون» يختار برشا مرّة وحدة. الطور يختارو قبل.
 * التصاور تتصغّر في المتصفّح وتتبعث رفعة رفعة (سقف الاستضافة)، والخادم يفحص كلّ وحدة.
 */

type Labels = {
  phase: string
  noPhase: string
  take: string
  takeHint: string
  pick: string
  pickHint: string
  chosen: string
  clear: string
  caption: string
  send: string
  preparing: string
  sending: string
}

export default function StoryPhotoInput({
  locale,
  projectId,
  phases,
  defaultPhase,
  perUpload,
  donePath,
  labels,
  errors,
}: {
  locale: string
  projectId: string
  phases: { code: string; name: string }[]
  defaultPhase: string
  perUpload: number
  donePath: string
  labels: Labels
  errors: Record<string, string>
}) {
  const router = useRouter()
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const add = (list: FileList | null) => {
    setError('')
    setFiles((now) => [...now, ...[...(list ?? [])].filter((f) => f.type.startsWith('image/') || f.type === '')])
  }

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (files.length === 0 || busy) return
    const data = new FormData(event.currentTarget)
    setError('')
    for (let i = 0; i < files.length; i += perUpload) {
      setBusy(`${labels.preparing} ${Math.min(i + perUpload, files.length)}/${files.length}`)
      const batch = files.slice(i, i + perUpload)
      const parts = await shrinkBatch(batch)
      if (!parts) {
        setFiles(files.slice(i))
        setBusy('')
        setError(errors.file_too_big ?? errors.generic)
        return
      }

      let sent = 0
      for (const part of parts) {
        const form = new FormData()
        form.set('locale', locale)
        form.set('project_id', projectId)
        form.set('phase', String(data.get('phase') ?? ''))
        form.set('caption', String(data.get('caption') ?? ''))
        for (const f of part) form.append('photos', f)
        setBusy(`${labels.sending} ${Math.min(i + sent + part.length, files.length)}/${files.length}`)
        const result = await uploadStoryPhotosAction(form).catch(() => ({ ok: false, error: 'generic' }))
        if (!result.ok) {
          // ما تبعث قبل يبقى في القصّة؛ اللي بقى يبقى مختار باش يعاود
          setFiles(files.slice(i + sent))
          setBusy('')
          setError(errors[result.error ?? 'generic'] ?? errors.generic)
          router.refresh()
          return
        }
        sent += part.length
      }
    }
    setFiles([])
    setBusy('')
    router.replace(donePath)
    router.refresh()
  }

  // لغة التصميم (الدفعة 5): مربّع أبيض بإطار متقطّع، الأيقونة ثلاثية الأبعاد على قرص ورقي، ويصفار شويّة عند المرور
  const tile = 'flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-[22px] border-[1.5px] border-dashed border-line-strong bg-white px-4 py-5 text-center transition hover:border-ink hover:bg-[#fbf5e4]'

  return (
    <form onSubmit={send} className="grid gap-4">
      <label className="grid gap-1 text-sm font-semibold text-ink-soft">
        {labels.phase}
        <select id="story-photo-phase" name="phase" defaultValue={defaultPhase} className="ui-input">
          <option value="">{labels.noPhase}</option>
          {phases.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={tile}>
          <span className="mb-1 grid size-14 place-items-center rounded-full bg-ground">
            <SpaceIcon name="phone" size={36} />
          </span>
          <span className="display text-lg font-bold text-ink">{labels.take}</span>
          <span className="text-xs text-muted">{labels.takeHint}</span>
          <input
            id="story-photo-camera"
            type="file"
            data-own-size=""
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              add(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        <label className={tile}>
          <span className="mb-1 grid size-14 place-items-center rounded-full bg-ground">
            <SpaceIcon name="camera" ai="upload" size={36} />
          </span>
          <span className="display text-lg font-bold text-ink">{labels.pick}</span>
          <span className="text-xs text-muted">{labels.pickHint}</span>
          <input
            id="story-photo-pick"
            type="file"
            data-own-size=""
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              add(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
      </div>

      {files.length > 0 && (
        <p id="story-photo-count" className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
          <span>
            <span className="num font-bold">{files.length}</span> {labels.chosen}
          </span>
          <button type="button" onClick={() => setFiles([])} disabled={busy !== ''} className="cursor-pointer font-semibold text-brand underline underline-offset-4">
            {labels.clear}
          </button>
        </p>
      )}

      <input id="story-photo-caption" name="caption" maxLength={160} placeholder={labels.caption} className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-faint" />

      {error && (
        <p role="alert" className="rounded-lg border border-bad/25 bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">
          {error}
        </p>
      )}
      <button
        id="story-photo-send"
        type="submit"
        disabled={files.length === 0 || busy !== ''}
        className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-4 text-base font-semibold text-white transition hover:bg-brand-deep disabled:opacity-50"
      >
        {busy || labels.send}
      </button>
    </form>
  )
}
