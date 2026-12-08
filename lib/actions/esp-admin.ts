'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, opt, str } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { revalidatePath } from '@/lib/revalidate'
import { isIsoDate, tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * باك-أوفيس الإدارة كيما «استوديو التصميم» (07/12/2026): الكتابات اللي زادت — الباك المعروض على الشريك المحتمل (A2)
 * و«محضر التسليم» (A4). كلّ وحدة بصلاحيتها، ومكتوبة في سجلّ التدقيق. ما تبعث حتّى رسالة.
 */

const CARD = (locale: string, ref: string) => `/${locale}/admin/prospection/${encodeURIComponent(ref)}`

/** A2 · «عرض الباك»: الباك اللي عرضو الكوميرسيال (ولّا نحّيه). السوم ما يتخزّنش — يتقرا ديما من packs */
export async function offerPackAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'id')
  const code = str(form, 'pack')
  if (!isUuid(id)) redirect(`/${locale}/admin/prospection`)
  const { data: before } = await sb().from('partner_prospects').select('id, ref, offered_pack').eq('id', id).maybeSingle()
  if (!before) redirect(`/${locale}/admin/prospection`)
  const ref = before.ref as string
  if (code) {
    const { data: pack } = await sb().from('packs').select('code').eq('code', code).eq('is_active', true).maybeSingle()
    if (!pack) redirect(`${CARD(locale, ref)}/pack?err=pack`)
  }
  const offered = code || null
  const { error } = await sb()
    .from('partner_prospects')
    .update({ offered_pack: offered, offered_at: offered ? new Date().toISOString() : null, offered_by: offered ? actor.userId : null, updated_by: actor.userId })
    .eq('id', id)
  if (error) redirect(`${CARD(locale, ref)}/pack?err=generic`)
  await audit(actor, 'prospect.card', 'partner_prospect', id, { before: { offered_pack: before.offered_pack }, after: { ref, offered_pack: offered }, note: 'offered_pack' })
  revalidatePath(CARD(locale, ref))
  // النتيجة فوق: البطاقة، والبانر يقول الباك المعروض بسومو
  redirect(`${CARD(locale, ref)}?offre=${offered ? 'ok' : 'none'}`)
}

/**
 * A4 · «محضر التسليم» عند إغلاق الورشة: مرّة وحدة للمشروع (المحضر يتطبع ويتمضى، ما يتبدّلش من الواجهة). لمن يصادق على
 * الحضيرة (الإدارة) ولّا يدخل الحضائر الكلّ، وكي توصل الورشة لآخر مرحلة ولّا المشروع «مكتمل».
 */
export async function saveHandoverAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.work')
  const has = (p: string) => actor.permissions.has(p)
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(`/${locale}/admin/chantiers`)
  const page = `/${locale}/admin/chantiers/${projectId}/tasleem`
  if (!has('sites.validate') && !has('sites.all')) redirect(`${page}?err=rights`)
  const { data: project } = await sb().from('projects').select('id, ref, status').eq('id', projectId).maybeSingle()
  if (!project) redirect(`/${locale}/admin/chantiers`)
  const { data: exists } = await sb().from('site_handovers').select('id').eq('project_id', projectId).maybeSingle()
  if (exists) redirect(`${page}?err=exists`)

  const handedOn = str(form, 'handed_on')
  if (!isIsoDate(handedOn) || handedOn > tunisToday()) redirect(`${page}?err=date`)
  const clientName = str(form, 'client_name').trim()
  if (clientName.length < 2 || clientName.length > 120) redirect(`${page}?err=client`)
  const clip = (v: string | null, max: number) => {
    const s = (v ?? '').trim()
    return s ? s.slice(0, max) : null
  }
  const row = {
    project_id: projectId,
    handed_on: handedOn,
    client_name: clientName,
    team_present: clip(opt(form, 'team_present'), 300),
    reserves: clip(opt(form, 'reserves'), 2000),
    keys_handed: form.get('keys_handed') === 'on',
    note: clip(opt(form, 'note'), 1000),
    created_by: actor.userId,
  }
  const { data: saved, error } = await sb().from('site_handovers').insert(row).select('id').single()
  if (error || !saved) redirect(`${page}?err=generic`)
  await audit(actor, 'site.handover', 'project', projectId, { after: { ref: project.ref, handed_on: handedOn, client_name: clientName, keys_handed: row.keys_handed, reserves: row.reserves } })
  revalidatePath(`/${locale}/admin/chantiers/${projectId}`)
  redirect(`${page}?ok=1`)
}
