import { sizeLabel } from '@/lib/files'
import { ltr } from '@/lib/format'

/** رابط وثيقة: عنوانها، نوعها وحجمها. الملفّ نفسه يمرّ بـ/api/files (فحص الجلسة). */
export default function DocumentLink({ doc }: { doc: { id: string; title: string; mime: string; size_bytes: number } }) {
  return (
    <a href={`/api/files/document/${doc.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
      {doc.title}
      <span className="num ms-2 text-xs font-normal text-faint">
        {ltr(`${doc.mime === 'application/pdf' ? 'PDF' : 'IMG'} · ${sizeLabel(doc.size_bytes)}`)}
      </span>
    </a>
  )
}
