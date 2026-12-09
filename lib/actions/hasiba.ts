'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { str, withFlash } from '@/lib/form'
import { ALUS, DOORS, FLOORINGS, FOUNDATIONS, HASIBA_DEFAULTS, SANITARY, STANDINGS, TOGGLES, WALLS, isWilayaCode, normalizeParams, type HasibaParams } from '@/lib/hasiba'
import { DIRECTORY_CATS, PRICE_WATCH_CATS, getHasibaFresh } from '@/lib/hasiba-data'
import { toLocale } from '@/lib/i18n'
import { revalidatePublic } from '@/lib/revalidate'
import { sb } from '@/lib/supabase'

/**
 * «الحاسبة الذكية» في الإدارة (05/12/2026). صاحب المشروع: «عندنا الاكسسيبيليتي باش نبدلو نزيدو نغيرو على خاطر تتبدل
 * الأسهم … لازم ديما الإدارة هي اللي تاخذ القرار». كلّ قسم يتسجّل وحدو (الأسوام، الجهات، المدّة والمراحل، الكمّيات،
 * الاختيارات الأولى)، والقديم يتكتب في السجلّ قبل كلّ تبديل — حتّى «رجّع أرقام الملفّ» ما يمحي شيء بلا أثر.
 */

const SECTIONS = ['rates', 'regions', 'durations', 'phases', 'quantities', 'defaults'] as const
type Section = (typeof SECTIONS)[number]

const pageOf = (locale: string) => `/${locale}/admin/hasiba`

/** الصفحات العمومية اللي تقرا الأرقام هاذي */
function refresh(locale: string) {
  revalidatePublic(pageOf(locale))
  for (const l of ['ar', 'fr']) {
    revalidatePublic(`/${l}/simulateur`)
    revalidatePublic(`/${l}/etapes`)
    revalidatePublic(`/${l}/annuaire`)
  }
}

class Invalid extends Error {}

/** رقم من الاستمارة: فارغ ولّا سالب ولّا موش رقم = غلطة (ما نقصّوش بالسكات) */
function numberOf(form: FormData, key: string, max: number): number {
  const n = parseDecimal(str(form, key))
  if (n === null || n < 0 || n > max) throw new Invalid(key)
  return n
}

function numbers<T extends Record<string, number>>(form: FormData, prefix: string, current: T, max: number): T {
  const out = { ...current }
  for (const key of Object.keys(current) as (keyof T & string)[]) out[key] = numberOf(form, `${prefix}.${key}`, max) as T[typeof key]
  return out
}

/** معاملات السطح بين 0 و 2 (0,58 = 58 %): «58» كانت تتقبل وتتبدّل بالسكات بقيمة ملفّو — توّا ترجع غلطة (أوديت 05/12/2026) */
function roofChecked<T extends { roofRdc: number; roofR1: number; roofR2: number }>(tech: T): T {
  for (const key of ['roofRdc', 'roofR1', 'roofR2'] as const) if (tech[key] > 2) throw new Invalid(`tech.${key}`)
  return tech
}

/** عام الأسوام (2026): عدد صحيح بين 2000 و2100 */
function yearOf(form: FormData): number {
  const n = numberOf(form, 'pricesYear', 2100)
  if (n < 2000 || !Number.isInteger(n)) throw new Invalid('pricesYear')
  return n
}

/** سوم الأرضية «من – إلى»: «من» ما يفوتش «إلى» */
function floorChecked<T extends { gres60Min: number; gres60Max: number; gres120Min: number; gres120Max: number; marbreMin: number; marbreMax: number }>(floor: T): T {
  for (const key of ['gres60', 'gres120', 'marbre'] as const) if (floor[`${key}Min`] > floor[`${key}Max`]) throw new Invalid(`floor.${key}Min`)
  return floor
}

const oneOf = <T extends string>(list: readonly T[], value: string, fallback: T): T => ((list as readonly string[]).includes(value) ? (value as T) : fallback)

function apply(section: Section, form: FormData, p: HasibaParams): HasibaParams {
  switch (section) {
    case 'rates':
      return {
        ...p,
        pricesTax: str(form, 'pricesTax') === 'ht' ? 'ht' : 'ttc',
        rangePercent: numberOf(form, 'rangePercent', 50),
        pricesYear: yearOf(form),
        go: numbers(form, 'go', p.go, 100_000),
        tech: roofChecked(numbers(form, 'tech', p.tech, 1_000_000)),
        fin: numbers(form, 'fin', p.fin, 1_000_000),
        floor: floorChecked(numbers(form, 'floor', p.floor, 100_000)),
      }
    case 'regions': {
      const regions = p.regions.map((r) => ({
        ...r,
        label_ar: str(form, `region.${r.code}.label_ar`).slice(0, 80) || r.label_ar,
        label_fr: str(form, `region.${r.code}.label_fr`).slice(0, 80) || r.label_fr,
        factor: numberOf(form, `region.${r.code}.factor`, 2),
        hrs: str(form, `region.${r.code}.hrs`) === 'on',
        advice_ar: str(form, `region.${r.code}.advice_ar`).slice(0, 600),
        advice_fr: str(form, `region.${r.code}.advice_fr`).slice(0, 600),
      }))
      if (regions.some((r) => r.factor < 0.5)) throw new Invalid('factor')
      const codes = regions.map((r) => r.code)
      const wilayas: Record<string, string> = {}
      for (const [key, value] of form.entries()) {
        // ولاية (رقمين) ولّا مكان كيما جربة (`82-djerba`)
        const m = /^wilaya\.([0-9a-z-]{2,20})$/.exec(key)
        if (m && isWilayaCode(m[1]) && typeof value === 'string' && codes.includes(value)) wilayas[m[1]] = value
      }
      return { ...p, regions, wilayas, defaultRegion: oneOf(codes, str(form, 'defaultRegion'), p.defaultRegion) }
    }
    case 'durations': {
      const durations = numbers(form, 'durations', p.durations, 100_000)
      if (durations.baseMin > durations.baseMax || durations.midMin > durations.midMax || durations.longMin > durations.longMax) throw new Invalid('months')
      return { ...p, durations }
    }
    case 'phases':
      return {
        ...p,
        phases: p.phases.map((ph, i) => {
          const get = (field: string, max: number) => str(form, `phase.${i}.${field}`).slice(0, max)
          return {
            ...ph,
            title_ar: get('title_ar', 120) || ph.title_ar,
            title_fr: get('title_fr', 120) || ph.title_fr,
            share_ar: get('share_ar', 60),
            share_fr: get('share_fr', 60),
            duration_ar: get('duration_ar', 60),
            duration_fr: get('duration_fr', 60),
            desc_ar: get('desc_ar', 800),
            desc_fr: get('desc_fr', 800),
            tip_ar: get('tip_ar', 500),
            tip_fr: get('tip_fr', 500),
          }
        }),
      }
    case 'quantities':
      return { ...p, quantities: numbers(form, 'quantities', p.quantities, 100_000) }
    case 'defaults': {
      const d = p.defaults
      const toggles = Object.fromEntries(TOGGLES.map((k) => [k, str(form, `defaults.${k}`) === 'on'])) as Record<(typeof TOGGLES)[number], boolean>
      return {
        ...p,
        defaults: {
          walls: oneOf(WALLS, str(form, 'defaults.walls'), d.walls),
          foundation: oneOf(FOUNDATIONS, str(form, 'defaults.foundation'), d.foundation),
          sanitary: oneOf(SANITARY, str(form, 'defaults.sanitary'), d.sanitary),
          standing: oneOf(STANDINGS, str(form, 'defaults.standing'), d.standing),
          flooring: oneOf(FLOORINGS, str(form, 'defaults.flooring'), d.flooring),
          alu: oneOf(ALUS, str(form, 'defaults.alu'), d.alu),
          door: oneOf(DOORS, str(form, 'defaults.door'), d.door),
          ...toggles,
        },
      }
    }
  }
}

async function write(actorId: string, patch: { params?: HasibaParams; enabled?: boolean }, current: { enabled: boolean; params: HasibaParams }) {
  const row = { id: true, enabled: patch.enabled ?? current.enabled, params: patch.params ?? current.params, updated_by: actorId, updated_at: new Date().toISOString() }
  return sb().from('hasiba_settings').upsert(row, { onConflict: 'id' })
}

export async function saveHasibaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.simulator')
  const section = str(form, 'section') as Section
  const page = pageOf(locale)
  if (!SECTIONS.includes(section)) redirect(withFlash(page, 'err', 'generic'))
  const back = `${page}#h-${section}`

  const current = await getHasibaFresh()
  // القاعدة ما جاوبتش: ما نكتبوش أرقام ملفّو فوق إعدادو (وما نسكّروش الحاسبة) — أوديت 05/12/2026
  if (current.failed) redirect(withFlash(back, 'err', 'generic'))
  let next: HasibaParams
  try {
    next = normalizeParams(apply(section, form, current.params))
  } catch (e) {
    if (e instanceof Invalid) redirect(withFlash(back, 'err', e.message === 'months' ? 'hasiba_months' : e.message.startsWith('tech.roof') ? 'hasiba_roof' : e.message === 'pricesYear' ? 'hasiba_year' : e.message.startsWith('floor.') ? 'hasiba_floor' : 'hasiba_number'))
    throw e
  }
  const { error } = await write(actor.userId, { params: next }, current)
  if (error) redirect(withFlash(back, 'err', 'generic'))
  await audit(actor, 'hasiba.save', 'hasiba', null, { before: current.params, after: next, note: section })
  refresh(locale)
  redirect(withFlash(back, 'ok', 'saved'))
}

export async function toggleHasibaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.publish')
  const enabled = str(form, 'enabled') === '1'
  const current = await getHasibaFresh()
  if (current.failed) redirect(withFlash(pageOf(locale), 'err', 'generic'))
  const { error } = await write(actor.userId, { enabled }, current)
  if (error) redirect(withFlash(pageOf(locale), 'err', 'generic'))
  await audit(actor, 'hasiba.toggle', 'hasiba', null, { before: current.enabled, after: enabled })
  refresh(locale)
  redirect(withFlash(pageOf(locale), 'ok', enabled ? 'hasiba_on' : 'hasiba_off'))
}

export async function resetHasibaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.simulator')
  const page = `${pageOf(locale)}#h-reset`
  if (str(form, 'confirm') !== 'on') redirect(withFlash(page, 'err', 'purge_confirm'))
  const current = await getHasibaFresh()
  // السجلّ لازم يحفظ القديم الصحيح: بلاه ما نرجّعوش للأصل
  if (current.failed) redirect(withFlash(page, 'err', 'generic'))
  const { error } = await write(actor.userId, { params: HASIBA_DEFAULTS }, current)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  // القديم كامل في السجلّ: يتعاود يتكتب منّو كان لزم
  await audit(actor, 'hasiba.reset', 'hasiba', null, { before: current.params })
  refresh(locale)
  redirect(withFlash(pageOf(locale), 'ok', 'hasiba_reset'))
}

// ── «مرصد الأسوام»: سطور تتزاد وتتبدّل وتتخبّى — ما تتمحاش ──

const PW_TEXT: [string, number][] = [
  ['name_ar', 200],
  ['name_fr', 200],
  ['spec_ar', 400],
  ['spec_fr', 400],
  ['unit_ar', 80],
  ['unit_fr', 80],
  ['price_ar', 120],
  ['price_fr', 120],
  ['note_ar', 200],
  ['note_fr', 200],
]

export async function savePriceWatchAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'prices.manage')
  const page = `/${locale}/admin/prix-marche`
  const id = str(form, 'id')
  const back = id ? `${page}/${id}` : `${page}/nouveau`

  const row: Record<string, string | number | null> = {}
  for (const [key, max] of PW_TEXT) row[key] = str(form, key).slice(0, max) || null
  const cat = str(form, 'cat')
  if (!PRICE_WATCH_CATS.includes(cat as (typeof PRICE_WATCH_CATS)[number]) || !row.name_ar || String(row.name_ar).length < 2 || !row.price_ar) {
    redirect(withFlash(back, 'err', 'price_watch_invalid'))
  }
  const sort = parseDecimal(str(form, 'sort') || '0')
  const material = str(form, 'material_id')
  const payload = {
    ...row,
    cat,
    sort: sort === null ? 0 : Math.max(0, Math.min(100_000, Math.round(sort))),
    material_id: /^[0-9a-f-]{36}$/.test(material) ? material : null,
    updated_by: actor.userId,
  }

  if (id) {
    const { data: before } = await sb().from('price_watch').select('*').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(page, 'err', 'not_found'))
    const { error } = await sb().from('price_watch').update(payload).eq('id', id)
    if (error) redirect(withFlash(back, 'err', 'generic'))
    await audit(actor, 'price_watch.update', 'price_watch', id, { before, after: payload })
  } else {
    const { data, error } = await sb().from('price_watch').insert({ ...payload, created_by: actor.userId }).select('id').single()
    if (error || !data) redirect(withFlash(back, 'err', 'generic'))
    await audit(actor, 'price_watch.create', 'price_watch', data.id as string, { after: payload })
  }
  revalidatePublic(page)
  for (const l of ['ar', 'fr']) revalidatePublic(`/${l}/prix`)
  redirect(withFlash(`${page}#prix-${cat}`, 'ok', 'price_watch_saved'))
}

export async function togglePriceWatchAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'prices.manage')
  const page = `/${locale}/admin/prix-marche`
  const id = str(form, 'id')
  const active = str(form, 'active') === '1'
  const { data: before } = await sb().from('price_watch').select('id, cat, is_active').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  const { error } = await sb().from('price_watch').update({ is_active: active, updated_by: actor.userId }).eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, active ? 'price_watch.show' : 'price_watch.hide', 'price_watch', id, { before: before.is_active, after: active })
  revalidatePublic(page)
  for (const l of ['ar', 'fr']) revalidatePublic(`/${l}/prix`)
  // «hidden» / «shown», not «saved» (manager 09/12, sweep finding 5)
  redirect(withFlash(`${page}#prix-${before.cat}`, 'ok', active ? 'price_watch_shown' : 'price_watch_hidden'))
}

// ── «دليل الشركات»: من بطاقة الجهة في /admin/prospection/[ref] ──

export async function saveDirectoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const ref = str(form, 'ref')
  const page = `/${locale}/admin/prospection/${encodeURIComponent(ref)}#annuaire`
  const { data: before } = await sb()
    .from('partner_prospects')
    .select('id, in_directory, directory_name, directory_name_fr, directory_badge_ar, directory_badge_fr, directory_category, directory_address, directory_address_fr')
    .eq('ref', ref)
    .maybeSingle()
  if (!before) redirect(withFlash(`/${locale}/admin/prospection`, 'err', 'not_found'))

  const inDirectory = str(form, 'in_directory') === 'on'
  const name = str(form, 'directory_name').slice(0, 120)
  const nameFr = str(form, 'directory_name_fr').slice(0, 120)
  const category = str(form, 'directory_category')
  const okCategory = DIRECTORY_CATS.includes(category as (typeof DIRECTORY_CATS)[number])
  if (inDirectory && (name.length < 2 || !okCategory)) redirect(withFlash(page, 'err', 'directory_invalid'))
  const payload = {
    in_directory: inDirectory,
    directory_name: name.length >= 2 ? name : null,
    directory_badge_ar: str(form, 'directory_badge_ar').slice(0, 160) || null,
    directory_badge_fr: str(form, 'directory_badge_fr').slice(0, 160) || null,
    directory_category: okCategory ? category : null,
    directory_address: str(form, 'directory_address').slice(0, 300) || null,
    // الصفحة الفرنسية: فارغ ← الاسم العمومي والولاية بالفرنسي
    directory_name_fr: nameFr.length >= 2 ? nameFr : null,
    directory_address_fr: str(form, 'directory_address_fr').slice(0, 300) || null,
    updated_by: actor.userId,
  }
  const { error } = await sb().from('partner_prospects').update(payload).eq('id', before.id)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'prospect.directory', 'partner_prospect', before.id as string, { before, after: payload })
  revalidatePublic(`/${locale}/admin/prospection/${ref}`)
  for (const l of ['ar', 'fr']) revalidatePublic(`/${l}/annuaire`)
  redirect(withFlash(page, 'ok', 'directory_saved'))
}
