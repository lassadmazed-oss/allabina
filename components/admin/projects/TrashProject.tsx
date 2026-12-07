import Link from 'next/link'
import { btn, Sheet } from '@/components/admin/kit'
import ProjectFootprint from '@/components/ProjectFootprint'
import { ProjectStatusPill } from '@/components/status'
import { trashProjectAction } from '@/lib/actions/corbeille'
import { ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { ProjectFootprint as Footprint } from '@/lib/project-trash'

export const TRASH_SHEET = 'ak-trash-project'

/**
 * «احذف المشروع» in the sheet of the project file (V4, 07/12/2026; was its own page, 30/11/2026): what the project is and what
 * is tied to it, before the bin. An "active" project (the one being built) does not go to the bin: change its status first.
 * Opened by `?supprimer=1` (the file's "more" sheet, old `/supprimer` links); the footprint is read only then.
 * The trash action checks `projects.delete` again and comes back to the file with `?ok=` or `?err=`.
 */
export function TrashProjectSheet({
  project,
  footprint,
  closeHref,
  locale,
  t,
}: {
  project: { id: string; ref: string; name: string; status: string; deleted_at: string | null }
  footprint: Footprint
  closeHref: string
  locale: Locale
  t: Dict
}) {
  const x = t.trash
  const active = project.status === 'active'
  return (
    <Sheet id={TRASH_SHEET} title={x.confirmProjectTitle} kicker={ltr(project.ref)} defaultOpen closeHref={closeHref} closeLabel={t.v4admin.close}>
      <p className="ak-sub">{x.confirmProjectLede}</p>
      <p className="ak-file-line">
        <b>{project.name}</b> <ProjectStatusPill status={project.status} t={t} />
      </p>
      <h3 className="ak-file-h3">{x.footprintTitle}</h3>
      <ProjectFootprint footprint={footprint} t={t} />
      {active ? (
        <div id="trash-active" className="ak-file-trash">
          <p className="ak-notice ak-notice--bad">{x.projectActive}</p>
          <Link href={closeHref} className={btn('line')}>
            <span>{x.cancel}</span>
          </Link>
        </div>
      ) : project.deleted_at ? (
        <p className="ak-notice">{x.inTrash}</p>
      ) : (
        <form action={trashProjectAction} className="ak-file-trash">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="project_id" value={project.id} />
          <button id="trash-confirm" type="submit" className={btn('danger')}>
            <span>{x.toTrash}</span>
          </button>
          <Link href={closeHref} className={btn('quiet')}>
            <span>{x.cancel}</span>
          </Link>
        </form>
      )}
    </Sheet>
  )
}
