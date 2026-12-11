'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { notifyUser } from '@/lib/notify-user'
import { getProspectOwners } from '@/lib/prospect-queries'
import { checkMission } from '@/lib/prospect-missions'
import { revalidatePath } from '@/lib/revalidate'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * «مهمّة من الإدارة للعون» (Saif 11/12/2026: «يقول له راهو مش تمشي لهدايا اليوم عندك رونديفو على الساعة 3 مساء … اما فما
 * ميساج يجي من الإدارة»). اللي يتابع الشركاء (المدير) يبعث عون لشركة: نهار، ساعة كان فمّا، وكلمة. العون يوصلو إشعار، والمهمّة
 * تدخل في برنامجو فوق لوحتو. ما يتبعث حتّى SMS ولا إيميل: الجرس برك.
 */

const agentPage = (locale: string, agent: string) => `/${locale}/admin/prospection/agent/${agent}`
const formPage = (locale: string, prospect: string, agent: string) => `/${locale}/admin/prospection/mission?p=${prospect}${agent ? `&agent=${agent}` : ''}`

export async function createProspectMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const prospectId = str(form, 'prospect')
  const agentId = str(form, 'agent')
  if (!isUuid(prospectId)) redirect(withFlash(`/${locale}/admin/prospection/mission`, 'err', 'generic'))
  const back = formPage(locale, prospectId, isUuid(agentId) ? agentId : '')
  if (!isUuid(agentId) || !(await getProspectOwners()).some((o) => o.id === agentId)) redirect(withFlash(back, 'err', 'prospect_owner_invalid'))

  const checked = checkMission({ dueOn: str(form, 'due_on'), dueTime: str(form, 'due_time'), note: String(form.get('note') ?? '') }, tunisToday())
  if (!checked.ok) redirect(withFlash(back, 'err', checked.error))

  const { data: company } = await sb().from('partner_prospects').select('id, ref, company_name').eq('id', prospectId).maybeSingle()
  if (!company) redirect(withFlash(`/${locale}/admin/prospection/mission`, 'err', 'agent_mission_company'))

  const { data: row, error } = await sb()
    .from('partner_prospect_missions')
    .insert({ prospect_id: prospectId, agent_id: agentId, due_on: checked.dueOn, due_time: checked.dueTime, note: checked.note, created_by: actor.userId })
    .select('id')
    .single()
  if (error || !row) redirect(withFlash(back, 'err', 'generic'))

  await audit(actor, 'prospect.mission', 'partner_prospect', prospectId, {
    after: { ref: company.ref, agent: agentId, due_on: checked.dueOn, due_time: checked.dueTime },
  })
  // الإشعار: الشركة، النهار والساعة، والكلمة (مقصوصة). الضغطة تحلّ لوحتو و«برنامجي» فوقها (رابط «/admin…» = الجرس متاع
  // فضاء الإدارة اللي يخدم فيه — رابط «/tache…» كان يطيح في فضاء الحريف، 20270318140000_notifs_espace.sql)
  await notifyUser(
    agentId,
    'prospect_mission',
    { ref: company.ref, name: company.company_name, day: checked.dueOn, time: checked.dueTime, note: checked.note ? checked.note.slice(0, 160) : null, by: actor.fullName },
    '/admin/prospection',
  )
  revalidatePath(`/${locale}/admin/prospection`)
  redirect(withFlash(agentPage(locale, agentId), 'ok', 'mission_sent'))
}

/** الإدارة تنحّي مهمّة (غلطة، ولّا ما عادش لازمة): تخرج من برنامج العون، وتقعد في القاعدة */
export async function cancelProspectMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'mission')
  if (!isUuid(id)) redirect(withFlash(`/${locale}/admin/prospection`, 'err', 'generic'))
  const { data: done } = await sb()
    .from('partner_prospect_missions')
    .update({ cancelled_at: new Date().toISOString() })
    .eq('id', id)
    .is('cancelled_at', null)
    .select('id, prospect_id, agent_id')
    .maybeSingle()
  if (!done) redirect(withFlash(`/${locale}/admin/prospection`, 'err', 'generic'))
  await audit(actor, 'prospect.mission_cancel', 'partner_prospect', done.prospect_id as string, { after: { mission: id } })
  revalidatePath(`/${locale}/admin/prospection`)
  redirect(withFlash(agentPage(locale, done.agent_id as string), 'ok', 'mission_cancelled'))
}
