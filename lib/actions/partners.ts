'use server'

import { after } from 'next/server'
import { afterAnswer } from '@/lib/after-answer'
import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { getSession, ownCompany, requireStaff, requireSupplier } from '@/lib/auth'
import { isPaymentMethod } from '@/lib/budget'
import { normalizePhone } from '@/lib/citizens'
import { parseDecimal } from '@/lib/format'
import { isEmail } from '@/lib/email-core'
import { emailPackRequested, emailPackSubscribed, emailPartnerReminder, emailTest, teamAddress, type SendOutcome } from '@/lib/emails'
import { isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { dbFlash } from '@/lib/db-flash'
import { takeFormSlot } from '@/lib/form-limits'
import { partnerFrenchFrom } from '@/lib/french-text'
import { getDict, toLocale } from '@/lib/i18n'
import { getPackSettings, getPacks, getRunningPack, getSubscriptions } from '@/lib/partner-queries'
import { notifyPackPaid } from '@/lib/payment-notices'
import { LOAN_YEARS, addMonthsIso, cleanSpecialties, isPackAudienceGroup, isPeriod, isSupplyMode, isTrade, leadKindOf, packCodeOf, packFits, packPeriods, photoAllowance, refFromSlug, renewalOf, tradeForKind, tradeHasBranches, tradeLocked, isRunning, replacedReason, branchState, welcomeHeir, TRIAL_PACKS, trialEligible, trialPackFor, GIFT_MONTHS_MAX } from '@/lib/partners'
import { AVAILABILITY, MISSION_TYPES } from '@/lib/prospects'
import { BRANCHES_MAX, BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX, HOURS_MAX, TAGLINE_MAX, cleanLine, cleanMapsUrl, cleanTags } from '@/lib/partner-profile'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { flushNotificationEmails } from '@/lib/notify-emails'
import { notifyStaffExcept } from '@/lib/notify-user'
import { partnerResubmittedPayload } from '@/lib/notifications'
import { humanCheck } from '@/lib/turnstile'
import { parsePin } from '@/lib/shuraka'
import { notifyPrimeCancellation } from '@/lib/prime-notify'

/**
 * الشركاء والباكات — المرحلة 1 (وجهة صاحب المشروع، 18/11/2026).
 *
 * ثلاثة أصحاب عمليات:
 *   · الإدارة، كلّ عملية بعلامتها (25/11/2026): الباكات وأثمانها (suppliers.packs)، الاشتراك (suppliers.subscribe)،
 *     الفاتورة وخلاصها باليد (suppliers.invoices)، المتابعة (suppliers.followup)، والإيميل (suppliers.email).
 *   · الشريك: صفحته وصوره — ومعرّف شركته من الجلسة دائماً، لا من النموذج.
 *   · الزائر: طلب اتّصال بشريكٍ ظاهر. لا هويّة تُطلب منه، فلا يُصدَّق منه إلّا ما يُفحص.
 *
 * لا دفع على المنصّة: الفاتورة تخرج مع الاشتراك، تُطبع، وخلاصها يُسجَّل هنا باليد.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/
const whole = (form: FormData, key: string, min: number, max: number): number | null => {
  const n = Number.parseInt(str(form, key), 10)
  return Number.isFinite(n) && n >= min && n <= max ? n : null
}
/** a pack limit (owner 10/12/2026): blank = unlimited (NULL in the packs table); a whole number in range; undefined = bad */
const limitField = (form: FormData, key: string, min: number, max: number): number | null | undefined =>
  str(form, key) === '' ? null : (whole(form, key, min, max) ?? undefined)
const rate = (form: FormData, key: string): number | null => {
  const n = parseDecimal(str(form, key) || '0')
  return n === null || n < 0 || n > 100 ? null : n
}

// ───────────────────────────────────────────────── الإدارة: الباكات

/**
 * بالشهر ولّا بالعام (21/11/2026: «نصنع له باك نتاع شهر وباك نتاع عام وهو يختار … كلّ شيء بارامترابل»).
 * ثمن العام يكتبو هو: فارغ = 12 شهراً بثمن الشهر. ما يفوتش 12 شهراً (ثمن العام تخفيض، موش زيادة).
 * باك مدفوع لازمو طريقة بيع على الأقلّ.
 */
function periodFields(form: FormData, monthly: number, free: boolean): { annual_price: number | null; sells_monthly: boolean; sells_annual: boolean } | { error: string } {
  if (free) return { annual_price: null, sells_monthly: true, sells_annual: true }
  const raw = str(form, 'annual_price')
  const annual = raw === '' ? null : parseDecimal(raw)
  if (raw !== '' && (annual === null || annual < 0 || annual > Math.round(monthly * 12 * 1000) / 1000)) return { error: 'annual_price_invalid' }
  const sellsMonthly = str(form, 'sells_monthly') === 'on'
  const sellsAnnual = str(form, 'sells_annual') === 'on'
  if (!sellsMonthly && !sellsAnnual) return { error: 'pack_period_required' }
  return { annual_price: annual, sells_monthly: sellsMonthly, sells_annual: sellsAnnual }
}

/**
 * ترتيب الباكات يتبع أثمانها: المجّاني أوّلاً ثمّ من الأرخص إلى الأغلى. الترتيب ليس للعرض وحده —
 * الدليل يقدّم صاحب الباك الأعلى (`pack_sort`)، فباكٌ جديد رخيص لا يجب أن يسبق الأغلى منه.
 * يُعاد بعد كلّ إضافة أو تبديل ثمن.
 */
async function resortPacks(): Promise<void> {
  const { data } = await sb().from('packs').select('code, monthly_price, is_free, sort')
  const rows = ((data ?? []) as { code: string; monthly_price: number | string; is_free: boolean; sort: number }[])
    .map((r) => ({ ...r, monthly_price: Number(r.monthly_price) }))
    .sort((a, b) => Number(b.is_free) - Number(a.is_free) || a.monthly_price - b.monthly_price || a.sort - b.sort)
  let next = 0
  for (const row of rows) {
    const sort = row.is_free ? 0 : ++next
    if (sort !== row.sort) await sb().from('packs').update({ sort }).eq('code', row.code)
  }
}

export async function savePackAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.packs')
  const page = `/${locale}/admin/packs`

  const code = str(form, 'code')
  // «Offres & prix» (مزاد، 03/12/2026): بعد الحفظ يقعد نفس الباك محلول في اللوحة
  const back = /^[a-z0-9-]{1,40}$/.test(code) ? `${page}?p=${code}#pack-panel` : page
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const price = parseDecimal(str(form, 'monthly_price'))
  // the four limits a pack may lift: blank = unlimited (owner 10/12/2026, «PACK 299: … UNLIMITED»)
  const photos = limitField(form, 'max_photos', 0, 500)
  const articles = limitField(form, 'max_articles', 0, 5000)
  const hasCatalogs = form.has('max_catalogs')
  const catalogs = hasCatalogs ? limitField(form, 'max_catalogs', 0, 200) : null
  const hasArticlePhotos = form.has('max_article_photos')
  const articlePhotos = hasArticlePhotos ? limitField(form, 'max_article_photos', 1, 30) : null
  // the welcome months, and the branches per pack (owner 10/12/2026): a branch more = so much a month, blank = none more
  const hasWelcome = form.has('welcome_free_months')
  const welcome = hasWelcome ? whole(form, 'welcome_free_months', 0, 12) : null
  const hasBranches = form.has('branches_included')
  const branchesIncluded = hasBranches ? whole(form, 'branches_included', 0, 20) : null
  const branchPriceRaw = str(form, 'branch_monthly_price')
  const branchPrice = branchPriceRaw ? parseDecimal(branchPriceRaw) : null
  const branchPriceBad = branchPriceRaw !== '' && (branchPrice === null || branchPrice < 0 || branchPrice > 100000)
  const refProjects = form.has('max_ref_projects') ? whole(form, 'max_ref_projects', 0, 200) : null
  const collections = form.has('max_collections') ? whole(form, 'max_collections', 0, 50) : null
  const projects = form.has('max_projects') ? whole(form, 'max_projects', 0, 200) : null
  const projectPhotos = form.has('max_project_photos') ? whole(form, 'max_project_photos', 1, 50) : null
  // «بطاقات اللّبنة» مجّانية مع الباك (صاحب المشروع 12/12/2026)
  const freeCards = form.has('free_cards') ? whole(form, 'free_cards', 0, 50) : null
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(back, 'err', 'name_required'))
  if (price === null || price < 0 || price > 100_000) redirect(withFlash(back, 'err', 'amount_invalid'))
  if (photos === undefined || articles === undefined) redirect(withFlash(back, 'err', 'quantity_invalid'))
  if (
    (hasCatalogs && catalogs === undefined) ||
    (hasArticlePhotos && articlePhotos === undefined) ||
    (hasWelcome && welcome === null) ||
    (hasBranches && branchesIncluded === null) ||
    branchPriceBad ||
    (form.has('max_ref_projects') && refProjects === null) ||
    (form.has('max_collections') && collections === null) ||
    (form.has('max_projects') && projects === null) ||
    (form.has('max_project_photos') && projectPhotos === null) ||
    (form.has('free_cards') && freeCards === null)
  ) {
    redirect(withFlash(back, 'err', 'quantity_invalid'))
  }

  const { data: before } = await sb().from('packs').select('code, monthly_price, annual_price, sells_monthly, sells_annual, max_photos, max_articles, max_catalogs, max_article_photos, welcome_free_months, branches_included, branch_monthly_price, free_cards, is_free, is_active, is_trial, trades, audience, price_on_request').eq('code', code).maybeSingle()
  if (!before) redirect(withFlash(back, 'err', 'not_found'))
  // «التجربة 3 شهور» (14/12/2026): كيف المستوى المجّاني — بلا سوم ولا بانيير ولا بطاقات ولا فروع، وما يتباعش
  const fixed = !!before.is_free || !!before.is_trial
  const priceOnRequest = !fixed && str(form, 'price_on_request') === 'on'
  const periods = periodFields(form, price, fixed || priceOnRequest)
  if ('error' in periods) redirect(withFlash(back, 'err', periods.error))

  const audienceRaw = str(form, 'audience')
  const audience = isPackAudienceGroup(audienceRaw) ? audienceRaw : ((before.audience as string | null) ?? 'supplier')

  const payload = {
    name_ar: nameAr.slice(0, 60),
    name_fr: nameFr.slice(0, 60),
    // المستوى المجّاني مجّاني: ثمنه لا يُكتب، ولا بانيير له (البانيير ميزة من يشري باكاً)
    monthly_price: fixed ? 0 : price,
    ...periods,
    has_banner: fixed ? false : str(form, 'has_banner') === 'on',
    // الباكات بلا مهنة (24/11/2026): لكلّ المهن ديما
    trades: null,
    audience,
    price_on_request: priceOnRequest,
    max_photos: photos,
    max_articles: articles,
    ...(hasCatalogs ? { max_catalogs: catalogs } : {}),
    ...(hasArticlePhotos ? { max_article_photos: articlePhotos } : {}),
    // the free level takes no subscription: no welcome months
    ...(hasWelcome ? { welcome_free_months: fixed ? 0 : welcome } : {}),
    ...(hasBranches && !before.is_trial ? { branches_included: branchesIncluded, branch_monthly_price: branchPrice } : {}),
    ...(refProjects !== null ? { max_ref_projects: refProjects } : {}),
    ...(collections !== null ? { max_collections: collections } : {}),
    ...(projects !== null ? { max_projects: projects } : {}),
    ...(projectPhotos !== null ? { max_project_photos: projectPhotos } : {}),
    // the free level takes no subscription: no free cards
    ...(freeCards !== null ? { free_cards: fixed ? 0 : freeCards } : {}),
    ...(form.has('service_ar') ? { service_ar: opt(form, 'service_ar')?.slice(0, 400) ?? null } : {}),
    ...(form.has('service_fr') ? { service_fr: opt(form, 'service_fr')?.slice(0, 400) ?? null } : {}),
    shows_phone: str(form, 'shows_phone') === 'on',
    featured: str(form, 'featured') === 'on',
    is_active: before.is_trial ? false : str(form, 'is_active') === 'on',
    updated_by: actor.userId,
    updated_at: new Date().toISOString(),
  }
  const { error } = await sb().from('packs').update(payload).eq('code', code)
  if (error) redirect(withFlash(back, 'err', dbFlash('packs', error)))

  await resortPacks()
  await audit(actor, 'pack.update', 'pack', null, { before, after: { code, ...payload } })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/packs`)
  revalidatePublic(`/${locale}/partenaires`)
  redirect(withFlash(back, 'ok', 'saved'))
}

/**
 * مستوى جديد — «باك أرخص للحرفي الصغير، أو أكبر للشركات الكبيرة»: اسمه، ثمنه وحدوده يكتبها
 * صاحب المشروع هنا. رمزه من اسمه الفرنسي، ويُرتَّب بعد الموجود. لا مستوى مجّاني ثانٍ من هنا.
 */
export async function createPackAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.packs')
  const page = `/${locale}/admin/packs`
  const fail = (code: string): string => withFlash(`${page}?p=new#pack-panel`, 'err', code)

  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const price = parseDecimal(str(form, 'monthly_price'))
  const photos = whole(form, 'max_photos', 0, 500)
  const articles = whole(form, 'max_articles', 0, 5000)
  const priceOnRequest = str(form, 'price_on_request') === 'on'
  if (nameAr.length < 2 || nameFr.length < 2) redirect(fail('name_required'))
  if (price === null || price <= 0 || price > 100_000) redirect(fail('amount_invalid'))
  if (photos === null || articles === null) redirect(fail('quantity_invalid'))
  const code = packCodeOf(nameFr)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(code)) redirect(fail('name_required'))
  const periods = periodFields(form, price, priceOnRequest)
  if ('error' in periods) redirect(fail(periods.error))

  const { data: existing } = await sb().from('packs').select('code, sort')
  const rows = (existing ?? []) as { code: string; sort: number }[]
  if (rows.some((r) => r.code === code)) redirect(fail('pack_exists'))

  const audienceRaw = str(form, 'audience')
  const audience = isPackAudienceGroup(audienceRaw) ? audienceRaw : 'supplier'
  const payload = {
    code,
    name_ar: nameAr.slice(0, 60),
    name_fr: nameFr.slice(0, 60),
    monthly_price: price,
    ...periods,
    max_photos: photos,
    max_articles: articles,
    audience,
    price_on_request: priceOnRequest,
    max_catalogs: whole(form, 'max_catalogs', 0, 200) ?? 0,
    max_article_photos: whole(form, 'max_article_photos', 1, 30) ?? 4,
    max_ref_projects: whole(form, 'max_ref_projects', 0, 200) ?? 0,
    max_collections: whole(form, 'max_collections', 0, 50) ?? 0,
    max_projects: whole(form, 'max_projects', 0, 200) ?? 0,
    max_project_photos: whole(form, 'max_project_photos', 1, 50) ?? 8,
    service_ar: opt(form, 'service_ar')?.slice(0, 400) ?? null,
    service_fr: opt(form, 'service_fr')?.slice(0, 400) ?? null,
    shows_phone: str(form, 'shows_phone') === 'on',
    featured: str(form, 'featured') === 'on',
    is_active: str(form, 'is_active') === 'on',
    has_banner: str(form, 'has_banner') === 'on',
    // الباكات بلا مهنة (24/11/2026): لكلّ المهن ديما
    trades: null,
    sort: rows.reduce((max, r) => Math.max(max, r.sort), 0) + 1,
    updated_by: actor.userId,
  }
  const { error } = await sb().from('packs').insert(payload)
  if (error) redirect(fail(dbFlash('packs', error)))

  await resortPacks()
  await audit(actor, 'pack.create', 'pack', null, { after: payload })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/packs`)
  redirect(withFlash(`${page}?p=${code}#pack-panel`, 'ok', 'pack_created'))
}

/** عرض الانطلاق، نسبة الأداء على الفاتورة، وما يُكتب عليها عن البائع */
export async function savePackSettingsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.packs')
  const page = `/${locale}/admin/packs`
  const back = `${page}?p=settings#pack-panel`

  const slots = whole(form, 'launch_slots', 0, 100000)
  const discount = rate(form, 'launch_discount_rate')
  const months = whole(form, 'launch_months', 0, 36)
  const vat = rate(form, 'vat_rate')
  const annual = rate(form, 'annual_discount_rate')
  const notice = whole(form, 'renewal_notice_days', 1, 120)
  // بلا باك: كم قطعة وكم صورة (30/11/2026، «خلّي عدد الاختيارات المجانية يتبدّل من الإدارة»)
  const freeArticles = whole(form, 'free_articles', 0, 100)
  const freePhotos = whole(form, 'free_photos', 0, 100)
  // «التجربة 3 شهور» (14/12/2026): مدّتها، 0 = مسكّرة (قيد القاعدة 0..12)
  const trialMonths = whole(form, 'trial_months', 0, 12)
  // الخصم من المورد على الفاتورة (04/12/2026، منصّة «تاج»): النسبة، والسقف بالأداء
  const withholding = rate(form, 'withholding_rate')
  const thresholdRaw = parseDecimal(str(form, 'withholding_threshold') || '0')
  const threshold = thresholdRaw !== null && thresholdRaw >= 0 && thresholdRaw <= 1000000 ? thresholdRaw : null
  // الفروع: في كلّ باك وحدو من 10/12/2026 (صاحب المشروع، savePackAction) — الإعدادات ما عادش تكتبهم
  if (slots === null || months === null || notice === null || freeArticles === null || freePhotos === null || trialMonths === null || threshold === null)
    redirect(withFlash(back, 'err', 'quantity_invalid'))
  if (discount === null || vat === null || annual === null || withholding === null) redirect(withFlash(back, 'err', 'rate_invalid'))
  // بريد الفريق: فارغ أو عنوان صالح
  const teamEmail = str(form, 'team_email').toLowerCase()
  if (teamEmail && !isEmail(teamEmail)) redirect(withFlash(back, 'err', 'email_invalid'))

  const payload = {
    launch_slots: slots,
    launch_discount_rate: discount,
    launch_months: months,
    vat_rate: vat,
    annual_discount_rate: annual,
    renewal_notice_days: notice,
    free_articles: freeArticles,
    free_photos: freePhotos,
    trial_months: trialMonths,
    withholding_rate: withholding,
    withholding_threshold: threshold,
    emails_enabled: str(form, 'emails_enabled') === 'on',
    team_email: teamEmail || null,
    seller_name: opt(form, 'seller_name'),
    seller_tax_id: opt(form, 'seller_tax_id'),
    seller_address: opt(form, 'seller_address'),
    updated_by: actor.userId,
    updated_at: new Date().toISOString(),
  }
  const { error } = await sb().from('pack_settings').update(payload).eq('id', true)
  if (error) redirect(withFlash(back, 'err', dbFlash('packs', error)))

  await audit(actor, 'pack.settings', 'pack', null, { after: payload })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/packs`)
  redirect(withFlash(back, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── الإدارة: الاشتراك والفاتورة

/**
 * A paid upgrade applies at once (owner, 09/12/2026): another pack that starts before the running one ends takes its
 * place that day. The running one stops: cancelled with the reason when the new one starts today or earlier (its paid
 * invoice keeps the period it billed), cut to the new start when that is later. The database refuses two packs at once,
 * so this comes first; it is put back if the new subscription fails. The same pack still waits (a renewal: overlap).
 */
async function makeRoom(supplierId: string, pack: string, start: string, actorId: string): Promise<{ undo: () => Promise<void> } | { error: string }> {
  const today = todayIso()
  const { data } = await sb().from('partner_subscriptions').select('id, pack_code, starts_on, ends_on, status').eq('supplier_id', supplierId).eq('status', 'active')
  const running = ((data ?? []) as { id: string; pack_code: string; starts_on: string; ends_on: string; status: string }[]).find((x) => isRunning(x, today))
  if (!running || running.pack_code === pack || start >= running.ends_on) return { undo: async () => {} }
  const rows = sb().from('partner_subscriptions')
  if (start <= today) {
    const { error } = await rows
      .update({ status: 'cancelled', cancelled_at: new Date().toISOString(), cancelled_by: actorId, cancel_reason: replacedReason(pack, start) })
      .eq('id', running.id)
      .eq('status', 'active')
    if (error) return { error: 'generic' }
    return { undo: async () => void (await sb().from('partner_subscriptions').update({ status: 'active', cancelled_at: null, cancelled_by: null, cancel_reason: null }).eq('id', running.id)) }
  }
  const { error } = await rows.update({ ends_on: start }).eq('id', running.id).eq('status', 'active')
  if (error) return { error: 'generic' }
  return { undo: async () => void (await sb().from('partner_subscriptions').update({ ends_on: running.ends_on }).eq('id', running.id)) }
}

/** الاشتراك وفاتورته (القاعدة: subscribe_partner): معرّف الفاتورة، أو رمز الخطأ اللي يتقال للفريق. الطلب المكتوب يتجاوب. */
async function subscribe(supplierId: string, pack: string, start: string, months: number, actorId: string): Promise<{ invoice: string } | { error: string }> {
  const room = await makeRoom(supplierId, pack, start, actorId)
  if ('error' in room) return room
  const { data, error } = await sb().rpc('subscribe_partner', { p_supplier: supplierId, p_pack: pack, p_start: start, p_months: months, p_actor: actorId })
  if (error || !data) {
    await room.undo()
    const message = error?.message ?? ''
    return {
      error: /overlaps/.test(message)
        ? 'pack_overlap'
        : /must be active/.test(message)
          ? 'partner_inactive'
          : /not offered to this trade/.test(message)
            ? 'pack_trade'
            : /by the year only/.test(message)
              ? 'pack_year_only'
              : /pack not found|free level/.test(message)
                ? 'pack_required'
                : 'generic',
    }
  }
  await sb().from('suppliers').update({ requested_pack: null, pack_requested_at: null, requested_period: null, requested_payment: null }).eq('id', supplierId)
  return { invoice: String(data) }
}

/** اشتراكٌ وفاتورته في عملية واحدة (القاعدة: subscribe_partner). الفاتورة تُفتح بعدها لتُطبع. */
export async function subscribePartnerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.subscribe')
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))
  const page = `/${locale}/admin/fournisseurs/${supplierId}`
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, supplierId)) redirect(withFlash(page, 'err', 'own_company'))

  const pack = str(form, 'pack_code')
  const start = str(form, 'starts_on') || todayIso()
  const months = whole(form, 'months', 1, 36)
  if (!pack) redirect(withFlash(page, 'err', 'pack_required'))
  if (!DATE.test(start)) redirect(withFlash(page, 'err', 'date_bad'))
  if (months === null) redirect(withFlash(page, 'err', 'quantity_invalid'))

  const result = await subscribe(supplierId, pack, start, months, actor.userId)
  if ('error' in result) redirect(withFlash(page, 'err', result.error))

  await audit(actor, 'pack.subscribe', 'supplier', supplierId, { after: { pack, starts_on: start, months, invoice: result.invoice } })
  // ملخّص الاشتراك وفاتورته بالإيميل: الباك، المدّة، المبالغ الثلاثة، و«الخلاص خارج المنصّة»
  afterAnswer('pack-subscribed', () => emailPackSubscribed(result.invoice, actor.userId))
  revalidatePublic(page)
  revalidatePublic(`/${locale}/admin/abonnements`)
  revalidatePublic(`/${locale}/partenaires`)
  redirect(withFlash(`/${locale}/admin/factures/${result.invoice}`, 'ok', 'pack_subscribed'))
}

/**
 * «اعطيني بوطون خالص نعطيه 3 شهور بلاش … من غير ما نخرج له فاكتور» (Saif 19/12/2026): months of a real pack, given,
 * with no invoice — nothing reaches the accountant. Same pack, start and upgrade rule as a paid subscription (makeRoom),
 * any time, as often as the team decides; who gave it stays in the audit (pack.gift). Back to the pack panel, no invoice
 * page to open.
 */
export async function giftPartnerMonthsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.subscribe')
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))
  const file = `/${locale}/admin/fournisseurs/${supplierId}`
  const page = `${file}?open=pack`
  if (ownCompany(actor, supplierId)) redirect(withFlash(page, 'err', 'own_company'))

  const pack = str(form, 'pack_code')
  const start = str(form, 'starts_on') || todayIso()
  const months = whole(form, 'gift_months', 1, GIFT_MONTHS_MAX)
  if (!pack) redirect(withFlash(page, 'err', 'pack_required'))
  if (!DATE.test(start)) redirect(withFlash(page, 'err', 'date_bad'))
  if (months === null) redirect(withFlash(page, 'err', 'quantity_invalid'))

  const room = await makeRoom(supplierId, pack, start, actor.userId)
  if ('error' in room) redirect(withFlash(page, 'err', room.error))
  const { data, error } = await sb().rpc('gift_partner_months', { p_supplier: supplierId, p_pack: pack, p_start: start, p_months: months, p_actor: actor.userId })
  if (error || !data) {
    await room.undo()
    const message = error?.message ?? ''
    redirect(
      withFlash(
        page,
        'err',
        /overlaps/.test(message) ? 'pack_overlap' : /must be active/.test(message) ? 'partner_inactive' : /not offered to this trade/.test(message) ? 'pack_trade' : /pack not found|free level/.test(message) ? 'pack_required' : 'generic'
      )
    )
  }

  await audit(actor, 'pack.gift', 'supplier', supplierId, { after: { pack, starts_on: start, months, subscription: String(data) } })
  revalidatePublic(file)
  revalidatePublic(`/${locale}/admin/abonnements`)
  revalidatePublic(`/${locale}/partenaires`)
  redirect(withFlash(page, 'ok', 'pack_gifted'))
}

/**
 * «كيفاش نقول له اوكي هذايا؟» (21/11/2026) — القبول في نقرة من شاشة «طلبات الباكات»: يفعّل الحساب إذا
 * مازال ينتظر، يبدا الاشتراك، يخرّج الفاتورة، ويبعثلو ملخّصها. الفاتورة تتحلّ بعدها باش تتطبع.
 */
export async function approvePackRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.subscribe')
  const board = `/${locale}/admin/abonnements`
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(board, 'err', 'not_found'))
  const fail = (code: string): string => `${withFlash(board, 'err', code)}#demande-${supplierId}`
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, supplierId)) redirect(fail('own_company'))

  const pack = str(form, 'pack_code')
  const start = str(form, 'starts_on') || todayIso()
  const months = whole(form, 'months', 1, 36)
  if (!pack) redirect(fail('pack_required'))
  if (!DATE.test(start)) redirect(fail('date_bad'))
  if (months === null) redirect(fail('quantity_invalid'))

  const [{ data: supplier }, { data: row }] = await Promise.all([
    sb().from('suppliers').select('id, status, trade').eq('id', supplierId).maybeSingle(),
    sb().from('packs').select('code, is_free, trades, sells_monthly').eq('code', pack).eq('is_active', true).maybeSingle(),
  ])
  if (!supplier) redirect(withFlash(board, 'err', 'not_found'))
  if (supplier.status !== 'pending' && supplier.status !== 'active') redirect(fail('partner_inactive'))
  // القبول يفعّل حساباً ما زال ينتظر، والتفعيل علامة وحدها (25/11/2026): من يشترك للشركاء دون «يفعّل حساب الشريك»
  // يقبل طلب شريكٍ مفعَّل؛ ولحسابٍ ينتظر يُقال له أن يُفعَّل أوّلاً.
  if (supplier.status === 'pending' && !actor.permissions.has('suppliers.approve')) redirect(fail('partner_inactive'))
  // كلّ شيء يتثبّت قبل التفعيل: حساب ما يتفعّلش على طلب ما ينجّمش يتقبل
  if (!row || row.is_free) redirect(fail('pack_required'))
  if (!packFits({ trades: (row.trades as string[] | null) ?? null }, supplier.trade as string)) redirect(fail('pack_trade'))
  if (row.sells_monthly === false && months % 12 !== 0) redirect(fail('pack_year_only'))

  const activated = supplier.status === 'pending'
  if (activated) {
    const { error } = await sb().from('suppliers').update({ status: 'active' }).eq('id', supplierId).eq('status', 'pending')
    if (error) redirect(fail('generic'))
    await audit(actor, 'supplier.activate', 'supplier', supplierId, { before: { status: 'pending' }, after: { status: 'active' } })
  }
  const result = await subscribe(supplierId, pack, start, months, actor.userId)
  if ('error' in result) redirect(fail(result.error))

  await audit(actor, 'pack.approve', 'supplier', supplierId, { after: { pack, starts_on: start, months, invoice: result.invoice, activated } })
  afterAnswer('pack-subscribed', () => emailPackSubscribed(result.invoice, actor.userId))
  revalidatePublic(board)
  revalidatePublic(`/${locale}/admin/fournisseurs/${supplierId}`)
  revalidatePublic(`/${locale}/partenaires`)
  redirect(withFlash(`/${locale}/admin/factures/${result.invoice}`, 'ok', 'pack_approved'))
}

/** طلبٌ ما يتقبلش (غلطة، مكرَّر، بدّل رايو): يتنحّى بسبب، والسبب يتكتب في متابعة الشريك */
export async function dismissPackRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.subscribe')
  const board = `/${locale}/admin/abonnements`
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(board, 'err', 'not_found'))
  const reason = str(form, 'reason')
  if (reason.length < 3) redirect(`${withFlash(board, 'err', 'reason_required')}#demande-${supplierId}`)

  const { data: supplier } = await sb().from('suppliers').select('id, requested_pack').eq('id', supplierId).maybeSingle()
  if (!supplier?.requested_pack) redirect(withFlash(board, 'err', 'not_found'))
  const { error } = await sb().from('suppliers').update({ requested_pack: null, pack_requested_at: null, requested_period: null, requested_payment: null }).eq('id', supplierId)
  if (error) redirect(withFlash(board, 'err', 'generic'))

  const note = `${getDict(locale).subs.dismissedNote}: ${reason}`.slice(0, 500)
  await sb().from('partner_followups').insert({ supplier_id: supplierId, note, created_by: actor.userId })
  await audit(actor, 'pack.request_dismiss', 'supplier', supplierId, { before: { pack: supplier.requested_pack }, note: reason.slice(0, 300) })
  revalidatePublic(board)
  redirect(withFlash(board, 'ok', 'pack_request_dismissed'))
}

/** إيقاف اشتراك بسبب. فاتورته إن لم تُخلَّص تُلغى معه؛ المخلَّصة تبقى. */
export async function cancelSubscriptionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.subscribe')
  const id = str(form, 'subscription_id')
  const reason = str(form, 'reason')
  if (!isUuid(id)) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))

  const { data: sub } = await sb().from('partner_subscriptions').select('id, supplier_id, status').eq('id', id).maybeSingle()
  if (!sub) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))
  const page = `/${locale}/admin/fournisseurs/${sub.supplier_id}`
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))
  if (sub.status !== 'active') redirect(withFlash(page, 'err', 'generic'))

  const now = new Date().toISOString()
  const { error } = await sb().from('partner_subscriptions').update({ status: 'cancelled', cancelled_at: now, cancelled_by: actor.userId, cancel_reason: reason.slice(0, 300) }).eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await sb().from('pack_invoices').update({ status: 'cancelled', cancelled_at: now, cancel_reason: reason.slice(0, 300) }).eq('subscription_id', id).eq('status', 'issued')

  await audit(actor, 'pack.cancel', 'supplier', sub.supplier_id, { note: reason })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/partenaires`)
  redirect(withFlash(page, 'ok', 'cancelled'))
}

/**
 * «Démarrer aujourd'hui» (owner, 09/12/2026): a pack approved before the upgrade rule waits for the running one to end.
 * One click starts it today, for the same number of months; the running one stops today (makeRoom). Not for a renewal
 * of the same pack: that one waits by design.
 */
export async function startSubscriptionNowAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.subscribe')
  const id = str(form, 'subscription_id')
  if (!isUuid(id)) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))

  const { data: sub } = await sb().from('partner_subscriptions').select('id, supplier_id, pack_code, status, starts_on, ends_on, months, free_months').eq('id', id).maybeSingle()
  if (!sub) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))
  const page = `/${locale}/admin/fournisseurs/${sub.supplier_id}`
  if (ownCompany(actor, sub.supplier_id)) redirect(withFlash(page, 'err', 'own_company'))
  const today = todayIso()
  if (sub.status !== 'active' || sub.starts_on <= today) redirect(withFlash(page, 'err', 'generic'))

  // the welcome months stay his when it starts sooner (owner 10/12/2026): the paid months, then the free ones
  const ends = addMonthsIso(today, Number(sub.months) + Number(sub.free_months ?? 0))
  const { data: others } = await sb().from('partner_subscriptions').select('id, pack_code, starts_on, ends_on, status').eq('supplier_id', sub.supplier_id).eq('status', 'active').neq('id', id)
  const rows = (others ?? []) as { id: string; pack_code: string; starts_on: string; ends_on: string; status: string }[]
  const running = rows.find((x) => isRunning(x, today))
  // the same pack running = a renewal; another waiting pack in the way = the team decides by hand
  if (running?.pack_code === sub.pack_code || rows.some((x) => x !== running && x.starts_on < ends && today < x.ends_on)) redirect(withFlash(page, 'err', 'pack_overlap'))

  const room = await makeRoom(sub.supplier_id, sub.pack_code, today, actor.userId)
  if ('error' in room) redirect(withFlash(page, 'err', room.error))
  const { error } = await sb().from('partner_subscriptions').update({ starts_on: today, ends_on: ends }).eq('id', id).eq('status', 'active')
  if (error) {
    await room.undo()
    redirect(withFlash(page, 'err', 'generic'))
  }

  await audit(actor, 'pack.start_now', 'supplier', sub.supplier_id, { before: { pack: sub.pack_code, starts_on: sub.starts_on, ends_on: sub.ends_on, replaced: running?.pack_code ?? null }, after: { starts_on: today, ends_on: ends } })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/admin/abonnements`)
  revalidatePublic(`/${locale}/partenaires`)
  redirect(withFlash(page, 'ok', 'pack_started'))
}

/** الخلاص يُسجَّل باليد: التاريخ والطريقة. لا مال يمرّ بالمنصّة. */
export async function markPackInvoicePaidAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.invoices')
  const id = str(form, 'invoice_id')
  if (!isUuid(id)) redirect(withFlash(`/${locale}/admin/factures`, 'err', 'not_found'))
  const page = `/${locale}/admin/factures/${id}`

  const paidOn = str(form, 'paid_on') || todayIso()
  const method = str(form, 'payment_method')
  if (!DATE.test(paidOn) || paidOn > todayIso()) redirect(withFlash(page, 'err', 'date_bad'))
  if (!isPaymentMethod(method)) redirect(withFlash(page, 'err', 'method_required'))

  const { data: invoice } = await sb().from('pack_invoices').select('id, ref, status, supplier_id, amount_ttc').eq('id', id).maybeSingle()
  if (!invoice) redirect(withFlash(`/${locale}/admin/factures`, 'err', 'not_found'))
  if (invoice.status !== 'issued') redirect(withFlash(page, 'err', 'invoice_closed'))
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, invoice.supplier_id as string)) redirect(withFlash(page, 'err', 'own_company'))

  const { data: marked, error } = await sb()
    .from('pack_invoices')
    .update({ status: 'paid', paid_on: paidOn, payment_method: method, payment_note: opt(form, 'payment_note'), paid_by: actor.userId })
    .eq('id', id)
    .eq('status', 'issued')
    .select('id')
  if (error) redirect(withFlash(page, 'err', dbFlash('packs', error)))

  await audit(actor, 'pack.invoice_paid', 'supplier', invoice.supplier_id, { after: { ref: invoice.ref, paid_on: paidOn, method, amount_ttc: Number(invoice.amount_ttc) } })
  // «وصلنا خلاص فاتورتك» to the company, SMS + e-mail (owner 10/12/2026): only the request that really marked it paid
  // (a double submit finds it paid already and tells nothing)
  if ((marked ?? []).length > 0) after(() => notifyPackPaid(id, actor.userId))
  revalidatePublic(page)
  revalidatePublic(`/${locale}/admin/factures`)
  redirect(withFlash(page, 'ok', 'invoice_paid'))
}

/**
 * «ألغي الفاتورة» (Saif 11/12/2026: «خلصت 12 شهر وهو حب يخلص الشهر … نحب نفسخ الفاكتور»، ثمّ «ابنيها، الهديّة تمشي مع
 * الشهر، وبلا خبر للشركة»): تتلغى حتّى كي تكون مسجّلة «تخلّصت» — نهار الخلاص يقعد مكتوب وما عادش يتحسب. الفاتورة تقعد
 * بنمرتها وأرقامها (لا فسخ)، والباك متاعها يوقف معاها بنفس السبب، وأشهر الترحيب تمشي للاشتراك اللي يقعد (welcomeHeir).
 * حتّى خبر للشركة: الخبر يخرج كان على «تخلّصت» (20270423090000_facture_annulee.sql).
 */
export async function cancelPackInvoiceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.invoices')
  const id = str(form, 'invoice_id')
  const reason = str(form, 'reason')
  if (!isUuid(id)) redirect(withFlash(`/${locale}/admin/factures`, 'err', 'not_found'))
  const page = `/${locale}/admin/factures/${id}`
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data: invoice } = await sb().from('pack_invoices').select('id, ref, status, supplier_id, subscription_id, paid_on').eq('id', id).maybeSingle()
  if (!invoice) redirect(withFlash(`/${locale}/admin/factures`, 'err', 'not_found'))
  if (invoice.status !== 'issued' && invoice.status !== 'paid') redirect(withFlash(page, 'err', 'invoice_closed'))
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, invoice.supplier_id as string)) redirect(withFlash(page, 'err', 'own_company'))

  const now = new Date().toISOString()
  const why = reason.slice(0, 300)
  const { data: done, error } = await sb()
    .from('pack_invoices')
    .update({ status: 'cancelled', cancelled_at: now, cancel_reason: why })
    .eq('id', id)
    .in('status', ['issued', 'paid'])
    .select('id')
  if (error) redirect(withFlash(page, 'err', dbFlash('packs', error)))
  if (!done || done.length === 0) redirect(withFlash(page, 'err', 'invoice_closed'))
  // البريم (القطعة 3ب): كان الفاتورة خالصة وتحسبت في ثلاثي مسكّر، اللي خذا عليها بريم يعرف وقتها
  if (invoice.status === 'paid') await notifyPrimeCancellation('pack_invoice', id)

  // الباك متاعها يوقف معاها، بنفس السبب
  const { data: stopped } = await sb()
    .from('partner_subscriptions')
    .update({ status: 'cancelled', cancelled_at: now, cancelled_by: actor.userId, cancel_reason: why })
    .eq('id', invoice.subscription_id as string)
    .eq('status', 'active')
    .select('id, pack_code, free_months')
    .maybeSingle()

  // «الهديّة تمشي مع الشهر»: أشهر الترحيب للاشتراك اللي يقعد
  let heir: { id: string; free_months: number; ends_on: string } | null = null
  if (stopped && Number(stopped.free_months) > 0) {
    const { data: rest } = await sb()
      .from('partner_subscriptions')
      .select('id, starts_on, months, free_months, packs(welcome_free_months)')
      .eq('supplier_id', invoice.supplier_id as string)
      .eq('status', 'active')
      .limit(20)
    type Rest = { id: string; starts_on: string; months: number; free_months: number; packs: { welcome_free_months: number } | { welcome_free_months: number }[] | null }
    const remaining = ((rest ?? []) as Rest[]).map((r) => {
      const pk = Array.isArray(r.packs) ? r.packs[0] : r.packs
      return { id: r.id, starts_on: r.starts_on, months: Number(r.months), free_months: Number(r.free_months ?? 0), pack_welcome: Number(pk?.welcome_free_months ?? 0) }
    })
    heir = welcomeHeir(Number(stopped.free_months), remaining)
    if (heir) await sb().from('partner_subscriptions').update({ free_months: heir.free_months, ends_on: heir.ends_on }).eq('id', heir.id).eq('status', 'active').eq('free_months', 0)
  }

  await audit(actor, 'pack.invoice_cancel', 'supplier', invoice.supplier_id, {
    before: { status: invoice.status, paid_on: invoice.paid_on ?? null },
    after: { ref: invoice.ref, pack_stopped: stopped ? stopped.pack_code : null, welcome_to: heir ? { subscription: heir.id, months: heir.free_months, ends_on: heir.ends_on } : null },
    note: reason,
  })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/admin/factures`)
  revalidatePublic(`/${locale}/admin/fournisseurs/${invoice.supplier_id}`)
  revalidatePublic(`/${locale}/partenaires`)
  redirect(withFlash(page, 'ok', 'invoice_cancelled'))
}

/**
 * المتابعة — «باش ما نضيّعو حدّ»: الفريق يكتب ما صار بعد كلّ اتّصال بشريك (ردّ، وعد، رفض…)،
 * فيعرف من يأتي بعده من كُلّم ومتى. سطرٌ يُضاف ولا يُمحى.
 */
export async function addPartnerFollowupAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(`/${locale}/admin/abonnements`, 'err', 'not_found'))
  // من أين كُتبت: لوحة المتابعة أو ورقة الشريك — لا عنوان آخر يُقبل
  const fromBoard = str(form, 'from') === 'packs'
  const page = fromBoard ? `/${locale}/admin/abonnements` : `/${locale}/admin/fournisseurs/${supplierId}`
  const anchor = fromBoard ? '#suivi' : '#pack'

  const note = str(form, 'note')
  if (note.length < 2) redirect(`${withFlash(page, 'err', 'followup_note')}${anchor}`)
  const { data: supplier } = await sb().from('suppliers').select('id').eq('id', supplierId).maybeSingle()
  if (!supplier) redirect(withFlash(`/${locale}/admin/abonnements`, 'err', 'not_found'))

  const { error } = await sb().from('partner_followups').insert({ supplier_id: supplierId, note: note.slice(0, 500), created_by: actor.userId })
  if (error) redirect(`${withFlash(page, 'err', 'generic')}${anchor}`)

  await audit(actor, 'partner.followup', 'supplier', supplierId, { note: note.slice(0, 500) })
  revalidatePublic(`/${locale}/admin/abonnements`)
  revalidatePublic(`/${locale}/admin/fournisseurs/${supplierId}`)
  redirect(`${withFlash(page, 'ok', 'followup_saved')}${anchor}`)
}

/** ما صار للرسالة ← ما يُقال للفريق: «بُعثت» وحدها نجاح؛ غيرها يُقال بصراحة ليتّصل بالهاتف */
const emailFlash = (page: string, outcome: SendOutcome, anchor: string): string =>
  outcome === 'sent'
    ? `${withFlash(page, 'ok', 'email_sent')}${anchor}`
    : `${withFlash(page, 'err', outcome === 'skipped' ? 'email_logged' : outcome === 'duplicate' ? 'email_already' : outcome === 'no_address' ? 'email_none' : 'email_failed')}${anchor}`

/**
 * «ابعث له ميل» من لوحة المتابعة: تذكيرٌ لمن سجّل وما أخذ باكاً، لمن انتهى اشتراكه، أو لمن يقرب
 * من نهايته. الحالة تُحسب هنا من القاعدة (لا من النموذج)، والتذكير مرّة في اليوم لكلّ شريك.
 */
export async function sendPartnerReminderAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.email')
  const page = `/${locale}/admin/abonnements`
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(page, 'err', 'not_found'))

  const [{ data: supplier }, subscriptions, settings] = await Promise.all([
    sb().from('suppliers').select('id, status').eq('id', supplierId).maybeSingle(),
    getSubscriptions(supplierId),
    getPackSettings(),
  ])
  if (!supplier) redirect(withFlash(page, 'err', 'not_found'))
  const renewal = renewalOf(subscriptions, todayIso(), settings.renewal_notice_days)
  const state = renewal
    ? { kind: renewal.kind === 'soon' ? ('ending' as const) : ('ended' as const), date: renewal.date, packCode: renewal.pack_code }
    : supplier.status === 'active' && subscriptions.length === 0
      ? { kind: 'never' as const, date: null, packCode: null }
      : null
  if (!state) redirect(`${withFlash(page, 'err', 'email_state')}#suivi`)

  const outcome = await emailPartnerReminder(supplierId, state, actor.userId)
  await audit(actor, 'partner.email', 'supplier', supplierId, { after: { kind: `pack.reminder:${state.kind}`, outcome } })
  revalidatePublic(page)
  redirect(emailFlash(page, outcome, '#suivi'))
}

/** رسالة تجربة إلى بريد الفريق: بعد تهيئة المزوّد، «هل الإيميل يخدم؟» بضغطة */
export async function sendTestEmailAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.email')
  const page = `/${locale}/admin/packs`
  if (!(await teamAddress())) redirect(`${withFlash(page, 'err', 'team_email_required')}#emails`)

  const outcome = await emailTest(actor.userId)
  await audit(actor, 'partner.email', 'pack', null, { after: { kind: 'team.test', outcome } })
  revalidatePublic(page)
  redirect(emailFlash(page, outcome, '#emails'))
}

/** مهنة الشريك من لوحة الإدارة (هو يكتبها عند التسجيل ويبدّلها من فضائه) */
export async function setPartnerTradeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.approve')
  const supplierId = str(form, 'supplier_id')
  const trade = str(form, 'trade')
  if (!isUuid(supplierId)) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))
  const page = `/${locale}/admin/fournisseurs/${supplierId}`
  if (!isTrade(trade)) redirect(withFlash(page, 'err', 'trade_required'))

  const { error } = await sb().from('suppliers').update({ trade }).eq('id', supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'partner.trade', 'supplier', supplierId, { after: { trade } })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── الشريك: صفحته وصوره

export async function savePartnerProfileAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`

  // المهنة يختارها الشريك ما دام حسابه في الانتظار؛ بعد القبول يبدّلها الفريق وحده (setPartnerTradeAction).
  // بلا هذا القفل، مزوّد يختار «معماري» ولّا «بنك» يشوف تليفونات الحرفاء، والطلبات تتعدّى الفريق
  // (قاعدة 21/11/2026: تليفون الحريف للبنك والمعماري وحدهما) — السيكيوريتي، 24/11/2026.
  const { data: current } = await sb().from('suppliers').select('trade, status').eq('id', session.supplierId).maybeSingle()
  if (!current) redirect(withFlash(page, 'err', 'not_found'))
  // التسجيل بلا مهنة (24/11/2026): الشريك يختار نوعه (مزوّد، معماري، بنك…)، والمزوّد صنفه
  // «صفحتي للعموم» (05/12/2026): النوع والصنف، السطر والكلمات ولّاو في شاشة التعمير (savePartnerPageAction).
  // استمارة بلا خانة منهم ما تمسّهاش: معماري ما يولّيش «مزوّد»، والسطر ما يتفسّخش بحفظة «تفاصيل أخرى».
  const asked = tradeLocked(current.status as string) ? (current.trade as string) : tradeForKind(str(form, 'trade'), str(form, 'category'), current.trade as string)
  const trade = form.has('trade') ? asked : (current.trade as string)
  const website = str(form, 'website')
  if (!isTrade(trade)) redirect(withFlash(page, 'err', 'trade_required'))
  if (website && !/^https?:\/\/\S{3,200}$/.test(website)) redirect(withFlash(page, 'err', 'website_invalid'))

  // ما يخصّ المعماري: اختصاصاته، سنوات خبرته، ورقم ترسيمه. غيره لا تُكتب له.
  let craft: Record<string, unknown> = {}
  if (trade === 'architecte') {
    const raw = str(form, 'experience_years')
    const years = raw === '' ? null : Number.parseInt(raw, 10)
    if (years !== null && (!Number.isFinite(years) || years < 0 || years > 80)) redirect(withFlash(page, 'err', 'experience_invalid'))
    craft = {
      specialties: cleanSpecialties(form.getAll('specialties').map((v) => String(v))),
      experience_years: years,
      order_number: opt(form, 'order_number')?.slice(0, 40) ?? null,
    }
  }

  // مناطق التدخّل وطريقة استقبال مهام اللَّبنة: للمعماري وللمعماري الداخلي (خطّة الشركاء، 25/11/2026)
  if (trade === 'architecte' || trade === 'architecteinterieur') {
    const availability = str(form, 'availability')
    craft = {
      ...craft,
      zones: [...new Set(form.getAll('zones').map(String).filter((v) => /^\d{2}$/.test(v)))].slice(0, 24),
      mission_types: MISSION_TYPES.filter((m) => form.getAll('mission_types').map(String).includes(m)),
      availability: (AVAILABILITY as readonly string[]).includes(availability) ? availability : null,
    }
  }

  // صفحة الشركة (23/11/2026): سطر تحت الاسم، كلمات تعرّفها، أوقات العمل، ورابط خريطتها
  const maps = cleanMapsUrl(form.get('maps_url'))
  if (maps === 'invalid') redirect(withFlash(page, 'err', 'maps_invalid'))
  // «شركاء اللّبنة» (05/12/2026): دبّوس المقرّ — الزوز ولّا لا، وفي تونس. نموذج قديم بلا الخانات ما يمسّش البلاصة
  const pin = form.has('lat') || form.has('lng') ? parsePin(form.get('lat'), form.get('lng')) : undefined
  if (pin === 'invalid') redirect(withFlash(page, 'err', 'pin_invalid'))
  const card = {
    ...(form.has('tagline') ? { tagline: cleanLine(form.get('tagline'), TAGLINE_MAX) } : {}),
    ...(form.has('tags') ? { tags: cleanTags(form.get('tags')) } : {}),
    opening_hours: cleanLine(form.get('opening_hours'), HOURS_MAX),
    maps_url: maps,
    ...(pin === undefined ? {} : { lat: pin?.lat ?? null, lng: pin?.lng ?? null }),
  }

  const { error } = await sb()
    .from('suppliers')
    .update({ trade, website: website || null, presentation: opt(form, 'presentation')?.slice(0, 1500) ?? null, ...craft, ...card, ...partnerFrenchFrom(form) })
    .eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'partner.profile', 'supplier', session.supplierId)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/**
 * فرعٌ من فروع الشريك (صفحة الشركة، 23/11/2026): مقرّ ثانٍ، معرض، مخزن… بعنوانه وولايته وهاتفه
 * وأوقاته ورابط خريطته. عشرين على الأكثر (04/12/2026)، للشركات والبنوك برك. الفرع يُكتب لشركة الجلسة وحدها.
 */
export async function addPartnerBranchAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  const at = (url: string) => `${url}#branches`

  const label = cleanLine(form.get('label'), BRANCH_LABEL_MAX)
  if (!label || label.length < 2) redirect(at(withFlash(page, 'err', 'branch_label')))
  const maps = cleanMapsUrl(form.get('maps_url'))
  if (maps === 'invalid') redirect(at(withFlash(page, 'err', 'maps_invalid')))
  const gov = str(form, 'governorate_code')
  if (gov) {
    const { data } = await sb().from('governorates').select('code').eq('code', gov).maybeSingle()
    if (!data) redirect(at(withFlash(page, 'err', 'zone_required')))
  }
  // الفروع للشركات والبنوك برك (04/12/2026): المعماري ما عندوش
  const { data: me } = await sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle()
  if (!tradeHasBranches(me?.trade as string | undefined)) redirect(at(withFlash(page, 'err', 'branches_trade')))
  const { count } = await sb().from('partner_branches').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId)
  if ((count ?? 0) >= BRANCHES_MAX) redirect(at(withFlash(page, 'err', 'branches_full')))
  // owner 10/12/2026: the branches follow the running pack — within the ones it includes, or it bills each one more a month
  const [running, packs] = await Promise.all([getRunningPack(session.supplierId), getPacks(false)])
  if (!branchState(packs, running?.pack_code, count ?? 0).can) redirect(at(withFlash(page, 'err', 'branches_pack')))

  const { error } = await sb()
    .from('partner_branches')
    .insert({
      supplier_id: session.supplierId,
      label,
      address: cleanLine(form.get('address'), BRANCH_ADDRESS_MAX),
      governorate_code: gov || null,
      phone: cleanLine(form.get('phone'), 30),
      opening_hours: cleanLine(form.get('opening_hours'), HOURS_MAX),
      maps_url: maps,
      sort: count ?? 0,
    })
  if (error) redirect(at(withFlash(page, 'err', 'generic')))
  await audit(session, 'partner.branch_add', 'supplier', session.supplierId, { after: { label } })
  revalidatePublic(page)
  redirect(at(withFlash(page, 'ok', 'saved')))
}

export async function removePartnerBranchAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  const at = (url: string) => `${url}#branches`
  const id = str(form, 'branch_id')
  if (!isUuid(id)) redirect(at(withFlash(page, 'err', 'not_found')))
  // فرعه هو: المعرّف يُقرن بشركة الجلسة في نفس الطلب
  const { data, error } = await sb().from('partner_branches').delete().eq('id', id).eq('supplier_id', session.supplierId).select('label')
  if (error) redirect(at(withFlash(page, 'err', 'generic')))
  if (!data || data.length === 0) redirect(at(withFlash(page, 'err', 'not_found')))
  await audit(session, 'partner.branch_remove', 'supplier', session.supplierId, { before: { label: data[0].label } })
  revalidatePublic(page)
  redirect(at(withFlash(page, 'ok', 'deleted')))
}

/** The screen a «Ma page» form came from (`back`, inside the partner space only); else «Ma page» itself */
function spaceBack(form: FormData, locale: string): string {
  const base = `/${locale}/fournisseur`
  const back = str(form, 'back').split('#')[0].split('?')[0]
  return back.startsWith(`${base}/`) ? back : `${base}/vitrine`
}

async function workPhotos(supplierId: string): Promise<{ id: string; sort: number; storage_path: string }[]> {
  const { data } = await sb().from('partner_media').select('id, sort, storage_path').eq('supplier_id', supplierId).is('article_id', null).is('project_id', null).eq('is_logo', false).order('sort').order('created_at')
  return (data ?? []) as { id: string; sort: number; storage_path: string }[]
}

/**
 * The banner (owner, 09/12/2026: «tap the logo or banner → pick a photo → see it → save»): the public page's banner is
 * the first work photo. A new one goes first; at the pack's photo count it replaces the current first one (the
 * picker says so before saving). Every partner kind, the same way.
 */
export async function addCoverPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = spaceBack(form, locale)
  const at = (url: string) => `${url}#page-card`

  const [pack, photos, settings] = await Promise.all([getRunningPack(session.supplierId), workPhotos(session.supplierId), getPackSettings()])
  const allowed = photoAllowance(pack, settings.free_photos)
  if (allowed <= 0) redirect(at(withFlash(page, 'err', 'photo_limit')))
  // at the count: the new banner takes the old one's place; below it, the old one stays in the gallery
  const replaced = photos.length >= allowed ? (photos[0] ?? null) : null

  const stored = await storeUpload('partner', fileOf(form, 'cover'))
  if (!stored.ok) redirect(at(withFlash(page, 'err', stored.error)))
  const first = photos.length > 0 ? Math.min(...photos.map((x) => Number(x.sort) || 0)) : 0
  const { error } = await sb()
    .from('partner_media')
    .insert({ supplier_id: session.supplierId, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, is_logo: false, sort: first - 1 })
  if (error) {
    await removeStored('partner', stored.file.path)
    redirect(at(withFlash(page, 'err', 'generic')))
  }
  if (replaced) {
    await sb().from('partner_media').delete().eq('id', replaced.id).eq('supplier_id', session.supplierId)
    await removeStored('partner', replaced.storage_path)
  }
  await audit(session, 'partner.cover', 'supplier', session.supplierId, { after: { replaced: !!replaced } })
  revalidatePublic(page)
  redirect(at(withFlash(page, 'ok', 'cover_saved')))
}

/** «Mettre en couverture»: one of the work photos becomes the banner (it goes first; the others keep their order) */
export async function setCoverPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = spaceBack(form, locale)
  const at = (url: string) => `${url}#page-card`
  const id = str(form, 'media_id')
  if (!isUuid(id)) redirect(at(withFlash(page, 'err', 'not_found')))

  // his own photo: the id is matched with the session's company in the same read
  const photos = await workPhotos(session.supplierId)
  if (!photos.some((x) => x.id === id)) redirect(at(withFlash(page, 'err', 'not_found')))
  const first = Math.min(...photos.map((x) => Number(x.sort) || 0))
  const { error } = await sb().from('partner_media').update({ sort: first - 1 }).eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(at(withFlash(page, 'err', 'generic')))
  await audit(session, 'partner.cover', 'supplier', session.supplierId, { after: { media: id } })
  revalidatePublic(page)
  redirect(at(withFlash(page, 'ok', 'cover_saved')))
}

/** صورة من أعمال الشريك. العدد محدود بباكه؛ بلا باك يحضّر صفحته بعدد قليل. */
export async function uploadPartnerPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  // «صفحتي للعموم» (05/12/2026): يرجع لبطاقة التصاور، موش لراس الصفحة — الرسالة قبل العلامة #
  const at = (url: string) => `${url}#photos`

  const [pack, { count }, settings] = await Promise.all([
    getRunningPack(session.supplierId),
    // the work photos only: a portfolio project's photos have their own count (09/12/2026: they refused an upload early)
    sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).is('article_id', null).is('project_id', null).eq('is_logo', false),
    getPackSettings(),
  ])
  if ((count ?? 0) >= photoAllowance(pack, settings.free_photos)) redirect(at(withFlash(page, 'err', 'photo_limit')))

  const stored = await storeUpload('partner', fileOf(form, 'photo'))
  if (!stored.ok) redirect(at(withFlash(page, 'err', stored.error)))

  const { error } = await sb().from('partner_media').insert({
    supplier_id: session.supplierId,
    storage_path: stored.file.path,
    mime: stored.file.mime,
    size_bytes: stored.file.size,
    caption: opt(form, 'caption')?.slice(0, 120) ?? null,
    sort: count ?? 0,
  })
  if (error) {
    await removeStored('partner', stored.file.path)
    redirect(at(withFlash(page, 'err', 'generic')))
  }
  revalidatePublic(page)
  redirect(at(withFlash(page, 'ok', 'photo_added')))
}

export async function removePartnerPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  // «صفحتي للعموم» (05/12/2026): يرجع لبطاقة التصاور، موش لراس الصفحة — الرسالة قبل العلامة #
  const at = (url: string) => `${url}#photos`
  const id = str(form, 'media_id')
  if (!isUuid(id)) redirect(at(withFlash(page, 'err', 'not_found')))

  // صورته هو: المعرّف يُقرن بشركة الجلسة في نفس الطلب
  const { data: media } = await sb().from('partner_media').select('id, storage_path').eq('id', id).eq('supplier_id', session.supplierId).maybeSingle()
  if (!media) redirect(at(withFlash(page, 'err', 'not_found')))
  const { error } = await sb().from('partner_media').delete().eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(at(withFlash(page, 'err', 'generic')))
  await removeStored('partner', media.storage_path)
  revalidatePublic(page)
  redirect(at(withFlash(page, 'ok', 'deleted')))
}

/** شعار الشريك: صورة واحدة، خارج معرض أعماله وخارج عدد صور باكه. الجديد يعوّض القديم. */
export async function uploadPartnerLogoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`

  const stored = await storeUpload('partner', fileOf(form, 'logo'))
  if (!stored.ok) redirect(`${withFlash(page, 'err', stored.error)}#page-card`)
  const { data: old } = await sb().from('partner_media').select('id, storage_path').eq('supplier_id', session.supplierId).eq('is_logo', true).maybeSingle()
  if (old) await sb().from('partner_media').delete().eq('id', old.id).eq('supplier_id', session.supplierId)

  const { error } = await sb().from('partner_media').insert({ supplier_id: session.supplierId, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, is_logo: true, sort: 0 })
  if (error) {
    await removeStored('partner', stored.file.path)
    redirect(`${withFlash(page, 'err', 'generic')}#page-card`)
  }
  if (old) await removeStored('partner', old.storage_path as string)

  await audit(session, 'partner.logo', 'supplier', session.supplierId)
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'logo_saved')}#page-card`)
}

export async function removePartnerLogoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`

  const { data: logo } = await sb().from('partner_media').select('id, storage_path').eq('supplier_id', session.supplierId).eq('is_logo', true).maybeSingle()
  if (!logo) redirect(`${page}#page-card`)
  const { error } = await sb().from('partner_media').delete().eq('id', logo.id).eq('supplier_id', session.supplierId)
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#page-card`)
  await removeStored('partner', logo.storage_path as string)
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'deleted')}#page-card`)
}

/**
 * جملة البانيير الإشهاري: يكتبها الشريك، وتنتظر مصادقة الفريق قبل أن تظهر في الشريط الدوّار.
 * فارغة = تُنزع. البانيير نفسه (الشعار، الاسم، المهنة) يتركّب وحده ولا ينتظر شيئاً.
 */
export async function saveBannerSloganAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  const text = str(form, 'banner_text').replace(/\s+/g, ' ').trim()

  if (text === '') {
    const { error } = await sb().from('suppliers').update({ banner_text: null, banner_status: 'none', banner_refuse_reason: null }).eq('id', session.supplierId)
    if (error) redirect(`${withFlash(page, 'err', 'generic')}#banniere`)
    revalidatePublic(page)
    redirect(`${withFlash(page, 'ok', 'slogan_removed')}#banniere`)
  }
  if (text.length < 3 || text.length > 80) redirect(`${withFlash(page, 'err', 'slogan_invalid')}#banniere`)

  const { error } = await sb().from('suppliers').update({ banner_text: text, banner_status: 'pending', banner_refuse_reason: null }).eq('id', session.supplierId)
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#banniere`)
  await audit(session, 'partner.slogan', 'supplier', session.supplierId, { after: { banner_text: text } })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'slogan_sent')}#banniere`)
}

/** الفريق يصادق على جملة بانيير أو يرفضها بسبب. لا شيء يظهر للعموم قبل المصادقة. */
export async function decideBannerSloganAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.content')
  const page = `/${locale}/admin/packs`
  const supplierId = str(form, 'supplier_id')
  const publish = str(form, 'decision') === 'publish'
  const reason = str(form, 'reason')
  if (!isUuid(supplierId)) redirect(withFlash(page, 'err', 'not_found'))
  if (!publish && reason.length < 3) redirect(`${withFlash(page, 'err', 'reason_required')}#bannieres`)
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, supplierId)) redirect(`${withFlash(page, 'err', 'own_company')}#bannieres`)

  const { data: before } = await sb().from('suppliers').select('id, banner_text, banner_status').eq('id', supplierId).maybeSingle()
  if (!before || before.banner_status !== 'pending') redirect(`${withFlash(page, 'err', 'not_found')}#bannieres`)

  const { error } = await sb()
    .from('suppliers')
    .update({ banner_status: publish ? 'published' : 'refused', banner_refuse_reason: publish ? null : reason.slice(0, 200) })
    .eq('id', supplierId)
    .eq('banner_status', 'pending')
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#bannieres`)

  await audit(actor, 'partner.slogan_decide', 'supplier', supplierId, { before: { banner_text: before.banner_text }, after: { status: publish ? 'published' : 'refused' }, note: publish ? undefined : reason })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'slogan_decided')}#bannieres`)
}

/** الشريك يطلب باكاً: الفريق يتّصل به، يفوتر، ثمّ يفعّل. لا دفع من هنا. */
export async function requestPackAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/abonnement`
  const pack = str(form, 'pack_code')

  const [{ data: row }, { data: me }] = await Promise.all([
    sb().from('packs').select('code, is_free, trades, sells_monthly, sells_annual').eq('code', pack).eq('is_active', true).maybeSingle(),
    sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(),
  ])
  // المجّاني لا يُطلب: يُعطى بلا طلب متى كان مشغَّلاً
  if (!row || row.is_free) redirect(withFlash(page, 'err', 'pack_required'))
  if (!packFits({ trades: (row.trades as string[] | null) ?? null }, (me?.trade as string | undefined) ?? null)) redirect(withFlash(page, 'err', 'pack_trade'))
  // «هو يختار»: بالشهر ولّا بالعام — من الطرق اللي يتباع بيها هذا الباك وحدها
  const offered = packPeriods({ is_free: false, sells_monthly: row.sells_monthly !== false, sells_annual: row.sells_annual !== false })
  const asked = str(form, 'period')
  const period = isPeriod(asked) && offered.includes(asked) ? asked : offered[0]
  if (!period) redirect(withFlash(page, 'err', 'pack_required'))
  const { error } = await sb().from('suppliers').update({ requested_pack: pack, requested_period: period, requested_payment: null, pack_requested_at: new Date().toISOString() }).eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'pack.request', 'supplier', session.supplierId, { after: { pack, period } })
  // وصلٌ للشريك بملخّص طلبه، وتنبيهٌ للفريق ليتّصل به
  const supplierId = session.supplierId
  afterAnswer('pack-requested', () => emailPackRequested(supplierId, pack, period))
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'pack_requested'))
}

export async function markLeadsSeenAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/contacts`
  await sb().from('partner_leads').update({ status: 'seen' }).eq('supplier_id', session.supplierId).eq('status', 'new')
  revalidatePublic(page)
  redirect(page)
}

// ───────────────────────────────────────────────── الزائر: طلب اتّصال

const LEADS_PER_HOUR = 3

/**
 * زائرٌ يطلب أن يتّصل به شريك. بلا حساب — فلا يُصدَّق منه شيء:
 * الشريك يجب أن يكون ظاهراً للعموم، الرقم يُضبط، والنصّ يُقصّ. خانةٌ خفيّة
 * يملؤها الروبوت لا الإنسان، وحدٌّ لما يُبعث من نفس الرقم في الساعة. من تجاوزه
 * يرى نفس جواب النجاح: لا نقول للمزعج إنّنا عرفناه.
 *
 * نوع الطلب يتبع مهنة الشريك، لا ما يقوله النموذج: معماري ← استشارة (وقد تخصّ تصميماً من
 * تصاميمه)، بنك ← طلب تمويل بمبلغ ومدّة. للبنك لا يُبعث إلّا ما كتبه صاحب الطلب هنا: لا شيء
 * من ملفّه عندنا ولا من معطياته المالية.
 */
export async function sendPartnerLeadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const ref = refFromSlug(str(form, 'partner'))
  if (!ref) redirect(`/${locale}/partenaires`)
  const page = `/${locale}/partenaires/${ref.toLowerCase()}`
  const fail = (code: string): string => `${withFlash(page, 'err', code)}#contact`

  const name = str(form, 'full_name')
  const phone = normalizePhone(str(form, 'phone'))
  if (name.length < 2) redirect(fail('citizen_name'))
  if (!phone) redirect(fail('phone_invalid'))

  const { data: partner } = await sb().from('partner_directory').select('supplier_id, trade').eq('ref', ref).maybeSingle()
  if (!partner) redirect(`/${locale}/partenaires`)
  const kind = leadKindOf(partner.trade as string)
  const done = `${withFlash(page, 'ok', kind === 'consultation' ? 'consult_sent' : kind === 'financing' ? 'financing_sent' : 'lead_sent')}#contact`
  if (str(form, 'company_url') !== '') redirect(done)

  // طلب التمويل: المبلغ والمدّة كما يكتبهما صاحب الطلب
  let amount: number | null = null
  let years: number | null = null
  if (kind === 'financing') {
    amount = parseDecimal(str(form, 'amount'))
    years = Number.parseInt(str(form, 'duration_years'), 10)
    if (amount === null || amount <= 0 || amount > 100_000_000) redirect(fail('loan_amount'))
    if (!(LOAN_YEARS as readonly number[]).includes(years)) redirect(fail('loan_duration'))
  }
  // الاستشارة قد تخصّ تصميماً منشوراً لهذا المعماري بالذات
  let modelId: string | null = null
  const modelSlug = str(form, 'model')
  if (kind === 'consultation' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(modelSlug)) {
    const { data: model } = await sb().from('house_models').select('id').eq('slug', modelSlug).eq('status', 'published').eq('architect_id', partner.supplier_id).maybeSingle()
    modelId = (model?.id as string | undefined) ?? null
  }

  const since = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await sb().from('partner_leads').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', since)
  if ((count ?? 0) >= LEADS_PER_HOUR) redirect(done)
  // حدّ لكلّ جهاز وسقف للنهار (السبام، 24/11/2026) — هذا يتقال: اللي يبدّل الرقم في كلّ طلب يتحبس هنا
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(fail('human_check'))
  const slot = await takeFormSlot('partner_lead')
  if (slot !== 'ok') redirect(fail(slot === 'busy' ? 'form_busy' : 'form_too_many'))

  const rawArticleId = str(form, 'article_id')
  let articleId: string | null = null
  if (isUuid(rawArticleId)) {
    const { data: art } = await sb()
      .from('partner_articles')
      .select('id')
      .eq('id', rawArticleId)
      .eq('supplier_id', partner.supplier_id)
      .eq('status', 'published')
      .maybeSingle()
    articleId = (art?.id as string | undefined) ?? null
  }
  const session = await getSession()
  const { error } = await sb().from('partner_leads').insert({
    supplier_id: partner.supplier_id,
    citizen_id: session?.citizenId ?? null,
    article_id: articleId,
    full_name: name.slice(0, 120),
    phone,
    message: opt(form, 'message')?.slice(0, 600) ?? null,
    kind,
    amount,
    duration_years: years,
    model_id: modelId,
  })
  if (error) redirect(fail('generic'))
  redirect(done)
}

/**
 * «صلّحت، عاود ابعث» — الشركاء على طريقة مزاد، الجزء الرابع (03/12/2026): شركة «ما اتقبلتش» ترجع «ينتظر التفعيل»
 * وتولّي في «للمراجعة» عند الفريق. السبب يتمحى (القرار الجديد يكتب سببو إن لزم).
 */
export async function resubmitCompanyAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur`
  const { data: done, error } = await sb()
    .from('suppliers')
    .update({ status: 'pending', rejection_reason: null, rejected_at: null })
    .eq('id', session.supplierId)
    .eq('status', 'rejected')
    .select('id, ref, company_name')
    .maybeSingle()
  if (error || !done) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'supplier.resubmit', 'supplier', session.supplierId)
  // «اعمل إشعار للفريق كي الشريك يعاود يبعث» (04/12/2026): نفس نوع «شريك جديد سجّل» (يوصل للّي يقبلو الشركاء)،
  // بجملة «صلّح وعاود بعث»، ويحلّ ملفّ الشركة. موش للّي بعث (كان هو من الفريق، الحساب الواحد).
  await notifyStaffExcept('suppliers.approve', 'staff.partner_signup', partnerResubmittedPayload(done.ref as string | null, done.company_name as string | null), `/admin/fournisseurs/${session.supplierId}`, session.userId)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'company_resubmitted'))
}

/**
 * «التجربة 3 شهور ببلاش» (Saif 14/12/2026، «تعوّضها» ثمّ «إيه، ابدا»): الفريق يقبل صفحة مزوّد وينشرها بالتجربة —
 * الحساب يتفعّل كان مازال يستنّى، والتجربة تبدا اليوم (start_partner_trial)، بلا فاتورة. مرّة وحدة، قبل أيّ باك.
 * من «اقبل الباك» في ملفّ الشركة، ولّا من طلب التجربة في «الاشتراكات».
 */
export async function startTrialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.subscribe')
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))
  // back to the screen it came from (the partner file or the requests list), never elsewhere
  const asked = str(form, 'back')
  const back = asked.startsWith(`/${locale}/admin/`) && !asked.includes('//') ? asked : `/${locale}/admin/fournisseurs/${supplierId}`
  const [path, hash] = back.split('#')
  const fail = (code: string): string => `${withFlash(path, 'err', code)}${hash ? `#${hash}` : ''}`
  if (ownCompany(actor, supplierId)) redirect(fail('own_company'))

  const [{ data: supplier }, subs, settings, { data: trialPack }] = await Promise.all([
    sb().from('suppliers').select('id, status, trade').eq('id', supplierId).maybeSingle(),
    getSubscriptions(supplierId),
    getPackSettings(),
    sb().from('packs').select('code').in('code', TRIAL_PACKS).eq('is_trial', true),
  ])
  if (!supplier) redirect(fail('not_found'))
  const trialCode = trialPackFor(supplier.trade as string)
  if (supplier.status !== 'pending' && supplier.status !== 'active') redirect(fail('partner_inactive'))
  if (supplier.status === 'pending' && !actor.permissions.has('suppliers.approve')) redirect(fail('partner_inactive'))
  // everything checked before the account opens: no account opened on a trial that cannot start
  if (!(trialPack ?? []).some((x) => x.code === trialCode) || settings.trial_months < 1) redirect(fail('trial_off'))
  if (!trialEligible(supplier.trade as string, [], settings.trial_months)) redirect(fail('trial_trade'))
  if (!trialEligible(supplier.trade as string, subs, settings.trial_months)) redirect(fail('trial_used'))

  const activated = supplier.status === 'pending'
  if (activated) {
    const { error } = await sb().from('suppliers').update({ status: 'active' }).eq('id', supplierId).eq('status', 'pending')
    if (error) redirect(fail('generic'))
    await audit(actor, 'supplier.activate', 'supplier', supplierId, { before: { status: 'pending' }, after: { status: 'active' } })
  }
  const today = todayIso()
  const { data: subId, error } = await sb().rpc('start_partner_trial', { p_supplier: supplierId, p_start: today, p_actor: actor.userId })
  if (error || !subId) {
    const message = error?.message ?? ''
    redirect(fail(/only before any pack|one_trial|duplicate key/.test(message) ? 'trial_used' : /not offered to this trade/.test(message) ? 'trial_trade' : /trial is off|pack missing/.test(message) ? 'trial_off' : /must be active/.test(message) ? 'partner_inactive' : 'generic'))
  }
  await sb().from('suppliers').update({ requested_pack: null, pack_requested_at: null, requested_period: null, requested_payment: null }).eq('id', supplierId)
  await audit(actor, 'pack.trial', 'supplier', supplierId, { after: { pack: trialCode, starts_on: today, months: settings.trial_months, subscription: subId, activated } })
  // the partner's bell («تحلّ اشتراكك: تجربة 3 شهور») rings from the subscriptions trigger, as for any pack
  revalidatePublic(`/${locale}/admin/abonnements`)
  revalidatePublic(`/${locale}/admin/fournisseurs/${supplierId}`)
  revalidatePublic(`/${locale}/partenaires`)
  redirect(`${withFlash(path, 'ok', 'trial_started')}${hash ? `#${hash}` : ''}`)
}
