'use client'

import { useState } from 'react'
import { OWN_SIZE_ATTRIBUTE, UPLOAD_FORM_MAX_BYTES } from '@/components/UploadLimit'
import { prepareLargeUploadAction } from '@/lib/actions/large-upload'
import { LARGE_MAX_BYTES, declaredMime, sizeLabel, type LargeKind } from '@/lib/files'
import { put } from '@/lib/video-client'

/**
 * خانة وثيقة تقبل الملفّات الكبار (30/11/2026، سيف: «كمّل الملفّات الكبار» — بلان 3D، ميتري Excel، PDF مسكاني).
 * ملفّ حتّى 4 ميغا: يمشي مع النموذج كيما ديما. أكبر (حتّى 50 ميغا): يطلع وحدو مباشرة للتخزين كي يتختار (عنوان
 * موقّع)، والنموذج يبعث كان اسمو في «large_path» — والخادم يفحصو من بايتاتو قبل ما يسجّلو. وقت الرفع الزرّ ممنوع.
 */

type Labels = { uploading: string; done: string; failed: string; tooBig: string; type: string; keepOpen: string }

/**
 * `pick` (08/12/2026, owner: the browser's English «Choose File / No file chosen» in an Arabic page): the field is our
 * own button in the page's language, then the chosen file's name. The real input lies over the whole box, see-through,
 * so a tap, the keyboard and the browser's «required» bubble all stay the browser's own.
 */
type Pick = { choose: string; none: string }

export default function LargeFileInput({
  id,
  name,
  kind,
  accept,
  required = false,
  className,
  labels,
  pick,
}: {
  id: string
  name: string
  kind: LargeKind
  accept: string
  required?: boolean
  className?: string
  labels: Labels
  pick?: Pick
}) {
  const [chosen, setChosen] = useState('')
  const [path, setPath] = useState('')
  const [fileName, setFileName] = useState('')
  const [size, setSize] = useState(0)
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState('')

  const fail = (input: HTMLInputElement, text: string) => {
    setProgress(null)
    setPath('')
    setMessage(text)
    input.setCustomValidity(text)
    input.reportValidity()
  }

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    setChosen(file?.name ?? '')
    setPath('')
    setFileName('')
    setMessage('')
    setProgress(null)
    input.setCustomValidity('')
    if (!file || file.size <= UPLOAD_FORM_MAX_BYTES) return
    if (file.size > LARGE_MAX_BYTES) return fail(input, labels.tooBig)
    const mime = declaredMime(kind, file.name, file.type)
    if (!mime) return fail(input, labels.type)

    // وقت الرفع: النموذج ما يتبعثش
    input.setCustomValidity(labels.uploading)
    setProgress(0)
    const fd = new FormData()
    fd.set('locale', document.documentElement.lang)
    fd.set('kind', kind)
    fd.set('mime', mime)
    fd.set('name', file.name)
    fd.set('size', String(file.size))
    const prepared = await prepareLargeUploadAction(fd).catch(() => null)
    if (!prepared || !prepared.ok) return fail(input, prepared && prepared.error === 'file_too_big' ? labels.tooBig : prepared && prepared.error === 'file_type' ? labels.type : labels.failed)
    const sent = await put(prepared.url, prepared.apikey, file, mime, setProgress)
    if (!sent) return fail(input, labels.failed)

    // الملفّ في التخزين: النموذج يبعث اسمو برك، موش بايتاتو
    setPath(prepared.path)
    setFileName(file.name)
    setSize(file.size)
    setProgress(null)
    input.value = ''
    input.setCustomValidity('')
  }

  const field = (
    <input
      id={id}
      name={name}
      type="file"
      accept={accept}
      required={required && !path}
      className={pick ? 'absolute inset-0 h-full w-full cursor-pointer opacity-0' : className}
      onChange={onChange}
      {...{ [OWN_SIZE_ATTRIBUTE]: '' }}
    />
  )

  return (
    <>
      {pick ? (
        <span
          className={`file-pick relative flex min-h-11 items-center gap-3 rounded-xl border border-dashed border-line-strong bg-white p-1.5 pe-3 hover:border-ink focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/20${className ? ` ${className}` : ''}`}
        >
          {field}
          <span className="file-pick-btn pointer-events-none inline-flex min-h-9 shrink-0 items-center rounded-lg bg-ink px-4 text-sm font-semibold text-white" aria-hidden="true">
            {pick.choose}
          </span>
          <span className="file-pick-name pointer-events-none min-w-0 truncate text-sm text-muted" dir="auto" aria-hidden="true">
            {chosen || pick.none}
          </span>
        </span>
      ) : (
        field
      )}
      <input type="hidden" name="large_path" value={path} />
      <input type="hidden" name="large_name" value={fileName} />
      {progress !== null && (
        <p className="mt-1 text-xs text-muted" aria-live="polite" data-large-progress="">
          {labels.uploading} <span className="num" dir="ltr">{progress} %</span> · {labels.keepOpen}
        </p>
      )}
      {path && (
        <p className="mt-1 text-xs font-semibold text-ok" aria-live="polite" data-large-done="">
          {labels.done} <span dir="auto">{fileName}</span> <span className="num" dir="ltr">({sizeLabel(size)})</span>
        </p>
      )}
      {message && !path && progress === null && (
        <p className="mt-1 text-xs text-bad" role="alert">
          {message}
        </p>
      )}
    </>
  )
}
