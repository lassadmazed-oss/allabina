'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { METRE_FILE_MAX, METRE_LIMITS, devisWorthy, isMetreKind, isMetreSource, metreFileKind, parsePastedMetre, parseQuantity } from '@/lib/metres'
import { xlsxSheets } from '@/lib/xlsx-rows'
import { choiceItemCodes, choiceLabel } from '@/lib/choice-devis'
import { applyChoices, boardRequestOf, categoryRules, sentChoices } from '@/lib/choice-devis-apply'
import { inScope, libraryPrices } from '@/lib/price-status'
import { type PickRow, SCOPE_CHOICES, baremePrice, isScopeChoice, laborBaremePrice } from '@/lib/bordereau'
import { loadBordereau } from '@/lib/bordereau-data'
import { createWorkingDevis, fillBaremePrices } from '@/lib/devis-taqdiri'
import { sb } from '@/lib/supabase'

/**
 * الميتري (lib/metres.ts): الفريق يكتبه أو يلصقه، المسؤول التقني يصادق عليه، ثمّ يولّد منه ديفي.
 * القاعدة نفسها ترفض كلّ تعديل في ميتري مصادَق عليه؛ الفحص هنا يسبقها برسالة مفهومة.
 */

const pageOf = (locale: string, id: string) => `/${locale}/admin/metres/${id}`

type Metre = { id: string; project_id: string; status: string; title: string; kind: string; estimate_id: string | null; version_id: string | null }

async function metreOf(id: string): Promise<Metre | null> {
  if (!isUuid(id)) return null
  const { data } = await sb().from('metres').select('id, project_id, status, title, kind, estimate_id, version_id').eq('id', id).maybeSingle()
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
  // «استورد الكمّيات» شاشة وحدها (29/11/2026): اللصق الفارغ يرجع ليها، والنتيجة فوق الجدول
  if (parsed.lines.length === 0) redirect(withFlash(`${page}/import`, 'err', 'metre_paste_empty'))
  await importParsed(actor, metre, page, parsed, locale, 'paste')
}

/**
 * «هبّط ملفّ الكمّيات» (29/11/2026، صاحب المشروع: «اعطيني باج نهبطوا فيها الكونتيتي»): ملفّ Excel (.xlsx) ولّا CSV —
 * الجدول اللي نزل من «نزّل الجدول» معمّر، ولّا جدول الميتري متاع المكتب. نفس قراية اللصق: الكود، ومن بعدو أوّل رقم =
 * الكمّية. في Excel، الورقة اللي فيها أكثر سطور بكود وكمّية هي اللي تتقرا.
 */
export async function uploadMetreAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.metre')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  const screen = `${page}/import`
  if (metre.status !== 'draft') redirect(withFlash(page, 'err', 'metre_frozen'))

  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) redirect(withFlash(screen, 'err', 'metre_file_missing'))
  if (file.size > METRE_FILE_MAX) redirect(withFlash(screen, 'err', 'metre_file_big'))
  const kind = metreFileKind(file.name)
  if (!kind) redirect(withFlash(screen, 'err', 'metre_file_type'))
  const buf = Buffer.from(await file.arrayBuffer())

  let parsed: ReturnType<typeof parsePastedMetre>
  if (kind === 'xlsx') {
    let sheets: string[][][]
    try {
      sheets = xlsxSheets(buf, METRE_LIMITS.pasteLines)
    } catch {
      redirect(withFlash(screen, 'err', 'metre_file_bad'))
    }
    parsed = bestSheet(sheets)
  } else {
    parsed = parsePastedMetre(withoutBom(buf.toString('utf8')))
  }
  if (parsed.lines.length === 0) redirect(withFlash(screen, 'err', 'metre_file_empty'))
  await importParsed(actor, metre, page, parsed, locale, kind)
}

/** الكمّيات المقرية في الميتري: الكود المعروف يتبدّل ولّا يتزاد، والمجهول والبلا كمّية يتقالو فوق الجدول */
async function importParsed(
  actor: Awaited<ReturnType<typeof requireStaff>>,
  metre: Metre,
  page: string,
  parsed: ReturnType<typeof parsePastedMetre>,
  locale: ReturnType<typeof toLocale>,
  via: 'paste' | 'xlsx' | 'csv'
): Promise<never> {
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

  await audit(actor, 'metre.import', 'metre', metre.id, { after: { lines: done, unknown, no_quantity: parsed.skipped.map((s) => s.code), via } })
  revalidatePath(page)
  const report = new URLSearchParams({ ok: 'metre_imported', n: String(done) })
  if (unknown.length) report.set('unknown', unknown.slice(0, 30).join(' '))
  if (parsed.skipped.length) report.set('noqty', parsed.skipped.map((s) => s.code).slice(0, 30).join(' '))
  redirect(`${page}?${report.toString()}`)
}

const TAB = String.fromCharCode(9)
const NEWLINE = String.fromCharCode(10)
/** CSV من Excel يبدا بعلامة BOM */
const withoutBom = (text: string): string => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)

/** الورقة اللي فيها أكثر سطور بكود وكمّية */
function bestSheet(sheets: readonly string[][][]): ReturnType<typeof parsePastedMetre> {
  let best: ReturnType<typeof parsePastedMetre> = { lines: [], skipped: [] }
  for (const rows of sheets) {
    const parsed = parsePastedMetre(rows.map((r) => r.join(TAB)).join(NEWLINE))
    if (parsed.lines.length > best.lines.length) best = parsed
  }
  return best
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

  const made = await createDevisFromMetre(metre, actor, locale, page)
  const target = withFlash(`/${locale}/admin/devis/${made.version}`, 'ok', 'metre_devis_created')
  redirect(`${target}${made.outside > 0 ? `&hors=${made.outside}` : ''}${made.added > 0 ? `&choix=${made.added}` : ''}`)
}

/**
 * الديفي من ميتري مصادَق عليه (ولّا من «ابعث للمصادقة» في «حضّر الديفي»): سطر لكلّ بند فيه كمّية في شطر المشروع،
 * بأسوام المكتبة (كلفة × الهامش)، ولّا بسوم البيع اللي تكتب للمشروع هذا في البوردرو (28/11/2026) — بلا هامش فوقو، والكلفة
 * تقعد في السطر للإدارة. ومن بعد قطع الحريف. غلطة ← redirect للصفحة.
 */
async function createDevisFromMetre(
  metre: Metre,
  actor: Awaited<ReturnType<typeof requireStaff>>,
  locale: ReturnType<typeof toLocale>,
  page: string,
  /** من «حضّر الديفي»: التشطيبات بأسوام الجدول (سطر لكلّ قطعة، سوم بيعها بلا هامش فوقو، وسوم الكاتالوج كلفة) */
  table?: { picks: readonly PickRow[]; rules: readonly { code: string; lot_code: string | null; work_item_code: string | null }[] }
): Promise<{ version: string; outside: number; added: number }> {
  const [{ data: lineData }, { data: projectData }, { data: lotData }] = await Promise.all([
    sb().from('metre_lines').select('work_item_id, work_category_id, designation, unit, quantity, sale_rate, detail, sort').eq('metre_id', metre.id).order('sort'),
    sb().from('projects').select('work_scope').eq('id', metre.project_id).maybeSingle(),
    sb().from('work_categories').select('id, stage_part'),
  ])
  const scope = (projectData?.work_scope as string[] | null | undefined) ?? null
  const partOf = new Map(((lotData ?? []) as { id: string; stage_part: string }[]).map((l) => [l.id, l.stage_part]))
  const worthy = ((lineData ?? []) as { work_item_id: string | null; work_category_id: string; designation: string; unit: string; quantity: number | null; sale_rate: number | null; detail: string | null; sort: number }[])
    .map((l) => ({ ...l, quantity: Number(l.quantity ?? 0), sale_rate: l.sale_rate === null ? null : Number(l.sale_rate) }))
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
  // ميتري «خدمة» متاع إصدار (29/11/2026): نفس الإصدار يتعمّر بالجدول — موش ديفي جديد
  let version: string | null = null
  let fromStatus = 'draft'
  if (metre.version_id) {
    const { data: target } = await sb().from('estimate_versions').select('id, status').eq('id', metre.version_id).maybeSingle()
    if (!target || (target.status !== 'draft' && target.status !== 'in_preparation')) redirect(withFlash(page, 'err', 'devis_not_editable'))
    const { error: clearError } = await sb().from('estimate_items').delete().eq('version_id', metre.version_id)
    if (clearError) redirect(withFlash(page, 'err', 'generic'))
    version = metre.version_id
    fromStatus = target.status as string
  } else {
    const { data: created, error } = await sb().rpc('create_estimate', { p_project: metre.project_id, p_title: `${prefix} — ${metre.title}`.slice(0, 160), p_actor: actor.userId })
    if (error || !created) redirect(withFlash(page, 'err', 'generic'))
    version = String(created)
  }

  const t = getDict(locale)
  const rows = lines.map((l, i) => {
    const w = l.work_item_id ? library.get(l.work_item_id) : undefined
    // بند بلا مكتبة: السوم ناقص، يتكتب في الديفي
    const priced = w ? libraryPrices(w) : { labor_rate: null, supply_rate: null, labor_price_status: 'missing' as const, supply_price_status: 'missing' as const }
    // سوم بيع من البوردرو: هو اللي يتحسب للحريف (بلا هامش)، والكلفة من المكتبة تقعد للإدارة؛ المالية هي اللي كتبتو
    const sale = l.sale_rate !== null ? { sale_rate: l.sale_rate, labor_price_status: 'confirmed' as const, supply_price_status: 'confirmed' as const } : {}
    return {
      version_id: String(version),
      work_category_id: l.work_category_id,
      work_item_id: w ? l.work_item_id : null,
      designation: l.designation,
      labor_unit: l.unit,
      labor_quantity: l.quantity,
      ...priced,
      ...sale,
      price_note: l.sale_rate !== null ? t.priceStatus.fromBordereau : w ? t.priceStatus.fromLibrary : null,
      // «كيف تحسبت» (detail) تقعد في الميتري للفريق: ملاحظة السطر تبان للحريف في العرض (30/11/2026، ديمو دوبلكس:
      // «من ملفّك: GO-15 …» و«تقدير: 0,395 للمتر × 140 م²» طلعو تحت البنود عند الحريف)
      sort: (i + 1) * 10,
    }
  })
  const { error: itemsError } = await sb().from('estimate_items').insert(rows)
  if (itemsError) redirect(withFlash(page, 'err', 'generic'))
  if (fromStatus === 'draft') await sb().rpc('set_estimate_status', { p_version: String(version), p_to: 'in_preparation', p_actor: actor.userId, p_note: null })

  const { data: estimate } = await sb().from('estimate_versions').select('estimate_id').eq('id', String(version)).maybeSingle()
  await sb().from('metres').update({ estimate_id: estimate?.estimate_id ?? null }).eq('id', metre.id)

  // قطع الحريف في نفس الديفي، و«مشروعي» يتربط بيه (صفحة المطلب تورّي هذا الديفي)
  let added = 0
  if (sent && sent.choices.length > 0) {
    if (table) {
      // التشطيبات من الجدول (29/11/2026): سطر لكلّ قطعة بكمّيتها وسوم بيعها كيما في «حضّر الديفي» — نفس المجموع
      const lotByCode = new Map(((lotData ?? []) as { id: string; stage_part: string; code?: string }[]).map((l) => [l.code ?? '', l.id]))
      const { data: lotCodes } = await sb().from('work_categories').select('id, code').eq('is_active', true).order('sort')
      for (const l of (lotCodes ?? []) as { id: string; code: string }[]) lotByCode.set(l.code, l.id)
      const itemLot = new Map(lines.filter((l) => l.work_item_id).map((l) => [l.work_item_id as string, l.work_category_id]))
      const { data: ruleItems } = await sb().from('work_items').select('id, code, work_category_id').in('code', table.rules.map((r) => r.work_item_code).filter((c): c is string => !!c))
      const lotOfItemCode = new Map(((ruleItems ?? []) as { id: string; code: string; work_category_id: string }[]).map((w) => [w.code, itemLot.get(w.id) ?? w.work_category_id]))
      const firstLot = ((lotCodes ?? []) as { id: string }[])[0]?.id
      const ruleOf = new Map(table.rules.map((r) => [r.code, r]))
      const pickLines = table.picks
        .filter((p) => p.state === 'ready')
        .map((p, i) => {
          const rule = ruleOf.get(p.pick.category_code)
          const lot = (rule?.work_item_code ? lotOfItemCode.get(rule.work_item_code) : undefined) ?? (rule?.lot_code ? lotByCode.get(rule.lot_code) : undefined) ?? firstLot
          return {
            version_id: String(version),
            work_category_id: lot as string,
            work_item_id: null,
            designation: choiceLabel(p.pick),
            labor_unit: p.unit,
            labor_quantity: p.quantity,
            labor_rate: null,
            supply_rate: p.pick.price,
            sale_rate: p.sale_rate,
            labor_price_status: 'confirmed' as const,
            supply_price_status: 'confirmed' as const,
            price_note: t.priceStatus.fromBordereau,
            sort: (rows.length + i + 1) * 10,
          }
        })
        .filter((l) => !!l.work_category_id)
      if (pickLines.length > 0) {
        const { error: picksError } = await sb().from('estimate_items').insert(pickLines)
        if (picksError) redirect(withFlash(`/${locale}/admin/devis/${String(version)}`, 'err', 'choices_failed'))
      }
      added = pickLines.length
    } else {
      try {
        added = (await applyChoices(String(version), sent.choices, locale)).added
      } catch {
        redirect(withFlash(`/${locale}/admin/devis/${String(version)}`, 'err', 'choices_failed'))
      }
    }
    if (estimate?.estimate_id) await sb().from('client_projects').update({ estimate_id: estimate.estimate_id }).eq('id', sent.boardId)
  }

  await audit(actor, 'metre.devis', 'metre', metre.id, { after: { version: String(version), lines: rows.length, outside_scope: outside, scope, choices: added, sale_prices: lines.filter((l) => l.sale_rate !== null).length } })
  revalidatePath(page)
  return { version: String(version), outside, added }
}

/**
 * «حضّر الديفي» في جدول واحد (28/11/2026، صاحب المشروع مع ماكيت الشاشة): «نفس الجدول، كل واحد يخدم في اختصاصه. التقني
 * يدخل أو يستورد الكميّات … المالية تعمّر سوم البيع HT يدويًا أو تجيبو من بارام الإدارة. إذا السوم جاي كسوم بيع، ما نزيدوش
 * عليه هامش مرّة أخرى. تغيير سوم في ديفي يخصّ المشروع هذا وحده.»
 */

/** خانة رقم: فارغة ← null، غالطة ← 'bad' */
const numberField = (form: FormData, key: string, max: number): number | null | 'bad' => {
  const raw = str(form, key)
  if (raw === '') return null
  const n = parseQuantity(raw)
  return n === null || n > max ? 'bad' : n
}

/**
 * «احفظ مسوّدة»: كلّ واحد يكتب في خانتو — الكمّية لمن عندو «الميتري»، سوم البيع لمن عندو «أسوام الديفي». كمّية فارغة =
 * ناقصة، 0 = ما يلزمش. السوم يتحفظ في سطر الميتري متاع المشروع هذا وحدو.
 */
export async function saveBordereauAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.read')
  const canQty = actor.permissions.has('estimates.metre')
  const canPrice = actor.permissions.has('estimates.prices')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#bordereau`
  if (!canQty && !canPrice) redirect(back('err', 'forbidden'))
  if (metre.status !== 'draft') redirect(back('err', 'metre_frozen'))

  const ids = form.getAll('item').map(String).filter(isUuid)
  const pickIds = form.getAll('pick').map(String).filter(isUuid)
  if (ids.length === 0 && pickIds.length === 0) redirect(back('err', 'metre_paste_empty'))
  const [{ data: library }, { data: present }] = await Promise.all([
    sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').in('id', ids),
    sb().from('metre_lines').select('id, work_item_id, quantity, sale_rate').eq('metre_id', metre.id),
  ])
  const byId = new Map(((library ?? []) as Library[]).map((w) => [w.id, w]))
  const existing = new Map(
    ((present ?? []) as { id: string; work_item_id: string | null; quantity: number | null; sale_rate: number | null }[]).filter((l) => l.work_item_id).map((l) => [l.work_item_id as string, l])
  )

  // كلّ الخانات تتفحص قبل ما يتكتب حتّى شيء
  const wanted: { w: Library; quantity?: number | null; sale_rate?: number | null }[] = []
  for (const id of ids) {
    const w = byId.get(id)
    if (!w) continue
    const want: { w: Library; quantity?: number | null; sale_rate?: number | null } = { w }
    if (canQty && form.has(`q_${id}`)) {
      const q = numberField(form, `q_${id}`, METRE_LIMITS.quantity)
      if (q === 'bad') redirect(back('err', 'quantity_invalid'))
      want.quantity = q
    }
    if (canPrice && form.has(`p_${id}`)) {
      const p = numberField(form, `p_${id}`, 10_000_000)
      if (p === 'bad') redirect(back('err', 'amount_invalid'))
      want.sale_rate = p
    }
    wanted.push(want)
  }

  // التشطيبات (29/11/2026): كمّية وسوم كلّ قطعة؛ كيما اختارها الحريف (ولّا فارغ) = بلا تبديل
  const picksData = pickIds.length > 0 ? await loadBordereau(metre) : null
  const pickOf = new Map((picksData?.picks ?? []).map((x) => [x.pick.article_id, x]))
  const pickWanted: { article_id: string; quantity: number | null; sale_rate: number | null }[] = []
  for (const id of pickIds) {
    const row = pickOf.get(id)
    if (!row) continue
    let quantity = row.edited.quantity ? row.quantity : null
    let sale_rate = row.edited.sale_rate ? row.sale_rate : null
    if (canQty && form.has(`cq_${id}`)) {
      const q = numberField(form, `cq_${id}`, METRE_LIMITS.quantity)
      if (q === 'bad') redirect(back('err', 'quantity_invalid'))
      quantity = q === null || q === row.defaults.quantity ? null : q
    }
    if (canPrice && form.has(`cp_${id}`)) {
      const v = numberField(form, `cp_${id}`, 10_000_000)
      if (v === 'bad') redirect(back('err', 'amount_invalid'))
      sale_rate = v === null || v === row.defaults.sale_rate ? null : v
    }
    const before = { quantity: row.edited.quantity ? row.quantity : null, sale_rate: row.edited.sale_rate ? row.sale_rate : null }
    if (before.quantity === quantity && before.sale_rate === sale_rate) continue
    pickWanted.push({ article_id: id, quantity, sale_rate })
  }

  let sort = await nextSort(metre.id)
  let quantities = 0
  let prices = 0
  for (const x of pickWanted) {
    const { error } = await sb()
      .from('metre_choices')
      .upsert({ metre_id: metre.id, article_id: x.article_id, quantity: x.quantity, sale_rate: x.sale_rate, updated_by: actor.userId, updated_at: new Date().toISOString() }, { onConflict: 'metre_id,article_id' })
    if (error) redirect(back('err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
  }
  for (const { w, quantity, sale_rate } of wanted) {
    const line = existing.get(w.id)
    const patch: { quantity?: number | null; sale_rate?: number | null } = {}
    if (quantity !== undefined && (line ? (line.quantity === null ? null : Number(line.quantity)) !== quantity : quantity !== null)) patch.quantity = quantity
    if (sale_rate !== undefined && (line ? (line.sale_rate === null ? null : Number(line.sale_rate)) !== sale_rate : sale_rate !== null)) patch.sale_rate = sale_rate
    if (Object.keys(patch).length === 0) continue
    // كمّية تكتبت باليد في الجدول = الفريق قاسها («بلان»)، حتّى كان السطر جا من النسب (30/11/2026)
    const typed = 'quantity' in patch && patch.quantity !== null ? { source: 'mesure' as const } : {}
    const { error } = line
      ? await sb().from('metre_lines').update({ ...patch, ...typed }).eq('id', line.id)
      : await sb().from('metre_lines').insert({ metre_id: metre.id, ...lineFromLibrary(locale, w), quantity: patch.quantity ?? null, sale_rate: patch.sale_rate ?? null, source: 'mesure', sort: (sort += 10) })
    if (error) redirect(back('err', error.message.includes('frozen') ? 'metre_frozen' : 'generic'))
    if ('quantity' in patch) quantities++
    if ('sale_rate' in patch) prices++
  }

  await audit(actor, 'metre.bordereau', 'metre', metre.id, { after: { quantities, prices, finishes: pickWanted } })
  revalidatePath(page)
  redirect(back('ok', 'saved'))
}

/** «جيب الأسوام من البارام»: كلّ سطر بلا سوم بيع ياخو سوم المكتبة × (1 + الهامش) — للمشروع هذا وحدو */
export async function fillBaremeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prices')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#bordereau`
  if (metre.status !== 'draft') redirect(back('err', 'metre_frozen'))

  // السلعة جاية من قطعة الحريف (التشطيبات): البارام فيه اليد برك (lib/devis-taqdiri.ts)
  const filled = await fillBaremePrices(metre, locale)
  if (filled === 'frozen' || filled === 'error') redirect(back('err', filled === 'frozen' ? 'metre_frozen' : 'generic'))
  await audit(actor, 'metre.bareme', 'metre', metre.id, { after: { filled } })
  revalidatePath(page)
  redirect(back('ok', filled > 0 ? 'prices_filled' : 'prices_none'))
}

/** «شطر الأشغال»: يحدّد البنود. مشروع بلا شطر يتطلب منّو الاختيار قبل الجدول */
export async function setBordereauScopeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.metre')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#bordereau`
  if (metre.status !== 'draft') redirect(back('err', 'metre_frozen'))
  const choice = str(form, 'scope')
  if (!isScopeChoice(choice)) redirect(back('err', 'scope_required'))

  const { data: before } = await sb().from('projects').select('work_scope').eq('id', metre.project_id).maybeSingle()
  const { error } = await sb().from('projects').update({ work_scope: [...SCOPE_CHOICES[choice]] }).eq('id', metre.project_id)
  if (error) redirect(back('err', 'generic'))
  await audit(actor, 'project.scope', 'project', metre.project_id, { before: { work_scope: before?.work_scope ?? null }, after: { work_scope: SCOPE_CHOICES[choice] } })
  // الديفي التقديري (29/11/2026): كي يتختار الشطر، أسوام البارام تتعمّر وحدها — الجدول يجي كامل
  if (metre.version_id && metre.kind === 'approximatif') await fillBaremePrices(metre, locale)
  revalidatePath(page)
  redirect(back('ok', 'saved'))
}

/**
 * «ابعث للمصادقة»: الجدول كامل (كلّ بند في الشطر عندو كمّية وسوم، ولّا «ما يلزمش») ← الكمّيات تتجمّد، الديفي يتعمل
 * بنفس أسوام البيع، ويمشي للإدارة. بعد المصادقة: نسخة الحريف بنفس المجاميع (EstimateDocument)، والكلفة تقعد في الإدارة.
 */
export async function sendBordereauAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  await sendBordereau(form, locale, actor, false)
}

/**
 * «صادق على الديفي» (النموذج V3، صاحب المشروع، 02/12/2026: زرّ واحد): لمن يحضّر ويصادق زوز، الجدول الكامل يولّي ديفي
 * ويتصادق عليه في ضغطة وحدة — نفس «ابعث للمصادقة» ثمّ نفس «صادق» (set_estimate_status، والسجلّ مرّتين).
 */
export async function approveBordereauAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.validate')
  // يحضّر ويصادق زوز: الصلاحيتين
  if (!actor.permissions.has('estimates.prepare')) redirect(`/${locale}/interdit`)
  await sendBordereau(form, locale, actor, true)
}

/** «ابعث للمصادقة» و«صادق على الديفي»: نفس الطريق، والهويّة مفحوصة قبل في كلّ زرّ */
async function sendBordereau(form: FormData, locale: ReturnType<typeof toLocale>, actor: Awaited<ReturnType<typeof requireStaff>>, approve: boolean): Promise<void> {
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#bordereau`
  if (metre.status !== 'draft') redirect(back('err', 'metre_frozen'))
  if (metre.estimate_id) redirect(back('err', 'metre_has_devis'))

  const data = await loadBordereau(metre)
  if (!data.scope) redirect(back('err', 'scope_required'))
  const totals = data.totals
  if (!totals.complete) redirect(back('err', 'bordereau_incomplete'))

  const { error } = await sb().from('metres').update({ status: 'validated', validated_by: actor.userId, validated_at: new Date().toISOString() }).eq('id', metre.id).eq('status', 'draft')
  if (error) redirect(back('err', 'generic'))
  await audit(actor, 'metre.validate', 'metre', metre.id, { before: { status: 'draft' }, after: { status: 'validated', lines: totals.ready, by: 'bordereau' } })

  // التشطيبات بأسوام الجدول (موش من جديد من الكاتالوج): نفس المجموع
  const made = await createDevisFromMetre({ ...metre, status: 'validated' }, actor, locale, page, { picks: data.picks, rules: data.rules })
  const { error: submitError } = await sb().rpc('set_estimate_status', { p_version: made.version, p_to: 'pending_validation', p_actor: actor.userId, p_note: null })
  const devis = `/${locale}/admin/devis/${made.version}`
  if (submitError) redirect(withFlash(devis, 'err', 'generic'))
  await audit(actor, 'estimate.submit', 'estimate_version', made.version, { before: { status: 'in_preparation' }, after: { status: 'pending_validation', from: 'bordereau' } })
  if (approve) {
    const { error: validateError } = await sb().rpc('set_estimate_status', { p_version: made.version, p_to: 'validated', p_actor: actor.userId, p_note: null })
    if (validateError) redirect(withFlash(devis, 'err', 'generic'))
    await audit(actor, 'estimate.validate', 'estimate_version', made.version, { before: { status: 'pending_validation' }, after: { status: 'validated', from: 'bordereau' } })
  }
  revalidatePath(page)
  redirect(withFlash(devis, 'ok', approve ? 'estimate_validated' : 'estimate_submitted'))
}

/**
 * «اعمل الديفي النهائي» (29/11/2026، صاحب المشروع: «دي في استيماتيف … وفما دي في فينال، الفينال هو المصادق عليه»): من
 * الديفي التقديري، ديفي جديد بميتري خدمة «نهائي» — نفس أسوام البيع ونفس التشطيبات، والكمّيات فارغة: التقني يعمّرها من
 * الميتري الحقيقي (يكتبها ولّا يهبّط الملفّ).
 */
export async function finalFromEstimativeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const metre = await metreOf(str(form, 'metre_id'))
  if (!metre) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = pageOf(locale, metre.id)
  if (metre.kind !== 'approximatif') redirect(withFlash(page, 'err', 'generic'))

  const [{ data: lineData }, { data: choiceData }, { data: project }] = await Promise.all([
    sb().from('metre_lines').select('work_item_id, sale_rate').eq('metre_id', metre.id).not('work_item_id', 'is', null),
    sb().from('metre_choices').select('article_id, sale_rate').eq('metre_id', metre.id),
    sb().from('projects').select('client_name, ref').eq('id', metre.project_id).maybeSingle(),
  ])
  const t = getDict(locale)
  const made = await createWorkingDevis({
    projectId: metre.project_id,
    title: `${t.metres.estimative.finalPrefix} — ${(project?.client_name as string | null) || (project?.ref as string | undefined) || metre.title}`,
    kind: 'definitif',
    actorId: actor.userId,
    locale,
    lines: ((lineData ?? []) as { work_item_id: string; sale_rate: number | null }[]).map((l) => ({
      work_item_id: l.work_item_id,
      quantity: null,
      sale_rate: l.sale_rate === null ? null : Number(l.sale_rate),
      detail: null,
    })),
  })
  if (!made) redirect(withFlash(page, 'err', 'generic'))
  // أسوام التشطيبات اللي تبدّلت في التقديري تقعد؛ الكمّيات من الميتري الحقيقي
  const prices = ((choiceData ?? []) as { article_id: string; sale_rate: number | null }[]).filter((c) => c.sale_rate !== null)
  if (prices.length > 0) {
    await sb().from('metre_choices').insert(prices.map((c) => ({ metre_id: made.metreId, article_id: c.article_id, quantity: null, sale_rate: c.sale_rate, updated_by: actor.userId })))
  }
  await audit(actor, 'estimate.final', 'estimate_version', made.versionId, { after: { from_metre: metre.id } })
  redirect(withFlash(pageOf(locale, made.metreId), 'ok', 'final_ready'))
}
