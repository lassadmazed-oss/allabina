import 'server-only'
import { BASKET_DEFAULTS, type BoardSnapshot } from '@/lib/board'
import { getMyBoard, getMyDraft, type Board, type BoardProject } from '@/lib/board-queries'
import { getCatalogueByIds } from '@/lib/choice-queries'
import { defaultQuantity } from '@/lib/choices'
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
  const draft = await getMyDraft(citizenId)
  // a cart he fills for one of his requests (finishes per project, 08/12/2026) stays with that request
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
