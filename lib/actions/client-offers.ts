'use server'

import { after } from 'next/server'
import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireCitizen, requireStaff } from '@/lib/auth'
import { getOfferForCitizen } from '@/lib/client-offer-queries'
import { OFFER_NOTE_MIN, OFFER_TEXT_MAX, offerError, parseDurationDays, parseValidUntil } from '@/lib/client-offers'
import { isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import { flushNotificationEmails } from '@/lib/notify-emails'

/**
 * عرض الأشغال للحريف (صاحب المشروع، 21/11/2026).
 *
 * يبعثه ويسحبه من له قرار المطالب (citizens.decide — «القرار ديما للإدارة»)، بعد شاشة
 * ملخّص يرى فيها كلّ ما سيصل للحريف. ويجاوب عنه الحريف من حسابه، ومعرّف ملفّه من الجلسة
 * دائماً — والقاعدة تفحص من جديد أنّ العرض عرضُه.
 */

export async function sendClientOfferAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const actor = await requireStaff(locale, 'citizens.offer')
  const versionId = str(form, 'version_id')
  const requestId = str(form, 'request_id')
  if (!isUuid(versionId) || !isUuid(requestId)) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const devis = `/${locale}/admin/devis/${versionId}`
  const recap = `${devis}/offre?demande=${requestId}`

  const validity = parseValidUntil(str(form, 'valid_until'), todayIso())
  if (!validity.ok) redirect(withFlash(recap, 'err', 'offer_validity_past'))
  const message = opt(form, 'message')?.slice(0, OFFER_TEXT_MAX) ?? null
  // «مدّة الإنجاز» بالأيّام (29/11/2026): الفريق يكتبها، والعرض ما يتبعثش بلاها
  const duration = parseDurationDays(str(form, 'duration_days'))
  if (duration === null) redirect(withFlash(recap, 'err', 'offer_duration_required'))

  const { data, error } = await sb().rpc('send_client_offer', {
    p_request: requestId,
    p_version: versionId,
    p_valid_until: validity.value,
    p_message: message,
    p_actor: actor.userId,
    p_duration_days: duration,
  })
  if (error || !data) redirect(withFlash(recap, 'err', offerError(error?.message ?? '')))

  await audit(actor, 'client_offer.send', 'client_offer', String(data), {
    after: { request: requestId, version: versionId, valid_until: validity.value, duration_days: duration },
  })
  revalidatePath(devis)
  revalidatePath(`/${locale}/admin/demandes/${requestId}`)
  redirect(`${withFlash(devis, 'ok', 'offer_sent')}#offre`)
}

export async function withdrawClientOfferAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.offer')
  const offerId = str(form, 'offer_id')
  if (!isUuid(offerId)) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))

  const { data: offer } = await sb().from('client_offers').select('id, request_id, status').eq('id', offerId).maybeSingle()
  if (!offer) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${offer.request_id}`

  const { error } = await sb().rpc('withdraw_client_offer', { p_offer: offerId, p_actor: actor.userId })
  if (error) redirect(`${withFlash(page, 'err', offerError(error.message))}#offre`)

  await audit(actor, 'client_offer.withdraw', 'client_offer', offerId, { before: { status: offer.status }, after: { status: 'withdrawn' } })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'offer_withdrawn')}#offre`)
}

/** الحريف يقبل العرض، أو يبعث ملاحظاته (واجبة) */
export async function respondClientOfferAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const session = await requireCitizen(locale)
  const offerId = str(form, 'offer_id')
  const requestId = str(form, 'request_id')
  const home = `/${locale}/citoyen`
  if (!isUuid(offerId) || !isUuid(requestId)) redirect(withFlash(home, 'err', 'not_found'))
  const page = `${home}/demandes/${requestId}/offre/${offerId}`

  const accept = str(form, 'decision') === 'accept'
  const note = opt(form, 'note')?.slice(0, OFFER_TEXT_MAX) ?? null
  if (!accept && (!note || note.length < OFFER_NOTE_MIN)) redirect(withFlash(`${page}?etape=remarques`, 'err', 'offer_note_required'))
  // his own offer, and not hanging off a binned request or project (an open page from before the bin): «not found»
  if (!(await getOfferForCitizen(offerId, requestId, session.citizenId))) redirect(withFlash(home, 'err', 'not_found'))

  const { error } = await sb().rpc('respond_client_offer', {
    p_offer: offerId,
    p_citizen: session.citizenId,
    p_accept: accept,
    p_note: accept ? null : note,
    p_actor: session.userId,
  })
  if (error) redirect(withFlash(page, 'err', offerError(error.message)))

  await audit(session, accept ? 'client_offer.accept' : 'client_offer.decline', 'client_offer', offerId, { note: accept ? null : note })
  revalidatePath(page)
  revalidatePath(`${home}/demandes/${requestId}`)
  // «بمجرد قبول العرض تتحوّل الشاشة لمتابعة الورشة» (07/12/2026، «استوديو التصميم» C2): القبول يفتح باب «صور الورشة»
  redirect(accept ? withFlash(`${home}/chantier`, 'ok', 'offer_accepted') : withFlash(page, 'ok', 'offer_declined'))
}
