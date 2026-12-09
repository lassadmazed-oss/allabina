'use server'

import { after } from 'next/server'
import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { AD_REQUESTS_PER_DAY, cleanAdLink, isAdRequestStatus, isAdSpace } from '@/lib/ads'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { dbFlash } from '@/lib/db-flash'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { flushNotificationEmails } from '@/lib/notify-emails'
import { humanCheck } from '@/lib/turnstile'

/**
 * المساحات الإشهارية (lib/ads.ts) — «خلّق لنا مساحات إشهارية، مش نبيعوها للعباد احنا زادة».
 *
 * الفريق (suppliers.ads): يضيف الإعلان بصورته، يظهره أو يخفيه، ويكتب ثمن كلّ مساحة.
 * الزائر: يطلب مساحة بلا حساب — يصل طلبه الفريق، والباقي بالهاتف. لا دفع على المنصّة.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/
const publicPages = (locale: string): string[] => [`/${locale}`, `/${locale}/publicite`]

/** إعلان جديد: صورته تُفحص ثمّ تُخزَّن، وما كُتب عنه يُقصّ. يظهر فوراً إن كان في مدّته. */
export async function createAdAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.ads')
  const page = `/${locale}/admin/publicite`
  const fail = (code: string): string => `${withFlash(page, 'err', code)}#nouvelle`

  const space = str(form, 'space_code')
  const advertiser = str(form, 'advertiser_name')
  const title = str(form, 'title')
  const link = cleanAdLink(str(form, 'link_url'))
  const startsOn = str(form, 'starts_on') || todayIso()
  const endsOn = str(form, 'ends_on')
  if (!isAdSpace(space)) redirect(fail('not_found'))
  if (advertiser.length < 2 || title.length < 2) redirect(fail('name_required'))
  if (link === undefined) redirect(fail('ad_link'))
  if (!DATE.test(startsOn) || (endsOn !== '' && (!DATE.test(endsOn) || endsOn <= startsOn))) redirect(fail('date_bad'))

  const stored = await storeUpload('ad', fileOf(form, 'image'))
  if (!stored.ok) redirect(fail(stored.error))

  const payload = {
    space_code: space,
    advertiser_name: advertiser.slice(0, 80),
    title: title.slice(0, 80),
    subtitle: opt(form, 'subtitle')?.slice(0, 140) ?? null,
    link_url: link,
    storage_path: stored.file.path,
    mime: stored.file.mime,
    size_bytes: stored.file.size,
    starts_on: startsOn,
    ends_on: endsOn || null,
    is_test: str(form, 'is_test') === 'on',
    created_by: actor.userId,
  }
  const { data, error } = await sb().from('ads').insert(payload).select('id, ref').single()
  if (error || !data) {
    await removeStored('ad', stored.file.path)
    redirect(fail(dbFlash('ads', error)))
  }

  await audit(actor, 'ad.create', 'ad', data.id as string, { after: { ref: data.ref, space, advertiser: payload.advertiser_name, title: payload.title, is_test: payload.is_test } })
  for (const p of [page, ...publicPages(locale)]) revalidatePublic(p)
  redirect(withFlash(page, 'ok', 'ad_created'))
}

/** إظهار إعلان أو إخفاؤه. لا يُمحى: المخفيّ يبقى في القائمة بتاريخه. */
export async function setAdActiveAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.ads')
  const page = `/${locale}/admin/publicite`
  const id = str(form, 'id')
  const active = str(form, 'active') === '1'
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  const { data: before } = await sb().from('ads').select('id, ref, is_active').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  const { error } = await sb().from('ads').update({ is_active: active }).eq('id', id)
  if (error) redirect(withFlash(page, 'err', dbFlash('ads', error)))

  await audit(actor, 'ad.toggle', 'ad', id, { before: { is_active: before.is_active }, after: { ref: before.ref, is_active: active } })
  for (const p of [page, ...publicPages(locale)]) revalidatePublic(p)
  redirect(`${withFlash(page, 'ok', active ? 'ad_shown' : 'ad_hidden')}#annonces`)
}

/** ثمن المساحة للشهر (صفر = «اتّصل بنا») وعرضها */
export async function saveAdSpaceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.ads')
  const page = `/${locale}/admin/publicite`
  const code = str(form, 'code')
  const price = parseDecimal(str(form, 'monthly_price') || '0')
  if (!isAdSpace(code)) redirect(withFlash(page, 'err', 'not_found'))
  if (price === null || price < 0 || price > 1_000_000) redirect(`${withFlash(page, 'err', 'amount_invalid')}#espaces`)

  const payload = { monthly_price: price, is_active: str(form, 'is_active') === 'on', updated_by: actor.userId, updated_at: new Date().toISOString() }
  const { error } = await sb().from('ad_spaces').update(payload).eq('code', code)
  if (error) redirect(`${withFlash(page, 'err', dbFlash('ads', error))}#espaces`)

  await audit(actor, 'ad.space', 'ad', null, { after: { code, ...payload } })
  for (const p of [page, ...publicPages(locale)]) revalidatePublic(p)
  redirect(`${withFlash(page, 'ok', 'saved')}#espaces`)
}

/**
 * «أعلن معنا»: زائرٌ بلا حساب يطلب مساحة. لا يُصدَّق منه إلّا ما يُفحص: الرقم يُضبط، النصّ يُقصّ،
 * خانةٌ خفيّة للروبوت، وحدٌّ في اليوم لكلّ رقم — ومن تجاوزه يرى جواب النجاح نفسه.
 */
export async function submitAdRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const page = `/${locale}/publicite`
  const fail = (code: string): string => `${withFlash(page, 'err', code)}#demande`
  const done = `${page}?envoye=1#recu`

  const name = str(form, 'full_name')
  const phone = normalizePhone(str(form, 'phone'))
  const space = str(form, 'space_code')
  if (name.length < 2) redirect(fail('citizen_name'))
  if (!phone) redirect(fail('phone_invalid'))

  if (str(form, 'company_url') !== '') redirect(done)
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const { count } = await sb().from('ad_requests').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', since)
  if ((count ?? 0) >= AD_REQUESTS_PER_DAY) redirect(done)
  // حدّ لكلّ جهاز وسقف للنهار (السبام، 24/11/2026) — هذا يتقال: اللي يبدّل الرقم في كلّ طلب يتحبس هنا
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(fail('human_check'))
  const slot = await takeFormSlot('ad_request')
  if (slot !== 'ok') redirect(fail(slot === 'busy' ? 'form_busy' : 'form_too_many'))

  const { error } = await sb()
    .from('ad_requests')
    .insert({
      full_name: name.slice(0, 120),
      phone,
      company: opt(form, 'company')?.slice(0, 120) ?? null,
      space_code: isAdSpace(space) ? space : null,
      message: opt(form, 'message')?.slice(0, 600) ?? null,
    })
  if (error) redirect(fail(dbFlash('ads', error)))
  revalidatePublic(`/${locale}/admin/publicite`)
  redirect(done)
}

/** الفريق يسجّل أين وصل طلب المعلن: اتّصلنا به، أو أُغلق — مع ملاحظته */
export async function setAdRequestStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.ads')
  const page = `/${locale}/admin/publicite`
  const id = str(form, 'id')
  const status = str(form, 'status')
  if (!isUuid(id) || !isAdRequestStatus(status)) redirect(withFlash(page, 'err', 'not_found'))

  const { data: before } = await sb().from('ad_requests').select('id, status').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  const note = opt(form, 'note')?.slice(0, 500) ?? null
  const { error } = await sb().from('ad_requests').update({ status, note, decided_by: actor.userId, decided_at: new Date().toISOString() }).eq('id', id)
  if (error) redirect(withFlash(page, 'err', dbFlash('ads', error)))

  await audit(actor, 'ad.request_status', 'ad_request', id, { before: { status: before.status }, after: { status }, note })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'ad_request_status')}#demandes`)
}
