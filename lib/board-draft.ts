import 'server-only'
import { BASKET_DEFAULTS, type BoardSnapshot } from '@/lib/board'
import { getLooseDraft, getMyBoard, getMyDraft, type Board, type BoardProject } from '@/lib/board-queries'
import { getCatalogueByIds } from '@/lib/choice-queries'
import { defaultQuantity } from '@/lib/choices'
import { cartHouseOf, type RequestHouse } from '@/lib/finishes'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { clearCarried, readCarried } from '@/lib/journey-carry'
import { sb } from '@/lib/supabase'
import { clearBasket, readBasket } from '@/lib/visitor-basket'

/**
 * فتح لوحة الحريف، ودخول ما حمله زائراً إليها. خارج lib/actions عمداً: كلّ ما يُصدَّر من ملفّ
 * 'use server' يصير عملية يناديها المتصفّح، وهاتان تأخذان معرّف الحريف — لا يُصدَّران من هناك.
 */

/**
 * لوحته قيد التحضير؛ تُفتح إن لم توجد — أوّل اختيار لا يسبقه نموذج يُملأ.
 * مسار واحد (21/11/2026): من حسب داره زائراً ثمّ عمل حسابه، تُفتح لوحته بداره هو (ما حمله من التقدير)،
 * مؤكَّدةً؛ وغيره بمعطيات مقترحة يؤكّدها من بعد.
 */
export async function ensureDraft(citizenId: string): Promise<BoardProject | null> {
  const draft = await getMyDraft(citizenId)
  if (draft) return draft
  const carried = await readCarried()
  const method = carried?.construction_method ? pickMethod(await getConstructionMethods(), carried.construction_method) : null
  const start = carried
    ? {
        housing_type: carried.housing_type,
        area_m2: carried.area_m2,
        floors: carried.floors,
        work_kind: carried.work_kind,
        space_kind: carried.space_kind,
        details_confirmed: true,
        ...(method ? { construction_method: method.code } : {}),
        ...(carried.stage ? { completion_stage: carried.stage, estimate_choices: carried.estimate_choices } : {}),
      }
    : { ...BASKET_DEFAULTS, details_confirmed: false }
  const { error } = await sb().from('client_projects').insert({ ...start, citizen_id: citizenId })
  // طلبان في نفس اللحظة: الفهرس يقبل مسودّة واحدة، فنقرأ التي سبقت
  if (error && error.code !== '23505') return null
  if (carried) await clearCarried()
  return getMyDraft(citizenId)
}

/** how many pieces a cart holds */
export async function piecesIn(projectId: string): Promise<number> {
  const { count } = await sb().from('client_project_choices').select('article_id', { count: 'exact', head: true }).eq('project_id', projectId)
  return count ?? 0
}

/**
 * «اختار حاجاتك» / «بدّل اختياراتك» on a cart that is open: it becomes the one he works on (the catalogue's «زيد لمشروعي»
 * and the header's count follow it, getMyDraft). updated_at is set by the table's trigger.
 */
export async function touchCart(citizenId: string, projectId: string): Promise<void> {
  await sb().from('client_projects').update({ updated_at: new Date().toISOString() }).eq('id', projectId).eq('citizen_id', citizenId).eq('status', 'draft')
}

/** the pieces were counted on another house: worked out again on this one (a quantity he typed included) */
async function recount(projectId: string, area: number): Promise<void> {
  const { data: rows } = await sb().from('client_project_choices').select('article_id').eq('project_id', projectId)
  const ids = ((rows ?? []) as { article_id: string }[]).map((r) => r.article_id)
  for (const article of await getCatalogueByIds(ids)) {
    await sb().from('client_project_choices').update({ quantity: defaultQuantity(article, area) }).eq('project_id', projectId).eq('article_id', article.article_id)
  }
}

/**
 * The cart of one of his requests that has none yet (one open cart per request, owner 09/12/2026): the cart with no
 * request — what he picked in the catalogue before choosing a project — becomes it, its pieces with it (the page asks
 * him first when it holds some); with none, a new cart on the request's house. Two clicks at once: the index keeps one
 * cart per request, the second reads the first.
 */
export async function startRequestCart(citizenId: string, req: RequestHouse & { id: string }): Promise<BoardProject | null> {
  const loose = await getLooseDraft(citizenId)
  if (loose) {
    const house = cartHouseOf(req, loose)
    const { data, error } = await sb()
      .from('client_projects')
      .update({ ...house, request_id: req.id })
      .eq('id', loose.id)
      .eq('citizen_id', citizenId)
      .eq('status', 'draft')
      .is('request_id', null)
      .select('id')
    if (error) return error.code === '23505' ? getMyDraft(citizenId, req.id) : null
    if (data?.length === 1) {
      if (house.area_m2 !== undefined && house.area_m2 !== loose.area_m2) await recount(loose.id, house.area_m2)
      return getMyDraft(citizenId, req.id)
    }
  }
  const start = { ...BASKET_DEFAULTS, details_confirmed: false }
  const { error } = await sb()
    .from('client_projects')
    .insert({ ...start, ...cartHouseOf(req, start), citizen_id: citizenId, request_id: req.id })
  if (error && error.code !== '23505') return null
  return getMyDraft(citizenId, req.id)
}

/**
 * «بدّل اختياراتك» on a request whose finishes were sent (owner 09/12/2026, his yes through the manager): a new cart for
 * it, copied from the NEWEST set he sent — its house and the pieces he saw that day, at their quantities. The sent set
 * stays as it is (frozen, client_project_frozen), as history; the team reads the newest set he sends.
 */
export async function copySentSet(citizenId: string, requestId: string): Promise<BoardProject | null> {
  const { data } = await sb()
    .from('client_projects')
    .select('housing_type, area_m2, floors, construction_method, work_kind, space_kind, completion_stage, estimate_choices, model_id, architect_id, sent_snapshot')
    .eq('citizen_id', citizenId)
    .eq('request_id', requestId)
    .eq('status', 'sent')
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!data) return null
  const { sent_snapshot: snapshot, ...house } = data as Record<string, unknown> & { sent_snapshot: BoardSnapshot | null }
  const { error } = await sb()
    .from('client_projects')
    .insert({ ...house, details_confirmed: true, citizen_id: citizenId, request_id: requestId })
  if (error && error.code !== '23505') return null
  const cart = await getMyDraft(citizenId, requestId)
  // a second click found the cart the first one made: the pieces came with it
  if (!cart || error) return cart
  const lines = (snapshot?.lines ?? []).filter((l) => Number(l.quantity) > 0)
  if (lines.length > 0) {
    await sb()
      .from('client_project_choices')
      .upsert(
        lines.map((l) => ({ project_id: cart.id, article_id: l.article_id, quantity: Number(l.quantity) })),
        { onConflict: 'project_id,article_id', ignoreDuplicates: true }
      )
  }
  return cart
}

/**
 * الاختيار بلا حساب (23/11/2026): ما اختاره زائراً يدخل لوحته حين يعمل حسابه أو يدخل به.
 * القطعة تُقرأ من الكاتالوج المنشور (ما لم يعد معروضاً يسقط)، والكمّية تُحسب على مساحة لوحته.
 * ما اختاره من قبل في حسابه لا يُمسّ: الجديد يُضاف، ولا تُبدَّل كمّية موجودة.
 * يُنادى من عملية (التسجيل، الدخول) — هناك تُكتب الكعكات. يرجع عدد ما دخل.
 */
export async function adoptVisitorBasket(citizenId: string): Promise<number> {
  const ids = await readBasket()
  // سلّة فارغة وتقدير محمول (V4، الحلقة المغلقة، 07/12/2026): اللوحة تُفتح بداره، فلا يبقى التقدير في كعكة بعد التسجيل
  if (ids.length === 0) {
    if (await readCarried()) await ensureDraft(citizenId)
    return 0
  }
  const draft = await ensureDraft(citizenId)
  if (!draft) return 0
  const articles = await getCatalogueByIds(ids)
  if (articles.length > 0) {
    await sb()
      .from('client_project_choices')
      .upsert(
        articles.map((a) => ({ project_id: draft.id, article_id: a.article_id, quantity: defaultQuantity(a, draft.area_m2) })),
        { onConflict: 'project_id,article_id', ignoreDuplicates: true }
      )
  }
  await clearBasket()
  return articles.length
}

/** ما رآه يوم البعث: القطع المعروضة وحدها، بأثمان اليوم — نفس النسخة من «ابعث مشروعي» ومن «ابعث مطلبك توّا» */
export function boardSnapshot(board: Board): BoardSnapshot {
  const p = board.project
  return {
    house: { housing_type: p.housing_type, area_m2: p.area_m2, floors: p.floors, construction_method: p.construction_method, work_kind: p.work_kind, space_kind: p.space_kind },
    method: board.method,
    lines: board.lines.filter((l) => l.available),
    totals: board.totals,
    architect: board.architect,
    model: board.model,
    tax_mode: board.tax_mode,
  }
}

/** الدار كما حسبها في التقدير — تُكتب في لوحته قبل أن تمشي معه */
export type EstimateHouse = {
  housing_type: BoardProject['housing_type']
  area_m2: number
  floors: number
  construction_method: string | null
  completion_stage: string
  estimate_choices: Record<string, string> | null
}

/**
 * «ابعث مطلبك توّا» من التقدير (V4، الحلقة المغلقة، 07/12/2026): ما اختاره في لوحته يمشي مع المطلب، كيما يمشي من
 * «ابعث مشروعي». قبل، زائر اختار قطعاً ثمّ بعث من التقدير، يوصل مطلبه بلاهم. داره تُكتب في اللوحة كما حسبها،
 * ثمّ تتجمّد اللوحة بقطعها المعروضة ورقم المطلب. لوحة بلا قطعة، أو تهيئة محلّ، تبقى كيما هي.
 * يرجع اللوحة وعدد القطع اللي مشات، وإلّا null.
 */
export async function sendDraftWithRequest(citizenId: string, requestId: string, house: EstimateHouse): Promise<{ projectId: string; lines: number } | null> {
  // the cart with no request only: a cart he fills for one of his requests (finishes per project) stays with that request
  const draft = await getLooseDraft(citizenId)
  if (!draft || draft.work_kind === 'amenagement' || draft.request_id) return null
  const { data: rows } = await sb().from('client_project_choices').select('article_id').eq('project_id', draft.id)
  const ids = ((rows ?? []) as { article_id: string }[]).map((r) => r.article_id)
  if (ids.length === 0) return null
  const area = Math.round(house.area_m2 * 100) / 100
  // سلّة فُتحت بمساحة مقترحة: كمّياتها تُعاد على مساحة داره، مرّة واحدة (كما في saveBoardAction)
  if (!draft.details_confirmed) {
    for (const article of await getCatalogueByIds(ids)) {
      await sb().from('client_project_choices').update({ quantity: defaultQuantity(article, area) }).eq('project_id', draft.id).eq('article_id', article.article_id)
    }
  }
  const { error } = await sb()
    .from('client_projects')
    .update({
      housing_type: house.housing_type,
      area_m2: area,
      floors: house.floors,
      work_kind: 'construction',
      space_kind: null,
      details_confirmed: true,
      ...(house.construction_method ? { construction_method: house.construction_method } : {}),
      ...(house.completion_stage ? { completion_stage: house.completion_stage, estimate_choices: house.estimate_choices } : {}),
    })
    .eq('id', draft.id)
    .eq('citizen_id', citizenId)
    .eq('status', 'draft')
  if (error) return null
  const board = await getMyBoard(citizenId)
  if (!board || board.project.id !== draft.id || board.project.status !== 'draft') return null
  const snapshot = boardSnapshot(board)
  if (snapshot.lines.length === 0) return null
  const { error: sendError } = await sb()
    .from('client_projects')
    .update({ status: 'sent', sent_at: new Date().toISOString(), request_id: requestId, sent_snapshot: snapshot })
    .eq('id', draft.id)
    .eq('citizen_id', citizenId)
    .eq('status', 'draft')
  if (sendError) return null
  // النموذج اللي انطلق منه يمشي مع المطلب، كيما في «ابعث مشروعي»
  if (draft.model_id) await sb().from('housing_requests').update({ model_id: draft.model_id }).eq('id', requestId).eq('citizen_id', citizenId)
  return { projectId: draft.id, lines: snapshot.lines.length }
}
