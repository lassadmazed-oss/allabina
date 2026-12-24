'use server'

import { afterAnswer } from '@/lib/after-answer'
import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { ownCompany, requireStaff } from '@/lib/auth'
import { isEmailAddress, isUuid, opt, str, withFlash } from '@/lib/form'
import { partnerFrenchFrom } from '@/lib/french-text'
import { toLocale } from '@/lib/i18n'
import { confirmPartnerAccount } from '@/lib/partner-confirm'
import { removeZone, replaceCategories, saveZone } from '@/lib/supplier-scope'
import { sb } from '@/lib/supabase'
import { emailPartnerActivated } from '@/lib/emails'
import { notifyUser } from '@/lib/notify-user'
import { partnerRejectedPayload } from '@/lib/notifications'
import { parsePin } from '@/lib/shuraka'
import { emailUserCode } from '@/lib/reset-flow'
import { resetAccountOf } from '@/lib/reset-accounts'
import { isEmail } from '@/lib/email-core'
import { maskEmail, normalizeEmail, sameEmail } from '@/lib/password-reset'

/** المزوّدون من جهة الإدارة — كرّاس الشروط §4.1 */


export async function saveSupplierAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.file')
  const base = `/${locale}/admin/fournisseurs`

  const id = str(form, 'id')
  const page = id ? `${base}/${id}` : base
  const company = str(form, 'company_name')
  const email = str(form, 'email').toLowerCase()
  if (company.length < 2) redirect(withFlash(page, 'err', 'company_required'))
  if (email && !isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))

  const payload = {
    company_name: company,
    tax_id: opt(form, 'tax_id'),
    presentation: opt(form, 'presentation'),
    contact_name: opt(form, 'contact_name'),
    phone: opt(form, 'phone'),
    email: email || null,
    address: opt(form, 'address'),
    governorate_code: opt(form, 'governorate_code'),
    payment_terms: opt(form, 'payment_terms'),
    // الفريق يصلّح النسخة الفرنسية من بطاقة المزوّد (النموذج المختصر ما فيهوش)
    ...partnerFrenchFrom(form),
  }

  if (id) {
    if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
    const { data: before } = await sb().from('suppliers').select('*').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(base, 'err', 'not_found'))
    const { error } = await sb().from('suppliers').update(payload).eq('id', id)
    if (error) redirect(withFlash(page, 'err', 'generic'))
    await audit(actor, 'supplier.update', 'supplier', id, { before, after: payload })
    revalidatePublic(base)
    redirect(withFlash(page, 'ok', 'saved'))
  }

  // مزوّدٌ تضيفه الإدارة بنفسها يدخل مفعَّلاً: هي من تشهد له
  const { data, error } = await sb()
    .from('suppliers')
    .insert({ ...payload, status: 'active' })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(base, 'err', 'generic'))

  await audit(actor, 'supplier.create', 'supplier', data.id, { after: { ref: data.ref, ...payload } })
  revalidatePublic(base)
  redirect(withFlash(`${base}/${data.id}`, 'ok', 'created'))
}

/** نصّ اختياري بين حدّين: فارغ = null، خارج الحدّين = غلطة */
function bounded(form: FormData, key: string, min: number, max: number): string | null | 'invalid' {
  const v = str(form, key).replace(/\s+/g, ' ').trim()
  if (!v) return null
  return v.length < min || v.length > max ? 'invalid' : v
}

/**
 * «شركاء اللّبنة» (05/12/2026، قرارو: «الإدارة برك»): الامتياز لحرفاء اللّبنة وعد من الشركة — الفريق يكتبو كي
 * يتّفق عليه، والشريك ما يكتبوش في «فضائي». والدبّوس على الخريطة: الشريك يحطّو في «فضائي» والفريق يصلّحو هنا.
 * الشرح بلا سطر قصير ما يتقبلش (البطاقة والفلتر يخدمو بالسطر).
 */
export async function saveSupplierShowcaseAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.file')
  const base = `/${locale}/admin/fournisseurs`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${id}`

  const label = bounded(form, 'perk_label', 2, 60)
  const text = bounded(form, 'perk_text', 2, 400)
  const labelFr = bounded(form, 'perk_label_fr', 2, 60)
  const textFr = bounded(form, 'perk_text_fr', 2, 400)
  if ([label, text, labelFr, textFr].includes('invalid') || (!label && (text || labelFr || textFr))) {
    redirect(withFlash(page, 'err', 'perk_invalid'))
  }
  const pin = parsePin(str(form, 'lat'), str(form, 'lng'))
  if (pin === 'invalid') redirect(withFlash(page, 'err', 'pin_invalid'))

  const payload = {
    perk_label: label as string | null,
    perk_text: text as string | null,
    perk_label_fr: labelFr as string | null,
    perk_text_fr: textFr as string | null,
    lat: pin?.lat ?? null,
    lng: pin?.lng ?? null,
  }
  const { data: before } = await sb().from('suppliers').select('perk_label, perk_text, perk_label_fr, perk_text_fr, lat, lng').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))
  const { error } = await sb().from('suppliers').update(payload).eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'supplier.showcase', 'supplier', id, { before, after: payload })
  revalidatePublic(base)
  redirect(withFlash(page, 'ok', 'saved'))
}

export async function setSupplierStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.approve')
  const base = `/${locale}/admin/fournisseurs`
  const id = str(form, 'id')
  const to = str(form, 'to')
  if (!isUuid(id) || (to !== 'active' && to !== 'suspended')) redirect(withFlash(base, 'err', 'not_found'))
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, id)) redirect(withFlash(`${base}/${id}`, 'err', 'own_company'))

  const { data: before } = await sb().from('suppliers').select('id, status, deleted_at').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))
  // في السلّة (09/12/2026): يرجع من «المحذوفات» برك، باش ما يتفعّلش وهو مخبّي
  if (before.deleted_at) redirect(withFlash(`${base}/${id}`, 'err', 'partner_in_trash'))

  // «ما اتقبلش» ثمّ تفعّل: السبب يتمحى من فضاءو
  const { error } = await sb()
    .from('suppliers')
    .update(before.status === 'rejected' ? { status: to, rejection_reason: null, rejected_at: null } : { status: to })
    .eq('id', id)
  if (error) redirect(withFlash(`${base}/${id}`, 'err', 'generic'))

  await audit(actor, to === 'active' ? 'supplier.activate' : 'supplier.suspend', 'supplier', id, {
    before: { status: before.status },
    after: { status: to },
  })
  // الفريق يفعّل بعد ما كلّمو: إيميلو يتأكّد زادة، وإلّا حساب مفعَّل ما يدخلش (تأكيد الإيميل، 24/11/2026)
  if (to === 'active') await confirmPartnerAccount(id, { welcome: false })
  // أوّل تفعيل: ميلٌ يقول له ما الباقي ليظهر. إعادة تفعيل بعد إيقاف لا تُراسَل (مرّة واحدة لكلّ شريك)
  if (to === 'active' && before.status === 'pending') afterAnswer('partner-activated', () => emailPartnerActivated(id, actor.userId))
  revalidatePublic(base)
  redirect(withFlash(`${base}/${id}`, 'ok', to === 'active' ? 'supplier_activated' : 'supplier_suspended'))
}

/**
 * «ما تقبلش» — الشركاء على طريقة مزاد، الجزء الرابع (03/12/2026، «Non retenues»): طلب شركة ينتظر يترفض بسبب
 * مكتوب (300 حرف)، يقراه الشريك في فضاءو مع «صلّحت، عاود ابعث». الصفحة والقطع ما تبانش للعموم (موش «مفعَّل»).
 */
export async function rejectSupplierAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.approve')
  const base = `/${locale}/admin/fournisseurs`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  if (ownCompany(actor, id)) redirect(withFlash(`${base}/${id}`, 'err', 'own_company'))
  const reason = str(form, 'reason').slice(0, 300)
  if (reason.length < 3) redirect(withFlash(`${base}/${id}#reject`, 'err', 'reject_reason_required'))

  const { data: done, error } = await sb()
    .from('suppliers')
    .update({ status: 'rejected', rejection_reason: reason, rejected_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id, ref, company_name, user_id')
    .maybeSingle()
  if (error) redirect(withFlash(`${base}/${id}`, 'err', 'generic'))
  if (!done) redirect(withFlash(`${base}/${id}`, 'err', 'not_found'))

  await audit(actor, 'supplier.reject', 'supplier', id, { before: { status: 'pending' }, after: { status: 'rejected', reason } })
  // «اعمل إشعار للشريك كي يترفض طلبو» (03/12/2026): الجرس عندو، بالسبب، ويحلّ فضاءو اللي فيه «صلّح وعاود ابعث».
  // التريغر متاع الحالة يبعث كان «تفعّل / توقّف»، ما يتعاودش الإشعار.
  if (done.user_id) {
    await notifyUser(done.user_id as string, 'partner_status', partnerRejectedPayload(done.ref as string | null, done.company_name as string | null, reason), '/fournisseur')
  }
  revalidatePublic(base)
  redirect(withFlash(`${base}?status=rejected`, 'ok', 'supplier_rejected'))
}

export async function verifySupplierAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.approve')
  const base = `/${locale}/admin/fournisseurs`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, id)) redirect(withFlash(`${base}/${id}`, 'err', 'own_company'))

  const { error } = await sb()
    .from('suppliers')
    .update({ coordinates_verified_at: new Date().toISOString(), coordinates_verified_by: actor.userId })
    .eq('id', id)
  if (error) redirect(withFlash(`${base}/${id}`, 'err', 'generic'))

  await audit(actor, 'supplier.verify', 'supplier', id)
  revalidatePublic(base)
  redirect(withFlash(`${base}/${id}`, 'ok', 'supplier_verified'))
}

/**
 * «شريك اللَّبنة» (Saif 24/12/2026: «make sure they are in the top always and valorise them … even in the landing page»):
 * يثبّت الشريك في الفوق (pin=1) ولّا ينحّيه (pin=0). المثبّت يبان الأوّل في /partenaires، في القائمة بالفرز، في «شركاؤنا»
 * متاع الصفحة الأولى وفي «شركاء آخرين»، وبطاقتو بشريطة «✓ شريك اللَّبنة» (20270518090000_sharik_labina.sql).
 * بيدّ الفريق برك: الشريك ما يبدّلوش من فضاءو، وما يتنحّاش وحدو كيف «موثّق».
 */
export async function pinSupplierAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.approve')
  const base = `/${locale}/admin/fournisseurs`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  if (ownCompany(actor, id)) redirect(withFlash(`${base}/${id}`, 'err', 'own_company'))

  const pin = str(form, 'pin') === '1'
  const { error } = await sb()
    .from('suppliers')
    .update(pin ? { pinned_at: new Date().toISOString(), pinned_by: actor.userId } : { pinned_at: null, pinned_by: null })
    .eq('id', id)
  if (error) redirect(withFlash(`${base}/${id}`, 'err', 'generic'))

  await audit(actor, pin ? 'supplier.pin' : 'supplier.unpin', 'supplier', id)
  revalidatePublic(base)
  redirect(withFlash(`${base}/${id}`, 'ok', pin ? 'supplier_pinned' : 'supplier_unpinned'))
}

/**
 * استرجاع الدخول لشريك يدخل بالإيميل (المدير، 11/12/2026: «agent calls me», تكملة استرجاع كلمة السرّ #5): العون
 * يفتح ملفّ الشريك، يتثبّت من هويّته **بمكالمة على رقمه المسجّل** (نفس مبدأ emailResetCodeAction للحريف)، ثمّ يبعث
 * رمزاً على إيميل **مكتوب على حسابه** (الدخول أو ملفّ الشركة) بضغطة. القيود:
 * - يُطلب تثبّتٌ صريح بالتليفون (`confirmed`) قبل أيّ بعث — لا رمز يخرج بلا مكالمة.
 * - الرمز لا يمشي إلّا لعنوانٍ مكتوبٍ على الحساب نفسه (emailUserCode يرفض سواه): لا تحويل للدخول إلى بريد غريب.
 * - الرمز لا يراه العون، لا يُكتب في سجلّ الإيميلات (نسخة بلا أرقام)، ولا في التدقيق (العنوان مخفيّ الوسط).
 * الشريك بعدها يرجّع كلمته وحده في /client/mot-de-passe (redeemAccountCode، على حسابه نفسه).
 */
export async function issuePartnerCodeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.approve')
  const base = `/${locale}/admin/fournisseurs`
  const id = str(form, 'supplier_id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `/${locale}/admin/fournisseurs/${id}`

  const { data: supplier } = await sb().from('suppliers').select('id, user_id, phone').eq('id', id).maybeSingle()
  if (!supplier) redirect(withFlash(base, 'err', 'not_found'))
  // ملفّ بلا حساب: ما فماش دخول يُسترجَع
  if (!supplier.user_id) redirect(`${withFlash(page, 'err', 'no_account')}#account-reset`)
  // العون تثبّت من الشريك بالتليفون قبل أيّ بعث
  if (form.get('confirmed') !== 'on') redirect(`${withFlash(page, 'err', 'reset_confirm_call')}#account-reset`)

  const account = await resetAccountOf(supplier.user_id as string)
  if (!account) redirect(`${withFlash(page, 'err', 'no_account')}#account-reset`)
  const to = normalizeEmail(str(form, 'email'))
  if (!isEmail(to)) redirect(`${withFlash(page, 'err', 'email_invalid')}#account-reset`)
  // لا نبعث إلّا لعنوانٍ مكتوبٍ على الحساب (الدخول أو ملفّ الشركة): العنوان تبدّل من الشاشة، أو عنوان غريب
  if (!account.emails.some((e) => sameEmail(e, to))) redirect(`${withFlash(page, 'err', 'reset_email_changed')}#account-reset`)

  const outcome = await emailUserCode(account, to, 'phone')
  if (outcome !== 'sent') redirect(`${withFlash(page, 'err', 'email_not_sent')}#account-reset`)

  // طلب «نسيت» المعلّق على رقم الشركة يتسكّر
  if (supplier.phone) await sb().from('password_reset_requests').update({ status: 'handled', handled_by: actor.userId, handled_at: new Date().toISOString() }).eq('phone', supplier.phone).eq('status', 'pending')
  await audit(actor, 'supplier.reset_code_emailed', 'supplier', id, { after: { email: maskEmail(to) } })
  redirect(`${withFlash(page, 'ok', 'reset_code_emailed')}#account-reset`)
}

// ───────────────────────────────────────────────── الأصناف ومناطق التسليم (§4.1)

async function supplierPage(locale: string, id: string): Promise<string> {
  const base = `/${locale}/admin/fournisseurs`
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const { data } = await sb().from('suppliers').select('id').eq('id', id).maybeSingle()
  if (!data) redirect(withFlash(base, 'err', 'not_found'))
  return `${base}/${id}`
}

export async function setSupplierCategoriesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.file')
  const id = str(form, 'id')
  const page = await supplierPage(locale, id)

  const result = await replaceCategories(id, form)
  if (!result.ok) redirect(withFlash(page, 'err', result.error))

  await audit(actor, 'supplier.categories', 'supplier', id, { after: result.detail })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

export async function saveSupplierZoneAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.file')
  const id = str(form, 'id')
  const page = await supplierPage(locale, id)

  const result = await saveZone(id, form)
  if (!result.ok) redirect(withFlash(page, 'err', result.error))

  await audit(actor, 'supplier.zone_save', 'supplier', id, { after: result.detail })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'zone_saved'))
}

export async function removeSupplierZoneAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.file')
  const id = str(form, 'id')
  const page = await supplierPage(locale, id)

  const result = await removeZone(id, form)
  if (!result.ok) redirect(withFlash(page, 'err', result.error))

  await audit(actor, 'supplier.zone_remove', 'supplier', id, { before: result.detail })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'removed'))
}
