import 'server-only'
import { boardLineAmount, boardTotals, type BoardLine, type BoardSnapshot, type BoardTotals } from '@/lib/board'
import { sumAmounts } from '@/lib/choices'
import { sentChoicesOf, type RequestChoices } from '@/lib/finishes'
import { getCatalogueWithCovers, getChoiceCategories } from '@/lib/choice-queries'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import type { ChoiceCategory, QuantityMode } from '@/lib/choices'
import { getSimulatorConfig } from '@/lib/simulator-data'
import type { HousingType } from '@/lib/simulator'
import { sb } from '@/lib/supabase'

/**
 * قراءة «مشروعي». اللوحة قيد التحضير تُحسب عند كلّ قراءة من أثمان اليوم؛ والتي بُعثت
 * تُعرض كما كانت يوم بعثها (sent_snapshot). لا تقدير محفوظاً غيره.
 */

export type BoardProject = {
  id: string
  citizen_id: string
  housing_type: HousingType
  area_m2: number
  floors: number
  /** طريقة البناء: التقليدي أو البلوك… (construction_methods) */
  construction_method: string
  /** دار، أو تهيئة محلّ (بلا أشغال كبرى) */
  work_kind: 'construction' | 'amenagement'
  space_kind: string | null
  /** المرحلة اللي اختارها في التقدير (الأشغال الكبرى، نصف جاهز) — null لمن فتح لوحته بلا تقدير */
  completion_stage: string | null
  /** اختيارات التقدير كيما حسبها في المحاكي (`h_…`، `opt_…`) — null للّوحات قبل 05/12/2026 */
  estimate_choices: Record<string, string> | null
  model_id: string | null
  architect_id: string | null
  share_token: string
  status: 'draft' | 'sent'
  /** false: لوحة فُتحت باختيار قطعة، ومساحتها مقترحة إلى أن يكتب صاحبها معطيات داره */
  details_confirmed: boolean
  sent_at: string | null
  request_id: string | null
  estimate_id: string | null
  sent_snapshot: BoardSnapshot | null
}

export type Board = {
  project: BoardProject
  /** طريقة البناء التي حُسب بها الأساس، ونسبتها اليوم */
  method: { code: string; name_ar: string; name_fr: string; discount_rate: number } | null
  lines: BoardLine[]
  totals: BoardTotals
  categories: ChoiceCategory[]
  architect: { ref: string; company_name: string } | null
  model: { slug: string; title_ar: string; title_fr: string } | null
  tax_mode: 'ht' | 'ttc'
}

const PROJECT = 'id, citizen_id, housing_type, area_m2, floors, construction_method, work_kind, space_kind, completion_stage, estimate_choices, model_id, architect_id, share_token, status, details_confirmed, sent_at, request_id, estimate_id, sent_snapshot'

const toProject = (r: BoardProject): BoardProject => ({ ...r, area_m2: Number(r.area_m2), floors: Number(r.floors) })

async function build(project: BoardProject): Promise<Board> {
  // ما بُعث يُعرض كما رآه الحريف يومها
  if (project.status === 'sent' && project.sent_snapshot) {
    const snap = project.sent_snapshot
    const categories = await getChoiceCategories(false)
    return { project, lines: snap.lines, totals: snap.totals, categories, architect: snap.architect, model: snap.model, tax_mode: snap.tax_mode, method: snap.method ?? null }
  }

  // السرعة (25/11/2026): كلّ ما ما يستنّى حتّى حاجة يتقرا مع بعضو — كانت ستّة رحلات متتابعة
  const [categories, methods, { data: choiceData }, config, { data: architect }, { data: model }] = await Promise.all([
    getChoiceCategories(false),
    getConstructionMethods(),
    sb().from('client_project_choices').select('article_id, quantity, created_at').eq('project_id', project.id).order('created_at'),
    getSimulatorConfig(),
    project.architect_id
      ? sb().from('partner_directory').select('ref, company_name').eq('supplier_id', project.architect_id).eq('trade', 'architecte').maybeSingle()
      : Promise.resolve({ data: null }),
    project.model_id ? sb().from('house_models').select('slug, title_ar, title_fr').eq('id', project.model_id).eq('status', 'published').maybeSingle() : Promise.resolve({ data: null }),
  ])
  const choices = (choiceData ?? []) as { article_id: string; quantity: number }[]
  const ids = choices.map((c) => c.article_id)
  // الكاتالوج وصور القطع الكلّ في رحلة وحدة (صور اللي سُحبت من الكاتالوج معاهم)
  const { listed, covers: goneCovers } = await getCatalogueWithCovers(ids)
  const byId = new Map(listed.map((a) => [a.article_id, a]))

  // قطعة لم تعد معروضة (سُحبت، أو انتهى باك صاحبها): تبقى في القائمة باسمها، بلا ثمن
  const missing = ids.filter((id) => !byId.has(id))
  const { data: goneData } = missing.length
    ? await sb().from('partner_articles').select('id, ref, name, category_code, suppliers(ref, company_name)').in('id', missing)
    : { data: [] }
  const gone = new Map(((goneData ?? []) as unknown as { id: string; ref: string; name: string; category_code: string; suppliers: { ref: string; company_name: string } | null }[]).map((g) => [g.id, g]))
  const modeOf = (code: string): QuantityMode => categories.find((c) => c.code === code)?.quantity_mode ?? 'count'

  const lines: BoardLine[] = choices.flatMap((c): BoardLine[] => {
    const quantity = Number(c.quantity)
    const a = byId.get(c.article_id)
    if (a) {
      return [{ article_id: a.article_id, ref: a.ref, name: a.name, category_code: a.category_code, quantity_mode: a.quantity_mode, price: a.price, quantity, amount: boardLineAmount(a.price, quantity), partner_ref: a.partner_ref, company_name: a.company_name, cover: a.cover, available: true }]
    }
    const g = gone.get(c.article_id)
    if (!g) return []
    return [{ article_id: g.id, ref: g.ref, name: g.name, category_code: g.category_code, quantity_mode: modeOf(g.category_code), price: 0, quantity, amount: 0, partner_ref: g.suppliers?.ref ?? '', company_name: g.suppliers?.company_name ?? '', cover: goneCovers.get(g.id) ?? null, available: false }]
  })

  // الطريقة المحفوظة إن كانت ما زالت مفعَّلة، وإلّا التقليدي: الأساس لا يُحسب بنسبة من خارج القاعدة
  const chosen = pickMethod(methods, project.construction_method)
  const method = chosen ? { code: chosen.code, name_ar: chosen.name_ar, name_fr: chosen.name_fr, discount_rate: chosen.discount_rate } : null
  const totals = boardTotals(
    { housing_type: project.housing_type, area_m2: project.area_m2, floors: project.floors, work_kind: project.work_kind, space_kind: project.space_kind },
    lines,
    {
      rates: config.rates,
      typeFactor: config.factors.find((f) => f.housing_type === project.housing_type)?.factor ?? 1,
      floorExtraRate: config.settings.floor_extra_rate,
      methodDiscountRate: method?.discount_rate ?? 0,
    }
  )
  return {
    project,
    lines,
    totals,
    categories,
    architect: (architect as { ref: string; company_name: string } | null) ?? null,
    model: (model as { slug: string; title_ar: string; title_fr: string } | null) ?? null,
    tax_mode: config.settings.tax_mode,
    method,
  }
}

/**
 * اللوحة التي يشتغل عليها الحريف الآن: السلّة اللي مسّها آخر مرّة، وإلّا آخر ما بعث.
 * One open cart per request since 09/12/2026 (supabase/migrations/20270415090000_one_cart_per_request.sql, the owner's
 * yes): the one he works on is the one he touched last (updated_at — «اختار حاجاتك» on a request touches its cart).
 */
export async function getMyBoard(citizenId: string): Promise<Board | null> {
  const { data } = await sb().from('client_projects').select(PROJECT).eq('citizen_id', citizenId).order('status').order('updated_at', { ascending: false }).limit(1).maybeSingle()
  return data ? build(toProject(data as unknown as BoardProject)) : null
}

/**
 * سلّته قيد التحضير — للعمليات: المعرّف من الجلسة، لا من النموذج. بلا `requestId`: السلّة اللي يشتغل عليها (اللي
 * مسّها آخر مرّة)؛ بـ`requestId`: سلّة ذاك المطلب متاعو، وإلّا null.
 */
export async function getMyDraft(citizenId: string, requestId?: string): Promise<BoardProject | null> {
  let query = sb().from('client_projects').select(PROJECT).eq('citizen_id', citizenId).eq('status', 'draft')
  if (requestId) query = query.eq('request_id', requestId)
  const { data } = await query.order('updated_at', { ascending: false }).limit(1).maybeSingle()
  return data ? toProject(data as unknown as BoardProject) : null
}

/** the open cart of one of HIS requests, with its lines and totals (the «اختياراتي» page of that project), or null */
export async function getMyCartFor(citizenId: string, requestId: string): Promise<Board | null> {
  const draft = await getMyDraft(citizenId, requestId)
  return draft ? build(draft) : null
}

/** his open cart with no request yet (the catalogue's, before he picks a project): one per client at most */
export async function getLooseDraft(citizenId: string): Promise<BoardProject | null> {
  const { data } = await sb().from('client_projects').select(PROJECT).eq('citizen_id', citizenId).eq('status', 'draft').is('request_id', null).limit(1).maybeSingle()
  return data ? toProject(data as unknown as BoardProject) : null
}

/** how many pieces his cart with no request holds (the question before it becomes a project's cart) */
export async function looseCartPieces(citizenId: string): Promise<number> {
  const loose = await getLooseDraft(citizenId)
  if (!loose) return 0
  const { count } = await sb().from('client_project_choices').select('article_id', { count: 'exact', head: true }).eq('project_id', loose.id)
  return count ?? 0
}

/** رابط المشاركة: من عنده الرمز يقرأ */
export async function getBoardByToken(token: string): Promise<(Board & { owner: string }) | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null
  const { data } = await sb().from('client_projects').select(`${PROJECT}, citizens(full_name)`).eq('share_token', token).maybeSingle()
  if (!data) return null
  const board = await build(toProject(data as unknown as BoardProject))
  return { ...board, owner: (data as unknown as { citizens: { full_name: string } | null }).citizens?.full_name ?? '' }
}

/**
 * اللوحة التي جاء منها مطلب — للإدارة. المبعوثة وحدها: سلّة يعمّر فيها الحريف لمطلب (التشطيبات لكلّ مشروع، 08/12/2026)
 * تبقى عندو حتّى يبعثها. He may send a request's finishes again (09/12/2026: «بدّل اختياراتك» copies the set into a
 * new cart): the team reads the NEWEST set he sent; the older ones stay as history.
 */
export async function getBoardByRequest(requestId: string): Promise<Board | null> {
  const { data } = await sb().from('client_projects').select(PROJECT).eq('request_id', requestId).eq('status', 'sent').order('sent_at', { ascending: false }).limit(1).maybeSingle()
  return data ? build(toProject(data as unknown as BoardProject)) : null
}

/** the finishes he sent for one of HIS requests (read-only, the newest set), or null — by the session's file id and the request's */
export async function getMySentBoardFor(citizenId: string, requestId: string): Promise<Board | null> {
  const { data } = await sb()
    .from('client_projects')
    .select(PROJECT)
    .eq('citizen_id', citizenId)
    .eq('request_id', requestId)
    .eq('status', 'sent')
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data ? build(toProject(data as unknown as BoardProject)) : null
}

/** the cart in one line: how many pieces, and what the ones still in the catalogue cost today */
async function cartOf(projectId: string): Promise<{ pieces: number; amount: number }> {
  const { data } = await sb().from('client_project_choices').select('article_id, quantity').eq('project_id', projectId)
  const rows = (data ?? []) as { article_id: string; quantity: number }[]
  if (rows.length === 0) return { pieces: 0, amount: 0 }
  const { listed } = await getCatalogueWithCovers(rows.map((r) => r.article_id))
  const price = new Map(listed.map((a) => [a.article_id, a.price]))
  return { pieces: rows.length, amount: sumAmounts(rows.filter((r) => price.has(r.article_id)).map((r) => boardLineAmount(price.get(r.article_id) ?? 0, Number(r.quantity)))) }
}

/**
 * Finishes per project (owner, 08/12/2026): each of his requests and its finishes — the cart he fills for it now (one
 * per request since 09/12/2026, a change in progress included), else the newest set he sent (frozen). Keyed by request
 * id; by the session's file id only.
 */
export async function myRequestChoices(citizenId: string): Promise<Map<string, RequestChoices>> {
  const { data } = await sb()
    .from('client_projects')
    .select('id, request_id, status, sent_snapshot')
    .eq('citizen_id', citizenId)
    .not('request_id', 'is', null)
    .order('sent_at', { ascending: false, nullsFirst: false })
  const rows = (data ?? []) as { id: string; request_id: string; status: 'draft' | 'sent'; sent_snapshot: BoardSnapshot | null }[]
  const out = new Map<string, RequestChoices>()
  const carts = rows.filter((r) => r.status === 'draft')
  const lines = await Promise.all(carts.map((r) => cartOf(r.id)))
  carts.forEach((r, i) => out.set(r.request_id, { status: 'draft', ...lines[i] }))
  // the newest set first: the first one met for a request is the one the team reads
  for (const r of rows) if (r.status === 'sent' && !out.has(r.request_id)) out.set(r.request_id, sentChoicesOf(r.sent_snapshot))
  return out
}

/** the «اختياراتي» tab in one line: the cart he works on, else the last set he sent; null before any piece */
export async function myCartLine(citizenId: string): Promise<{ pieces: number; amount: number } | null> {
  const { data } = await sb().from('client_projects').select('id, status, sent_snapshot').eq('citizen_id', citizenId).order('status').order('updated_at', { ascending: false }).limit(1).maybeSingle()
  if (!data) return null
  const line = data.status === 'sent' ? sentChoicesOf(data.sent_snapshot as BoardSnapshot | null) : await cartOf(data.id as string)
  return line.pieces > 0 ? { pieces: line.pieces, amount: line.amount } : null
}

/** ما اختاره الحريف من هذه القطع (للكاتالوج: «في مشروعك») */
export async function chosenIds(citizenId: string): Promise<Set<string>> {
  const draft = await getMyDraft(citizenId)
  if (!draft) return new Set()
  const { data } = await sb().from('client_project_choices').select('article_id').eq('project_id', draft.id)
  return new Set(((data ?? []) as { article_id: string }[]).map((r) => r.article_id))
}

/**
 * اختيارات الحريف للصفحات العمومية المخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): القطع اللي في لوحته
 * والمعماري اللي اختارو. الصفحة تتبعث كيف الزائر، والمتصفّح يطلب هذا من /api/projet/mine.
 */
export async function myPicks(citizenId: string): Promise<{ articles: string[]; architect: string | null }> {
  const draft = await getMyDraft(citizenId)
  if (!draft) return { articles: [], architect: null }
  const { data } = await sb().from('client_project_choices').select('article_id').eq('project_id', draft.id)
  return { articles: ((data ?? []) as { article_id: string }[]).map((r) => r.article_id), architect: draft.architect_id }
}

/** كم قطعة في سلّته — الرقم بجانب «سلّتي» في رأس الصفحات */
export async function countMyChoices(citizenId: string): Promise<number> {
  const draft = await getMyDraft(citizenId)
  if (!draft) return 0
  const { count } = await sb().from('client_project_choices').select('article_id', { count: 'exact', head: true }).eq('project_id', draft.id)
  return count ?? 0
}
