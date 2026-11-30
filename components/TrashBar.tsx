import Link from 'next/link'
import { Banner, btnDanger, btnGhost } from '@/components/ui'
import { restoreCitizenAction, restoreProjectAction, restoreRequestAction } from '@/lib/actions/corbeille'
import { formatDate } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * السلّة على بطاقة الحريف وعلى المطلب (29/11/2026)، وعلى المشروع (30/11/2026): في السلّة ← سطر «في السلّة» و«رجّع» (والمشروع
 * زادة «امسح نهائيًا…»)؛ وإلّا رابط «احذف…» لشاشة التأكيد. لمن عندو citizens.delete (الحريف، المطلب) ولّا projects.delete
 * (المشروع) برك.
 */
export default function TrashBar({
  kind,
  id,
  deletedAt,
  canDelete,
  locale,
  t,
}: {
  kind: 'citizen' | 'request' | 'project'
  id: string
  deletedAt: string | null
  canDelete: boolean
  locale: Locale
  t: Dict
}) {
  const x = t.trash
  const field = kind === 'citizen' ? 'citizen_id' : kind === 'request' ? 'request_id' : 'project_id'
  const restore = kind === 'citizen' ? restoreCitizenAction : kind === 'request' ? restoreRequestAction : restoreProjectAction
  if (deletedAt) {
    return (
      <div id="trash-bar" className="mb-4">
        <Banner tone="warn">
          <span className="font-semibold">{x.inTrash}</span> <span className="num text-xs">{formatDate(deletedAt)}</span>
          {canDelete && (
            <span className="mt-2 flex flex-wrap gap-2">
              <form action={restore}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name={field} value={id} />
                <button id="trash-restore" type="submit" className={btnGhost}>
                  {x.restore}
                </button>
              </form>
              {kind === 'project' && (
                <Link id="trash-purge" href={`/${locale}/admin/corbeille/projet/${id}`} className={btnDanger}>
                  {x.purge}
                </Link>
              )}
            </span>
          )}
        </Banner>
      </div>
    )
  }
  if (!canDelete) return null
  const href = kind === 'citizen' ? `/${locale}/admin/citoyens/${id}/supprimer` : kind === 'request' ? `/${locale}/admin/demandes/${id}/supprimer` : `/${locale}/admin/projets/${id}/supprimer`
  return (
    <p className="-mt-2 mb-4 text-end text-xs">
      <Link id="trash-delete" href={href} className="text-bad underline underline-offset-4 hover:text-ink">
        {kind === 'citizen' ? x.deleteClient : kind === 'request' ? x.deleteRequest : x.deleteProject}…
      </Link>
    </p>
  )
}
