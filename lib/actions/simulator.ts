'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { HOUSING_TYPES, canSimulate, type SimParams } from '@/lib/simulator'
import { getSimulatorConfig } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'

/**
 * إعدادات المحاكي — كرّاس الشروط §6.
 *
 * كلّ رقم يراه المواطن يخرج من هنا: كلفة المتر لكلّ مستوى تشطيب في خمسة
 * سطور، معامل نوع السكن، وثمن كلّ خيار. لا رقم مكتوب في البرنامج.
 * والمحاكي لا يظهر للعموم إلّا بعد نشره، ولا يُنشر ومستوىً بلا أسعار.
 */

const MAX_M2 = 100_000
const MAX_AMOUNT = 10_000_000

const number = (form: FormData, key: string, max: number): number | null => {
  const n = parseDecimal(str(form, key) || '0')
  return n === null || n < 0 || n > max ? null : n
}

export async function saveSimulatorRatesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.manage')
  const page = `/${locale}/admin/simulateur`
  const config = await getSimulatorConfig()

  const floorExtra = number(form, 'floor_extra_rate', 100)
  const margin = number(form, 'margin_rate', 50)
  const taxMode = str(form, 'tax_mode') === 'ttc' ? 'ttc' : 'ht'
  if (floorExtra === null || margin === null) redirect(withFlash(page, 'err', 'rate_invalid'))

  const rates = config.levels.map((level) => ({
    finishing_level_code: level.code,
    gros_oeuvre_m2: number(form, `go_${level.code}`, MAX_M2),
    second_oeuvre_m2: number(form, `so_${level.code}`, MAX_M2),
    finitions_m2: number(form, `fi_${level.code}`, MAX_M2),
    labor_m2: number(form, `mo_${level.code}`, MAX_M2),
    extras_m2: number(form, `fc_${level.code}`, MAX_M2),
  }))
  if (rates.some((r) => r.gros_oeuvre_m2 === null || r.second_oeuvre_m2 === null || r.finitions_m2 === null || r.labor_m2 === null || r.extras_m2 === null)) {
    redirect(withFlash(page, 'err', 'amount_invalid'))
  }

  const factors = HOUSING_TYPES.map((type) => ({ housing_type: type, factor: parseDecimal(str(form, `factor_${type}`) || '1') }))
  if (factors.some((f) => f.factor === null || f.factor <= 0 || f.factor > 5)) redirect(withFlash(page, 'err', 'factor_invalid'))

  // منشور؟ لا يُحفظ ما يتركه بلا أسعار: المواطن يرى النتيجة في نفس اللحظة
  if (config.settings.published && rates.some((r) => !canSimulate(true, r as SimParams['rates']))) {
    redirect(withFlash(page, 'err', 'simulator_incomplete'))
  }

  const now = new Date().toISOString()
  const results = await Promise.all([
    sb().from('simulator_settings').update({ floor_extra_rate: floorExtra, margin_rate: margin, tax_mode: taxMode, updated_by: actor.userId, updated_at: now }).eq('id', true),
    sb().from('simulator_rates').upsert(rates.map((r) => ({ ...r, updated_by: actor.userId, updated_at: now })), { onConflict: 'finishing_level_code' }),
    sb().from('simulator_type_factors').upsert(factors, { onConflict: 'housing_type' }),
  ])
  if (results.some((r) => r.error)) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'simulator.update', 'simulator', null, {
    before: { settings: config.settings, rates: config.rates, factors: config.factors },
    after: { settings: { floor_extra_rate: floorExtra, margin_rate: margin, tax_mode: taxMode }, rates, factors },
  })
  revalidatePath(page)
  revalidatePath(`/${locale}/simulateur`)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** أثمان الخيارات (§6.2 — الخطوة 4): مبلغ، وحدات متضمَّنة، حدّ أقصى، ومفعَّل أم لا */
export async function saveSimulatorOptionsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.manage')
  const page = `/${locale}/admin/simulateur`
  const config = await getSimulatorConfig()

  const rows = config.options.map((o) => {
    const amount = number(form, `amount_${o.id}`, MAX_AMOUNT)
    const included = o.input === 'count' ? Number.parseInt(str(form, `included_${o.id}`) || '0', 10) : 0
    const max = o.input === 'count' ? Number.parseInt(str(form, `max_${o.id}`) || '10', 10) : 1
    return { id: o.id, amount, included, max_count: max, is_active: form.get(`active_${o.id}`) === 'on' }
  })
  if (rows.some((r) => r.amount === null)) redirect(withFlash(page, 'err', 'amount_invalid'))
  if (rows.some((r) => !Number.isFinite(r.included) || !Number.isFinite(r.max_count) || r.included < 0 || r.max_count < 1 || r.max_count > 50 || r.included > r.max_count)) {
    redirect(withFlash(page, 'err', 'quantity_invalid'))
  }

  const results = await Promise.all(
    rows.map((r) => sb().from('simulator_options').update({ amount: r.amount, included: r.included, max_count: r.max_count, is_active: r.is_active }).eq('id', r.id))
  )
  if (results.some((r) => r.error)) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'simulator.options', 'simulator', null, { after: { options: rows.map((r) => ({ id: r.id, amount: r.amount, is_active: r.is_active })) } })
  revalidatePath(page)
  revalidatePath(`/${locale}/simulateur`)
  redirect(`${withFlash(page, 'ok', 'saved')}#options`)
}

/** النشر قرار: قبله لا يرى المواطن رقماً، وبعده كلّ رقم في اللوحة يصله */
export async function publishSimulatorAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.manage')
  const page = `/${locale}/admin/simulateur`
  const publish = str(form, 'publish') === '1'

  if (publish) {
    const config = await getSimulatorConfig()
    const complete = config.levels.every((level) => canSimulate(true, config.rates.find((r) => r.finishing_level_code === level.code) ?? null))
    if (!complete) redirect(withFlash(page, 'err', 'simulator_incomplete'))
  }

  const { error } = await sb().from('simulator_settings').update({ published: publish, updated_by: actor.userId, updated_at: new Date().toISOString() }).eq('id', true)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, publish ? 'simulator.publish' : 'simulator.unpublish', 'simulator', null)
  revalidatePath(page)
  revalidatePath(`/${locale}/simulateur`)
  redirect(withFlash(page, 'ok', publish ? 'simulator_published' : 'simulator_unpublished'))
}
