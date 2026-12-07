'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSupplier } from '@/lib/auth'
import { articleAllowance } from '@/lib/choices'
import { normalizePhone } from '@/lib/citizens'
import { emailPackRequested } from '@/lib/emails'
import { cleanDays, isPageStep, itemNextState, isItemState, nextAfterStep, stayOrGo, stepHref, stepsDone } from '@/lib/esp-partenaire'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, slugify, str, withFlash } from '@/lib/form'
import { partnerFrenchFrom } from '@/lib/french-text'
import { getDict, toLocale } from '@/lib/i18n'
import { withEspMessages } from '@/lib/i18n/esp-partenaire'
import { flashOf, isPaymentPref, redirectTargetOf, stayResultOf, type StayResult } from '@/lib/partner-page'
import { HOURS_MAX, TAGLINE_MAX, cleanLine, cleanMapsUrl, cleanTags } from '@/lib/partner-profile'
import { getPackSettings, getRunningPack } from '@/lib/partner-queries'
import { cleanSpecialties, isPeriod, isTrade, packFits, packPeriods, tradeForKind, tradeLocked } from '@/lib/partners'
import { AVAILABILITY, MISSION_TYPES } from '@/lib/prospects'
import { revalidatePublic } from '@/lib/revalidate'
import { parsePin } from '@/lib/shuraka'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { saveArticleAction, setArticleArchivedAction } from '@/lib/actions/articles'
import { createCatalogAction, deleteCatalogAction } from '@/lib/actions/portfolio'
import {
  markLeadsSeenAction,
  addPartnerBranchAction,
  removePartnerBranchAction,
  removePartnerLogoAction,
  removePartnerPhotoAction,
  saveBannerSloganAction,
  uploadPartnerLogoAction,
  uploadPartnerPhotoAction,
} from '@/lib/actions/partners'

/**
 * أفعال فضاء الشريك الجديدة (07/12/2026، P2–P5 في public/pitch/design-proposal.html). معرّف الشركة من الجلسة
 * دايماً — لا من النموذج — وكلّ فعل يحرس روحو بـ`requireSupplier`.
 *
 *   · P2: حفظ خطوة من خطوات «صفحتي» (يكتب الخانات اللي في الخطوة برك) ثمّ «تعدّى» للخطوة الناقصة الجاية.
 *   · P3: قطعة في سطر (تصويرة + اسم + صنف ووحدة + سوم) «انشر» ولّا «مسودّة»؛ تبديل الحالة والسوم من القائمة؛
 *         نموذج دار في دقيقة للمعماري.
 *   · P4: الردّ على طلب سعر حريف بالسوم والأجل (ولّا الاعتذار).
 *   · P5: طلب الباك من شاشة الباكات (نفس أقفال «صفحتي للعموم»، بلا حفظ معطيات).
 *
 * كلّها تمشي من `stayEspaceAction` (النموذج يقعد في الشاشة كي تغلط خانة، والنجاح يمشي لشاشتو بالنتيجة فوق).
 */

const NAME_MAX = 120
const ADDRESS_MAX = 200
const PRICE_MAX = 100_000_000
const NOTE_MAX = 1000

const portal = (locale: string): string => `/${locale}/fournisseur`

// ───────────────────────────────────────────────── P2: خطوات «صفحتي»

/**
 * يكتب الخانات اللي جات في النموذج برك: خانة موش في الخطوة ما تتمسّش (الخطوة 2 ما تفسّخش الاسم، والخطوة 1
 * ما تفسّخش العنوان). الاسم والتليفون والولاية إجباريين كي يكونو في النموذج. نفس قواعد «صفحتي للعموم»
 * (lib/actions/partner-page.ts) و«تفاصيل أخرى» (savePartnerProfileAction).
 */
export async function savePageStepAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const base = portal(locale)
  const asked = Number(str(form, 'step'))
  const step = isPageStep(asked) ? asked : 1
  const page = stepHref(base, step)

  const { data: before } = await sb()
    .from('suppliers')
    .select('company_name, governorate_code, phone, address, trade, status, tagline, tags, lat, lng, presentation, website, opening_hours, maps_url, zones, mission_types, availability')
    .eq('id', session.supplierId)
    .maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))

  const payload: Record<string, unknown> = {}
  if (form.has('company_name')) {
    const company = str(form, 'company_name').slice(0, NAME_MAX)
    if (company.length < 2) redirect(withFlash(page, 'err', 'company_required'))
    payload.company_name = company
  }
  if (form.has('phone')) {
    // التليفون يبان للحرفاء: ثمانية أرقام تونسية
    const phone = normalizePhone(str(form, 'phone'))
    if (!phone) redirect(withFlash(page, 'err', 'phone_invalid'))
    payload.phone = phone
  }
  if (form.has('governorate_code')) {
    const { data: region } = await sb().from('governorates').select('code').eq('code', str(form, 'governorate_code')).maybeSingle()
    if (!region) redirect(withFlash(page, 'err', 'governorate_required'))
    payload.governorate_code = region.code
  }
  // المهنة يختارها ما دام حسابو في الانتظار برك (tradeLocked — السيكيوريتي، 24/11/2026)
  const trade = form.has('trade') && !tradeLocked(before.status as string) ? tradeForKind(str(form, 'trade'), str(form, 'category'), before.trade as string) : (before.trade as string)
  if (!isTrade(trade)) redirect(withFlash(page, 'err', 'trade_required'))
  if (trade !== before.trade) payload.trade = trade

  if (form.has('tagline')) payload.tagline = cleanLine(form.get('tagline'), TAGLINE_MAX)
  if (form.has('tags')) payload.tags = cleanTags(form.get('tags'))
  if (form.has('presentation')) payload.presentation = opt(form, 'presentation')?.slice(0, 1500) ?? null
  if (form.has('website')) {
    const website = str(form, 'website')
    if (website && !/^https?:\/\/\S{3,200}$/.test(website)) redirect(withFlash(page, 'err', 'website_invalid'))
    payload.website = website || null
  }
  Object.assign(payload, partnerFrenchFrom(form))

  // المعماري: اختصاصاتو، خبرتو، رقم ترسيمو (العلامة `craft` = الخانات في النموذج، حتّى كي ما يختار حتّى اختصاص)
  if (form.has('craft') && trade === 'architecte') {
    const raw = str(form, 'experience_years')
    const years = raw === '' ? null : Number.parseInt(raw, 10)
    if (years !== null && (!Number.isFinite(years) || years < 0 || years > 80)) redirect(withFlash(page, 'err', 'experience_invalid'))
    payload.specialties = cleanSpecialties(form.getAll('specialties').map((v) => String(v)))
    payload.experience_years = years
    payload.order_number = opt(form, 'order_number')?.slice(0, 40) ?? null
  }

  // الخطوة 2: العنوان والدبّوس، الأوقات، رابط الخريطة، ومناطق التدخّل للمعماري
  if (form.has('address')) payload.address = opt(form, 'address')?.slice(0, ADDRESS_MAX) ?? null
  if (form.has('lat') || form.has('lng')) {
    const pin = parsePin(form.get('lat'), form.get('lng'))
    if (pin === 'invalid') redirect(withFlash(page, 'err', 'pin_invalid'))
    payload.lat = pin?.lat ?? null
    payload.lng = pin?.lng ?? null
  }
  if (form.has('opening_hours')) payload.opening_hours = cleanLine(form.get('opening_hours'), HOURS_MAX)
  if (form.has('maps_url')) {
    const maps = cleanMapsUrl(form.get('maps_url'))
    if (maps === 'invalid') redirect(withFlash(page, 'err', 'maps_invalid'))
    payload.maps_url = maps
  }
  if (form.has('missions') && (trade === 'architecte' || trade === 'architecteinterieur')) {
    const availability = str(form, 'availability')
    payload.zones = [...new Set(form.getAll('zones').map(String).filter((v) => /^\d{2}$/.test(v)))].slice(0, 24)
    payload.mission_types = MISSION_TYPES.filter((m) => form.getAll('mission_types').map(String).includes(m))
    payload.availability = (AVAILABILITY as readonly string[]).includes(availability) ? availability : null
  }

  // معطيات الاتّصال تبدّلت ← التثبّت السابق لا يشهد عليها (نفس قاعدة «شركتي» و«صفحتي للعموم»)
  const phoneChanged = 'phone' in payload && payload.phone !== before.phone && normalizePhone((before.phone as string | null) ?? '') !== payload.phone
  const addressChanged = 'address' in payload && (before.address ?? null) !== payload.address
  if (phoneChanged || addressChanged) {
    payload.coordinates_verified_at = null
    payload.coordinates_verified_by = null
  }

  if (Object.keys(payload).length > 0) {
    const { error } = await sb().from('suppliers').update(payload).eq('id', session.supplierId)
    if (error) redirect(withFlash(page, 'err', 'generic'))
    await audit(session, 'supplier.self_update', 'supplier', session.supplierId, { before, after: payload })
  }
  revalidatePublic(page)

  // «احفظ وتعدّى»: الخطوة الناقصة الجاية، ولّا المنتجات كي تكمل الصفحة
  const st = await getPartnerState(session.supplierId, base)
  const next = nextAfterStep(step, stepsDone(st.completion), base, st.space, st.trade)
  redirect(withFlash(next.href, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── P3: القطع

async function addItem(form: FormData, status: 'pending' | 'draft'): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `${portal(locale)}/articles`
  const at = (url: string) => `${url}#quick`

  const name = str(form, 'name')
  const category = str(form, 'category_code')
  const price = parseDecimal(str(form, 'price'))
  if (name.length < 2) redirect(at(withFlash(page, 'err', 'article_name')))
  if (price === null || price <= 0 || price > PRICE_MAX) redirect(at(withFlash(page, 'err', 'amount_invalid')))
  const { data: cat } = await sb().from('choice_categories').select('code').eq('code', category).eq('is_active', true).maybeSingle()
  if (!cat) redirect(at(withFlash(page, 'err', 'category_required')))

  // حدّ الباك: المسحوبة برك ما تتحسبش — المسودّة تاخذ بلاصة
  const [pack, { count }, settings] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).neq('status', 'archived'),
    getPackSettings(),
  ])
  if ((count ?? 0) >= articleAllowance(pack, settings.free_articles)) redirect(at(withFlash(page, 'err', 'article_limit')))

  // التصويرة اختيارية: ترتفع قبل القطعة، وكي تفشل القطعة ما تتسجّلش
  const file = fileOf(form, 'photo')
  const stored = file ? await storeUpload('partner', file) : null
  if (stored && !stored.ok) redirect(at(withFlash(page, 'err', stored.error)))

  const payload = { category_code: category, name: name.slice(0, 120), price, status }
  const { data, error } = await sb().from('partner_articles').insert({ ...payload, supplier_id: session.supplierId }).select('id, ref').single()
  if (error || !data) {
    if (stored?.ok) await removeStored('partner', stored.file.path)
    redirect(at(withFlash(page, 'err', 'generic')))
  }
  if (stored?.ok) {
    const { error: mediaError } = await sb()
      .from('partner_media')
      .insert({ supplier_id: session.supplierId, article_id: data.id, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, sort: 0 })
    if (mediaError) await removeStored('partner', stored.file.path)
  }
  await audit(session, 'article.create', 'partner_article', data.id, { after: { ref: data.ref, ...payload } })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', status === 'draft' ? 'article_draft' : 'article_sent')}#list`)
}

/** «انشر في الكاتالوج»: تمشي للفريق («قيد المراجعة») وتبان كي يصادقو */
export async function quickItemAction(form: FormData): Promise<void> {
  await addItem(form, 'pending')
}

/** «خلّيها مسودّة»: عندو برك، ما تمشيش للفريق */
export async function quickDraftItemAction(form: FormData): Promise<void> {
  await addItem(form, 'draft')
}

async function moveItem(form: FormData, to: 'publish' | 'draft'): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `${portal(locale)}/articles`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  const { data: mine } = await sb().from('partner_articles').select('id, ref, status').eq('id', id).eq('supplier_id', session.supplierId).maybeSingle()
  if (!mine || !isItemState(mine.status as string)) redirect(withFlash(page, 'err', 'not_found'))
  const status = itemNextState(mine.status as Parameters<typeof itemNextState>[0], to)
  if (!status) redirect(withFlash(page, 'err', 'article_decided'))

  const { error } = await sb()
    .from('partner_articles')
    .update({ status, ...(status === 'pending' ? { refuse_reason: null, decided_by: null, decided_at: null } : {}) })
    .eq('id', id)
    .eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, to === 'publish' ? 'article.submit' : 'article.draft', 'partner_article', id, { before: { status: mine.status }, after: { status } })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', status === 'draft' ? 'article_draft' : 'article_sent')}#row-${id}`)
}

export async function publishItemAction(form: FormData): Promise<void> {
  await moveItem(form, 'publish')
}

export async function draftItemAction(form: FormData): Promise<void> {
  await moveItem(form, 'draft')
}

/**
 * «تعديل فوري» للسوم من القائمة. المنشورة ولّا المردودة ترجع للفريق («قيد المراجعة»): الحريف ما يشوفش سوم ما
 * تصادقش عليه (نفس قاعدة saveArticleAction). المسودّة تقعد مسودّة.
 */
export async function itemPriceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `${portal(locale)}/articles`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  const price = parseDecimal(str(form, 'price'))
  if (price === null || price <= 0 || price > PRICE_MAX) redirect(`${withFlash(page, 'err', 'amount_invalid')}#row-${id}`)

  const { data: mine } = await sb().from('partner_articles').select('id, price, status').eq('id', id).eq('supplier_id', session.supplierId).maybeSingle()
  if (!mine || mine.status === 'archived') redirect(withFlash(page, 'err', 'not_found'))
  const status = mine.status === 'draft' ? 'draft' : 'pending'
  const { error } = await sb()
    .from('partner_articles')
    .update({ price, status, ...(status === 'pending' ? { refuse_reason: null, decided_by: null, decided_at: null } : {}) })
    .eq('id', id)
    .eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'article.update', 'partner_article', id, { before: { price: mine.price, status: mine.status }, after: { price, status } })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', status === 'draft' ? 'saved' : 'price_changed')}#row-${id}`)
}

// ───────────────────────────────────────────────── P3: نموذج دار في دقيقة (المعماري)

const HOUSING = ['maison', 'villa', 'duplex', 'appartement', 'autre']

/**
 * العنوان، النوع، المساحة والطوابق — وتصويرة اختيارية (الواجهة). يتسجّل مسودّة كيما «تصميم جديد»
 * (saveMyModelAction)، والشاشة الجاية صفحتو: التصاور والمخطّطات ثمّ «ابعثه للمصادقة».
 * عنوان واحد يكفي: كي تكون الخانة الأخرى فارغة ياخذ نفس العنوان.
 */
export async function quickModelAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `${portal(locale)}/modeles`
  const at = (url: string) => `${url}#quick`
  const { data: me } = await sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle()
  if (me?.trade !== 'architecte') redirect(withFlash(`${portal(locale)}/vitrine`, 'err', 'not_architect'))

  const title = str(form, 'title').slice(0, 160)
  const type = str(form, 'housing_type')
  const area = parseDecimal(str(form, 'area_m2'))
  const floors = Number.parseInt(str(form, 'floors') || '1', 10)
  if (title.length < 2) redirect(at(withFlash(page, 'err', 'name_required')))
  if (!HOUSING.includes(type)) redirect(at(withFlash(page, 'err', 'housing_type')))
  if (area === null || area <= 0 || area > 100000) redirect(at(withFlash(page, 'err', 'area_invalid')))
  if (!Number.isInteger(floors) || floors < 1 || floors > 5) redirect(at(withFlash(page, 'err', 'floors_invalid')))

  const file = fileOf(form, 'file')
  const stored = file ? await storeUpload('model', file) : null
  if (stored && !stored.ok) redirect(at(withFlash(page, 'err', stored.error)))

  const head = slugify(title).slice(0, 44).replace(/-+$/, '') || 'conception'
  const slug = `${head}-${session.supplierId.replace(/-/g, '').slice(0, 4)}${Date.now().toString(36).slice(-4)}`
  const payload = { title_ar: title, title_fr: title, housing_type: type, area_m2: area, floors }
  const { data, error } = await sb()
    .from('house_models')
    .insert({ ...payload, slug, architect_id: session.supplierId, status: 'draft', sort: 500 })
    .select('id')
    .single()
  if (error || !data) {
    if (stored?.ok) await removeStored('model', stored.file.path)
    redirect(at(withFlash(page, 'err', 'generic')))
  }
  if (stored?.ok) {
    const { error: imageError } = await sb().from('house_model_images').insert({ model_id: data.id, kind: 'exterior', storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, sort: 10 })
    if (imageError) await removeStored('model', stored.file.path)
  }
  await audit(session, 'model.create', 'house_model', data.id, { after: payload })
  revalidatePublic(page)
  redirect(withFlash(`${page}/${data.id}`, 'ok', 'design_created'))
}

// ───────────────────────────────────────────────── P4: الردّ على طلب سعر

/**
 * «أرسل السوم»: السوم للوحدة، الأجل بالأيّام، وكلمة. يتسجّل في المنصّة (الحالة «بعثت السوم») والشاشة الجاية تعطيه
 * زرّ واتساب وإيميل بنفس الكلام للحريف — ما نبعثو حتّى رسالة من عندنا.
 */
export async function replyLeadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const list = `${portal(locale)}/demandes`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(list, 'err', 'not_found'))
  const page = `${portal(locale)}/contacts/${id}`

  const price = parseDecimal(str(form, 'price'))
  if (price === null || price <= 0 || price > PRICE_MAX) redirect(withFlash(page, 'err', 'amount_invalid'))
  const days = cleanDays(str(form, 'days'))
  if (days === 'bad') redirect(withFlash(page, 'err', 'days_invalid'))
  const note = opt(form, 'note')?.slice(0, NOTE_MAX) ?? null

  const { data: lead } = await sb().from('partner_leads').select('id, status').eq('id', id).eq('supplier_id', session.supplierId).maybeSingle()
  if (!lead) redirect(withFlash(list, 'err', 'not_found'))

  const after = { status: 'answered', reply_price: price, reply_days: days, reply_note: note, replied_at: new Date().toISOString(), replied_by: session.userId }
  const { error } = await sb().from('partner_leads').update(after).eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'lead.reply', 'partner_lead', id, { before: { status: lead.status }, after: { status: 'answered', reply_price: price, reply_days: days } })
  revalidatePublic(list)
  redirect(`${withFlash(page, 'ok', 'lead_replied')}#reply`)
}

/** «نعتذر»: الطلب يتسكّر عندو، والحريف يتّصل بغيرو */
export async function declineLeadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const list = `${portal(locale)}/demandes`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(list, 'err', 'not_found'))
  const { data: lead } = await sb().from('partner_leads').select('id, status').eq('id', id).eq('supplier_id', session.supplierId).maybeSingle()
  if (!lead) redirect(withFlash(list, 'err', 'not_found'))
  const { error } = await sb().from('partner_leads').update({ status: 'declined' }).eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(`${portal(locale)}/contacts/${id}`, 'err', 'generic'))
  await audit(session, 'lead.decline', 'partner_lead', id, { before: { status: lead.status }, after: { status: 'declined' } })
  revalidatePublic(list)
  redirect(withFlash(list, 'ok', 'lead_declined'))
}

// ───────────────────────────────────────────────── P5: طلب الباك

/**
 * «ترقية» من شاشة الباكات: نفس أقفال «أكّد الباك وانشر صفحتي» (publishPartnerPageAction) — باك فعّال موش المجّاني،
 * يصلح لنشاطو، وبطريقة يتباع بيها — بلا حفظ معطيات الشركة. الطلب يمشي لـ«طلبات الباكات» عند الإدارة؛ لا خلاص
 * على المنصّة. النتيجة في راس «الباك والفواتير» («#merci»).
 */
export async function requestPackStudioAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `${portal(locale)}/abonnement/packs`
  const at = (url: string) => `${url}#packs`

  const pack = str(form, 'pack_code')
  const [{ data: row }, { data: me }] = await Promise.all([
    sb().from('packs').select('code, is_free, trades, sells_monthly, sells_annual').eq('code', pack).eq('is_active', true).maybeSingle(),
    sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(),
  ])
  if (!row || row.is_free) redirect(at(withFlash(page, 'err', 'pack_required')))
  if (!packFits({ trades: (row.trades as string[] | null) ?? null }, (me?.trade as string | undefined) ?? null)) redirect(at(withFlash(page, 'err', 'pack_trade')))
  const offered = packPeriods({ is_free: false, sells_monthly: row.sells_monthly !== false, sells_annual: row.sells_annual !== false })
  const wanted = str(form, 'period')
  const period = isPeriod(wanted) && offered.includes(wanted) ? wanted : offered[0]
  if (!period) redirect(at(withFlash(page, 'err', 'pack_required')))
  const preferred = str(form, 'payment')
  const payment = isPaymentPref(preferred) ? preferred : null

  const { error } = await sb().from('suppliers').update({ requested_pack: pack, requested_period: period, requested_payment: payment, pack_requested_at: new Date().toISOString() }).eq('id', session.supplierId)
  if (error) redirect(at(withFlash(page, 'err', 'generic')))
  await audit(session, 'pack.request', 'supplier', session.supplierId, { after: { pack, period, payment } })
  // وصلٌ للشريك بملخّص طلبه، وتنبيهٌ للفريق ليتّصل به (صندوق الإيميلات كيما «صفحتي للعموم»)
  await emailPackRequested(session.supplierId, pack, period, payment)
  revalidatePublic(page)
  redirect(`${withFlash(`${portal(locale)}/abonnement`, 'ok', 'pack_requested')}#merci`)
}

// ───────────────────────────────────────────────── الفعل يقعد في الشاشة

/** كلّ أفعال شاشات الفضاء، بأسمائها (`data-do` ولّا اسم النموذج). الأكسيونات نفسها بقواعدها وحراسها. */
const STAY: Record<string, (form: FormData) => Promise<void>> = {
  step: savePageStepAction,
  logo: uploadPartnerLogoAction,
  logo_remove: removePartnerLogoAction,
  photo: uploadPartnerPhotoAction,
  photo_remove: removePartnerPhotoAction,
  branch: addPartnerBranchAction,
  branch_remove: removePartnerBranchAction,
  slogan: saveBannerSloganAction,
  item: quickItemAction,
  item_draft: quickDraftItemAction,
  item_publish: publishItemAction,
  item_to_draft: draftItemAction,
  item_price: itemPriceAction,
  item_archive: setArticleArchivedAction,
  item_full: saveArticleAction,
  catalog: createCatalogAction,
  catalog_remove: deleteCatalogAction,
  model: quickModelAction,
  reply: replyLeadAction,
  decline: declineLeadAction,
  seen: markLeadsSeenAction,
  pack: requestPackStudioAction,
}

/**
 * نفس `stayPartnerPageAction` (lib/actions/partner-page.ts) لشاشات الفضاء: الغلطة ترجع رسالة في الشاشة (اللي كتبو
 * يقعد والخانة الغالطة تتورّى)، والنجاح يمشي لشاشتو بالنتيجة فوق (lib/esp-partenaire.ts `stayOrGo`). رجوع لصفحة
 * برّا الفضاء (الجلسة وفات ← «ادخل») يتعدّى كيف هو. بلا جافاسكريبت النموذج يبعث للأكسيون مباشرة.
 */
export async function stayEspaceAction(form: FormData): Promise<StayResult> {
  const locale = toLocale(form.get('locale'))
  await requireSupplier(locale)
  const t = withEspMessages(getDict(locale), locale)
  const texts = { msg: t.msg as Record<string, string>, err: t.err as Record<string, string> }
  const run = STAY[str(form, 'do')]
  if (!run) return { tone: 'bad', text: t.err.generic }
  try {
    await run(form)
  } catch (error) {
    const target = redirectTargetOf(error)
    if (target === null) throw error
    const next = stayOrGo(target, locale)
    if (next === 'leave') throw error
    // النجاح يمشي لشاشتو: StayForm يفرّغ النموذج ويمشي (العنوان فيه «?ok=» والعلامة #)
    if (next === 'go') return { tone: 'ok', text: '', go: target }
    return stayResultOf(flashOf(target), texts)
  }
  return { tone: 'ok', text: '' }
}
