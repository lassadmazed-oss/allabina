import PartnersBoard, { type BoardParams } from '@/components/admin/areas/partners/PartnersBoard'
import { startBoardReads } from '@/components/admin/areas/partners/data'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4adminAreas.board.title }
}

/**
 * V4 (agent 4), screen 1 — the Partners board: the CRM, the approval queue, the pack requests and the craftsmen
 * applications in one list, its tabs the 5 steps (candidate → contacted → pack shown → paying → live).
 * The old lists (prospection, abonnements, candidatures) open this board with their filter.
 */
export default async function PartnersPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<BoardParams> }) {
  const locale = toLocale((await params).locale)
  // the board's reads that need no session start with the session check (speed, 11/12/2026); a refused session drops them
  startBoardReads()
  const [sp, session] = await Promise.all([searchParams, requireStaff(locale, 'suppliers.read')])
  return <PartnersBoard locale={locale} t={getDict(locale)} session={session} sp={sp} />
}
