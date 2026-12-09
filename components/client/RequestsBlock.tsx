import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import NotificationLink from '@/components/NotificationLink'
import { HousingStatusPill } from '@/components/status'
import { Card, Empty, Pill, btnGhost, btnSmall, type Tone } from '@/components/ui'
import { journeyStates, statusWord } from '@/components/espaces/client/ProjectsHome'
import { getProjectCards } from '@/components/espaces/client/projects'
import { markNotificationsReadAction } from '@/lib/actions/citizen-portal'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { notificationLine, type NotificationRow as BellRow } from '@/lib/notifications'
import { getFinishingLevels } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { isStage } from '@/lib/simulator'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'

type RequestRow = { id: string; ref: string; housing_type: string; governorate_code: string; status: string; created_at: string }
type NotificationRow = { id: number; kind: string; request_id: string | null; payload: { ref?: string; status?: string }; link: string | null; read_at: string | null; created_at: string }
type SimulationRow = {
  id: string
  housing_type: string
  area_m2: number
  floors: number
  finishing_level_code: string | null
  /** المحاكاة منذ 18/11/2026 تحمل مرحلة الإنجاز؛ ما قبلها مستوى التشطيب */
  completion_stage: string | null
  result: { low?: number; high?: number }
  created_at: string
}

/**
 * مطالبي، إشعاراتي ومحاكاتي — كانو في «ملفّي» (الصفحة الأولى)، وولّاو تحت باب «الديفي والعقد» (07/12/2026، «استوديو
 * التصميم»: الأولى = تقدّم المشروع). كلّ قراءة مقيَّدة بمعرّف ملفّ صاحب الجلسة.
 */
/** إشعارات المطلب القديمة: جملتها «مطلبك DEM-…: …» */
const REQUEST_KINDS = new Set(['request_status', 'details_request', 'client_offer'])

export default async function RequestsBlock({ citizenId, userId, locale, t }: { citizenId: string; userId: string; locale: Locale; t: Dict }) {
  const base = `/${locale}/citoyen`
  const [{ data: requestData }, { data: notificationData }, { data: simulationData }, governorates, levels, cards] = await Promise.all([
    sb().from('housing_requests').select('id, ref, housing_type, work_kind, linear_meters, space_kind, governorate_code, status, created_at').eq('citizen_id', citizenId).order('created_at', { ascending: false }),
    // إشعارات الحريف برك (04/12/2026، صاحب المشروع على إشعارات الإدارة اللي طلعت هنا: «اعملها»): متاع الشركة
    // والإدارة في فضاءاتهم (الخانة space، 20270318140000_notifs_espace.sql)
    sb().from('notifications').select('id, kind, request_id, payload, link, read_at, created_at').eq('user_id', userId).eq('space', 'client').order('created_at', { ascending: false }).limit(12),
    sb()
      .from('housing_simulations')
      .select('id, housing_type, area_m2, floors, finishing_level_code, completion_stage, result, created_at')
      .eq('citizen_id', citizenId)
      .order('created_at', { ascending: false })
      .limit(10),
    getGovernorates(),
    getFinishingLevels(),
    // each request's word in the client's journey (journey.ts): the same as «مشروعي»
    getProjectCards(citizenId),
  ])
  const states = journeyStates(cards, t)
  const PILL: Record<string, Tone> = { 'is-open': 'amber', 'is-accepted': 'green', 'is-refused': 'red', 'is-sent': 'gray' }
  const requests = (requestData ?? []) as RequestRow[]
  const notifications = (notificationData ?? []) as NotificationRow[]
  const simulations = (simulationData ?? []) as SimulationRow[]
  const unread = notifications.filter((n) => !n.read_at).length
  // an old status notification, in the journey's words (one word per state everywhere)
  const statusLabel = (status: string | undefined) => (status ? statusWord(status, t) : '')

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div id="requests" className="scroll-mt-24">
        <Card title={t.space.myRequests}>
          {requests.length === 0 ? (
            <Empty>{t.space.noRequests}</Empty>
          ) : (
            <ul className="grid gap-2">
              {requests.map((r) => (
                <li key={r.id}>
                  <Link href={`${base}/demandes/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5 transition hover:border-brand">
                    <span className="min-w-0">
                      <span className="num font-bold text-brand">{ltr(r.ref)}</span>
                      <span className="ms-2 text-sm text-ink-soft">
                        {workLabel(r, t)} · {nameOf(locale, governorates.find((g) => g.code === r.governorate_code))}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      {states.get(r.id) ? <Pill tone={PILL[states.get(r.id)?.tone ?? 'is-sent'] ?? 'gray'}>{states.get(r.id)?.word}</Pill> : <HousingStatusPill status={r.status} t={t} />}
                      <span className="text-xs text-faint">{formatDate(r.created_at)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        </div>

        <div id="notifications" className="scroll-mt-24">
        <Card title={t.space.notifications}>
          {notifications.length === 0 ? (
            <Empty>{t.space.noNotifications}</Empty>
          ) : (
            <>
              <ul className="grid gap-2">
                {notifications.map((n) => {
                  // الحالة، التكملة والعرض: «مطلبك DEM-…: …» كيف ما كانت. والباقي (وثيقة، «حضيرتك»…) نفس جملة الجرس —
                  // قبل (29/11/2026) كلّ إشعار عندو مطلب كان يتقرا حالة، و«تقرير جديد في حضيرتك» يطلع «مطلبك DEM-…:» فارغ
                  const line = notificationLine(n as unknown as BellRow, t, locale)
                  const label = REQUEST_KINDS.has(n.kind) ? (
                    <>
                      {t.space.notifRequest} <span className="num">{ltr(n.payload.ref ?? '')}</span>: {n.kind === 'details_request' ? t.space.notifDetails : n.kind === 'client_offer' ? t.clientOffer.notif : statusLabel(n.payload.status)}
                    </>
                  ) : (
                    <>
                      {line.text}
                      {line.ref && <span className="num ms-1">{ltr(line.ref)}</span>}
                    </>
                  )
                  return (
                    <li key={n.id} className={`rounded-lg border px-3 py-2 text-sm ${n.read_at ? 'border-line text-ink-soft' : 'border-gold-light bg-gold-soft font-semibold text-ink'}`}>
                      {/* الصفحة بعينها، والإشعار يتعلّم مقروء في نفس الوقت (03/12/2026، components/NotificationLink.tsx) */}
                      {line.href ? (
                        <NotificationLink id={n.id} href={line.href} locale={locale} read={line.read} className="underline-offset-4 hover:underline">
                          {label}
                        </NotificationLink>
                      ) : (
                        label
                      )}
                      <span className="ms-2 text-xs font-normal text-faint">{formatDate(n.created_at)}</span>
                    </li>
                  )
                })}
              </ul>
              {unread > 0 && (
                <form action={markNotificationsReadAction} className="mt-3">
                  <input type="hidden" name="locale" value={locale} />
                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                    {t.space.markRead}
                  </button>
                </form>
              )}
            </>
          )}
        </Card>
        </div>
      </div>

      <div id="simulations" className="scroll-mt-24">
      <Card title={t.space.mySimulations} className="mt-5">
        {simulations.length === 0 ? (
          <Empty>{t.space.noSimulations}</Empty>
        ) : (
          <ul className="grid gap-2">
            {simulations.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                <span className="min-w-0 text-sm">
                  <span className="font-semibold text-ink">{(t.requests.types as Record<string, string>)[s.housing_type] ?? s.housing_type}</span>
                  <span className="ms-2 text-ink-soft">
                    <span className="num">{formatQuantity(Number(s.area_m2))}</span> {t.projects.squareMeters} ·{' '}
                    {s.completion_stage && isStage(s.completion_stage) ? t.sim.stages[s.completion_stage].name : nameOf(locale, levels.find((l) => l.code === s.finishing_level_code))}
                  </span>
                  <span className="mt-0.5 block text-ink-soft">
                    {t.sim.between} <span className="num font-semibold text-brand">{formatMoney(Number(s.result.low ?? 0), locale)}</span>
                    <AmountWords amount={Number(s.result.low ?? 0)} locale={locale} className="mb-1" />
                    {t.sim.and} <span className="num font-semibold text-brand">{formatMoney(Number(s.result.high ?? 0), locale)}</span>
                    <AmountWords amount={Number(s.result.high ?? 0)} locale={locale} />
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-faint">{formatDate(s.created_at)}</span>
                  <Link href={`${base}/demandes/nouvelle?simulation=${s.id}`} className={`${btnGhost} ${btnSmall}`}>
                    {t.space.useForRequest}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <Link href={`/${locale}/commencer`} className={btnGhost}>
            {t.space.newSimulation}
          </Link>
        </div>
      </Card>
      </div>
    </>
  )
}
