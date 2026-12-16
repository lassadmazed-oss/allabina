'use server'

import { clearMaisonEco } from '@/lib/maison-eco/carry'
import { after } from 'next/server'
import { revalidatePath } from '@/lib/revalidate'
import { isSpaceKind } from '@/lib/work-kinds'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { getSession, requireCitizen } from '@/lib/auth'
import { boardSnapshot, copySentSet, ensureDraft, piecesIn, startRequestCart, touchCart } from '@/lib/board-draft'
import { getLooseDraft, getMyBoard, getMyCartFor, getMyDraft } from '@/lib/board-queries'
import { getCatalogueByIds } from '@/lib/choice-queries'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { defaultQuantity } from '@/lib/choices'
import { finishesOpen } from '@/lib/finishes'
import { isHousingType } from '@/lib/citizens'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { cleanCarried, cleanEstimateChoices, publicStage } from '@/lib/journey'
import { writeCarried } from '@/lib/journey-carry'
import { AREA_MAX, AREA_MIN, FLOORS_MAX } from '@/lib/simulator'
import { answerColumns, attachPlan, readPlanAnswers } from '@/lib/request-answers'
import { choicesFrom, runSimulation, storeSimulation } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'
import { BUDGET_MAX } from '@/lib/work-kinds'
import { flushNotificationEmails } from '@/lib/notify-emails'
import { notifyStaffExcept } from '@/lib/notify-user'
import { parseWantedStart } from '@/lib/wanted-start'
import { pickForCitizen, unpickForCitizen } from '@/lib/pick'

/**
 * «مشروعي» — لوحة الحريف (المرحلة 3 من وجهة صاحب المشروع، 18/11/2026).
 *
 * القاعدة التي لا تُكسر: الحريف يتصرّف في **لوحته هو**. اللوحة تُقرأ من الجلسة دائماً
 * (getMyDraft) — لا معرّف مشروع يُقبل من نموذج ولا من عنوان. والثمن لا يأتي من
 * المتصفّح: كلّ قطعة تُقرأ من الكاتالوج المنشور عند كلّ عملية.
 */

/**
 * أين يرجع بعد الاختيار: لوحته، أو صفحة الكاتالوج التي جاء منها — لا عنوان آخر. ومطلبه اللي ما تبعثش
 * (05/12/2026، «ما يرجّعنيش وين كنت»): من «ابعثلنا» ← المعماريين ← «اختارو معماري مشروعي» يرجع للنموذج بمعطياته.
 */
function backTo(form: FormData, locale: string): string {
  const back = str(form, 'back')
  const inside =
    new RegExp(`^/${locale}/(citoyen/projet|choix|partenaires|architectes|modeles)(/[a-z0-9-]+)?([?][a-z0-9=&_-]*)?$`).test(back) ||
    new RegExp(`^/${locale}/citoyen/demandes/nouvelle([?][A-Za-z0-9=&_.,%+-]*)?$`).test(back)
  return inside ? back : `/${locale}/citoyen/projet`
}

/** the request whose cart a form changes (one open cart per request, 09/12/2026); none = the cart he works on */
function cartOf(form: FormData): string | undefined {
  const id = str(form, 'request_id')
  return isUuid(id) ? id : undefined
}

/**
 * «الخطوة الجاية» بعد التقدير — مسار واحد (صاحب المشروع، 21/11/2026: «كيفاش باش يدخل في الأكسيون؟»).
 * الحريف: داره تُكتب في لوحته ويُفتح الكاتالوج (saveBoardAction، كما كان). الزائر: داره تُحفظ في متصفّحه
 * إلى أن يعمل حسابه («الحساب وقت ابعثلنا») — فلا تضيع بين التقدير والاختيارات. غيرهما يشوف الكاتالوج وحده.
 */
export async function startChoicesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // came from the calculator → continues in the calculator (Saif 16/12/2026), not with a fast house he opened before
  await clearMaisonEco()
  const session = await getSession()
  if (session?.citizenId) return saveBoardAction(form)
  if (!session) {
    const project = cleanCarried({
      work_kind: str(form, 'work_kind'),
      space_kind: str(form, 'space_kind'),
      housing_type: str(form, 'housing_type'),
      area_m2: str(form, 'area_m2'),
      floors: str(form, 'floors'),
      construction_method: str(form, 'construction_method'),
      stage: str(form, 'stage'),
      // اختيارات الحاسبة (`h_…`) كيما حسبها: تمشي معاه حتّى «ابعثلنا»
      estimate_choices: form,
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
  // المرحلة اللي اختارها في التقدير (23/11/2026): تُكتب كي تصل من المحاكي؛ نموذج اللوحة لا يحملها، فلا يمحوها
  const stage = shop ? '' : publicStage(str(form, 'stage'))
  // ومعها اختيارات التقدير (`h_…`، `opt_…`، أوديت 05/12/2026): من المحاكي برك، بنفس الشرط — باش «ابعثلنا» والإدارة
  // يحسبو نفس الرقم اللي شافو، موش الاختيارات العادية وجهة صفاقس
  const choices = stage ? cleanEstimateChoices(form) : null
  const payload = {
    housing_type: type,
    area_m2: Math.round(area * 100) / 100,
    floors,
    work_kind: shop ? 'amenagement' : 'construction',
    space_kind: shop ? spaceKind : null,
    details_confirmed: true,
    ...(method ? { construction_method: method.code } : {}),
    ...(stage ? { completion_stage: stage, estimate_choices: choices } : {}),
    ...(modelId ? { model_id: model } : {}),
  }
  // a project's cart (its page sends its request): that one, never a new cart with no request. Without it (the board
  // with no request, the simulator's «اختر تشطيباتك»): the cart with no request — a request's house is the request's
  const project = cartOf(form)
  const draft = project ? await getMyDraft(session.citizenId, project) : await getLooseDraft(session.citizenId)
  if (project && !draft) redirect(withFlash(page, 'err', 'project_missing'))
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
  redirect(withFlash(str(form, 'then') === 'choix' ? `/${locale}/choix` : project ? `${page}?demande=${project}` : page, 'ok', 'project_saved'))
}

/** يضيف قطعة من الكاتالوج المنشور إلى لوحته، أو يبدّل كمّيتها */
export async function chooseArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const board = `/${locale}/citoyen/projet`
  const back = backTo(form, locale)

  const articleId = str(form, 'article_id')
  if (!isUuid(articleId)) redirect(withFlash(back, 'err', 'not_found'))
  // الثمن والوحدة من الكاتالوج المنشور، لا من النموذج (lib/pick.ts: the same pick as the catalogue's button that stays put)
  const err = await pickForCitizen(session.citizenId, articleId, form.get('quantity'), cartOf(form))
  if (err === 'no_draft') redirect(withFlash(board, 'err', 'generic'))
  if (err) redirect(withFlash(back, 'err', err))

  revalidatePath(board)
  redirect(withFlash(back, 'ok', 'choice_saved'))
}

/**
 * The quantity in the in-space catalogue (owner 09/12/2026, point 4: «a simple cart: add, qty, remove, total, أكّد»,
 * components/espaces/client/ShopSheet.tsx): the same pick as the board's form (lib/pick.ts: price and unit from the
 * published catalogue, the quantity cleaned there), answered without a page change so the sheet stays open.
 */
export async function setPickQuantityAction(input: { locale: string; articleId: string; quantity: string; requestId?: string }): Promise<{ ok: true } | { ok: false; err: string }> {
  const locale = toLocale(input.locale)
  const session = await requireCitizen(locale)
  const articleId = String(input.articleId ?? '')
  if (!isUuid(articleId)) return { ok: false, err: 'not_found' }
  // the sheet is the catalogue of ONE project's cart: its request, never another cart
  const project = isUuid(String(input.requestId ?? '')) ? String(input.requestId) : undefined
  const err = await pickForCitizen(session.citizenId, articleId, String(input.quantity ?? ''), project)
  if (err) return { ok: false, err: err === 'no_draft' ? 'generic' : err }
  revalidatePath(`/${locale}/citoyen/projet`)
  return { ok: true }
}

export async function removeChoiceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/projet`
  const articleId = str(form, 'article_id')
  if (!isUuid(articleId)) redirect(withFlash(page, 'err', 'not_found'))
  const err = await unpickForCitizen(session.citizenId, articleId, cartOf(form))
  if (err) redirect(withFlash(page, 'err', err))
  revalidatePath(page)
  // من «مشروعي» في الكاتالوج: يرجع لنفس الصفحة (`back`)؛ بلاش ← لوحته كيف قبل
  redirect(withFlash(backTo(form, locale), 'ok', 'choice_removed'))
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
 * «لأيّا مشروع؟» (owner, 08/12/2026, finishes per project; one open cart per request since 09/12/2026, his yes through
 * the manager): opens the cart of one of HIS requests (read by its id AND the session's file id) and makes it the one
 * he works on.
 * - its cart is open: that one;
 * - its finishes were sent: shown read-only; «بدّل اختياراتك» (`change`) opens a new cart copied from the newest set
 *   he sent, the set itself stays as history (lib/board-draft.ts copySentSet);
 * - nothing yet: the cart with no request (what he picked in the catalogue first) becomes its cart — once he says yes
 *   (`confirm`) when it holds pieces, the page asks first — else a new cart on the request's house.
 * No cart moves from one request to another any more.
 */
export async function pickProjectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/projet`
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(page, 'err', 'not_found'))
  const { data: req } = await sb()
    .from('housing_requests')
    .select('id, status, housing_type, work_kind, space_kind, desired_area_m2, floors')
    .eq('id', requestId)
    .eq('citizen_id', session.citizenId)
    .is('deleted_at', null)
    .maybeSingle()
  if (!req || !finishesOpen(req)) redirect(withFlash(page, 'err', 'not_found'))
  const here = `${page}?demande=${requestId}`
  // «اختار حاجاتك»: that project's cart, with the catalogue open over it — on the cart when it holds pieces (point 4)
  const cartPage = (pieces: number) => `${here}&catalogue=${pieces > 0 ? 'panier' : '1'}`

  const open = await getMyDraft(session.citizenId, requestId)
  if (open) {
    await touchCart(session.citizenId, open.id)
    revalidatePath(page)
    redirect(cartPage(await piecesIn(open.id)))
  }

  const { count: sent } = await sb().from('client_projects').select('id', { count: 'exact', head: true }).eq('citizen_id', session.citizenId).eq('request_id', requestId).eq('status', 'sent')
  if (sent) {
    if (str(form, 'change') !== '1') redirect(here)
    const copy = await copySentSet(session.citizenId, requestId)
    if (!copy) redirect(withFlash(here, 'err', 'generic'))
    await audit(session, 'board.change', 'client_project', copy.id, { after: { request: requestId } })
    revalidatePath(page)
    redirect(cartPage(await piecesIn(copy.id)))
  }

  const loose = await getLooseDraft(session.citizenId)
  const pieces = loose ? await piecesIn(loose.id) : 0
  if (pieces > 0 && str(form, 'confirm') !== '1') redirect(here)
  const cart = await startRequestCart(session.citizenId, req)
  if (!cart) redirect(withFlash(page, 'err', 'generic'))
  revalidatePath(page)
  redirect(cartPage(pieces))
}

/** الحريف يطلب لقاء مع المعماري المختار مباشرة من ملفّ مطلبه */
export async function requestArchitectMeetingAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  after(() => flushNotificationEmails())
  const session = await requireCitizen(locale)
  const requestId = str(form, 'request_id')
  const base = `/${locale}/citoyen/demandes`
  if (!isUuid(requestId)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${requestId}`

  const { data: req } = await sb()
    .from('housing_requests')
    .select('id, architect_id, project_id')
    .eq('id', requestId)
    .eq('citizen_id', session.citizenId)
    .maybeSingle()
  if (!req || !req.architect_id) redirect(withFlash(page, 'err', 'not_found'))

  const { data: citizen } = await sb().from('citizens').select('full_name, phone, email').eq('id', session.citizenId).maybeSingle()
  if (!citizen?.phone) redirect(withFlash(page, 'err', 'generic'))

  const prefDate = str(form, 'preferred_date')
  const modeRaw = str(form, 'meeting_mode')
  const mode = modeRaw === 'call' || modeRaw === 'visit' || modeRaw === 'video' ? modeRaw : 'call'
  const message = str(form, 'message').slice(0, 1000)

  const { error } = await sb().from('partner_leads').insert({
    supplier_id: req.architect_id,
    citizen_id: session.citizenId,
    request_id: req.id,
    project_id: (req.project_id as string | null) ?? null,
    kind: 'consultation',
    full_name: citizen.full_name,
    phone: citizen.phone,
    email: (citizen.email as string | null) ?? null,
    preferred_date: /^\d{4}-\d{2}-\d{2}$/.test(prefDate) ? prefDate : null,
    meeting_mode: mode,
    message: message || null,
  })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'meeting_requested'))
}

/**
 * «ابعث مشروعي للَّبنة»: يُفتح مطلبٌ عادي (نفس دالّة القاعدة التي يفتح بها أيّ مطلب)،
 * تُنسخ اللوحة كما رآها الحريف، وتتجمّد. «اللَّبنة هي اللي تعمل الإكزيكيسيون».
 *
 * الدار (23/11/2026) تُبعث من شاشة «ابعثلنا»: وين الأرض، «عندك بلان؟ عندك معماري؟»، وقدّاش عنده —
 * وتُبعث ولو بلا تشطيبات («ما نحبّش نختار تشطيبات، هي أوبسيون»). والمرحلة اللي اختارها في التقدير
 * تمشي مع المطلب بتقديرها. المحلّ كما كان: من لوحته، وبقطعة واحدة على الأقلّ (كلفته اختياراته).
 */
export async function sendBoardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/projet`

  // a project's cart sends its request (one open cart per request, 09/12/2026); else the board he works on
  const project = cartOf(form)
  const board = project ? await getMyCartFor(session.citizenId, project) : await getMyBoard(session.citizenId)
  if (!board || board.project.status !== 'draft') redirect(withFlash(page, 'err', board || project ? 'project_sent_already' : 'project_missing'))
  const house = board.project.work_kind !== 'amenagement'
  // التهيئة كلفتها اختياراته: بلا قطعة لا شيء يُبعث. الدار تُبعث ولو بلا تشطيبات
  if (!house) {
    if (!board.lines.some((l) => l.available)) redirect(withFlash(page, 'err', 'project_empty'))
  }
  // الديفي يُبنى على دار صاحبها، لا على مساحة مقترحة
  if (!board.project.details_confirmed) redirect(withFlash(page, 'err', 'details_required'))

  // «ابعث اختياراتي» (owner, 08/12/2026): a cart filled for one of his requests goes to THAT request — no new request
  const tied = board.project.request_id
  if (tied) {
    const { data: req } = await sb().from('housing_requests').select('id, ref, status, work_kind').eq('id', tied).eq('citizen_id', session.citizenId).is('deleted_at', null).maybeSingle()
    if (!req || !finishesOpen(req)) redirect(withFlash(page, 'err', 'not_found'))
    if (!board.lines.some((l) => l.available)) redirect(withFlash(`${page}?demande=${tied}`, 'err', 'project_empty'))
    // sent again after «بدّل اختياراتك» (09/12/2026): a new set; the one sent before stays as it was sent, as history,
    // and the team reads the newest (getBoardByRequest)
    const snapshot = boardSnapshot(board)
    const { data: sentRows, error: tiedError } = await sb()
      .from('client_projects')
      .update({ status: 'sent', sent_at: new Date().toISOString(), sent_snapshot: snapshot })
      .eq('id', board.project.id)
      .eq('citizen_id', session.citizenId)
      .eq('status', 'draft')
      .eq('request_id', tied)
      .select('id')
    if (tiedError) redirect(withFlash(page, 'err', 'generic'))
    // two sends at once: only the one that changed the row goes on
    if (sentRows?.length !== 1) redirect(withFlash(page, 'err', 'project_sent_already'))
    await audit(session, 'board.send', 'client_project', board.project.id, { after: { request: tied, total: board.totals.choices, choices: snapshot.lines.length } })
    // the team sees it in the bell (bell only, no email), routed like the other request notices
    await notifyStaffExcept('citizens.requests', 'staff.choices_sent', { ref: req.ref, name: session.fullName, total: board.totals.choices }, `/admin/demandes/${tied}#choix`, session.userId)
    revalidatePath(page)
    redirect(withFlash(`/${locale}/citoyen/demandes/${tied}`, 'ok', 'choices_sent'))
  }

  // الدار: أجوبته من شاشة «ابعثلنا» — والخطأ يرجع إليها
  const sendPage = `/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1`
  const asked = house ? await readPlanAnswers(form, { architect: true }) : null
  if (asked && !asked.ok) redirect(withFlash(sendPage, 'err', asked.error))
  const answers = asked ? asked.answers : null
  const budgetRaw = house ? str(form, 'budget_amount') : ''
  const budget = budgetRaw ? parseDecimal(budgetRaw) : null
  if (budgetRaw && (budget === null || budget < 0 || budget > BUDGET_MAX)) redirect(withFlash(sendPage, 'err', 'amount_invalid'))

  // الولاية: ما كتبه في «ابعثلنا»، وإلّا ولاية ملفّه
  const { data: citizen } = await sb().from('citizens').select('governorate_code').eq('id', session.citizenId).maybeSingle()
  const governorate = (house ? str(form, 'governorate_code') : '') || citizen?.governorate_code || ''
  if (!governorate) redirect(withFlash(house ? sendPage : `/${locale}/citoyen/profil`, 'err', 'zone_required'))

  // المرحلة اللي اختارها في التقدير: تقديرها يُعاد حسابه هنا ويُرفق بالمطلب. بلاها (لوحة فُتحت من الكاتالوج): لا تقدير يُخمَّن
  const stage = house ? publicStage(board.project.completion_stage) : ''
  // باختياراتو كيما حسبها (أوديت 05/12/2026)؛ لوحة قديمة بلاها = الاختيارات العادية كيف قبل
  const run = stage
    ? await runSimulation({ type: board.project.housing_type, stage, area: board.project.area_m2, floors: board.project.floors, choices: choicesFrom(board.project.estimate_choices ?? {}), method: board.project.construction_method })
    : null
  const estimateId = run?.ok ? await storeSimulation(session.citizenId, run) : null

  // ما رآه يوم البعث: القطع المعروضة وحدها، بأثمان اليوم
  const snapshot = boardSnapshot(board)
  // «وقتاش تحبّ تبدا؟» (V4، 07/12/2026): شهر من هذا الشهر إلى 24 بعده، وإلّا «ما نعرفش توّا»
  const wantedStart = parseWantedStart(str(form, 'wanted_start'))

  const { data: requestId, error } = await sb().rpc('create_housing_request', {
    p_citizen: session.citizenId,
    p_type: board.project.housing_type,
    p_gov: governorate,
    p_area: board.project.area_m2,
    p_level: null,
    p_description: house ? opt(form, 'description') : null,
    p_actor: session.userId,
  })
  if (error || !requestId) redirect(withFlash(house ? sendPage : page, 'err', 'generic'))
  if (house) {
    await sb()
      .from('housing_requests')
      .update({
        floors: board.project.floors,
        ...(answers ? answerColumns(answers) : {}),
        ...(budget !== null ? { budget_amount: budget } : {}),
        ...(estimateId ? { simulation_id: estimateId } : {}),
      })
      .eq('id', requestId)
      .eq('citizen_id', session.citizenId)
    await attachPlan(String(requestId), answers?.plan ?? null, session.userId)
  }
  if (board.project.model_id) await sb().from('housing_requests').update({ model_id: board.project.model_id }).eq('id', requestId).eq('citizen_id', session.citizenId)
  if (wantedStart) await sb().from('housing_requests').update({ wanted_start: wantedStart }).eq('id', requestId).eq('citizen_id', session.citizenId)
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
