'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSupplier } from '@/lib/auth'
import { notifyLeadReplied, phoneOf } from '@/components/espaces/server/partner'
import { parseDecimal } from '@/lib/format'
import { isEmailAddress, isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { HOURS_MAX, cleanLine, cleanMapsUrl } from '@/lib/partner-profile'
import { getPackSettings, getRunningPack } from '@/lib/partner-queries'
import { photoAllowance } from '@/lib/partners'
import { articleAllowance } from '@/lib/choices'
import { revalidatePublic } from '@/lib/revalidate'
import { parsePin } from '@/lib/shuraka'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { PHOTOS_AT_ONCE } from './state'

/**
 * The partner space's own actions (V4). Each one writes only the fields of its step, so a short form in a sheet
 * never empties what another screen holds (the older profile form rewrites website and presentation as a whole).
 * They come back to the screen they were sent from (`back`, inside the partner space only), with `?ok=` / `?err=`.
 */

const NAME_MAX = 120
const PRESENTATION_MAX = 1500
const ADDRESS_MAX = 200
const CAPTION_MAX = 120
const CONTACT_MAX = 120
const TAX_ID_MAX = 40
const TERMS_MAX = 300

function backOf(form: FormData, locale: string): string {
  const base = `/${locale}/fournisseur`
  const back = str(form, 'back')
  return back === base || back.startsWith(`${base}/`) ? back.split('#')[0].split('?')[0] : base
}

/** Step 1: details + logo — name, phone, WhatsApp, a few words; the logo if one is chosen */
export async function saveDetailsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = backOf(form, locale)

  const name = str(form, 'company_name').slice(0, NAME_MAX)
  if (name.length < 2) redirect(withFlash(page, 'err', 'company_required'))
  const phone = phoneOf(str(form, 'phone'))
  if (!phone) redirect(withFlash(page, 'err', 'phone_invalid'))
  const rawWa = str(form, 'whatsapp')
  const whatsapp = rawWa ? phoneOf(rawWa) : null
  if (rawWa && !whatsapp) redirect(withFlash(page, 'err', 'phone_invalid'))
  const presentation = opt(form, 'presentation')?.slice(0, PRESENTATION_MAX) ?? null

  const { data: before } = await sb().from('suppliers').select('phone').eq('id', session.supplierId).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  const payload: Record<string, unknown> = { company_name: name, phone, whatsapp, presentation }
  // contact details changed: the team's earlier check no longer vouches for them
  if ((before.phone as string | null) !== phone) {
    payload.coordinates_verified_at = null
    payload.coordinates_verified_by = null
  }
  const { error } = await sb().from('suppliers').update(payload).eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  // the logo: one image, outside the work photos and outside the pack's count; a new one replaces the old
  const logo = fileOf(form, 'logo')
  if (logo) {
    const stored = await storeUpload('partner', logo)
    if (!stored.ok) redirect(withFlash(page, 'err', stored.error))
    const { data: old } = await sb().from('partner_media').select('id, storage_path').eq('supplier_id', session.supplierId).eq('is_logo', true).maybeSingle()
    if (old) await sb().from('partner_media').delete().eq('id', old.id).eq('supplier_id', session.supplierId)
    const { error: logoError } = await sb().from('partner_media').insert({ supplier_id: session.supplierId, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, is_logo: true, sort: 0 })
    if (logoError) {
      await removeStored('partner', stored.file.path)
      redirect(withFlash(page, 'err', 'generic'))
    }
    if (old) await removeStored('partner', old.storage_path as string)
  }

  await audit(session, 'partner.details', 'supplier', session.supplierId, { after: { company_name: name, logo: !!logo } })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/**
 * Company file: the people and the papers — contact person, e-mail, WhatsApp, tax id, payment terms. Name, phone,
 * address and about belong to «My page»; this form never touches them (the older company form rewrote all nine).
 * A new tax id or e-mail: the team's earlier check no longer vouches for them.
 */
export async function saveBusinessAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/entreprise`

  const email = str(form, 'email').toLowerCase()
  if (email && !isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))
  const rawWa = str(form, 'whatsapp')
  const whatsapp = rawWa ? phoneOf(rawWa) : null
  if (rawWa && !whatsapp) redirect(withFlash(page, 'err', 'phone_invalid'))
  const payload: Record<string, unknown> = {
    contact_name: opt(form, 'contact_name')?.slice(0, CONTACT_MAX) ?? null,
    email: email || null,
    whatsapp,
    tax_id: opt(form, 'tax_id')?.slice(0, TAX_ID_MAX) ?? null,
    payment_terms: opt(form, 'payment_terms')?.slice(0, TERMS_MAX) ?? null,
  }

  const { data: before } = await sb().from('suppliers').select('contact_name, email, whatsapp, tax_id, payment_terms').eq('id', session.supplierId).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  if ((['tax_id', 'email'] as const).some((key) => ((before[key] as string | null) ?? null) !== payload[key])) {
    payload.coordinates_verified_at = null
    payload.coordinates_verified_by = null
  }
  const { error } = await sb().from('suppliers').update(payload).eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'supplier.self_update', 'supplier', session.supplierId, { before, after: payload })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** Step 2: hours + location — region, address, opening hours, map link or pin */
export async function savePlaceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = backOf(form, locale)

  const governorate = str(form, 'governorate_code')
  const { data: region } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
  if (!region) redirect(withFlash(page, 'err', 'governorate_required'))
  const maps = cleanMapsUrl(form.get('maps_url'))
  if (maps === 'invalid') redirect(withFlash(page, 'err', 'maps_invalid'))
  const pin = form.has('lat') || form.has('lng') ? parsePin(form.get('lat'), form.get('lng')) : undefined
  if (pin === 'invalid') redirect(withFlash(page, 'err', 'pin_invalid'))

  const { data: before } = await sb().from('suppliers').select('address').eq('id', session.supplierId).maybeSingle()
  const address = opt(form, 'address')?.slice(0, ADDRESS_MAX) ?? null
  const payload: Record<string, unknown> = {
    governorate_code: governorate,
    address,
    opening_hours: cleanLine(form.get('opening_hours'), HOURS_MAX),
    maps_url: maps,
    ...(pin === undefined ? {} : { lat: pin?.lat ?? null, lng: pin?.lng ?? null }),
  }
  if ((before?.address ?? null) !== address) {
    payload.coordinates_verified_at = null
    payload.coordinates_verified_by = null
  }
  const { error } = await sb().from('suppliers').update(payload).eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'partner.place', 'supplier', session.supplierId)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** Step 3: photos of the work — many at once, each with its own words; never past the pack's count */
export async function addWorkPhotosAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = backOf(form, locale)

  const files = form
    .getAll('photos')
    .filter((v): v is File => typeof v !== 'string' && v.size > 0)
    .slice(0, PHOTOS_AT_ONCE)
  if (files.length === 0) redirect(withFlash(page, 'err', 'file_missing'))
  const captions = form.getAll('caption').map((v) => cleanLine(v, CAPTION_MAX))

  const [pack, { count }, settings] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).is('article_id', null).is('project_id', null).eq('is_logo', false),
    getPackSettings(),
  ])
  const room = photoAllowance(pack, settings.free_photos) - (count ?? 0)
  if (room <= 0) redirect(withFlash(page, 'err', 'photo_limit'))

  let added = 0
  for (const [i, file] of files.slice(0, room).entries()) {
    const stored = await storeUpload('partner', file)
    if (!stored.ok) continue
    const { error } = await sb().from('partner_media').insert({
      supplier_id: session.supplierId,
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      // one field for the whole batch, or one per photo
      caption: captions.length === 1 ? captions[0] : (captions[i] ?? null),
      sort: (count ?? 0) + i,
    })
    if (error) await removeStored('partner', stored.file.path)
    else added++
  }
  if (added === 0) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'partner.photos', 'supplier', session.supplierId, { after: { added } })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', files.length > room ? 'photo_limit_some' : 'photo_added'))
}

/** A work photo's words, changed later (the tag of «my photos») */
export async function captionPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = backOf(form, locale)
  const id = str(form, 'media_id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  const { error } = await sb().from('partner_media').update({ caption: cleanLine(form.get('caption'), CAPTION_MAX) }).eq('id', id).eq('supplier_id', session.supplierId).eq('is_logo', false)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

const PRICE_MAX = 100_000_000
const NOTE_MAX = 600

/**
 * The answer to a client's request, inside the platform: a price, a delay in days, a note. At least one of them.
 * The request moves to «answered»; the client reads it in their space.
 */
export async function replyLeadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = backOf(form, locale)
  const id = str(form, 'lead_id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  const rawPrice = str(form, 'price')
  const price = rawPrice ? parseDecimal(rawPrice) : null
  if (rawPrice && (price === null || price <= 0 || price > PRICE_MAX)) redirect(withFlash(page, 'err', 'amount_invalid'))
  const rawDelay = str(form, 'delay')
  const delay = rawDelay ? Number.parseInt(rawDelay, 10) : null
  if (rawDelay && (delay === null || !Number.isFinite(delay) || delay < 0 || delay > 365)) redirect(withFlash(page, 'err', 'generic'))
  const note = opt(form, 'note')?.slice(0, NOTE_MAX) ?? null
  if (price === null && delay === null && !note) redirect(withFlash(page, 'err', 'generic'))

  // his own request: the id is tied to the session's company in the same write
  const { data, error } = await sb()
    .from('partner_leads')
    .update({ reply_price: price, reply_delay_days: delay, reply_note: note, replied_at: new Date().toISOString(), status: 'replied' })
    .eq('id', id)
    .eq('supplier_id', session.supplierId)
    .select('id, citizen_id')
    .maybeSingle()
  if (error || !data) redirect(withFlash(page, 'err', error ? 'generic' : 'not_found'))
  await audit(session, 'lead.reply', 'partner_lead', id, { after: { price, delay } })

  // the client hears it in their space (kind added to the shared list by the manager, 07/12/2026); the lookup of
  // the client's account lives outside the partner space (§10.3)
  await notifyLeadReplied(data, session.supplierId, { price, delay })
  redirect(withFlash(`${page}?onglet=replied`, 'ok', 'reply_sent'))
}

/** The request's end: the client went ahead (won) or not (lost) */
export async function closeLeadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = backOf(form, locale)
  const id = str(form, 'lead_id')
  const outcome = str(form, 'outcome')
  if (!isUuid(id) || (outcome !== 'won' && outcome !== 'lost')) redirect(withFlash(page, 'err', 'not_found'))
  const { data, error } = await sb()
    .from('partner_leads')
    .update({ status: outcome, closed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('supplier_id', session.supplierId)
    .select('id')
    .maybeSingle()
  if (error || !data) redirect(withFlash(page, 'err', error ? 'generic' : 'not_found'))
  await audit(session, `lead.${outcome}`, 'partner_lead', id)
  redirect(withFlash(`${page}?onglet=closed`, 'ok', 'lead_closed'))
}

/**
 * An item in one line: photo, name, kind (which carries its unit: m², piece, lump sum) and price.
 * It waits for the team's check before a client sees it, like any item; the rest is filled later on its page.
 */
export async function quickItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = backOf(form, locale)

  const name = str(form, 'name').slice(0, 120)
  const category = str(form, 'category_code')
  const price = parseDecimal(str(form, 'price'))
  if (name.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (price === null || price <= 0 || price > PRICE_MAX) redirect(withFlash(page, 'err', 'amount_invalid'))
  const { data: cat } = await sb().from('choice_categories').select('code').eq('code', category).eq('is_active', true).maybeSingle()
  if (!cat) redirect(withFlash(page, 'err', 'category_required'))

  // the pack's count; archived items do not count
  const [pack, { count }, settings] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).neq('status', 'archived'),
    getPackSettings(),
  ])
  if ((count ?? 0) >= articleAllowance(pack, settings.free_articles)) redirect(withFlash(page, 'err', 'article_limit'))

  const { data, error } = await sb().from('partner_articles').insert({ supplier_id: session.supplierId, category_code: category, name, price }).select('id, ref').single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  // its photo, if one came with it
  const photo = fileOf(form, 'photo')
  if (photo) {
    const stored = await storeUpload('partner', photo)
    if (stored.ok) {
      const { error: mediaError } = await sb().from('partner_media').insert({ supplier_id: session.supplierId, article_id: data.id, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, sort: 0 })
      if (mediaError) await removeStored('partner', stored.file.path)
    }
  }
  await audit(session, 'article.create', 'partner_article', data.id, { after: { ref: data.ref, name, price, category_code: category } })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'item_added'))
}
