'use server'

import { randomBytes } from 'node:crypto'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireCitizen, requireStaff, requireSupplier } from '@/lib/auth'
import {
  CARD_PRICE_TTC,
  CARD_TOKEN_RE,
  CARD_USE_REPEAT_SECONDS,
  cardDiscountOf,
  cardRenewable,
  cardState,
  cardUseSplit,
  cardValidUntil,
  isCardStatus,
  isCardUseDecision,
  isGiftResult,
  packCardAllowance,
  packCardUntil,
  isRenewResult,
  parseCancelReason,
  parseCardDiscount,
  parseCardTerms,
  parseCardUseAmount,
  parseHolderName,
  parsePaidOn,
  renewalPeriod,
} from '@/lib/carte'
import { activeCardOf, cardById, cardByToken, getCardOpenFresh, latestCardOf } from '@/lib/carte-queries'
import { normalizePhone } from '@/lib/citizens'
import { getRunningPack } from '@/lib/partner-queries'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { notifyStaffExcept, notifyUser } from '@/lib/notify-user'
import { revalidatePublic } from '@/lib/revalidate'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { getVatRate } from '@/lib/vat-settings'

/**
 * «بطاقة اللّبنة» — القطعة الأولى (11/12/2026، «باهي ابدا بالقطعة الأولى»): الحريف يطلب البطاقة، الشريك يحدّد تخفيضو،
 * والفريق يصلّح التخفيض ويتبع الطلبات. حتّى طلب ما يتمحى؛ التخفيض الفارغ = الشريك ما يشاركش.
 * القطعة الثانية (نفس النهار، «ابدا بالقطعة الثانية»): الفريق يفعّل البطاقة كي يقبض الكاش، ويلغيها كي تكون غلطة.
 * القطعة الثالثة (نفس النهار، «باهي ابدا بالقطعة الثالثة»): الشريك يسجّل الشراء من صفحة الرمز، والحريف يأكّدو ولّا لا.
 * التجديد (نفس النهار، «باهي ابدا بتجديد البطاقة»): الحريف يطلب التجديد، والفريق يقبض الكاش ويمدّ نفس البطاقة عام.
 */

type CardFields = {
  card_discount: number | null
  card_terms: string | null
  card_terms_fr: string | null
}

/** النسبة والشرطين من الفورم. شرط بلا نسبة ما يتسجّلش (الشريك ما يشاركش) */
function readCard(form: FormData): CardFields | 'card_discount_invalid' | 'card_terms_invalid' {
  if (str(form, 'clear') === '1') return { card_discount: null, card_terms: null, card_terms_fr: null }
  const discount = parseCardDiscount(str(form, 'card_discount'))
  if (discount === 'invalid') return 'card_discount_invalid'
  const terms = parseCardTerms(str(form, 'card_terms'))
  const termsFr = parseCardTerms(str(form, 'card_terms_fr'))
  if (terms === 'invalid' || termsFr === 'invalid') return 'card_terms_invalid'
  return discount === null
    ? { card_discount: null, card_terms: null, card_terms_fr: null }
    : { card_discount: discount, card_terms: terms, card_terms_fr: termsFr }
}

/**
 * «ابعث الطلب» من /carte-labina/demande: الحريف المسجّل برك، بالاسم والرقم متاع ملفّو. طلب واحد مفتوح لكلّ حريف (القاعدة
 * تحرسها زادة): يعاود يبعث وعندو طلب مفتوح = يشوف «وصل» وما يتزادش سطر. الفريق يتبلّغ بالجرس، والحريف ما يوصلو حتّى
 * SMS ولا إيميل (الفريق يكلّمو).
 */
export async function requestCardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  // Saif 17/12/2026: البطاقة مخبّية — طلب جديد ما يتقبلش. اللي عندو بطاقة (صالحة ولّا وفات) يقعد يطلب التجديد
  if (!(await getCardOpenFresh()) && !(await latestCardOf(session.citizenId, tunisToday()))) redirect(`/${locale}/citoyen`)
  // من النافذة في «بطاقتي» (Saif 11/12/2026: الطلب يقعد في نفس الفضاء): يرجع لـ«بطاقتي» والجواب الفوق
  const fromSpace = str(form, 'from') === 'space'
  const page = fromSpace ? `/${locale}/citoyen/carte` : `/${locale}/carte-labina/demande`
  // الجواب فوق: الشاشة تتحلّ على «وصل طلبك»، موش في الوسط حيث كان الزرّ
  const done = withFlash(`${page}${fromSpace ? '#bq-mine' : '#bq-ask-done'}`, 'ok', 'card_requested')

  const { data: me } = await sb().from('citizens').select('full_name, phone').eq('id', session.citizenId).maybeSingle()
  if (!me) redirect(withFlash(page, 'err', 'generic'))
  const today = tunisToday()
  // عندو بطاقة صالحة: يشوفها (والتجديد من «بطاقتي»)، وما يتزادش طلب
  if (await activeCardOf(session.citizenId, today)) redirect(`/${locale}/citoyen/carte`)
  const { data: open } = await sb().from('card_requests').select('id').eq('citizen_id', session.citizenId).neq('status', 'closed').limit(1).maybeSingle()
  if (open) redirect(done)
  // التجديد: بطاقتو وفات (موش ملغاة) ← الطلب يجدّدها هي، بنفس الرقم، موش بطاقة جديدة
  const last = await latestCardOf(session.citizenId, today)
  const renews = last && cardRenewable(last, today) ? last.id : null

  const name = String(me.full_name).trim().slice(0, 120)
  const { data: row, error } = await sb()
    .from('card_requests')
    .insert({
      citizen_id: session.citizenId,
      full_name: name,
      phone: me.phone,
      locale,
      card_id: renews,
    })
    .select('id')
    .single()
  // نفس الحريف بعث مرّتين في نفس اللحظة: الثاني يلقى الأوّل
  if (error) redirect(error.code === '23505' ? done : withFlash(page, 'err', 'generic'))
  await notifyStaffExcept('citizens.requests', 'staff.card_request', renews ? { name, event: 'renewal' } : { name }, `/admin/cartes/${row.id}`, session.userId)
  redirect(done)
}

/**
 * «نحبّ نجدّد» من «بطاقتي» (التجديد، 11/12/2026): البطاقة متاعو توفى في الـ30 يوم ولّا وفات، وموش ملغاة. طلب في
 * card_requests يشير للبطاقة (card_id)؛ طلب مفتوح واحد لكلّ حريف (عندو واحد = «وصل»). الفريق يتبلّغ بالجرس، يكلّمو،
 * يقبض الكاش، ويجدّد. بلا SMS ولا إيميل.
 */
export async function requestCardRenewalAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/carte`
  const done = withFlash(`${page}#bq-renew`, 'ok', 'card_renewal_requested')
  const today = tunisToday()
  const card = await latestCardOf(session.citizenId, today)
  // ما عندوش بطاقة، ولّا ملغاة: بطاقة جديدة من صفحة الطلب
  if (!card || card.status === 'cancelled') redirect(`/${locale}/carte-labina/demande`)
  if (!cardRenewable(card, today)) redirect(withFlash(page, 'err', 'card_renew_not_yet'))
  const { data: open } = await sb().from('card_requests').select('id').eq('citizen_id', session.citizenId).neq('status', 'closed').limit(1).maybeSingle()
  if (open) redirect(done)
  const { data: me } = await sb().from('citizens').select('full_name, phone').eq('id', session.citizenId).maybeSingle()
  if (!me) redirect(withFlash(page, 'err', 'generic'))

  const name = String(me.full_name).trim().slice(0, 120)
  const { data: row, error } = await sb()
    .from('card_requests')
    .insert({
      citizen_id: session.citizenId,
      full_name: name,
      phone: me.phone,
      locale,
      card_id: card.id,
    })
    .select('id')
    .single()
  if (error) redirect(error.code === '23505' ? done : withFlash(page, 'err', 'generic'))
  await notifyStaffExcept('citizens.requests', 'staff.card_request', { name, event: 'renewal' }, `/admin/cartes/${row.id}`, session.userId)
  redirect(done)
}

/** الشريك يحدّد تخفيضو من فضاءو (/fournisseur/carte)، ولّا ينحّيه («نحّي التخفيض») */
export async function saveMyCardDiscountAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/carte`
  const card = readCard(form)
  if (typeof card === 'string') redirect(withFlash(page, 'err', card))

  const { data: before } = await sb().from('suppliers').select('card_discount, card_terms, card_terms_fr').eq('id', session.supplierId).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  const { error } = await sb()
    .from('suppliers')
    .update({ ...card, card_updated_at: new Date().toISOString() })
    .eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'supplier.card', 'supplier', session.supplierId, {
    before,
    after: card,
  })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', card.card_discount === null ? 'card_removed' : 'card_saved'))
}

/** الفريق يصلّح تخفيض شريك ولّا ينحّيه، من ملفّو («الامتياز والخريطة») */
export async function saveSupplierCardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.file')
  const base = `/${locale}/admin/fournisseurs`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${id}?open=showcase`
  const card = readCard(form)
  if (typeof card === 'string') redirect(withFlash(page, 'err', card))

  const { data: before } = await sb().from('suppliers').select('card_discount, card_terms, card_terms_fr').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))
  const { error } = await sb()
    .from('suppliers')
    .update({ ...card, card_updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'supplier.card', 'supplier', id, { before, after: card })
  revalidatePublic(base)
  redirect(withFlash(page, 'ok', card.card_discount === null ? 'card_removed' : 'card_saved'))
}

/** «كلّمناه» · «سكّر الطلب» · «رجّعو جديد» — للّي يتبعو المطالب. حتّى طلب ما يتمحى */
export async function setCardRequestStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'citizens.requests')
  const id = str(form, 'id')
  const status = str(form, 'status')
  const list = `/${locale}/admin/cartes`
  if (!isUuid(id)) redirect(list)
  const page = `${list}/${id}`
  if (!isCardStatus(status)) redirect(withFlash(page, 'err', 'generic'))
  const { data: before } = await sb().from('card_requests').select('status, citizen_id').eq('id', id).maybeSingle()
  if (!before) redirect(list)
  const { error } = await sb()
    .from('card_requests')
    .update({
      status,
      handled_by: session.userId,
      handled_at: new Date().toISOString(),
    })
    .eq('id', id)
  // «رجّعو جديد» وعندو طلب مفتوح آخر: القاعدة ترفض (طلب مفتوح واحد لكلّ حريف)
  if (error) redirect(withFlash(page, 'err', error.code === '23505' ? 'card_open_exists' : 'generic'))
  await audit(session, 'card_request.status', 'card_request', id, {
    before: { status: before.status },
    after: { status },
  })
  redirect(withFlash(page, 'ok', 'card_status'))
}

/**
 * «قبضنا 50 د كاش — فعّل البطاقة» (القطعة الثانية): من صفحة الطلب، كي يقبض الفريق الخلاص برك. البطاقة تاخذ رقم (LB-…)
 * وسرّ رمز QR، صالحة 12 شهر من نهار الخلاص، بالسوم ونسبة الأداء متاع نهارها؛ الطلب يتسكّر، والحريف يلقى إشعار في
 * الجرس (بلا SMS ولا إيميل). ضغطة ثانية على نفس الطلب = نفس البطاقة (request_id unique)؛ حريف عندو بطاقة صالحة = لا.
 */
export async function activateCardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'citizens.requests')
  const id = str(form, 'id')
  const list = `/${locale}/admin/cartes`
  if (!isUuid(id)) redirect(list)
  const page = `${list}/${id}`
  const issued = withFlash(`${page}#card-issued`, 'ok', 'card_activated')
  const name = parseHolderName(str(form, 'holder_name'))
  if (name === 'invalid') redirect(withFlash(page, 'err', 'card_name_invalid'))
  const today = tunisToday()
  const paidOn = parsePaidOn(str(form, 'paid_on'), today)
  if (paidOn === 'invalid') redirect(withFlash(page, 'err', 'card_paid_on_invalid'))

  const { data: req } = await sb().from('card_requests').select('id, citizen_id, locale').eq('id', id).maybeSingle()
  if (!req) redirect(list)
  if (!req.citizen_id) redirect(withFlash(page, 'err', 'generic'))
  const { data: already } = await sb().from('cards').select('id').eq('request_id', id).maybeSingle()
  if (already) redirect(issued)
  if (await activeCardOf(req.citizen_id, today)) redirect(withFlash(page, 'err', 'card_already_active'))

  const vatRate = await getVatRate()
  const validUntil = cardValidUntil(paidOn)
  const { data: card, error } = await sb()
    .from('cards')
    .insert({
      citizen_id: req.citizen_id,
      request_id: id,
      holder_name: name,
      locale: req.locale === 'fr' ? 'fr' : 'ar',
      token: randomBytes(12).toString('base64url'),
      price_ttc: CARD_PRICE_TTC,
      vat_percent: vatRate,
      pay_method: 'cash',
      paid_on: paidOn,
      valid_until: validUntil,
      received_by: session.userId,
    })
    .select('id, number')
    .single()
  // نفس الطلب تفعّل في نفس اللحظة (ضغطتين): الثانية تلقى الأولى
  if (error) redirect(error.code === '23505' ? issued : withFlash(page, 'err', 'generic'))

  await sb().from('card_requests').update({ status: 'closed', handled_by: session.userId, handled_at: new Date().toISOString() }).eq('id', id)
  await audit(session, 'card.activate', 'card', card.id, {
    after: { number: card.number, request: id, holder_name: name, paid_on: paidOn, valid_until: validUntil, price_ttc: CARD_PRICE_TTC, vat_percent: vatRate, pay_method: 'cash' },
  })
  const { data: citizen } = await sb().from('citizens').select('user_id').eq('id', req.citizen_id).maybeSingle()
  if (citizen?.user_id) await notifyUser(citizen.user_id as string, 'card_activated', { number: card.number, until: validUntil }, '/citoyen/carte')
  redirect(issued)
}

/**
 * «ألغي البطاقة» (القطعة الثانية): غلطة في الحريف ولّا الخلاص ما صارش. بسبب مكتوب؛ البطاقة تقعد «ملغاة» (ما تتمحاش)، صفحة
 * التحقّق تقول «ملغاة»، والحريف يشوفها ملغاة في «بطاقتي».
 */
export async function cancelCardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'citizens.requests')
  const id = str(form, 'id')
  const cardId = str(form, 'card')
  const list = `/${locale}/admin/cartes`
  if (!isUuid(id) || !isUuid(cardId)) redirect(list)
  const page = `${list}/${id}`
  const reason = parseCancelReason(str(form, 'reason'))
  if (reason === 'invalid') redirect(withFlash(`${page}#card-cancel`, 'err', 'card_reason_invalid'))

  const { data: before } = await sb().from('cards').select('id, number, status').eq('id', cardId).eq('request_id', id).maybeSingle()
  if (!before) redirect(page)
  if (before.status === 'cancelled') redirect(withFlash(page, 'ok', 'card_cancelled'))
  const { error } = await sb()
    .from('cards')
    .update({ status: 'cancelled', cancel_reason: reason, cancelled_by: session.userId, cancelled_at: new Date().toISOString() })
    .eq('id', cardId)
    .eq('status', 'active')
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'card.cancel', 'card', cardId, {
    before: { status: before.status },
    after: { status: 'cancelled', number: before.number, reason },
  })
  redirect(withFlash(page, 'ok', 'card_cancelled'))
}

/**
 * «قبضنا 50 د كاش — جدّد البطاقة» (التجديد، 11/12/2026): من صفحة البطاقة ولّا من طلب التجديد متاعها. نفس البطاقة (نفس
 * الرقم والرمز) تتمدّ عام: قبل ما توفى ← من النهار اللي بعد انتهاءها، بعد ← من نهار الخلاص (renewalPeriod). السوم
 * ونسبة الأداء متاع نهارو. الخلاص و«صالحة حتّى» يتسجّلو في معاملة وحدة (renew_card)، وضغطتين = تجديد واحد. طلبات
 * التجديد المفتوحة متاع البطاقة تتسكّر، والحريف يلقى إشعار في الجرس.
 */
export async function renewCardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'citizens.requests')
  const id = str(form, 'id')
  const cardId = str(form, 'card')
  const list = `/${locale}/admin/cartes`
  if (!isUuid(id) || !isUuid(cardId)) redirect(list)
  const page = `${list}/${id}`
  const done = withFlash(`${page}#card-payments`, 'ok', 'card_renewed')
  const today = tunisToday()
  const paidOn = parsePaidOn(str(form, 'paid_on'), today)
  if (paidOn === 'invalid') redirect(withFlash(`${page}#card-renew`, 'err', 'card_paid_on_invalid'))

  const [{ data: req }, card] = await Promise.all([sb().from('card_requests').select('id, card_id').eq('id', id).maybeSingle(), cardById(cardId)])
  if (!req || !card) redirect(list)
  // الصفحة: طلب البطاقة الأوّل، ولّا طلب تجديد متاعها
  if (card.request_id !== id && req.card_id !== cardId) redirect(page)
  if (card.status === 'cancelled') redirect(withFlash(page, 'err', 'card_renew_cancelled'))
  if (!cardRenewable(card, today)) redirect(withFlash(page, 'err', 'card_renew_not_yet'))

  const { from, until } = renewalPeriod(card.valid_until, paidOn)
  // الطلب اللي يتسجّل مع الخلاص: الصفحة كي تكون طلب تجديد، وإلّا طلب تجديد مفتوح متاع البطاقة (كان فمّا)
  const { data: openRenewal } = await sb().from('card_requests').select('id').eq('card_id', cardId).neq('status', 'closed').order('created_at', { ascending: false }).limit(1).maybeSingle()
  const requestId = req.card_id === cardId ? id : ((openRenewal?.id as string | undefined) ?? null)
  const vatRate = await getVatRate()
  const { data: result, error } = await sb().rpc('renew_card', {
    p_card: cardId,
    p_paid_on: paidOn,
    p_from: from,
    p_until: until,
    p_price: CARD_PRICE_TTC,
    p_vat: vatRate,
    p_by: session.userId,
    p_request: requestId,
    p_today: today,
  })
  if (error || !isRenewResult(result)) redirect(withFlash(page, 'err', 'generic'))
  if (result === 'same') redirect(done)
  if (result === 'cancelled') redirect(withFlash(page, 'err', 'card_renew_cancelled'))
  if (result === 'too_early') redirect(withFlash(page, 'err', 'card_renew_not_yet'))
  if (result === 'stale') redirect(withFlash(`${page}#card-renew`, 'err', 'card_renew_stale'))

  await sb().from('card_requests').update({ status: 'closed', handled_by: session.userId, handled_at: new Date().toISOString() }).eq('card_id', cardId).neq('status', 'closed')
  await audit(session, 'card.renew', 'card', cardId, {
    before: { valid_until: card.valid_until },
    after: { number: card.number, paid_on: paidOn, valid_from: from, valid_until: until, price_ttc: CARD_PRICE_TTC, vat_percent: vatRate, pay_method: 'cash', request: requestId },
  })
  if (card.citizen_id) {
    const { data: citizen } = await sb().from('citizens').select('user_id').eq('id', card.citizen_id).maybeSingle()
    if (citizen?.user_id) await notifyUser(citizen.user_id as string, 'card_activated', { number: card.number, until, event: 'renewed' }, '/citoyen/carte')
  }
  redirect(done)
}

/**
 * «سجّل الشراء» (القطعة الثالثة) من صفحة التحقّق اللي يحلّها رمز البطاقة: الشريك داخل بحساب شركتو (مفعّل، وحاطط نسبة)،
 * البطاقة صالحة اليوم، وموش بطاقتو هو. يكتب المبلغ قبل التخفيض؛ النسبة متاعو هو (ما يبدّلهاش هنا)، والتخفيض يتحسب
 * للملّيم. الشراء «يستنّى» لين يأكّدو الحريف، اللي يلقى إشعار في الجرس (بلا SMS ولا إيميل). ضغطتين = سطر واحد.
 * ما نمسّو حتّى فلوس: الخلاص بين الحريف والشريك.
 */
export async function recordCardUseAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const token = str(form, 'token')
  if (!CARD_TOKEN_RE.test(token)) redirect(`/${locale}/carte-labina`)
  const page = `/${locale}/carte-labina/v/${token}`
  const session = await requireSupplier(locale)
  const formAt = `${page}#bq-use`
  if (session.supplierStatus !== 'active') redirect(withFlash(formAt, 'err', 'card_use_not_allowed'))

  const [{ data: me }, card] = await Promise.all([sb().from('suppliers').select('company_name, card_discount').eq('id', session.supplierId).maybeSingle(), cardByToken(token)])
  const discount = cardDiscountOf(me?.card_discount)
  if (!me || discount === null) redirect(withFlash(formAt, 'err', 'card_use_no_discount'))
  if (!card || cardState(card, tunisToday()) !== 'active') redirect(withFlash(page, 'err', 'card_use_card_invalid'))
  if (card.citizen_id && card.citizen_id === session.citizenId) redirect(withFlash(formAt, 'err', 'card_use_own'))
  const amount = parseCardUseAmount(str(form, 'amount'))
  if (amount === 'invalid') redirect(withFlash(formAt, 'err', 'card_use_amount_invalid'))

  const split = cardUseSplit(amount, discount)
  const done = withFlash(`${page}#bq-use-done`, 'ok', 'card_use_recorded')
  const since = new Date(Date.now() - CARD_USE_REPEAT_SECONDS * 1000).toISOString()
  const { data: twin } = await sb().from('card_uses').select('id').eq('card_id', card.id).eq('supplier_id', session.supplierId).eq('amount', split.amount).gte('created_at', since).limit(1).maybeSingle()
  if (twin) redirect(done)

  const company = ((me.company_name as string | null) ?? '').trim() || '—'
  const { data: use, error } = await sb()
    .from('card_uses')
    .insert({
      card_id: card.id,
      supplier_id: session.supplierId,
      supplier_name: company.slice(0, 200),
      amount: split.amount,
      discount_percent: discount,
      saving: split.saving,
      recorded_by: session.userId,
    })
    .select('id')
    .single()
  if (error || !use) redirect(withFlash(formAt, 'err', 'generic'))
  await audit(session, 'card.use_record', 'card_use', use.id as string, {
    after: { card: card.number, supplier: company, amount: split.amount, discount_percent: discount, saving: split.saving },
  })
  if (card.citizen_id) {
    const { data: citizen } = await sb().from('citizens').select('user_id').eq('id', card.citizen_id).maybeSingle()
    if (citizen?.user_id) await notifyUser(citizen.user_id as string, 'card_use', { name: company, amount: split.amount, saving: split.saving }, '/citoyen/carte')
  }
  redirect(done)
}

/**
 * «أكّد» ولّا «موش أنا» (القطعة الثالثة) في «بطاقتي»: الحريف برك، على شراء «يستنّى» في بطاقة متاعو. المأكّد يدخل في
 * عدّاد «وفّرت حتّى توّا». الشريك يتبلّغ بالجواب، و«موش أنا» يبلّغ الفريق اللي يتبع الطلبات. حتّى سطر ما يتمحى.
 */
export async function decideCardUseAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/carte`
  const id = str(form, 'id')
  const decision = str(form, 'decision')
  if (!isUuid(id) || !isCardUseDecision(decision)) redirect(page)

  const { data: use } = await sb().from('card_uses').select('id, status, supplier_id, supplier_name, amount, saving, cards!inner(number, citizen_id, request_id)').eq('id', id).maybeSingle()
  const card = (use ? (Array.isArray(use.cards) ? use.cards[0] : use.cards) : null) as { number: string; citizen_id: string | null; request_id: string | null } | null
  if (!use || !card || card.citizen_id !== session.citizenId) redirect(page)
  const answered = (s: string) => withFlash(page, 'ok', s === 'refused' ? 'card_use_refused' : 'card_use_confirmed')
  if (use.status !== 'pending') redirect(answered(use.status as string))

  const { data: changed, error } = await sb().from('card_uses').update({ status: decision, decided_at: new Date().toISOString() }).eq('id', id).eq('status', 'pending').select('id')
  if (error) redirect(withFlash(page, 'err', 'generic'))
  // ضغطتين: الثانية تلقى الأولى جاوبت
  if (!changed || changed.length === 0) redirect(answered(decision))
  await audit(session, decision === 'confirmed' ? 'card.use_confirm' : 'card.use_refuse', 'card_use', id, {
    before: { status: 'pending' },
    after: { status: decision, card: card.number, supplier: use.supplier_name, amount: Number(use.amount), saving: Number(use.saving) },
  })
  if (use.supplier_id) {
    const { data: partner } = await sb().from('suppliers').select('user_id').eq('id', use.supplier_id).maybeSingle()
    if (partner?.user_id) await notifyUser(partner.user_id as string, 'card_use_decided', { event: decision, number: card.number, amount: Number(use.amount) }, '/fournisseur/carte#card-uses')
  }
  if (decision === 'refused') {
    await notifyStaffExcept('citizens.requests', 'staff.card_use_refused', { name: use.supplier_name, number: card.number }, card.request_id ? `/admin/cartes/${card.request_id}#card-uses` : '/admin/cartes', null)
  }
  redirect(answered(decision))
}

/**
 * «بطاقاتي المجّانية» (صاحب المشروع 12/12/2026: «هو ياخذهم ويعطيهم للي يحب يستعملوه، تخرجوا باسمه … البنوك لا»):
 * الشريك يكتب اسم الشخص ونمرتو، والبطاقة تتعمل ديراكت باسمو: بلاش، صالحة حتّى يوفى الباك الجاري. العدد من باكو
 * (packs.free_cards)، والقاعدة تثبّتو مع البطاقة في معاملة وحدة (give_pack_card). الفريق يوصلو إشعار باش يطبعها.
 */
export async function givePackCardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const back = `/${locale}/fournisseur/carte#card-gifts`
  const name = parseHolderName(str(form, 'holder_name'))
  if (name === 'invalid') redirect(withFlash(back, 'err', 'card_name_invalid'))
  const phone = normalizePhone(str(form, 'holder_phone'))
  if (!phone) redirect(withFlash(back, 'err', 'phone_invalid'))

  const [running, { data: supplier }] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('suppliers').select('trade, company_name').eq('id', session.supplierId).maybeSingle(),
  ])
  const { data: pack } = running ? await sb().from('packs').select('free_cards, is_free').eq('code', running.pack_code).maybeSingle() : { data: null }
  const max = packCardAllowance(pack, (supplier?.trade as string | null) ?? null)
  if (max === 0) redirect(withFlash(back, 'err', 'card_gift_none'))
  const today = tunisToday()
  const until = packCardUntil(running?.ends_on ?? null, today)

  const { data, error } = await sb().rpc('give_pack_card', {
    p_supplier: session.supplierId,
    p_name: name,
    p_phone: phone,
    p_locale: locale,
    p_token: randomBytes(12).toString('base64url'),
    p_today: today,
    p_until: until,
    p_max: max,
    p_vat: await getVatRate(),
  })
  const row = (Array.isArray(data) ? data[0] : data) as { result?: string; card_id?: string | null; card_number?: string | null } | null
  if (error || !row || !isGiftResult(row.result)) redirect(withFlash(back, 'err', 'generic'))
  if (row.result === 'full') redirect(withFlash(back, 'err', 'card_gift_full'))

  await audit(session, 'card.gift', 'card', row.card_id ?? null, {
    after: { number: row.card_number, holder_name: name, holder_phone: phone, valid_until: until, supplier: session.supplierId, allowance: max, price_ttc: 0, pay_method: 'pack' },
  })
  await notifyStaffExcept('citizens.requests', 'staff.card_request', { name, company: (supplier?.company_name as string | null) ?? null, event: 'gift' }, `/admin/cartes/${row.card_id}/imprimer`, session.userId)
  redirect(withFlash(back, 'ok', 'card_gifted'))
}

/** الشريك يلغي بطاقة عطاها (مثلاً الخدّام خرج): بسبب مكتوب؛ البلاصة ترجع ويعطي وحدة أخرى. متاعو هو برك */
export async function cancelPackCardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const back = `/${locale}/fournisseur/carte#card-gifts`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(back)
  const reason = parseCancelReason(str(form, 'reason'))
  if (reason === 'invalid') redirect(withFlash(back, 'err', 'card_reason_invalid'))
  const { data, error } = await sb()
    .from('cards')
    .update({ status: 'cancelled', cancel_reason: reason, cancelled_at: new Date().toISOString() })
    .eq('id', id)
    .eq('supplier_id', session.supplierId)
    .eq('source', 'pack')
    .eq('status', 'active')
    .select('id, number, holder_name')
  if (error) redirect(withFlash(back, 'err', 'generic'))
  const done = (data ?? [])[0]
  if (!done) redirect(back)
  await audit(session, 'card.gift_cancel', 'card', id, { after: { number: done.number, holder_name: done.holder_name, reason } })
  redirect(withFlash(back, 'ok', 'card_gift_cancelled'))
}

/**
 * Saif 17/12/2026: «نخبيوها الساعة على خاطر مازلنا ما عندناش برشا شركاء». زرّ واحد في /admin/cartes: مسكّرة = الصفحة
 * الأولى وأسفل الصفحة وGoogle وصفحتها وحساب الحريف (إلاّ اللي عندو بطاقة) ما يورّيوهاش. الشركاء يقعدو يشوفوها.
 */
export async function setCardPublicAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.publish')
  const open = str(form, 'open') === '1'
  const page = `/${locale}/admin/cartes`
  const before = await getCardOpenFresh()
  const { error } = await sb().from('card_settings').upsert({ id: true, public_open: open, updated_by: actor.userId, updated_at: new Date().toISOString() })
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'card.public', 'card_settings', null, { before, after: open })
  revalidatePublic()
  redirect(withFlash(page, 'ok', open ? 'card_public_on' : 'card_public_off'))
}
