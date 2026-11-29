import Link from 'next/link'
import { Banner, btnGhost } from '@/components/ui'
import { restoreCitizenAction, restoreRequestAction } from '@/lib/actions/corbeille'
import { formatDate } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * السلّة على بطاقة الحريف وعلى المطلب (29/11/2026): في السلّة ← سطر «في السلّة» و«رجّع»؛ وإلّا رابط «احذف…» لشاشة التأكيد.
 * لمن عندو citizens.delete برك.
 */
export default function TrashBar({
  kind,
  id,
  deletedAt,
  canDelete,
  locale,
  t,
}: {
  kind: 'citizen' | 'request'
  id: string
  deletedAt: string | null
  canDelete: boolean
  locale: Locale
  t: Dict
}) {
  const x = t.trash
  if (deletedAt) {
    return (
      <div id="trash-bar" className="mb-4">
        <Banner tone="warn">
          <span className="font-semibold">{x.inTrash}</span> <span className="num text-xs">{formatDate(deletedAt)}</span>
          {canDelete && (
            <form action={kind === 'citizen' ? restoreCitizenAction : restoreRequestAction} className="mt-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name={kind === 'citizen' ? 'citizen_id' : 'request_id'} value={id} />
              <button id="trash-restore" type="submit" className={btnGhost}>
                {x.restore}
              </button>
            </form>
          )}
        </Banner>
      </div>
    )
  }
  if (!canDelete) return null
  const href = kind === 'citizen' ? `/${locale}/admin/citoyens/${id}/supprimer` : `/${locale}/admin/demandes/${id}/supprimer`
  return (
    <p className="-mt-2 mb-4 text-end text-xs">
      <Link id="trash-delete" href={href} className="text-bad underline underline-offset-4 hover:text-ink">
        {kind === 'citizen' ? x.deleteClient : x.deleteRequest}…
      </Link>
    </p>
  )
}
