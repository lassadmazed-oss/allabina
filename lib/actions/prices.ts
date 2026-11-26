'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { ownCompany, requireStaff } from '@/lib/auth'
import { isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { priceCard, readPriceForm } from '@/lib/prices'
import { sb } from '@/lib/supabase'

/**
 * الأسعار من جهة الإدارة — كرّاس الشروط §3.5.
 *
 * التحوّلات نفسها (تعويض السابق، تثبيت المرجعي، قرار العرض) ذرّية في
 * دوالّ القاعدة: إمّا تقع كلّها أو لا يقع منها شيء. وهنا: الصلاحية،
 * وقراءة ما كُتب، وسجلّ التدقيق.
 */

/** رسالة القاعدة ← رمز خطأ يفهمه المستعمل */
function dbError(message: string | undefined): string {
  const m = message ?? ''
  if (m.includes('no validated conversion')) return 'unit_incompatible'
  if (m.includes('not a pending supplier price')) return 'already_decided'
  if (m.includes('supplier is not active')) return 'supplier_inactive'
  if (m.includes('not found')) return 'not_found'
  return 'generic'
}

function sourceId(form: FormData): number | null {
  const n = Number.parseInt(str(form, 'source_id'), 10)
  return Number.isFinite(n) && n > 0 ? n : null
}

export async function recordIndicativeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'prices.manage')
  const materialId = str(form, 'material_id')
  const page = `/${locale}/admin/materiaux/${materialId}`
  if (!isUuid(materialId)) redirect(withFlash(`/${locale}/admin/materiaux`, 'err', 'not_found'))

  const parsed = readPriceForm(form, todayIso())
  if (!parsed.ok) redirect(withFlash(page, 'err', parsed.error))
  const p = parsed.value

  const { data, error } = await sb().rpc('set_indicative_price', {
    p_material: materialId,
    p_gov: p.governorate,
    p_amount: p.amount,
    p_min: p.amountMin,
    p_max: p.amountMax,
    p_unit: p.unit,
    p_tax: p.tax,
    p_source: sourceId(form),
    p_note: p.note,
    p_actor: actor.userId,
    // بطاقة السوم (26/11/2026): تتكتب مع السوم في نفس السطر — السوم المقرَّر ما يتبدّلش بعدو
    p_card: priceCard(p),
  })
  if (error) redirect(withFlash(page, 'err', dbError(error.message)))

  await audit(actor, 'price.indicative', 'material_price', String(data), {
    after: { material_id: materialId, amount: p.amount, unit: p.unit, tax: p.tax, governorate: p.governorate },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'price_recorded'))
}

/**
 * تثبيت السعر المرجعي — يدوياً، أو اعتماداً لعرض مزوّد مصادَق عليه.
 * عند الاعتماد تُؤخذ الأرقام من العرض نفسه في القاعدة، لا من النموذج:
 * ما يُعتمَد هو ما صودق عليه، لا ما وصل من المتصفّح.
 */
export async function setReferenceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'prices.reference')
  const materialId = str(form, 'material_id')
  const page = `/${locale}/admin/materiaux/${materialId}`
  if (!isUuid(materialId)) redirect(withFlash(`/${locale}/admin/materiaux`, 'err', 'not_found'))

  const derivedFrom = str(form, 'derived_from')
  let args: Record<string, unknown>
  // بطاقة السوم: من العرض المعتمد كيف هو، ولّا من النموذج
  let card: Record<string, unknown>

  if (derivedFrom) {
    if (!isUuid(derivedFrom)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: offer } = await sb()
      .from('material_prices')
      .select('id, material_id, amount, unit_code, tax_mode, governorate_code, transport_included, transport_cost, valid_to, pack_quantity, pack_unit, min_quantity, installation_included, price_type, status')
      .eq('id', derivedFrom)
      .maybeSingle()
    if (!offer || offer.material_id !== materialId || offer.price_type !== 'fournisseur' || offer.status !== 'validated') {
      redirect(withFlash(page, 'err', 'not_found'))
    }
    const { data: source } = await sb().from('price_sources').select('id').eq('code', 'fournisseur').maybeSingle()
    args = {
      p_material: materialId,
      p_gov: offer.governorate_code,
      p_amount: offer.amount,
      p_unit: offer.unit_code,
      p_tax: offer.tax_mode,
      p_source: source?.id ?? null,
      p_derived: offer.id,
      p_transport_included: offer.transport_included,
      p_note: opt(form, 'note'),
      p_actor: actor.userId,
    }
    card = {
      // عرض فات وقتو ما يعطيش «صالح حتّى» للمرجعي
      valid_to: offer.valid_to && offer.valid_to >= todayIso() ? offer.valid_to : null,
      transport_cost: offer.transport_cost,
      pack_quantity: offer.pack_quantity,
      pack_unit: offer.pack_unit,
      min_quantity: offer.min_quantity,
      installation_included: offer.installation_included,
    }
  } else {
    const parsed = readPriceForm(form, todayIso())
    if (!parsed.ok) redirect(withFlash(page, 'err', parsed.error))
    const p = parsed.value
    args = {
      p_material: materialId,
      p_gov: p.governorate,
      p_amount: p.amount,
      p_unit: p.unit,
      p_tax: p.tax,
      p_source: sourceId(form),
      p_derived: null,
      p_transport_included: p.transportIncluded,
      p_note: p.note,
      p_actor: actor.userId,
    }
    card = priceCard(p)
  }

  const { data, error } = await sb().rpc('set_reference_price', { ...args, p_card: card })
  if (error) redirect(withFlash(page, 'err', dbError(error.message)))

  await audit(actor, 'price.reference', 'material_price', String(data), {
    after: {
      material_id: materialId,
      amount: args.p_amount,
      unit: args.p_unit,
      tax: args.p_tax,
      governorate: args.p_gov,
      derived_from: args.p_derived,
    },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'reference_set'))
}

/** المصادقة على عرض مزوّد أو رفضه. الرفض بسبب مكتوب — المزوّد يقراه. */
export async function decidePriceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'prices.validate')
  const priceId = str(form, 'price_id')
  const decision = str(form, 'decision')
  const note = opt(form, 'note')
  const back = str(form, 'back')
  // الرجوع لصفحة داخل الإدارة فقط — لا لعنوان يأتي من النموذج كما هو
  const page = back.startsWith(`/${locale}/admin/`) ? back : `/${locale}/admin/prix`

  if (!isUuid(priceId) || (decision !== 'validate' && decision !== 'refuse')) {
    redirect(withFlash(page, 'err', 'not_found'))
  }
  if (decision === 'refuse' && !note) redirect(withFlash(page, 'err', 'note_required'))

  const { data: before } = await sb()
    .from('material_prices')
    .select('id, material_id, supplier_id, amount, unit_code, tax_mode, status')
    .eq('id', priceId)
    .maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, before.supplier_id as string | null)) redirect(withFlash(page, 'err', 'own_company'))

  const { error } = await sb().rpc('decide_supplier_price', {
    p_price: priceId,
    p_validate: decision === 'validate',
    p_actor: actor.userId,
    p_note: note,
  })
  if (error) redirect(withFlash(page, 'err', dbError(error.message)))

  await audit(actor, decision === 'validate' ? 'price.validate' : 'price.refuse', 'material_price', priceId, {
    before,
    after: { status: decision === 'validate' ? 'validated' : 'refused' },
    note,
  })
  revalidatePath(`/${locale}/admin/prix`)
  revalidatePath(`/${locale}/admin/materiaux/${before.material_id}`)
  redirect(withFlash(page, 'ok', decision === 'validate' ? 'price_validated' : 'price_refused'))
}
