import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PROSPECTION_BOARD } from '@/lib/i18n/prospection-board'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import { addDays, checkMission, missionDone, missionState, planOf, type Mission } from '@/lib/prospect-missions'

/**
 * «مهمّة من الإدارة للعون» (Saif 11/12/2026: «المدير العام ينجم يعطيه ديما ثم مهمة … عندك رونديفو على الساعة 3 مساء.
 * دونك يدخلوا في البلانينغ نتاعو. اما فما ميساج يجي من الإدارة»، ثمّ «ابدا بالمهمّة من الإدارة للعون»).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MIGRATION = '20270420090000_prospect_missions.sql'
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const today = '2026-12-11'
const mission = (over: Partial<Mission> = {}): Mission => ({
  id: 'm1',
  prospect_id: 'p1',
  agent_id: 'agent',
  due_on: today,
  due_time: '15:00:00',
  note: null,
  created_by: 'boss',
  created_at: '2026-12-11T08:00:00Z',
  cancelled_at: null,
  ...over,
})

describe('the table and the bell', () => {
  it('one row per mission: company, agent, day, hour if any, a word; server-only', () => {
    const sql = read(`supabase/migrations/${MIGRATION}`)
    expect(sql).toContain('create table partner_prospect_missions (')
    expect(sql).toContain('prospect_id uuid not null references partner_prospects (id) on delete cascade')
    expect(sql).toContain('agent_id uuid not null references users (id) on delete cascade')
    expect(sql).toContain('due_time time,')
    expect(sql).toContain('note text check (note is null or length(note) <= 500)')
    expect(sql).toContain('alter table partner_prospect_missions enable row level security;')
  })

  it('the bell rule keeps every kind of the last one and adds prospect_mission', () => {
    expect(kinds(MIGRATION)).toEqual([...kinds('20270412090000_v4_notif_choices_sent.sql'), 'prospect_mission'])
  })

  it('reads as one line: the company, the day and hour, the word', () => {
    const row = (payload: NotificationRow['payload']): NotificationRow => ({ id: 1, kind: 'prospect_mission', request_id: null, payload, link: '/admin/prospection', read_at: null, created_at: '2026-12-11T08:00:00Z' })
    const line = notificationLine(row({ ref: 'PRS-0224', name: 'SYPHAX BETON', day: today, time: '15:00', note: 'ورّيه الباك المهني' }), ar, 'ar')
    expect(line.text).toMatch(/^الإدارة بعثتك لشركة: SYPHAX BETON — .*11\/12\/2026.* 15:00 · «ورّيه الباك المهني»$/)
    expect(line.href).toContain('/admin/prospection')
    expect(notificationLine(row({ ref: 'PRS-0224', name: 'Magic', day: today, time: null }), fr, 'fr').text).toMatch(/^La direction vous envoie chez une entreprise: Magic — .*11\/12\/2026.*$/)
  })
})

describe('the rules', () => {
  it('a day from today (up to a year), an hour like 15:00 or none, a word of 500 at most', () => {
    expect(checkMission({ dueOn: today, dueTime: '15:00', note: ' ورّيه الديمو ' }, today)).toEqual({ ok: true, dueOn: today, dueTime: '15:00', note: 'ورّيه الديمو' })
    expect(checkMission({ dueOn: addDays(today, 3), dueTime: '', note: '' }, today)).toEqual({ ok: true, dueOn: '2026-12-14', dueTime: null, note: null })
    expect(checkMission({ dueOn: '2026-12-10', dueTime: '', note: '' }, today)).toEqual({ ok: false, error: 'agent_mission_date' })
    expect(checkMission({ dueOn: '2028-01-01', dueTime: '', note: '' }, today)).toEqual({ ok: false, error: 'agent_mission_date' })
    expect(checkMission({ dueOn: today, dueTime: '25:00', note: '' }, today)).toEqual({ ok: false, error: 'agent_mission_time' })
    expect(checkMission({ dueOn: today, dueTime: '', note: 'x'.repeat(501) }, today)).toEqual({ ok: false, error: 'agent_mission_note' })
  })

  it('done = the agent wrote something on that company after it was given — nobody ticks it by hand', () => {
    const m = mission()
    expect(missionDone(m, [{ prospect_id: 'p1', created_by: 'agent', created_at: '2026-12-11T07:00:00Z' }])).toBe(false)
    expect(missionDone(m, [{ prospect_id: 'p1', created_by: 'other', created_at: '2026-12-11T09:00:00Z' }])).toBe(false)
    expect(missionDone(m, [{ prospect_id: 'p1', created_by: 'agent', created_at: '2026-12-11T09:00:00Z' }])).toBe(true)
  })

  it('his programme: the late ones first, today by hour (no hour last), then the next 7 days; done and removed ones out', () => {
    const list = [
      mission({ id: 'later', due_on: '2026-12-13', due_time: null }),
      mission({ id: 'far', due_on: '2026-12-30' }),
      mission({ id: 'noon', due_time: '12:00:00' }),
      mission({ id: 'allday', due_time: null }),
      mission({ id: 'late', due_on: '2026-12-09', created_at: '2026-12-08T08:00:00Z', prospect_id: 'p2' }),
      mission({ id: 'gone', cancelled_at: '2026-12-11T09:00:00Z' }),
      mission({ id: 'done', prospect_id: 'p3' }),
    ]
    const touches = [{ prospect_id: 'p3', created_by: 'agent', created_at: '2026-12-11T10:00:00Z' }]
    const plan = planOf(list, touches, today)
    expect(plan.late.map((m) => m.id)).toEqual(['late'])
    expect(plan.today.map((m) => m.id)).toEqual(['noon', 'allday'])
    expect(plan.later.map((m) => m.id)).toEqual(['later'])
    expect(missionState(list[5], touches, today)).toBe('cancelled')
    expect(missionState(list[6], touches, today)).toBe('done')
  })
})

describe('the screens', () => {
  it('who follows the partners sends it; the agent gets the bell in the admin space, its tap opens his board with the programme on top; no SMS, no e-mail', () => {
    const action = read('lib/actions/prospect-missions.ts')
    const send = action.slice(action.indexOf('export async function createProspectMissionAction('))
    expect(send).toContain("const actor = await requireStaff(locale, 'suppliers.followup')")
    expect(send).toContain('(await getProspectOwners()).some((o) => o.id === agentId)')
    expect(send).toContain("'prospect_mission',")
    // a «/admin…» link: the bell of the admin space, where he works (a «/tache…» link fell in the client space)
    expect(send).toContain("'/admin/prospection',")
    expect(send).toContain("redirect(withFlash(agentPage(locale, agentId), 'ok', 'mission_sent'))")
    // the bell only: nothing from the SMS or e-mail modules is imported
    const imports = action.split('\n').filter((l) => l.startsWith('import '))
    expect(imports.filter((l) => /sms|mail|winsms|outbox/i.test(l))).toEqual([])
  })

  it('one screen: the company (search), then agent, day, hour, word; reached from his page, the board and the company file', () => {
    const page = read('app/[locale]/admin/prospection/mission/page.tsx')
    expect(page).toContain("const session = await requireStaff(locale, 'suppliers.followup')")
    expect(page).toContain('<PageHead back={{ href: back,')
    for (const name of ['name="agent"', 'name="due_on"', 'name="due_time"', 'name="note"']) expect(page).toContain(name)
    expect(read('app/[locale]/admin/prospection/agent/[id]/page.tsx')).toContain('href={`${base}/mission?agent=${id}`}')
    expect(read('components/admin/prospection/ProspectionBoard.tsx')).toContain('<MoreItem href={`${base}/mission`}')
    expect(read('components/admin/areas/partners/PartnerFile.tsx')).toContain('href={`${base}/prospection/mission?p=${prospect.id}`}')
  })

  it('his programme on top of his board; the word on top of the visit door; the manager sees each mission and can remove it', () => {
    const board = read('components/admin/prospection/ProspectionBoard.tsx')
    expect(board).toContain('onlyMine ? getAgentMissions(session.userId, today) : Promise.resolve(null)')
    expect(board.indexOf('apz-plan')).toBeLessThan(board.indexOf('<div className="apz-filters">'))
    expect(read('app/[locale]/tache/commercial/page.tsx')).toContain('prospect ? getOpenMissionsFor(session.userId, prospect.id, tunisToday()) : Promise.resolve([])')
    const list = read('components/admin/prospection/MissionList.tsx')
    expect(list).toContain("{manage && state !== 'done' && (")
    expect(list).toContain('<form action={cancelProspectMissionAction}>')
  })

  it('every word in Arabic and French', () => {
    for (const dict of [PROSPECTION_BOARD.ar, PROSPECTION_BOARD.fr]) {
      for (const v of Object.values(dict.mission)) expect(v).toBeTruthy()
      for (const v of Object.values(dict.plan)) expect(v).toBeTruthy()
    }
    for (const dict of [ar, fr]) {
      for (const k of ['mission_sent', 'mission_cancelled']) expect((dict.msg as Record<string, string>)[k], k).toBeTruthy()
      for (const k of ['agent_mission_date', 'agent_mission_time', 'agent_mission_note', 'agent_mission_company']) expect((dict.err as Record<string, string>)[k], k).toBeTruthy()
      for (const k of ['prospect.mission', 'prospect.mission_cancel']) expect((dict.journal.actions as Record<string, string>)[k], k).toBeTruthy()
    }
  })
})
