import Link from 'next/link'
import { withN } from '@/components/admin/kit'
import { PHOTOS, photoFile } from '@/components/ds/v4/photos'
import { fileImage } from '@/lib/file-image'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { FILE_STAGES, type FileStage, type FileStep } from '@/lib/project-file'
import { workLabel } from '@/lib/work-kinds'
import { TYPE_PHOTO, requestPhoto } from './files'
import type { ProjectCardRow, RequestCardRow } from './queries'

/**
 * The cards of «الملفّات» (order F, F6.7): photo with the stage on it, the name (it wraps, never cut), who and where, the
 * 7 bars. No next step («توّا» says it), no numbers.
 */

/** the 7 stages a file goes through, from the request to the keys (archived is a chip, not a step) */
const PATH: readonly FileStage[] = FILE_STAGES.filter((s) => s !== 'archive')

/** the 7 bars: the stages done, the one it is at, the ones to come */
export function Bars({ at, label }: { at: number; label: string }) {
  return (
    <span className="ak-pc-dots" role="img" aria-label={label}>
      {PATH.map((s, i) => (
        <i key={s} className={i < at ? 'on' : i === at ? 'now' : undefined} />
      ))}
    </span>
  )
}

/** one project: its photo with the stage on it, its name, client and city, the 7 bars */
export function ProjectCard({ p, step, cover, href, locale, t }: { p: ProjectCardRow; step: FileStep | null; cover: string | null; href: string; locale: Locale; t: Dict }) {
  const w = t.v4admin.projects
  const f = t.projectFile
  const at = step ? PATH.indexOf(step.stage) : -1
  const city = nameOf(locale, p.governorates)
  const who = [p.client_name && !p.name.includes(p.client_name) ? p.client_name : null, city && city !== '—' ? city : null].filter(Boolean).join(' · ')
  const typeName = nameOf(locale, p.project_types)
  const typePhoto = TYPE_PHOTO[p.project_type_code ?? ''] ?? 'chantier-3'
  const photo = cover
    ? { ...fileImage(`/api/files/site/${cover}`, 'small'), alt: w.sitePhoto.replace('{name}', p.name), type: false }
    : { src: photoFile(typePhoto, PHOTOS[typePhoto].widths[0], 'webp'), alt: w.typePhoto.replace('{type}', typeName), type: true }
  return (
    <Link href={href} className="ak-pc">
      <span className={`ak-pc-photo${photo.type ? ' ak-pc-photo--type' : ''}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- storage photo sized by /api/files, or a design photo */}
        <img src={photo.src} srcSet={'srcSet' in photo ? photo.srcSet : undefined} alt={photo.alt} loading="lazy" decoding="async" width={320} height={240} />
        {step ? <span className={`ak-pc-stage${step.next ? ' ak-pc-stage--now' : ''}`}>{f.stages[step.stage]}</span> : null}
      </span>
      <span className="ak-pc-body">
        <b className="ak-pc-name">{p.name}</b>
        {who ? <span className="ak-pc-who">{who}</span> : null}
        {at >= 0 ? <Bars at={at} label={withN(w.progress, at + 1)} /> : null}
      </span>
    </Link>
  )
}

/** one request without a project: the photo of what is asked, «المطلب» on it, the client, what and where, the first bar */
export function RequestCard({ r, href, locale, t }: { r: RequestCardRow; href: string; locale: Locale; t: Dict }) {
  const w = t.v4admin.projects
  const what = workLabel(r, t)
  const city = nameOf(locale, r.governorates)
  const who = [what, city && city !== '—' ? city : null].filter(Boolean).join(' · ')
  const photo = requestPhoto(r)
  return (
    <Link href={href} className="ak-pc">
      <span className="ak-pc-photo ak-pc-photo--type">
        {/* eslint-disable-next-line @next/next/no-img-element -- a design photo of the kind of work */}
        <img src={photoFile(photo, PHOTOS[photo].widths[0], 'webp')} alt={w.typePhoto.replace('{type}', what)} loading="lazy" decoding="async" width={320} height={240} />
        <span className="ak-pc-stage ak-pc-stage--req">{t.projectFile.stages.demande}</span>
      </span>
      <span className="ak-pc-body">
        <b className="ak-pc-name">{r.citizens?.full_name ?? r.ref}</b>
        <span className="ak-pc-who">{who}</span>
        <Bars at={0} label={withN(w.progress, 1)} />
      </span>
    </Link>
  )
}
