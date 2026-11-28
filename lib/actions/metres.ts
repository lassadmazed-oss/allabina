'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { METRE_LIMITS, devisWorthy, isMetreKind, isMetreSource, parsePastedMetre, parseQuantity } from '@/lib/metres'
import { choiceItemCodes } from '@/lib/choice-devis'
import { applyChoices, boardRequestOf, categoryRules, sentChoices } from '@/lib/choice-devis-apply'
import { inScope, libraryPrices } from '@/lib/price-status'
import { sb } from '@/lib/supabase'

/**
 * الميتري (lib/metres.ts): الفريق يكتبه أو يلصقه، المسؤول التقني يصادق عليه، ثمّ يولّد منه ديفي.
 * القاعدة نفسها ترفض كلّ تعديل في ميتري مصادَق عليه؛ الفحص هنا يسبقها برسالة مفهومة.
 */

const pageOf = (locale: string, id: string) => `/${locale}/admin/metres/${id}`

type Metre = { id: string; project_id: string; status: string; title: string; kind: string; estimate_id: string | null }

async function metreOf(id: string): Promise<Metre | null> {
  if (!isUuid(id)) return null
  const { data } = await sb().from('metres').select('id, project_id, status, title, kind, estimate_id').eq('id', id).maybeSingle()
  return (data as Metre | null) ?? null
}

/** وثيقة «بلان» من نفس المشروع، أو لا شيء */
async function planOf(projectId: string, raw: string): Promise<string | null | 'bad'> {
  if (!raw) return null
  if (!isUuid(raw)) return 'bad'
  const { data } = await sb().from('project_documents').select('id').eq('id', raw).eq('project_id', projectId).eq('kind', 'plan').maybeSingle()
  return data ? raw : 'bad'
}

type Library = { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }

const lineFromLibrary = (locale: string, w: Library) => ({
  work_item_id: w.id,
  work_category_id: w.work_category_id,
  code: w.code,
  designation: (locale === 'fr' ? w.name_fr : w.name_ar).slice(0, 200),
  unit: w.unit,
})

async function nextSort(metreId: string): Promise<number> {
  const { data } = await sb().from('metre_lines').select('sort').eq('metre_id', metreId).order('sort', { ascending: false }).limit(1).maybeSingle()
  return ((data?.sort as number | undefined) ?? 0) + 10
}

// ───────────────────────────────────────────────── الميتري نفسه

export async function createMetreAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.metre')
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const back = `/${locale}/admin/projets/${projectId}?tab=etude#metres`
  const { data: project } = await sb().from('projects').select('id, status').eq('id', projectId).maybeSingle()
  if (!project || project.status === 'archived') redirect(withFlash(back, 'err', 'not_found'))

  const title = str(form, 'title')
  const kind = str(form, 'kind')
  if (title.length < 2) redirect(withFlash(back, 'err', 'metre_title_required'))
  if (!isMetreKind(kind)) redirect(withFlash(back, 'err', 'generic'))
  const plan = await planOf(projectId, str(form, 'plan_document_id'))
  if (plan === 'bad') redirect(withFlash(back, 'err', 'not_found'))

  const { data, error } = await sb()
    .from('metres')
    .insert({ project_id: projectId, title: title.slice(0, METRE_LIMITS.title), kind, plan_document_id: plan, created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(back, 'err', 'generic'))

  await audit(actor, 'metre.create', 'metre', data.id as string, { after: { ref: data.ref, project_id: projectId, title, kind } })
  revalidatePath(back)
  redirect(withFlash(pageOf(locale, data.id as string), 'ok', 'metre_created'))
}

export async function saveMetreAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.metre')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  if (metre.status !== 'draft') redirect(withFlash(page, 'err', 'metre_frozen'))

  const title = str(form, 'title')
  const kind = str(form, 'kind')
  if (title.length < 2) redirect(withFlash(page, 'err', 'metre_title_required'))
  if (!isMetreKind(kind)) redirect(withFlash(page, 'err', 'generic'))
  const plan = await planOf(metre.project_id, str(form, 'plan_document_id'))
  if (plan === 'bad') redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb()
    .from('metres')
    .update({ title: title.slice(0, METRE_LIMITS.title), kind, plan_document_id: plan, notes: opt(form, 'notes')?.slice(0, METRE_LIMITS.notes) ?? null })
    .eq('id', metre.id)
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── السطور

/** بند من المكتبة بكمّيته؛ إن كان في الميتري من قبل تُبدَّل كمّيته */
export async function addMetreLineAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.metre')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  if (metre.status !== 'draft') redirect(withFlash(page, 'err', 'metre_frozen'))

  const workItemId = str(form, 'work_item_id')
  const quantity = parseQuantity(str(form, 'quantity'))
  const source = str(form, 'source') || 'estime'
  if (!isUuid(workItemId)) redirect(`${withFlash(page, 'err', 'metre_item_required')}#add-line`)
  if (quantity === null) redirect(`${withFlash(page, 'err', 'quantity_invalid')}#add-line`)
  if (!isMetreSource(source)) redirect(withFlash(page, 'err', 'generic'))
  const { data: w } = await sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').eq('id', workItemId).maybeSingle()
  if (!w) redirect(withFlash(page, 'err', 'not_found'))

  const detail = opt(form, 'detail')?.slice(0, METRE_LIMITS.detail) ?? null
  const { data: existing } = await sb().from('metre_lines').select('id').eq('metre_id', metre.id).eq('code', w.code).maybeSingle()
  const { error } = existing
    ? await sb().from('metre_lines').update({ quantity, detail, source }).eq('id', existing.id)
    : await sb().from('metre_lines').insert({ metre_id: metre.id, ...lineFromLibrary(locale, w as Library), quantity, detail, source, sort: await nextSort(metre.id) })
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'metre_line_added')}#lines`)
}

export async function saveMetreLineAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.metre')
  const lineId = str(form, 'line_id')
  if (!isUuid(lineId)) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const { data: line } = await sb().from('metre_lines').select('id, metre_id').eq('id', lineId).maybeSingle()
  if (!line) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, line.metre_id as string)

  const quantity = parseQuantity(str(form, 'quantity'))
  const source = str(form, 'source')
  if (quantity === null) redirect(`${withFlash(page, 'err', 'quantity_invalid')}#line-${lineId}`)
  if (!isMetreSource(source)) redirect(withFlash(page, 'err', 'generic'))
  const { error } = await sb()
    .from('metre_lines')
    .update({ quantity, source, detail: opt(form, 'detail')?.slice(0, METRE_LIMITS.detail) ?? null })
    .eq('id', lineId)
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'saved')}#line-${lineId}`)
}

export async function deleteMetreLineAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.metre')
  const lineId = str(form, 'line_id')
  if (!isUuid(lineId)) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const { data: line } = await sb().from('metre_lines').select('id, metre_id').eq('id', lineId).maybeSingle()
  if (!line) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, line.metre_id as string)
  const { error } = await sb().from('metre_lines').delete().eq('id', lineId)
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'saved')}#lines`)
}

/**
 * لصق من جدول: «الرقم ← الكمّية ← كيف حُسبت ← المصدر». كلّ رقم يُبحث في المكتبة؛ ما كان في الميتري
 * تُبدَّل كمّيته، والباقي يُزاد. الرقم المجهول والبند بلا كمّية يُعدّان ويُقالان، لا يُخمَّنان.
 */
export async function importMetreAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.metre')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  if (metre.status !== 'draft') redirect(withFlash(page, 'err', 'metre_frozen'))

  const parsed = parsePastedMetre(str(form, 'paste'))
  if (parsed.lines.length === 0) redirect(`${withFlash(page, 'err', 'metre_paste_empty')}#import`)

  const codes = [...new Set(parsed.lines.map((l) => l.code))]
  const [{ data: library }, { data: present }] = await Promise.all([
    sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').in('code', codes),
    sb().from('metre_lines').select('id, code').eq('metre_id', metre.id),
  ])
  const byCode = new Map(((library ?? []) as Library[]).map((w) => [w.code, w]))
  const existing = new Map(((present ?? []) as { id: string; code: string | null }[]).filter((l) => l.code).map((l) => [l.code as string, l.id]))

  let sort = await nextSort(metre.id)
  const unknown: string[] = []
  let done = 0
  for (const line of parsed.lines) {
    const w = byCode.get(line.code)
    if (!w) {
      unknown.push(line.code)
      continue
    }
    const id = existing.get(line.code)
    const { error } = id
      ? await sb().from('metre_lines').update({ quantity: line.quantity, detail: line.detail, source: line.source }).eq('id', id)
      : await sb().from('metre_lines').insert({ metre_id: metre.id, ...lineFromLibrary(locale, w), quantity: line.quantity, detail: line.detail, source: line.source, sort: (sort += 10) })
    if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
    if (!id) existing.set(line.code, 'new')
    done++
  }

  await audit(actor, 'metre.import', 'metre', metre.id, { after: { lines: done, unknown, no_quantity: parsed.skipped.map((s) => s.code) } })
  revalidatePath(page)
  const report = new URLSearchParams({ ok: 'metre_imported', n: String(done) })
  if (unknown.length) report.set('unknown', unknown.slice(0, 30).join(' '))
  if (parsed.skipped.length) report.set('noqty', parsed.skipped.map((s) => s.code).slice(0, 30).join(' '))
  redirect(`${page}?${report.toString()}#lines`)
}

// ───────────────────────────────────────────────── المصادقة والديفي

/** «المسؤول التقني … ديما ثمّ شكون يثبّت»: المصادقة تجمّد الميتري */
export async function validateMetreAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.validate')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  if (metre.status !== 'draft') redirect(withFlash(page, 'err', 'metre_frozen'))
  const { count } = await sb().from('metre_lines').select('id', { count: 'exact', head: true }).eq('metre_id', metre.id).gt('quantity', 0)
  if (!count) redirect(withFlash(page, 'err', 'metre_empty'))

  const { error } = await sb().from('metres').update({ status: 'validated', validated_by: actor.userId, validated_at: new Date().toISOString() }).eq('id', metre.id).eq('status', 'draft')
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'metre.validate', 'metre', metre.id, { before: { status: 'draft' }, after: { status: 'validated', lines: count } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'metre_validated'))
}

/**
 * ديفي من ميتري مصادَق عليه: سطر لكلّ بند بكمّية، بسعر اليد وسعر السلعة من المكتبة (المعتمد، وإلّا
 * منتصف المدى)، ونسب ربح الشركة من الإعدادات. الديفي يُكمَّل ويُصادق عليه كأيّ ديفي.
 *
 * مراجعة الكرّاس (26/11/2026): الديفي ياخو كان البنود اللي لوطها داخل في أشطر المشروع («الأشغال
 * الكبرى برك» ← الأشغال الكبرى برك)؛ الباقي يقعد في الميتري ويتقال عددو. وكلّ سطر يحمل بند المكتبة
 * اللي جا منه وحالة سومو (معتمد / مؤقّت / ناقص).
 */
export async function generateDevisAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  if (metre.status !== 'validated') redirect(withFlash(page, 'err', 'metre_not_validated'))
  if (metre.estimate_id) redirect(withFlash(page, 'err', 'metre_has_devis'))

  const [{ data: lineData }, { data: projectData }, { data: lotData }] = await Promise.all([
    sb().from('metre_lines').select('work_item_id, work_category_id, designation, unit, quantity, detail, sort').eq('metre_id', metre.id).order('sort'),
    sb().from('projects').select('work_scope').eq('id', metre.project_id).maybeSingle(),
    sb().from('work_categories').select('id, stage_part'),
  ])
  const scope = (projectData?.work_scope as string[] | null | undefined) ?? null
  const partOf = new Map(((lotData ?? []) as { id: string; stage_part: string }[]).map((l) => [l.id, l.stage_part]))
  const worthy = ((lineData ?? []) as { work_item_id: string | null; work_category_id: string; designation: string; unit: string; quantity: number; detail: string | null; sort: number }[])
    .map((l) => ({ ...l, quantity: Number(l.quantity) }))
    .filter(devisWorthy)
  if (worthy.length === 0) redirect(withFlash(page, 'err', 'metre_empty'))

  // الاختيارات في نفس الديفي (26/11/2026): «مشروعي» اللي بعثو الحريف لمطلب هذا المشروع. البنود اللي
  // تطلبها قطعو (التركيب) تدخل حتّى برّا الأشغال المطلوبة: الحريف هو اللي طلبها
  const requestId = await boardRequestOf(metre.project_id)
  const sent = requestId ? await sentChoices(requestId) : null
  const codes = sent ? choiceItemCodes(sent.choices, await categoryRules()) : new Set<string>()
  const { data: choiceItemData } = codes.size ? await sb().from('work_items').select('id').in('code', [...codes]) : { data: [] }
  const choiceItems = new Set(((choiceItemData ?? []) as { id: string }[]).map((w) => w.id))

  // برّا الأشغال المطلوبة: ما يدخلش للديفي، إلّا بند تطلبو قطعة اختارها الحريف
  const lines = worthy.filter((l) => inScope(partOf.get(l.work_category_id), scope) || (!!l.work_item_id && choiceItems.has(l.work_item_id)))
  const outside = worthy.length - lines.length
  if (lines.length === 0) redirect(withFlash(page, 'err', 'metre_scope_empty'))

  const ids = lines.map((l) => l.work_item_id).filter((x): x is string => !!x)
  const { data: libraryData } = ids.length
    ? await sb().from('work_items').select('id, labor_min, labor_max, labor_rate, supply_min, supply_max, supply_rate, supply_provisional').in('id', ids)
    : { data: [] }
  const library = new Map(
    ((libraryData ?? []) as { id: string; labor_min: number | null; labor_max: number | null; labor_rate: number | null; supply_min: number | null; supply_max: number | null; supply_rate: number | null; supply_provisional: boolean }[]).map((w) => [w.id, w])
  )

  const prefix = metre.kind === 'definitif' ? (locale === 'fr' ? 'Devis définitif' : 'ديفي نهائي') : locale === 'fr' ? 'Devis approximatif' : 'ديفي تقريبي'
  const { data: version, error } = await sb().rpc('create_estimate', { p_project: metre.project_id, p_title: `${prefix} — ${metre.title}`.slice(0, 160), p_actor: actor.userId })
  if (error || !version) redirect(withFlash(page, 'err', 'generic'))

  const note = getDict(locale).priceStatus.fromLibrary
  const rows = lines.map((l, i) => {
    const w = l.work_item_id ? library.get(l.work_item_id) : undefined
    // بند بلا مكتبة: السوم ناقص، يتكتب في الديفي
    const priced = w ? libraryPrices(w) : { labor_rate: null, supply_rate: null, labor_price_status: 'missing' as const, supply_price_status: 'missing' as const }
    return {
      version_id: String(version),
      work_category_id: l.work_category_id,
      work_item_id: w ? l.work_item_id : null,
      designation: l.designation,
      labor_unit: l.unit,
      labor_quantity: l.quantity,
      ...priced,
      price_note: w ? note : null,
      note: l.detail,
      sort: (i + 1) * 10,
    }
  })
  const { error: itemsError } = await sb().from('estimate_items').insert(rows)
  if (itemsError) redirect(withFlash(page, 'err', 'generic'))
  await sb().rpc('set_estimate_status', { p_version: String(version), p_to: 'in_preparation', p_actor: actor.userId, p_note: null })

  const { data: estimate } = await sb().from('estimate_versions').select('estimate_id').eq('id', String(version)).maybeSingle()
  await sb().from('metres').update({ estimate_id: estimate?.estimate_id ?? null }).eq('id', metre.id)

  // قطع الحريف في نفس الديفي، و«مشروعي» يتربط بيه (صفحة المطلب تورّي هذا الديفي)
  let added = 0
  if (sent && sent.choices.length > 0) {
    try {
      added = (await applyChoices(String(version), sent.choices, locale)).added
    } catch {
      redirect(withFlash(`/${locale}/admin/devis/${String(version)}`, 'err', 'choices_failed'))
    }
    if (estimate?.estimate_id) await sb().from('client_projects').update({ estimate_id: estimate.estimate_id }).eq('id', sent.boardId)
  }

  await audit(actor, 'metre.devis', 'metre', metre.id, { after: { version: String(version), lines: rows.length, outside_scope: outside, scope, choices: added } })
  revalidatePath(page)
  const target = withFlash(`/${locale}/admin/devis/${String(version)}`, 'ok', 'metre_devis_created')
  redirect(`${target}${outside > 0 ? `&hors=${outside}` : ''}${added > 0 ? `&choix=${added}` : ''}`)
}

/**
 * البوردرو في شاشة وحدة (28/11/2026، صاحب المشروع: «يخرج لنا التابلو … فيه كاز ناقص نعمروا له سوم … اسهل طريقه»):
 * كلّ كمّيات الجدول بضغطة وحدة. كمّية تتكتب ← السطر يتعمل ولّا يتبدّل؛ تتفرّغ ← تولّي 0 (السطر يقعد، وما يدخلش للديفي).
 * والسوم الناقص يتكتب في نفس الجدول، لمن عندو «أسوام البنود»: يتحفظ في المكتبة لكلّ مشروع جاي.
 */
export async function saveBordereauAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.metre')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#bordereau`
  if (metre.status !== 'draft') redirect(back('err', 'metre_frozen'))

  // البنود اللي كانت في الجدول (خانة مخفيّة لكلّ بند): بند تزاد للمكتبة من نافذة أخرى ما يتمسّش
  const ids = form.getAll('item').map(String).filter(isUuid)
  if (ids.length === 0) redirect(back('err', 'metre_paste_empty'))
  const [{ data: library }, { data: present }] = await Promise.all([
    sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit, labor_rate, supply_rate').in('id', ids),
    sb().from('metre_lines').select('id, work_item_id, quantity').eq('metre_id', metre.id),
  ])
  const byId = new Map(((library ?? []) as (Library & { labor_rate: number | null; supply_rate: number | null })[]).map((w) => [w.id, w]))
  const existing = new Map(((present ?? []) as { id: string; work_item_id: string | null; quantity: number }[]).filter((l) => l.work_item_id).map((l) => [l.work_item_id as string, l]))

  // الكمّيات: نفحصو الكلّ قبل ما نكتبو حتّى شيء
  const wanted: { w: Library; quantity: number }[] = []
  for (const id of ids) {
    const w = byId.get(id)
    if (!w) continue
    const raw = str(form, `q_${id}`)
    const quantity = raw === '' ? 0 : parseQuantity(raw)
    if (quantity === null) redirect(back('err', 'quantity_invalid'))
    wanted.push({ w, quantity })
  }

  // الأسوام الناقصة: يد عاملة وسلعة، لمن يعمّر أسوام البنود
  const prices: { id: string; labor_rate?: number; supply_rate?: number; supply_provisional?: false }[] = []
  if (actor.permissions.has('rates.workitems')) {
    for (const id of ids) {
      const w = byId.get(id)
      if (!w) continue
      const patch: { id: string; labor_rate?: number; supply_rate?: number; supply_provisional?: false } = { id }
      for (const [key, field] of [['pl', 'labor_rate'], ['ps', 'supply_rate']] as const) {
        const raw = str(form, `${key}_${id}`)
        if (raw === '') continue
        const value = parseQuantity(raw)
        if (value === null || value > 1_000_000) redirect(back('err', 'amount_invalid'))
        patch[field] = value
      }
      if (patch.supply_rate !== undefined) patch.supply_provisional = false
      if (patch.labor_rate !== undefined || patch.supply_rate !== undefined) prices.push(patch)
    }
  }

  let sort = await nextSort(metre.id)
  let changed = 0
  for (const { w, quantity } of wanted) {
    const line = existing.get(w.id)
    if (line) {
      if (Number(line.quantity) === quantity) continue
      const { error } = await sb().from('metre_lines').update({ quantity }).eq('id', line.id)
      if (error) redirect(back('err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
      changed++
    } else if (quantity > 0) {
      const { error } = await sb().from('metre_lines').insert({ metre_id: metre.id, ...lineFromLibrary(locale, w), quantity, source: 'mesure', sort: (sort += 10) })
      if (error) redirect(back('err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
      changed++
    }
  }
  for (const { id, ...patch } of prices) {
    const { error } = await sb().from('work_items').update({ ...patch, updated_by: actor.userId }).eq('id', id)
    if (error) redirect(back('err', 'generic'))
  }

  await audit(actor, 'metre.bordereau', 'metre', metre.id, { after: { lines: changed, prices: prices.length } })
  if (prices.length > 0) await audit(actor, 'workitem.prices', 'work_item', null, { after: { changed: prices.length, items: prices, from: 'bordereau' } })
  revalidatePath(page)
  redirect(back('ok', 'saved'))
}
