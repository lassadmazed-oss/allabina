import Link from 'next/link'
import { btn } from '@/components/admin/kit'
import { cancelProspectMissionAction } from '@/lib/actions/prospect-missions'
import { displayPhone } from '@/lib/citizens'
import { formatDate, ltr } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import type { ProspectionBoardDict } from '@/lib/i18n/prospection-board'
import { hourOf, missionState, type Mission, type MissionState } from '@/lib/prospect-missions'
import type { AgentMissions } from '@/lib/prospect-missions-queries'

const TAG: Record<Exclude<MissionState, 'cancelled'>, string> = { late: 'is-bad', today: 'is-warn', later: '', done: 'is-ok' }

/**
 * المهام من الإدارة (11/12/2026): نفس السطر في زوز بلايص —
 * - `plan`: برنامج العون فوق لوحتو (اللي فاتو، اليوم بالساعة، الأيّام الجاية)؛ السطر يحلّ باب الزيارة على الشركة.
 * - `manage`: صفحة العون عند المدير: كلّ مهمّة بحالتها (تعملت، فاتت، اليوم، جاية) وزرّ «نحّيها» للّي ما تعملتش.
 */
export default function MissionList({
  data,
  list,
  today,
  now,
  locale,
  d,
  names,
  hrefOf,
  manage,
}: {
  data: AgentMissions
  list: readonly Mission[]
  today: string
  /** ساعة تونس توّا «HH:MM»: الرونديفو اللي فات بساعة يتكتب «فاتت» */
  now: string
  locale: Locale
  d: ProspectionBoardDict
  names: ReadonlyMap<string, string>
  hrefOf: (m: Mission) => string
  manage?: boolean
}) {
  const p = d.plan
  return (
    <ul className="apz-log apz-missions">
      {list.map((m) => {
        const state = missionState(m, data.touches, today, now)
        if (state === 'cancelled') return null
        const c = data.companies.get(m.prospect_id)
        const hour = hourOf(m.due_time)
        const label = state === 'done' ? p.done : state === 'late' ? p.late : state === 'today' ? p.today : null
        return (
          <li key={m.id} className={state === 'late' ? 'is-late' : undefined}>
            <span className="apz-log-when num">
              <span>{hour ? ltr(hour) : p.allDay}</span>
              {m.due_on !== today && <span className="apz-log-day">{formatDate(m.due_on)}</span>}
            </span>
            <span className="apz-log-main">
              <Link href={hrefOf(m)} prefetch={false}>
                <bdi>{c?.company_name ?? '—'}</bdi>
              </Link>
              <span className="apz-meta num">
                {c ? ltr(c.ref) : ''}
                {c?.phone ? ` · ${ltr(displayPhone(c.phone))}` : ''}
                {m.created_by && names.get(m.created_by) ? (
                  <>
                    {` · ${p.from} `}
                    <bdi>{names.get(m.created_by)}</bdi>
                  </>
                ) : null}
              </span>
              {m.note && (
                <span className="apz-log-note" dir="auto">
                  {m.note}
                </span>
              )}
            </span>
            <span className="apz-mission-end">
              {label && <span className={`apz-tag ${TAG[state]}`}>{label}</span>}
              {manage && state !== 'done' && (
                <form action={cancelProspectMissionAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="mission" value={m.id} />
                  <button type="submit" className={btn('quiet', 'sm')}>
                    {p.cancel}
                  </button>
                </form>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
