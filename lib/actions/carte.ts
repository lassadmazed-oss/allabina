'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireCitizen, requireStaff, requireSupplier } from '@/lib/auth'
import { isCardStatus, parseCardDiscount, parseCardTerms } from '@/lib/carte'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { notifyStaffExcept } from '@/lib/notify-user'
import { revalidatePublic } from '@/lib/revalidate'
import { sb } from '@/lib/supabase'

/**
 * «بطاقة اللّبنة» — القطعة الأولى (11/12/2026، «باهي ابدا بالقطعة الأولى»): الحريف يطلب البطاقة، الشريك يحدّد تخفيضو،
 * والفريق يصلّح التخفيض ويتبع الطلبات. حتّى طلب ما يتمحى؛ التخفيض الفارغ = الشريك ما يشاركش.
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
  const page = `/${locale}/carte-labina/demande`
  // الجواب فوق: الشاشة تتحلّ على «وصل طلبك»، موش في الوسط حيث كان الزرّ
  const done = withFlash(`${page}#bq-ask-done`, 'ok', 'card_requested')

  const { data: me } = await sb().from('citizens').select('full_name, phone').eq('id', session.citizenId).maybeSingle()
  if (!me) redirect(withFlash(page, 'err', 'generic'))
  const { data: open } = await sb().from('card_requests').select('id').eq('citizen_id', session.citizenId).neq('status', 'closed').limit(1).maybeSingle()
  if (open) redirect(done)

  const name = String(me.full_name).trim().slice(0, 120)
  const { data: row, error } = await sb()
    .from('card_requests')
    .insert({
      citizen_id: session.citizenId,
      full_name: name,
      phone: me.phone,
      locale,
    })
    .select('id')
    .single()
  // نفس الحريف بعث مرّتين في نفس اللحظة: الثاني يلقى الأوّل
  if (error) redirect(error.code === '23505' ? done : withFlash(page, 'err', 'generic'))
  await notifyStaffExcept('citizens.requests', 'staff.card_request', { name }, `/admin/cartes/${row.id}`, session.userId)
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
