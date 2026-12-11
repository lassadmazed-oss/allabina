/**
 * «مهمّة من الإدارة للعون» (Saif 11/12/2026: «الإدارة المدير العام ينجم يعطيه ديما ثم مهمة … عندك رونديفو على الساعة 3
 * مساء. دونك يدخلوا في البلانينغ نتاعو. اما فما ميساج يجي من الإدارة»). قواعد برك، بلا قاعدة بيانات: الجدول في
 * 20270420090000_prospect_missions.sql، القراية في lib/prospect-missions-queries.ts، الكتابة في lib/actions/prospect-missions.ts.
 */

/** كلمة الإدارة: نفس قيد الجدول */
export const MISSION_NOTE_MAX = 500
/** كم نهار لقدّام تبان المهام في برنامج العون */
export const PLAN_DAYS_AHEAD = 7

export type Mission = {
  id: string
  prospect_id: string
  agent_id: string
  due_on: string
  due_time: string | null
  note: string | null
  created_by: string | null
  created_at: string
  cancelled_at: string | null
}

/** سطر من سجلّ البطاقات: يكفي باش نعرفو العون تعدّى على الشركة */
type Touch = { prospect_id: string; created_by: string | null; created_at: string }

/** «تعملت»: العون كتب حاجة على الشركة (زيارة، مكالمة، مرحلة…) من بعد ما تعطاتلو المهمّة */
export function missionDone(m: Pick<Mission, 'prospect_id' | 'agent_id' | 'created_at'>, touches: readonly Touch[]): boolean {
  return touches.some((e) => e.prospect_id === m.prospect_id && e.created_by === m.agent_id && e.created_at >= m.created_at)
}

export type MissionState = 'done' | 'late' | 'today' | 'later' | 'cancelled'

/** الرونديفو يولّي «فات» ساعة من بعد وقتو كان ما كتب حتّى حاجة (يكتب الزيارة كي يخرج من عندهم) */
export const MISSION_GRACE_MIN = 60

const minutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/**
 * `now` = ساعة تونس «HH:MM». بلا ساعة: المهمّة تفوت كي يوفى النهار. بساعة: تفوت ساعة من بعد الرونديفو.
 */
export function missionState(m: Mission, touches: readonly Touch[], today: string, now?: string): MissionState {
  if (m.cancelled_at) return 'cancelled'
  if (missionDone(m, touches)) return 'done'
  if (m.due_on < today) return 'late'
  if (m.due_on > today) return 'later'
  return m.due_time && now && minutes(now) >= minutes(m.due_time) + MISSION_GRACE_MIN ? 'late' : 'today'
}

/** «15:00:00» من القاعدة ← «15:00»؛ بلا ساعة = null (النهار الكلّ) */
export const hourOf = (t: string | null): string | null => (t ? t.slice(0, 5) : null)

/** النهار، من بعد الساعة (بلا ساعة في الأخر متاع النهار)، من بعد الأقدم إعطاءً */
export const byWhen = (a: Mission, b: Mission): number =>
  a.due_on.localeCompare(b.due_on) || (a.due_time ?? '99').localeCompare(b.due_time ?? '99') || a.created_at.localeCompare(b.created_at)

/**
 * برنامج العون: المهام اللي ما تعملتش وما تنحّاتش — اللي فاتو (فوق)، متاع اليوم بالساعة، واللي جايين في `PLAN_DAYS_AHEAD` نهار.
 */
export function planOf(missions: readonly Mission[], touches: readonly Touch[], today: string, now?: string): { late: Mission[]; today: Mission[]; later: Mission[] } {
  const out = { late: [] as Mission[], today: [] as Mission[], later: [] as Mission[] }
  const until = addDays(today, PLAN_DAYS_AHEAD)
  for (const m of [...missions].sort(byWhen)) {
    const s = missionState(m, touches, today, now)
    if (s === 'late') out.late.push(m)
    else if (s === 'today') out.today.push(m)
    else if (s === 'later' && m.due_on <= until) out.later.push(m)
  }
  return out
}

/** YYYY-MM-DD + n نهار */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/

export type MissionInput = { prospectId: string; agentId: string; dueOn: string; dueTime: string | null; note: string | null }
export type MissionError = 'agent_mission_date' | 'agent_mission_time' | 'agent_mission_note'

/** النهار: اليوم ولّا من بعد (حتّى عام)؛ الساعة اختيارية HH:MM؛ الكلمة ≤ 500 */
export function checkMission(input: { dueOn: string; dueTime: string; note: string }, today: string): { ok: true; dueOn: string; dueTime: string | null; note: string | null } | { ok: false; error: MissionError } {
  const dueOn = input.dueOn.trim()
  if (!ISO_DAY.test(dueOn) || Number.isNaN(Date.parse(`${dueOn}T00:00:00Z`)) || dueOn < today || dueOn > addDays(today, 366)) return { ok: false, error: 'agent_mission_date' }
  const time = input.dueTime.trim()
  if (time && !HOUR.test(time)) return { ok: false, error: 'agent_mission_time' }
  const note = input.note.replace(/\r\n/g, '\n').trim()
  if (note.length > MISSION_NOTE_MAX) return { ok: false, error: 'agent_mission_note' }
  return { ok: true, dueOn, dueTime: time || null, note: note || null }
}
