'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { removeStored } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { VIDEO_BUCKET } from '@/lib/site-video'

/**
 * السلّة والمسح النهائي (29/11/2026، صاحب المشروع: «نفسخهم نعاود نرجعهم … حتى الكليون بحد ذاته … خاطر توا صراحة كله
 * تجارب»؛ اختار «سلّة + مسح نهائي» و«كل شيء متاعو»). لمن عندو citizens.delete برك.
 * - «احذف» يحطّ الحريف (ومطالبو) ولّا المطلب وحدو في السلّة: يتخبّى من القوائم، ويرجع بـ«رجّع».
 * - «امسح نهائيًا» من السلّة: الحريف وكلّ ما يتبعو (purge_citizen في القاعدة)، الملفّات من التخزين، وحساب الدخول
 *   متاعو يتسكّر ويتبدّل إيميلو (باش نفس الرقم ينجم يتسجّل من جديد) — كان الحساب موش حساب فريق ولا شركة.
 */

const TRASH = (locale: string) => `/${locale}/admin/corbeille`

export async function trashCitizenAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.delete')
  const id = str(form, 'citizen_id')
  if (!isUuid(id)) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  const { data: c } = await sb().from('citizens').select('id, ref, full_name, deleted_at').eq('id', id).maybeSingle()
  if (!c) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  if (c.deleted_at) redirect(withFlash(TRASH(locale), 'ok', 'trashed'))

  const at = new Date().toISOString()
  const { error } = await sb().from('citizens').update({ deleted_at: at, deleted_by: actor.userId }).eq('id', id).is('deleted_at', null)
  if (error) redirect(withFlash(`/${locale}/admin/citoyens/${id}`, 'err', 'generic'))
  // مطالبو معاه، بنفس الوقت (باش «رجّع» يرجّع اللي تحطّو معاه برك)
  await sb().from('housing_requests').update({ deleted_at: at, deleted_by: actor.userId }).eq('citizen_id', id).is('deleted_at', null)
  await audit(actor, 'citizen.trash', 'citizen', id, { after: { ref: c.ref, name: c.full_name } })
  revalidatePath(`/${locale}/admin/citoyens`)
  redirect(withFlash(TRASH(locale), 'ok', 'trashed'))
}

export async function restoreCitizenAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.delete')
  const id = str(form, 'citizen_id')
  if (!isUuid(id)) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  const { data: c } = await sb().from('citizens').select('id, ref, deleted_at').eq('id', id).maybeSingle()
  if (!c) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  if (c.deleted_at) {
    await sb().from('housing_requests').update({ deleted_at: null, deleted_by: null }).eq('citizen_id', id).eq('deleted_at', c.deleted_at)
    const { error } = await sb().from('citizens').update({ deleted_at: null, deleted_by: null }).eq('id', id)
    if (error) redirect(withFlash(TRASH(locale), 'err', 'generic'))
    await audit(actor, 'citizen.restore', 'citizen', id, { after: { ref: c.ref } })
  }
  revalidatePath(TRASH(locale))
  redirect(withFlash(`/${locale}/admin/citoyens/${id}`, 'ok', 'restored'))
}

export async function trashRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.delete')
  const id = str(form, 'request_id')
  if (!isUuid(id)) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  const { data: r } = await sb().from('housing_requests').select('id, ref, deleted_at').eq('id', id).maybeSingle()
  if (!r) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  if (!r.deleted_at) {
    const { error } = await sb().from('housing_requests').update({ deleted_at: new Date().toISOString(), deleted_by: actor.userId }).eq('id', id)
    if (error) redirect(withFlash(`/${locale}/admin/demandes/${id}`, 'err', 'generic'))
    await audit(actor, 'request.trash', 'housing_request', id, { after: { ref: r.ref } })
  }
  revalidatePath(`/${locale}/admin/demandes`)
  redirect(withFlash(TRASH(locale), 'ok', 'trashed'))
}

export async function restoreRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.delete')
  const id = str(form, 'request_id')
  if (!isUuid(id)) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  const { data: r } = await sb().from('housing_requests').select('id, ref, citizen_id, deleted_at').eq('id', id).maybeSingle()
  if (!r) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  const { data: c } = await sb().from('citizens').select('deleted_at').eq('id', r.citizen_id).maybeSingle()
  // مطلب حريف في السلّة: يرجع مع الحريف
  if (c?.deleted_at) redirect(withFlash(TRASH(locale), 'err', 'trash_citizen_first'))
  if (r.deleted_at) {
    const { error } = await sb().from('housing_requests').update({ deleted_at: null, deleted_by: null }).eq('id', id)
    if (error) redirect(withFlash(TRASH(locale), 'err', 'generic'))
    await audit(actor, 'request.restore', 'housing_request', id, { after: { ref: r.ref } })
  }
  revalidatePath(TRASH(locale))
  redirect(withFlash(`/${locale}/admin/demandes/${id}`, 'ok', 'restored'))
}

type PurgeResult = {
  citizen: string
  user_id: string | null
  requests: string[]
  offers: number
  versions: number
  projects_deleted: string[]
  projects_kept: string[]
  citizen_files: string[]
  project_files: string[]
  photos: string[]
  videos: string[]
}

/** «امسح نهائيًا» — من السلّة برك، وبعد شاشة فيها كلّ اللي باش يتمسح */
export async function purgeCitizenAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.delete')
  const id = str(form, 'citizen_id')
  const trash = TRASH(locale)
  if (!isUuid(id)) redirect(withFlash(trash, 'err', 'not_found'))
  if (str(form, 'confirm') !== 'yes') redirect(withFlash(`${trash}/${id}`, 'err', 'purge_confirm'))

  const { data, error } = await sb().rpc('purge_citizen', { p_citizen: id, p_actor: actor.userId })
  if (error || !data) redirect(withFlash(trash, 'err', error?.message.includes('not in the trash') ? 'purge_not_trashed' : error?.message.includes('not found') ? 'not_found' : 'generic'))
  const done = data as PurgeResult

  // الملفّات من التخزين (موش حاجة تمنع: الملفّ اللي ما تمسحش يقعد بلا رابط)
  await Promise.all([
    ...done.citizen_files.map((p) => removeStored('citizen', p).catch(() => undefined)),
    ...done.project_files.map((p) => removeStored('project', p).catch(() => undefined)),
    ...done.photos.map((p) => removeStored('site', p).catch(() => undefined)),
    done.videos.length > 0 ? sb().storage.from(VIDEO_BUCKET).remove(done.videos).then(() => undefined, () => undefined) : Promise.resolve(),
  ])

  // حساب الدخول: يتسكّر ويتبدّل إيميلو — كان حساب حريف برك (موش فريق، موش شركة)
  let account: 'closed' | 'kept' | 'none' = 'none'
  if (done.user_id) {
    const [{ data: user }, { data: roles }, { data: company }] = await Promise.all([
      sb().from('users').select('id, kind').eq('id', done.user_id).maybeSingle(),
      // دور الحريف (citoyen) موش دور فريق
      sb().from('user_roles').select('roles!inner(code)').eq('user_id', done.user_id).neq('roles.code', 'citoyen').limit(1),
      sb().from('suppliers').select('id').eq('user_id', done.user_id).limit(1),
    ])
    if (user && user.kind === 'citizen' && (roles ?? []).length === 0 && (company ?? []).length === 0) {
      const free = `deleted-${done.user_id}@citoyen.labina.invalid`
      await sb().auth.admin.updateUserById(done.user_id, { email: free, ban_duration: '876000h' }).catch(() => undefined)
      await sb().from('users').update({ status: 'suspended', full_name: 'حساب محذوف', email: free, phone: null }).eq('id', done.user_id)
      account = 'closed'
    } else {
      account = 'kept'
    }
  }

  await audit(actor, 'citizen.purge', 'citizen', id, {
    after: {
      ref: done.citizen,
      requests: done.requests,
      offers: done.offers,
      versions: done.versions,
      projects_deleted: done.projects_deleted,
      projects_kept: done.projects_kept,
      files: done.citizen_files.length + done.project_files.length + done.photos.length + done.videos.length,
      account,
    },
  })
  revalidatePath(trash)
  revalidatePath(`/${locale}/admin/citoyens`)
  const report = new URLSearchParams({ ok: 'purged', ref: done.citizen, n: String(done.requests.length) })
  if (done.projects_deleted.length) report.set('del', done.projects_deleted.join(' '))
  if (done.projects_kept.length) report.set('kept', done.projects_kept.join(' '))
  if (account === 'kept') report.set('account', 'kept')
  redirect(`${trash}?${report.toString()}`)
}
