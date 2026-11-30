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

export default function LargeFileInput({
  id,
  name,
  kind,
  accept,
  required = false,
  className,
  labels,
}: {
  id: string
  name: string
  kind: LargeKind
  accept: string
  required?: boolean
  className?: string
  labels: Labels
}) {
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

  return (
    <>
      <input
        id={id}
        name={name}
        type="file"
        accept={accept}
        required={required && !path}
        className={className}
        onChange={onChange}
        {...{ [OWN_SIZE_ATTRIBUTE]: '' }}
      />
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
