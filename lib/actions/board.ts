'use server'

import { after } from 'next/server'
import { revalidatePath } from 'next/cache'
import { isSpaceKind } from '@/lib/work-kinds'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { getSession, requireCitizen } from '@/lib/auth'
import { BASKET_DEFAULTS, type BoardSnapshot } from '@/lib/board'
import { getMyBoard, getMyDraft, type BoardProject } from '@/lib/board-queries'
import { getCatalogueByIds } from '@/lib/choice-queries'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { cleanQuantity, defaultQuantity } from '@/lib/choices'
import { isHousingType } from '@/lib/citizens'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { cleanCarried } from '@/lib/journey'
import { clearCarried, readCarried, writeCarried } from '@/lib/journey-carry'
import { AREA_MAX, AREA_MIN, FLOORS_MAX } from '@/lib/simulator'
import { sb } from '@/lib/supabase'
import { flushNotificationEmails } from '@/lib/notify-emails'

/**
 * «مشروعي» — لوحة الحريف (المرحلة 3 من وجهة صاحب المشروع، 18/11/2026).
 *
 * القاعدة التي لا تُكسر: الحريف يتصرّف في **لوحته هو**. اللوحة تُقرأ من الجلسة دائماً
 * (getMyDraft) — لا معرّف مشروع يُقبل من نموذج ولا من عنوان. والثمن لا يأتي من
 * المتصفّح: كلّ قطعة تُقرأ من الكاتالوج المنشور عند كلّ عملية.
 */

/** أين يرجع بعد الاختيار: لوحته، أو صفحة الكاتالوج التي جاء منها — لا عنوان آخر */
function backTo(form: FormData, locale: string): string {
  const back = str(form, 'back')
  const inside = new RegExp(`^/${locale}/(citoyen/projet|choix|partenaires|architectes|modeles)(/[a-z0-9-]+)?([?][a-z0-9=&_-]*)?$`).test(back)
  return inside ? back : `/${locale}/citoyen/projet`
}

/**
 * لوحته قيد التحضير؛ تُفتح إن لم توجد — أوّل اختيار لا يسبقه نموذج يُملأ.
 * مسار واحد (21/11/2026): من حسب داره زائراً ثمّ عمل حسابه، تُفتح لوحته بداره هو (ما حمله من التقدير)،
 * مؤكَّدةً؛ وغيره بمعطيات مقترحة يؤكّدها من بعد.
 */
async function ensureDraft(citizenId: string): Promise<BoardProject | null> {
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
      }
    : { ...BASKET_DEFAULTS, details_confirmed: false }
  const { error } = await sb().from('client_projects').insert({ ...start, citizen_id: citizenId })
  // طلبان في نفس اللحظة: الفهرس يقبل مسودّة واحدة، فنقرأ التي سبقت
  if (error && error.code !== '23505') return null
  if (carried) await clearCarried()
  return getMyDraft(citizenId)
}

/**
 * «الخطوة الجاية» بعد التقدير — مسار واحد (صاحب المشروع، 21/11/2026: «كيفاش باش يدخل في الأكسيون؟»).
 * الحريف: داره تُكتب في لوحته ويُفتح الكاتالوج (saveBoardAction، كما كان). الزائر: داره تُحفظ في متصفّحه
 * إلى أن يعمل حسابه («الحساب وقت ابعثلنا») — فلا تضيع بين التقدير والاختيارات. غيرهما يشوف الكاتالوج وحده.
 */
export async function startChoicesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await getSession()
  if (session?.kind === 'citizen') return saveBoardAction(form)
  if (!session) {
    const project = cleanCarried({
      work_kind: str(form, 'work_kind'),
      space_kind: str(form, 'space_kind'),
      housing_type: str(form, 'housing_type'),
      area_m2: str(form, 'area_m2'),
      floors: str(form, 'floors'),
      construction_method: str(form, 'construction_method'),
    })
    if (project) await writeCarried(project)
  }
  redirect(`/${locale}/choix`)
}

/** يفتح اللوحة أو يحدّث معطيات الدار: النوع، المساحة، الطوابق، والنموذج الذي انطلق منه */
export async function saveBoardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/projet`

  // دار، أو تهيئة محلّ («ما نخرّجوش عندنا جروز أوفر»): نوعه 'autre'، طابق واحد، وما يحسب هو نوع المحلّ
  const shop = str(form, 'work_kind') === 'amenagement'
  const spaceKind = str(form, 'space_kind')
  const type = shop ? 'autre' : str(form, 'housing_type')
  const area = Number(str(form, 'area_m2').replace(',', '.'))
  const floorsRaw = shop ? 1 : Number.parseInt(str(form, 'floors') || '1', 10)
  const modelId = shop ? '' : str(form, 'model_id')
  if (shop && !isSpaceKind(spaceKind)) redirect(withFlash(page, 'err', 'space_kind'))
  if (!isHousingType(type)) redirect(withFlash(page, 'err', 'housing_type'))
  if (!Number.isFinite(area) || area < AREA_MIN || area > AREA_MAX) redirect(withFlash(page, 'err', 'area_invalid'))
  if (!Number.isFinite(floorsRaw) || floorsRaw < 1 || floorsRaw > FLOORS_MAX) redirect(withFlash(page, 'err', 'quantity_invalid'))
  // الدوبلكس طابقان على الأقلّ — كالمحاكي
  const floors = type === 'duplex' ? Math.max(2, floorsRaw) : floorsRaw

  let model: string | null = null
  if (modelId) {
    if (!isUuid(modelId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data } = await sb().from('house_models').select('id').eq('id', modelId).eq('status', 'published').maybeSingle()
    if (!data) redirect(withFlash(page, 'err', 'not_found'))
    model = modelId
  }

  // طريقة البناء: رمز طريقة مفعَّلة، وإلّا التقليدي
  const method = pickMethod(await getConstructionMethods(), str(form, 'construction_method'))
  const payload = {
    housing_type: type,
    area_m2: Math.round(area * 100) / 100,
    floors,
    work_kind: shop ? 'amenagement' : 'construction',
    space_kind: shop ? spaceKind : null,
    details_confirmed: true,
    ...(method ? { construction_method: method.code } : {}),
    ...(modelId ? { model_id: model } : {}),
  }
  const draft = await getMyDraft(session.citizenId)
  // سلّة فُتحت بمساحة مقترحة: كمّيات اختياراته تُعاد على مساحة داره، مرّة واحدة
  if (draft && !draft.details_confirmed) {
    const { data: rows } = await sb().from('client_project_choices').select('article_id').eq('project_id', draft.id)
    const ids = ((rows ?? []) as { article_id: string }[]).map((r) => r.article_id)
    for (const article of await getCatalogueByIds(ids)) {
      await sb().from('client_project_choices').update({ quantity: defaultQuantity(article, payload.area_m2) }).eq('project_id', draft.id).eq('article_id', article.article_id)
    }
  }
  const { error } = draft
    ? await sb().from('client_projects').update(payload).eq('id', draft.id).eq('citizen_id', session.citizenId).eq('status', 'draft')
    : await sb().from('client_projects').insert({ ...payload, citizen_id: session.citizenId })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  revalidatePath(page)
  // من المحاكي («اختر تشطيباتك»): داره كُتبت، فيُفتح الكاتالوج مباشرةً — لا عنوان آخر يُقبل
  redirect(withFlash(str(form, 'then') === 'choix' ? `/${locale}/choix` : page, 'ok', 'project_saved'))
}

/** يضيف قطعة من الكاتالوج المنشور إلى لوحته، أو يبدّل كمّيتها */
export async function chooseArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const board = `/${locale}/citoyen/projet`
  const back = backTo(form, locale)

  const articleId = str(form, 'article_id')
  if (!isUuid(articleId)) redirect(withFlash(back, 'err', 'not_found'))
  const draft = await ensureDraft(session.citizenId)
  if (!draft) redirect(withFlash(board, 'err', 'generic'))

  // الثمن والوحدة من الكاتالوج المنشور، لا من النموذج
  const [article] = await getCatalogueByIds([articleId])
  if (!article) redirect(withFlash(back, 'err', 'article_gone'))

  const quantity = cleanQuantity(article.quantity_mode, form.get('quantity'), defaultQuantity(article, draft.area_m2))
  const { error } = await sb().from('client_project_choices').upsert({ project_id: draft.id, article_id: articleId, quantity }, { onConflict: 'project_id,article_id' })
  if (error) redirect(withFlash(back, 'err', 'generic'))

  revalidatePath(board)
  redirect(withFlash(back, 'ok', 'choice_saved'))
}

export async function removeChoiceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/projet`
  const articleId = str(form, 'article_id')
  if (!isUuid(articleId)) redirect(withFlash(page, 'err', 'not_found'))
  const draft = await getMyDraft(session.citizenId)
  if (!draft) redirect(withFlash(page, 'err', 'project_missing'))

  const { error } = await sb().from('client_project_choices').delete().eq('project_id', draft.id).eq('article_id', articleId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'choice_removed'))
}

/** يختار معمارياً من الدليل (شريكٌ ظاهر، مهنته «معماري»)، أو ينزع اختياره */
export async function chooseArchitectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/projet`
  const supplierId = str(form, 'architect_id')
  // من صفحة المعماري يرجع إليها؛ من لوحته يبقى فيها
  const back = str(form, 'back') ? backTo(form, locale) : null
  const draft = await ensureDraft(session.citizenId)
  if (!draft) redirect(withFlash(page, 'err', 'generic'))

  let architect: string | null = null
  if (supplierId) {
    if (!isUuid(supplierId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data } = await sb().from('partner_directory').select('supplier_id').eq('supplier_id', supplierId).eq('trade', 'architecte').maybeSingle()
    if (!data) redirect(withFlash(page, 'err', 'architect_gone'))
    architect = supplierId
  }
  const { error } = await sb().from('client_projects').update({ architect_id: architect }).eq('id', draft.id).eq('citizen_id', session.citizenId).eq('status', 'draft')
  if (error) redirect(withFlash(page, 'err', 'generic'))
  revalidatePath(page)
  if (back) redirect(withFlash(back, 'ok', 'architect_chosen'))
  redirect(`${withFlash(page, 'ok', 'project_saved')}#architecte`)
}

/**
 * «ابعث مشروعي للَّبنة»: يُفتح مطلبٌ عادي (نفس دالّة القاعدة التي يفتح بها أيّ مطلب)،
 * تُنسخ اللوحة كما رآها الحريف، وتتجمّد. «اللَّبنة هي اللي تعمل الإكزيكيسيون».
 */
export async function sendBoardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/projet`

  const board = await getMyBoard(session.citizenId)
  if (!board || board.project.status !== 'draft') redirect(withFlash(page, 'err', board ? 'project_sent_already' : 'project_missing'))
  if (!board.lines.some((l) => l.available)) redirect(withFlash(page, 'err', 'project_empty'))
  // الديفي يُبنى على دار صاحبها، لا على مساحة مقترحة
  if (!board.project.details_confirmed) redirect(withFlash(page, 'err', 'details_required'))

  const { data: citizen } = await sb().from('citizens').select('governorate_code').eq('id', session.citizenId).maybeSingle()
  if (!citizen?.governorate_code) redirect(withFlash(`/${locale}/citoyen/profil`, 'err', 'zone_required'))

  // ما رآه يوم البعث: القطع المعروضة وحدها، بأثمان اليوم
  const snapshot: BoardSnapshot = {
    house: { housing_type: board.project.housing_type, area_m2: board.project.area_m2, floors: board.project.floors, construction_method: board.project.construction_method, work_kind: board.project.work_kind, space_kind: board.project.space_kind },
    method: board.method,
    lines: board.lines.filter((l) => l.available),
    totals: board.totals,
    architect: board.architect,
    model: board.model,
    tax_mode: board.tax_mode,
  }

  const { data: requestId, error } = await sb().rpc('create_housing_request', {
    p_citizen: session.citizenId,
    p_type: board.project.housing_type,
    p_gov: citizen.governorate_code,
    p_area: board.project.area_m2,
    p_level: null,
    p_description: null,
    p_actor: session.userId,
  })
  if (error || !requestId) redirect(withFlash(page, 'err', 'generic'))
  if (board.project.model_id) await sb().from('housing_requests').update({ model_id: board.project.model_id }).eq('id', requestId).eq('citizen_id', session.citizenId)
  // تهيئة محلّ: المطلب يقولها، بنوع المحلّ
  if (board.project.work_kind === 'amenagement') await sb().from('housing_requests').update({ work_kind: 'amenagement', space_kind: board.project.space_kind }).eq('id', requestId).eq('citizen_id', session.citizenId)

  const { error: sendError } = await sb()
    .from('client_projects')
    .update({ status: 'sent', sent_at: new Date().toISOString(), request_id: requestId, sent_snapshot: snapshot })
    .eq('id', board.project.id)
    .eq('citizen_id', session.citizenId)
    .eq('status', 'draft')
  if (sendError) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'board.send', 'client_project', board.project.id, { after: { request: String(requestId), total: board.totals.total, choices: snapshot.lines.length } })
  revalidatePath(page)
  redirect(withFlash(`/${locale}/citoyen/demandes/${requestId}`, 'ok', 'project_sent'))
}
