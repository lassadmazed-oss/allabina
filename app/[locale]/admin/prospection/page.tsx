import { redirect } from 'next/navigation'
import { forwardHref, type Query } from '@/components/admin/areas/forward'
import ProspectionBoard, { startProspectionBoard } from '@/components/admin/prospection/ProspectionBoard'
import { requireStaff } from '@/lib/auth'
import { toLocale } from '@/lib/i18n'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: prospectionBoardDict(toLocale((await params).locale)).title }
}

/**
 * the old CRM list's filters (`moi` alone is this board's «متاعي» too, so it does not count), and the message an action
 * of the CRM or of the Partners board brings back (`ok` / `err`: they all come back to /admin/prospection, e.g. the
 * board's «وزّع» with `back`): those still open the Partners board, which shows the message.
 */
const OLD_LIST = ['groupe', 'categorie', 'wilaya', 'responsable', 'source', 'statut', 'p', 'page', 'retard', 'ok', 'err'] as const

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

/**
 * «Prospection» كيما مزاد (10/12/2026، Saif: «البروسبكسيون … مش ندخلوا شركات»، ثمّ «نبدا»): الشركات في أربعة أعمدة،
 * components/admin/prospection/ProspectionBoard.tsx.
 *
 * V4 (agent 4): the CRM list is the Partners board (/admin/fournisseurs): same companies, their 5 steps as tabs. An old
 * link that carries one of the list's filters still goes there: its filters keep their names (in the Filters sheet),
 * "late only" is the board's "late" tile, the page number the board's. The CRM card (/admin/prospection/[ref]) and the
 * pitch, report, import and opening pages stay.
 */
export default async function ProspectionPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Query> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  // speed (11/12/2026): the board's reads that need no session start with the session check (a refused session drops
  // them; an old link still forwards after the check, as before)
  const early = OLD_LIST.some((k) => sp[k] !== undefined) ? undefined : startProspectionBoard({ periode: one(sp.periode) })
  const session = await requireStaff(locale, 'suppliers.read')
  if (OLD_LIST.some((k) => sp[k] !== undefined)) {
    const late: Record<string, string> = sp.retard === '1' ? { todo: 'late' } : {}
    redirect(
      forwardHref(`/${locale}/admin/fournisseurs`, sp, {
        keep: ['groupe', 'moi', 'categorie', 'wilaya', 'responsable', 'source', 'statut'],
        rename: { p: 'page' },
        set: late,
      })
    )
  }
  return <ProspectionBoard locale={locale} session={session} sp={{ moi: one(sp.moi), type: one(sp.type), col: one(sp.col), periode: one(sp.periode) }} early={early} />
}
