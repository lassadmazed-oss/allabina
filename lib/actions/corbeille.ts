'use server'

import { revalidatePath, revalidatePublic } from '@/lib/revalidate'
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

// ───────────────────────────────────────────────── المشاريع (30/11/2026)

/**
 * سلّة المشاريع (صاحب المشروع على قائمة المشاريع: «نحب بوطون اللي نحب نفسخو … تجارب»؛ «سلّة + مسح نهائي»؛ «تمسح مع
 * الحظيرة بتاعه … نخليه هذاك ما يتمسش»). لمن عندو projects.delete برك. مشروع «جارٍ» ما يتحطّش في السلّة (القاعدة
 * ترفض): المشروع اللي نخدمو فيه بالحقّ ما يتمسّش بالغلط.
 */
export async function trashProjectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.delete')
  const id = str(form, 'project_id')
  if (!isUuid(id)) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  const { data, error } = await sb().rpc('trash_project', { p_project: id, p_actor: actor.userId })
  if (error) {
    const m = error.message
    redirect(withFlash(`/${locale}/admin/projets/${id}`, 'err', m.includes('active') ? 'project_active_trash' : m.includes('not found') ? 'not_found' : 'generic'))
  }
  await audit(actor, 'project.trash', 'project', id, { after: { ref: data as string } })
  revalidatePath(`/${locale}/admin/projets`)
  revalidatePath(`/${locale}/admin/chantiers`)
  redirect(withFlash(TRASH(locale), 'ok', 'trashed'))
}

export async function restoreProjectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.delete')
  const id = str(form, 'project_id')
  if (!isUuid(id)) redirect(withFlash(TRASH(locale), 'err', 'not_found'))
  const { data, error } = await sb().rpc('restore_project', { p_project: id })
  if (error) redirect(withFlash(TRASH(locale), 'err', error.message.includes('not found') ? 'not_found' : 'generic'))
  await audit(actor, 'project.restore', 'project', id, { after: { ref: data as string } })
  revalidatePath(TRASH(locale))
  revalidatePath(`/${locale}/admin/projets`)
  redirect(withFlash(`/${locale}/admin/projets/${id}`, 'ok', 'restored'))
}

type ProjectPurgeResult = {
  ref: string
  name: string
  counts: Record<string, number>
  project_files: string[]
  photos: string[]
  videos: string[]
}

/** «امسح نهائيًا» — من السلّة برك، وبعد شاشة فيها كلّ اللي باش يتمسح: المشروع مع حضيرتو وفلوسو */
export async function purgeProjectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.delete')
  const id = str(form, 'project_id')
  const trash = TRASH(locale)
  if (!isUuid(id)) redirect(withFlash(trash, 'err', 'not_found'))
  if (str(form, 'confirm') !== 'yes') redirect(withFlash(`${trash}/projet/${id}`, 'err', 'purge_confirm'))

  const { data, error } = await sb().rpc('purge_project', { p_project: id, p_actor: actor.userId })
  if (error || !data) redirect(withFlash(trash, 'err', error?.message.includes('not in the trash') ? 'purge_not_trashed' : error?.message.includes('not found') ? 'not_found' : 'generic'))
  const done = data as ProjectPurgeResult

  // الملفّات من التخزين (موش حاجة تمنع: الملفّ اللي ما تمسحش يقعد بلا رابط)
  await Promise.all([
    ...done.project_files.map((p) => removeStored('project', p).catch(() => undefined)),
    ...done.photos.map((p) => removeStored('site', p).catch(() => undefined)),
    done.videos.length > 0 ? sb().storage.from(VIDEO_BUCKET).remove(done.videos).then(() => undefined, () => undefined) : Promise.resolve(),
  ])

  await audit(actor, 'project.purge', 'project', id, {
    after: { ref: done.ref, name: done.name, ...done.counts, files: done.project_files.length + done.photos.length + done.videos.length },
  })
  revalidatePath(trash)
  revalidatePath(`/${locale}/admin/projets`)
  redirect(`${trash}?${new URLSearchParams({ ok: 'project_purged', ref: done.ref }).toString()}`)
}

// ───────────────────────────────────────────────── الشركاء (09/12/2026)

/**
 * سلّة الشركاء (Saif، 09/12/2026: «نحب accès باش نفسخ الشركاء … فما حوايج دي تيست … عطينا … باش نفسخو لي كونت»). لمن عندو
 * suppliers.delete برك. نفس الطريقة متاع الحرفاء والمشاريع: «حطّ في السلّة» (يتخبّى، يرجع بـ«رجّع») ثمّ «امسح نهائيًا».
 * يخدمو على برشا شركاء في مرّة (الخانات المعلّمة)، ولّا على واحد (من ملفّو).
 */
const PARTNER_PICK = (locale: string) => `/${locale}/admin/fournisseurs/supprimer`

function partnerIds(form: FormData): string[] {
  const raw = form.getAll('ids').flatMap((v) => String(v).split(','))
  return [...new Set(raw.map((x) => x.trim()).filter(isUuid))].slice(0, 200)
}

function revalidatePartners(locale: string): void {
  revalidatePath(`/${locale}/admin/fournisseurs`)
  revalidatePath(TRASH(locale))
  // الموقع العمومي (الشركاء، الكاتالوج، صفحة الشركة) يتبدّل
  revalidatePublic()
}

export async function trashPartnersAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.delete')
  const ids = partnerIds(form)
  if (ids.length === 0) redirect(withFlash(PARTNER_PICK(locale), 'err', 'partners_none'))
  const refs: string[] = []
  for (const id of ids) {
    const { data, error } = await sb().rpc('trash_supplier', { p_supplier: id, p_actor: actor.userId })
    if (error) continue
    refs.push(data as string)
    await audit(actor, 'supplier.trash', 'supplier', id, { after: { ref: data as string } })
  }
  if (refs.length === 0) redirect(withFlash(PARTNER_PICK(locale), 'err', 'generic'))
  revalidatePartners(locale)
  redirect(withFlash(TRASH(locale), 'ok', 'partners_trashed'))
}

export async function restorePartnersAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.delete')
  const ids = partnerIds(form)
  if (ids.length === 0) redirect(withFlash(TRASH(locale), 'err', 'partners_none'))
  let done = 0
  for (const id of ids) {
    const { data, error } = await sb().rpc('restore_supplier', { p_supplier: id })
    if (error) continue
    done++
    await audit(actor, 'supplier.restore', 'supplier', id, { after: { ref: data as string } })
  }
  revalidatePartners(locale)
  // واحد من ملفّو ← يرجع لملفّو؛ برشا ← «المحذوفات»
  if (done === 1 && ids.length === 1) redirect(withFlash(`/${locale}/admin/fournisseurs/${ids[0]}`, 'ok', 'restored'))
  redirect(withFlash(TRASH(locale), done ? 'ok' : 'err', done ? 'partners_restored' : 'generic'))
}

type PartnerPurgeResult = {
  ref: string
  name: string
  user_id: string | null
  counts: Record<string, number>
  photos: string[]
  documents: string[]
}

/**
 * حساب الدخول بعد المسح: حساب شريك برك (kind = supplier، ما عندو حتّى دور غير «fournisseur»، وما عندوش شركة أخرى) ←
 * يتسكّر ويتبدّل إيميلو (نفس الإيميل ينجم يتسجّل من جديد). حساب عادي ولّا حساب فريق ← يقعد، ويتنحّى منو دور الشريك.
 */
async function closePartnerAccount(userId: string): Promise<'closed' | 'kept'> {
  const [{ data: user }, { data: roles }, { data: other }] = await Promise.all([
    sb().from('users').select('id, kind').eq('id', userId).maybeSingle(),
    sb().from('user_roles').select('role_id, roles!inner(code)').eq('user_id', userId),
    sb().from('suppliers').select('id').eq('user_id', userId).limit(1),
  ])
  if ((other ?? []).length > 0) return 'kept'
  const codes = ((roles ?? []) as unknown as { role_id: string; roles: { code: string } }[]).map((r) => r.roles.code)
  if (user?.kind === 'supplier' && codes.every((c) => c === 'fournisseur')) {
    const free = `deleted-${userId}@partenaire.labina.invalid`
    await sb().auth.admin.updateUserById(userId, { email: free, ban_duration: '876000h' }).catch(() => undefined)
    await sb().from('users').update({ status: 'suspended', full_name: 'حساب محذوف', email: free, phone: null }).eq('id', userId)
    return 'closed'
  }
  const partnerRole = ((roles ?? []) as unknown as { role_id: string; roles: { code: string } }[]).find((r) => r.roles.code === 'fournisseur')
  if (partnerRole) await sb().from('user_roles').delete().eq('user_id', userId).eq('role_id', partnerRole.role_id)
  return 'kept'
}

/** «امسح نهائيًا» — من السلّة برك، بعد الشاشة اللي فيها كلّ اللي باش يتمسح. المربوطين بديفي ولّا مشروع يقعدو. */
export async function purgePartnersAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.delete')
  const ids = partnerIds(form)
  const trash = TRASH(locale)
  if (ids.length === 0) redirect(withFlash(trash, 'err', 'partners_none'))
  if (str(form, 'confirm') !== 'yes') redirect(withFlash(`${trash}/partenaires?ids=${ids.join(',')}`, 'err', 'purge_confirm'))

  const purged: string[] = []
  const blocked: string[] = []
  let closed = 0
  for (const id of ids) {
    const { data, error } = await sb().rpc('purge_supplier', { p_supplier: id, p_actor: actor.userId })
    if (error || !data) {
      if (error?.message.includes('tied')) {
        const { data: s } = await sb().from('suppliers').select('ref').eq('id', id).maybeSingle()
        if (s) blocked.push(s.ref as string)
      }
      continue
    }
    const done = data as PartnerPurgeResult
    purged.push(done.ref)
    // الملفّات من التخزين (موش حاجة تمنع: الملفّ اللي ما تمسحش يقعد بلا رابط)
    await Promise.all([
      ...done.photos.map((p) => removeStored('partner', p).catch(() => undefined)),
      ...done.documents.map((p) => removeStored('document', p).catch(() => undefined)),
    ])
    const account = done.user_id ? await closePartnerAccount(done.user_id) : 'none'
    if (account === 'closed') closed++
    await audit(actor, 'supplier.purge', 'supplier', id, {
      after: { ref: done.ref, name: done.name, ...done.counts, files: done.photos.length + done.documents.length, account },
    })
  }
  revalidatePartners(locale)
  const report = new URLSearchParams({ ok: 'partners_purged' })
  if (purged.length) report.set('del', purged.join(' '))
  if (blocked.length) report.set('kept', blocked.join(' '))
  if (closed) report.set('closed', String(closed))
  redirect(`${trash}?${report.toString()}`)
}
