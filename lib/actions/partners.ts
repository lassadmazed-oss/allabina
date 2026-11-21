'use server'

import { after } from 'next/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { getSession, requireStaff, requireSupplier } from '@/lib/auth'
import { isPaymentMethod } from '@/lib/budget'
import { normalizePhone } from '@/lib/citizens'
import { parseDecimal } from '@/lib/format'
import { isEmail } from '@/lib/email-core'
import { emailPackRequested, emailPackSubscribed, emailPartnerReminder, emailTest, teamAddress, type SendOutcome } from '@/lib/emails'
import { isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { getPackSettings, getRunningPack, getSubscriptions } from '@/lib/partner-queries'
import { LOAN_YEARS, cleanSpecialties, cleanTrades, isTrade, leadKindOf, packCodeOf, packFits, photoAllowance, refFromSlug, renewalOf } from '@/lib/partners'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { flushNotificationEmails } from '@/lib/notify-emails'

/**
 * الشركاء والباكات — المرحلة 1 (وجهة صاحب المشروع، 18/11/2026).
 *
 * ثلاثة أصحاب عمليات:
 *   · الإدارة (suppliers.manage): الباكات وأثمانها، الاشتراك، الفاتورة وخلاصها باليد.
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
const rate = (form: FormData, key: string): number | null => {
  const n = parseDecimal(str(form, key) || '0')
  return n === null || n < 0 || n > 100 ? null : n
}

// ───────────────────────────────────────────────── الإدارة: الباكات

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
  const actor = await requireStaff(locale, 'suppliers.manage')
  const page = `/${locale}/admin/packs`

  const code = str(form, 'code')
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const price = parseDecimal(str(form, 'monthly_price'))
  const photos = whole(form, 'max_photos', 0, 500)
  const articles = whole(form, 'max_articles', 0, 5000)
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (price === null || price < 0 || price > 100_000) redirect(withFlash(page, 'err', 'amount_invalid'))
  if (photos === null || articles === null) redirect(withFlash(page, 'err', 'quantity_invalid'))

  const { data: before } = await sb().from('packs').select('code, monthly_price, max_photos, max_articles, is_free, is_active, trades').eq('code', code).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))

  const payload = {
    name_ar: nameAr.slice(0, 60),
    name_fr: nameFr.slice(0, 60),
    // المستوى المجّاني مجّاني: ثمنه لا يُكتب، ولا بانيير له (البانيير ميزة من يشري باكاً)
    monthly_price: before.is_free ? 0 : price,
    has_banner: before.is_free ? false : str(form, 'has_banner') === 'on',
    trades: cleanTrades(form.getAll('trades').map((v) => String(v))),
    max_photos: photos,
    max_articles: articles,
    shows_phone: str(form, 'shows_phone') === 'on',
    featured: str(form, 'featured') === 'on',
    is_active: str(form, 'is_active') === 'on',
    updated_by: actor.userId,
    updated_at: new Date().toISOString(),
  }
  const { error } = await sb().from('packs').update(payload).eq('code', code)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await resortPacks()
  await audit(actor, 'pack.update', 'pack', null, { before, after: { code, ...payload } })
  revalidatePath(page)
  revalidatePath(`/${locale}/packs`)
  revalidatePath(`/${locale}/partenaires`)
  redirect(withFlash(page, 'ok', 'saved'))
}

/**
 * مستوى جديد — «باك أرخص للحرفي الصغير، أو أكبر للشركات الكبيرة»: اسمه، ثمنه وحدوده يكتبها
 * صاحب المشروع هنا. رمزه من اسمه الفرنسي، ويُرتَّب بعد الموجود. لا مستوى مجّاني ثانٍ من هنا.
 */
export async function createPackAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const page = `/${locale}/admin/packs`
  const fail = (code: string): string => `${withFlash(page, 'err', code)}#nouveau-pack`

  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const price = parseDecimal(str(form, 'monthly_price'))
  const photos = whole(form, 'max_photos', 0, 500)
  const articles = whole(form, 'max_articles', 0, 5000)
  if (nameAr.length < 2 || nameFr.length < 2) redirect(fail('name_required'))
  if (price === null || price <= 0 || price > 100_000) redirect(fail('amount_invalid'))
  if (photos === null || articles === null) redirect(fail('quantity_invalid'))
  const code = packCodeOf(nameFr)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(code)) redirect(fail('name_required'))

  const { data: existing } = await sb().from('packs').select('code, sort')
  const rows = (existing ?? []) as { code: string; sort: number }[]
  if (rows.some((r) => r.code === code)) redirect(fail('pack_exists'))

  const payload = {
    code,
    name_ar: nameAr.slice(0, 60),
    name_fr: nameFr.slice(0, 60),
    monthly_price: price,
    max_photos: photos,
    max_articles: articles,
    shows_phone: str(form, 'shows_phone') === 'on',
    featured: str(form, 'featured') === 'on',
    is_active: str(form, 'is_active') === 'on',
    has_banner: str(form, 'has_banner') === 'on',
    trades: cleanTrades(form.getAll('trades').map((v) => String(v))),
    sort: rows.reduce((max, r) => Math.max(max, r.sort), 0) + 1,
    updated_by: actor.userId,
  }
  const { error } = await sb().from('packs').insert(payload)
  if (error) redirect(fail('generic'))

  await resortPacks()
  await audit(actor, 'pack.create', 'pack', null, { after: payload })
  revalidatePath(page)
  revalidatePath(`/${locale}/packs`)
  redirect(withFlash(page, 'ok', 'pack_created'))
}

/** عرض الانطلاق، نسبة الأداء على الفاتورة، وما يُكتب عليها عن البائع */
export async function savePackSettingsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const page = `/${locale}/admin/packs`

  const slots = whole(form, 'launch_slots', 0, 100000)
  const discount = rate(form, 'launch_discount_rate')
  const months = whole(form, 'launch_months', 0, 36)
  const vat = rate(form, 'vat_rate')
  const annual = rate(form, 'annual_discount_rate')
  const notice = whole(form, 'renewal_notice_days', 1, 120)
  if (slots === null || months === null || notice === null) redirect(withFlash(page, 'err', 'quantity_invalid'))
  if (discount === null || vat === null || annual === null) redirect(withFlash(page, 'err', 'rate_invalid'))
  // بريد الفريق: فارغ أو عنوان صالح
  const teamEmail = str(form, 'team_email').toLowerCase()
  if (teamEmail && !isEmail(teamEmail)) redirect(withFlash(page, 'err', 'email_invalid'))

  const payload = {
    launch_slots: slots,
    launch_discount_rate: discount,
    launch_months: months,
    vat_rate: vat,
    annual_discount_rate: annual,
    renewal_notice_days: notice,
    emails_enabled: str(form, 'emails_enabled') === 'on',
    team_email: teamEmail || null,
    seller_name: opt(form, 'seller_name'),
    seller_tax_id: opt(form, 'seller_tax_id'),
    seller_address: opt(form, 'seller_address'),
    updated_by: actor.userId,
    updated_at: new Date().toISOString(),
  }
  const { error } = await sb().from('pack_settings').update(payload).eq('id', true)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'pack.settings', 'pack', null, { after: payload })
  revalidatePath(page)
  revalidatePath(`/${locale}/packs`)
  redirect(withFlash(page, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── الإدارة: الاشتراك والفاتورة

/** اشتراكٌ وفاتورته في عملية واحدة (القاعدة: subscribe_partner). الفاتورة تُفتح بعدها لتُطبع. */
export async function subscribePartnerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))
  const page = `/${locale}/admin/fournisseurs/${supplierId}`

  const pack = str(form, 'pack_code')
  const start = str(form, 'starts_on') || todayIso()
  const months = whole(form, 'months', 1, 36)
  if (!pack) redirect(withFlash(page, 'err', 'pack_required'))
  if (!DATE.test(start)) redirect(withFlash(page, 'err', 'date_bad'))
  if (months === null) redirect(withFlash(page, 'err', 'quantity_invalid'))

  const { data, error } = await sb().rpc('subscribe_partner', { p_supplier: supplierId, p_pack: pack, p_start: start, p_months: months, p_actor: actor.userId })
  if (error || !data) {
    const message = error?.message ?? ''
    const code = /overlaps/.test(message)
      ? 'pack_overlap'
      : /must be active/.test(message)
        ? 'partner_inactive'
        : /not offered to this trade/.test(message)
          ? 'pack_trade'
          : /pack not found|free level/.test(message)
            ? 'pack_required'
            : 'generic'
    redirect(withFlash(page, 'err', code))
  }
  // الطلب الذي كتبه الشريك من فضائه أُجيب
  await sb().from('suppliers').update({ requested_pack: null, pack_requested_at: null }).eq('id', supplierId)

  await audit(actor, 'pack.subscribe', 'supplier', supplierId, { after: { pack, starts_on: start, months, invoice: String(data) } })
  // ملخّص الاشتراك وفاتورته بالإيميل: الباك، المدّة، المبالغ الثلاثة، و«الخلاص خارج المنصّة»
  await emailPackSubscribed(String(data), actor.userId)
  revalidatePath(page)
  revalidatePath(`/${locale}/partenaires`)
  redirect(withFlash(`/${locale}/admin/packs/factures/${String(data)}`, 'ok', 'pack_subscribed'))
}

/** إيقاف اشتراك بسبب. فاتورته إن لم تُخلَّص تُلغى معه؛ المخلَّصة تبقى. */
export async function cancelSubscriptionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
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
  revalidatePath(page)
  revalidatePath(`/${locale}/partenaires`)
  redirect(withFlash(page, 'ok', 'cancelled'))
}

/** الخلاص يُسجَّل باليد: التاريخ والطريقة. لا مال يمرّ بالمنصّة. */
export async function markPackInvoicePaidAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const id = str(form, 'invoice_id')
  if (!isUuid(id)) redirect(withFlash(`/${locale}/admin/packs`, 'err', 'not_found'))
  const page = `/${locale}/admin/packs/factures/${id}`

  const paidOn = str(form, 'paid_on') || todayIso()
  const method = str(form, 'payment_method')
  if (!DATE.test(paidOn) || paidOn > todayIso()) redirect(withFlash(page, 'err', 'date_bad'))
  if (!isPaymentMethod(method)) redirect(withFlash(page, 'err', 'method_required'))

  const { data: invoice } = await sb().from('pack_invoices').select('id, ref, status, supplier_id, amount_ttc').eq('id', id).maybeSingle()
  if (!invoice) redirect(withFlash(`/${locale}/admin/packs`, 'err', 'not_found'))
  if (invoice.status !== 'issued') redirect(withFlash(page, 'err', 'invoice_closed'))

  const { error } = await sb()
    .from('pack_invoices')
    .update({ status: 'paid', paid_on: paidOn, payment_method: method, payment_note: opt(form, 'payment_note'), paid_by: actor.userId })
    .eq('id', id)
    .eq('status', 'issued')
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'pack.invoice_paid', 'supplier', invoice.supplier_id, { after: { ref: invoice.ref, paid_on: paidOn, method, amount_ttc: Number(invoice.amount_ttc) } })
  revalidatePath(page)
  revalidatePath(`/${locale}/admin/packs`)
  redirect(withFlash(page, 'ok', 'invoice_paid'))
}

export async function cancelPackInvoiceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const id = str(form, 'invoice_id')
  const reason = str(form, 'reason')
  if (!isUuid(id)) redirect(withFlash(`/${locale}/admin/packs`, 'err', 'not_found'))
  const page = `/${locale}/admin/packs/factures/${id}`
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data: invoice } = await sb().from('pack_invoices').select('id, ref, status, supplier_id').eq('id', id).maybeSingle()
  if (!invoice) redirect(withFlash(`/${locale}/admin/packs`, 'err', 'not_found'))
  if (invoice.status !== 'issued') redirect(withFlash(page, 'err', 'invoice_closed'))

  const { error } = await sb().from('pack_invoices').update({ status: 'cancelled', cancelled_at: new Date().toISOString(), cancel_reason: reason.slice(0, 300) }).eq('id', id).eq('status', 'issued')
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'pack.invoice_cancel', 'supplier', invoice.supplier_id, { after: { ref: invoice.ref }, note: reason })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'cancelled'))
}

/**
 * المتابعة — «باش ما نضيّعو حدّ»: الفريق يكتب ما صار بعد كلّ اتّصال بشريك (ردّ، وعد، رفض…)،
 * فيعرف من يأتي بعده من كُلّم ومتى. سطرٌ يُضاف ولا يُمحى.
 */
export async function addPartnerFollowupAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(`/${locale}/admin/packs`, 'err', 'not_found'))
  // من أين كُتبت: لوحة المتابعة أو ورقة الشريك — لا عنوان آخر يُقبل
  const fromBoard = str(form, 'from') === 'packs'
  const page = fromBoard ? `/${locale}/admin/packs` : `/${locale}/admin/fournisseurs/${supplierId}`
  const anchor = fromBoard ? '#suivi' : '#pack'

  const note = str(form, 'note')
  if (note.length < 2) redirect(`${withFlash(page, 'err', 'followup_note')}${anchor}`)
  const { data: supplier } = await sb().from('suppliers').select('id').eq('id', supplierId).maybeSingle()
  if (!supplier) redirect(withFlash(`/${locale}/admin/packs`, 'err', 'not_found'))

  const { error } = await sb().from('partner_followups').insert({ supplier_id: supplierId, note: note.slice(0, 500), created_by: actor.userId })
  if (error) redirect(`${withFlash(page, 'err', 'generic')}${anchor}`)

  await audit(actor, 'partner.followup', 'supplier', supplierId, { note: note.slice(0, 500) })
  revalidatePath(`/${locale}/admin/packs`)
  revalidatePath(`/${locale}/admin/fournisseurs/${supplierId}`)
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
  const actor = await requireStaff(locale, 'suppliers.manage')
  const page = `/${locale}/admin/packs`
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
  revalidatePath(page)
  redirect(emailFlash(page, outcome, '#suivi'))
}

/** رسالة تجربة إلى بريد الفريق: بعد تهيئة المزوّد، «هل الإيميل يخدم؟» بضغطة */
export async function sendTestEmailAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const page = `/${locale}/admin/packs`
  if (!(await teamAddress())) redirect(`${withFlash(page, 'err', 'team_email_required')}#emails`)

  const outcome = await emailTest(actor.userId)
  await audit(actor, 'partner.email', 'pack', null, { after: { kind: 'team.test', outcome } })
  revalidatePath(page)
  redirect(emailFlash(page, outcome, '#emails'))
}

/** مهنة الشريك من لوحة الإدارة (هو يكتبها عند التسجيل ويبدّلها من فضائه) */
export async function setPartnerTradeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const supplierId = str(form, 'supplier_id')
  const trade = str(form, 'trade')
  if (!isUuid(supplierId)) redirect(withFlash(`/${locale}/admin/fournisseurs`, 'err', 'not_found'))
  const page = `/${locale}/admin/fournisseurs/${supplierId}`
  if (!isTrade(trade)) redirect(withFlash(page, 'err', 'trade_required'))

  const { error } = await sb().from('suppliers').update({ trade }).eq('id', supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'partner.trade', 'supplier', supplierId, { after: { trade } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── الشريك: صفحته وصوره

export async function savePartnerProfileAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`

  const trade = str(form, 'trade')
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

  const { error } = await sb()
    .from('suppliers')
    .update({ trade, website: website || null, presentation: opt(form, 'presentation')?.slice(0, 1500) ?? null, ...craft })
    .eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'partner.profile', 'supplier', session.supplierId)
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** صورة من أعمال الشريك. العدد محدود بباكه؛ بلا باك يحضّر صفحته بعدد قليل. */
export async function uploadPartnerPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`

  const [pack, { count }] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).is('article_id', null).eq('is_logo', false),
  ])
  if ((count ?? 0) >= photoAllowance(pack)) redirect(withFlash(page, 'err', 'photo_limit'))

  const stored = await storeUpload('partner', fileOf(form, 'photo'))
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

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
    redirect(withFlash(page, 'err', 'generic'))
  }
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'photo_added'))
}

export async function removePartnerPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  const id = str(form, 'media_id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  // صورته هو: المعرّف يُقرن بشركة الجلسة في نفس الطلب
  const { data: media } = await sb().from('partner_media').select('id, storage_path').eq('id', id).eq('supplier_id', session.supplierId).maybeSingle()
  if (!media) redirect(withFlash(page, 'err', 'not_found'))
  const { error } = await sb().from('partner_media').delete().eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await removeStored('partner', media.storage_path)
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}

/** شعار الشريك: صورة واحدة، خارج معرض أعماله وخارج عدد صور باكه. الجديد يعوّض القديم. */
export async function uploadPartnerLogoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`

  const stored = await storeUpload('partner', fileOf(form, 'logo'))
  if (!stored.ok) redirect(`${withFlash(page, 'err', stored.error)}#logo`)
  const { data: old } = await sb().from('partner_media').select('id, storage_path').eq('supplier_id', session.supplierId).eq('is_logo', true).maybeSingle()
  if (old) await sb().from('partner_media').delete().eq('id', old.id).eq('supplier_id', session.supplierId)

  const { error } = await sb().from('partner_media').insert({ supplier_id: session.supplierId, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, is_logo: true, sort: 0 })
  if (error) {
    await removeStored('partner', stored.file.path)
    redirect(`${withFlash(page, 'err', 'generic')}#logo`)
  }
  if (old) await removeStored('partner', old.storage_path as string)

  await audit(session, 'partner.logo', 'supplier', session.supplierId)
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'logo_saved')}#logo`)
}

export async function removePartnerLogoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`

  const { data: logo } = await sb().from('partner_media').select('id, storage_path').eq('supplier_id', session.supplierId).eq('is_logo', true).maybeSingle()
  if (!logo) redirect(`${page}#logo`)
  const { error } = await sb().from('partner_media').delete().eq('id', logo.id).eq('supplier_id', session.supplierId)
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#logo`)
  await removeStored('partner', logo.storage_path as string)
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'deleted')}#logo`)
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
    revalidatePath(page)
    redirect(`${withFlash(page, 'ok', 'slogan_removed')}#banniere`)
  }
  if (text.length < 3 || text.length > 80) redirect(`${withFlash(page, 'err', 'slogan_invalid')}#banniere`)

  const { error } = await sb().from('suppliers').update({ banner_text: text, banner_status: 'pending', banner_refuse_reason: null }).eq('id', session.supplierId)
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#banniere`)
  await audit(session, 'partner.slogan', 'supplier', session.supplierId, { after: { banner_text: text } })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'slogan_sent')}#banniere`)
}

/** الفريق يصادق على جملة بانيير أو يرفضها بسبب. لا شيء يظهر للعموم قبل المصادقة. */
export async function decideBannerSloganAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.manage')
  const page = `/${locale}/admin/packs`
  const supplierId = str(form, 'supplier_id')
  const publish = str(form, 'decision') === 'publish'
  const reason = str(form, 'reason')
  if (!isUuid(supplierId)) redirect(withFlash(page, 'err', 'not_found'))
  if (!publish && reason.length < 3) redirect(`${withFlash(page, 'err', 'reason_required')}#bannieres`)

  const { data: before } = await sb().from('suppliers').select('id, banner_text, banner_status').eq('id', supplierId).maybeSingle()
  if (!before || before.banner_status !== 'pending') redirect(`${withFlash(page, 'err', 'not_found')}#bannieres`)

  const { error } = await sb()
    .from('suppliers')
    .update({ banner_status: publish ? 'published' : 'refused', banner_refuse_reason: publish ? null : reason.slice(0, 200) })
    .eq('id', supplierId)
    .eq('banner_status', 'pending')
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#bannieres`)

  await audit(actor, 'partner.slogan_decide', 'supplier', supplierId, { before: { banner_text: before.banner_text }, after: { status: publish ? 'published' : 'refused' }, note: publish ? undefined : reason })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'slogan_decided')}#bannieres`)
}

/** الشريك يطلب باكاً: الفريق يتّصل به، يفوتر، ثمّ يفعّل. لا دفع من هنا. */
export async function requestPackAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/abonnement`
  const pack = str(form, 'pack_code')

  const [{ data: row }, { data: me }] = await Promise.all([
    sb().from('packs').select('code, is_free, trades').eq('code', pack).eq('is_active', true).maybeSingle(),
    sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(),
  ])
  // المجّاني لا يُطلب: يُعطى بلا طلب متى كان مشغَّلاً
  if (!row || row.is_free) redirect(withFlash(page, 'err', 'pack_required'))
  if (!packFits({ trades: (row.trades as string[] | null) ?? null }, (me?.trade as string | undefined) ?? null)) redirect(withFlash(page, 'err', 'pack_trade'))
  const { error } = await sb().from('suppliers').update({ requested_pack: pack, pack_requested_at: new Date().toISOString() }).eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'pack.request', 'supplier', session.supplierId, { after: { pack } })
  // وصلٌ للشريك بملخّص طلبه، وتنبيهٌ للفريق ليتّصل به
  await emailPackRequested(session.supplierId, pack)
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'pack_requested'))
}

export async function markLeadsSeenAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/contacts`
  await sb().from('partner_leads').update({ status: 'seen' }).eq('supplier_id', session.supplierId).eq('status', 'new')
  revalidatePath(page)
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

  const articleId = str(form, 'article_id')
  const session = await getSession()
  const { error } = await sb().from('partner_leads').insert({
    supplier_id: partner.supplier_id,
    citizen_id: session?.kind === 'citizen' ? session.citizenId : null,
    article_id: isUuid(articleId) ? articleId : null,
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
