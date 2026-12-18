import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { citizenNext } from '@/lib/form'
import { cleanCarried, decodeCarried, encodeCarried, publicStage, sendQuery, simulatorQuery } from '@/lib/journey'
import { PUBLIC_STAGES } from '@/lib/simulator'

/**
 * «ابعث مطلبك توّا» — صاحب المشروع، 23/11/2026، بعد ما جرّب المسار بنفسو:
 *
 * «اخترت الأشغال الكبرى … خرجلي معها زيادة نصّ جاهز. ما فهمتش علاش وأنا ما طلبتش نصّ جاهز … طلبت الأشغال
 * الكبرى، تعطيني كان الأشغال الكبرى» · «نلقى لوطة: اختار التشطيبات، عدّل المعطيات ولا نوع آخر … أنا حاجتي
 * كان باش نبني جروزيفر، ما نحبّش نختار تشطيبات، هي أوبسيون … ما فمّاش ليتاب اللي من بعدها، ترجّعني برّا،
 * تخلّيني ندور في سيركل فيسيو» · «يبعثلنا المطلب هذاك يوصللنا، نلقى أنا عامل رسمك وكذا … قولولو: عندك
 * بلان؟ عندك أرشيتكت؟».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SIM = read('app/[locale]/simulateur/simulateur-view.tsx')
// «ابعثلنا» order F (07/12/2026): the page loads, SendView draws the form
const FORM = read('app/[locale]/client/(espace)/demandes/nouvelle/page.tsx') + read('components/espaces/client/SendView.tsx')
const PORTAL = read('lib/actions/citizen-portal.ts')
const BOARD = read('lib/actions/board.ts')
const ANSWERS = read('lib/request-answers.ts')
const MINE = read('app/[locale]/client/(espace)/demandes/[id]/page.tsx')
const ADMIN = read('app/[locale]/admin/demandes/[id]/page.tsx')
const PROJECT = read('app/[locale]/client/(espace)/projet/page.tsx')
const CATALOGUE = read('app/[locale]/choix/choix-view.tsx')
const SQL = read('supabase/migrations/20261218090000_envoi_direct.sql')

const deposit = PORTAL.slice(PORTAL.indexOf('export async function depositRequestAction('), PORTAL.indexOf('export async function uploadMyDocumentAction('))
const send = BOARD.slice(BOARD.indexOf('export async function sendBoardAction('))

describe('«طلبت الأشغال الكبرى، تعطيني كان الأشغال الكبرى»', () => {
  it('شاشة التقدير لا تعرض سلّم المراحل: المرحلة الأخرى رابط لمن يحبّ يقارن', () => {
    expect(SIM).not.toContain('id="sim-stages"')
    expect(SIM).not.toContain('t.sim.ladderTitle')
    expect(SIM).not.toContain('t.sim.yourChoice')
    // التصميم (07/12/2026): المرحلة الأخرى رابط تحت «التقدير المفصّل» (houseSheet)
    expect(SIM).toContain('const otherStages = stages.filter((x) => x !== run.stage)')
    expect(SIM).toContain('`sim-other-stage-${x}`')
    // الرابط يحمل نفس الدار بالمرحلة الأخرى، ولا رقم يُكتب فيه
    expect(SIM).toContain("other.set('stage', x)")
    // owner 10/12/2026: the other stages are tiles under «تحبّ تشوف زادة؟» — a short name and what the stage holds
    const link = SIM.slice(SIM.indexOf('{otherStages.map((x) => {'), SIM.indexOf("'sim-other-kind')}"))
    expect(link).toContain('tile(x, stageHref(x), other.icon, L(other.title[0], other.title[1]), L(other.hint[0], other.hint[1]), `sim-other-stage-${x}`)')
    for (const stage of PUBLIC_STAGES) expect(SIM).toContain(`  ${stage}: { icon: '`)
    expect(link).not.toContain('formatMoney(')
    expect(link).not.toContain('<Dt ')
    for (const dict of [ar, fr]) for (const stage of PUBLIC_STAGES) expect(dict.journey.otherStage[stage], stage).toBeTruthy()
  })
})

describe('«ما تخلّينيش ندور في سيركل فيسيو»: بعد التقدير يبعث ويتعدّى', () => {
  it('«ابعث مطلبك توّا» أوّلاً، و«اختار التشطيبات قبل» اختيارية', () => {
    // صاحب المشروع (08/12/2026): آخر «التقدير المفصّل» فيه فعل واحد كبير «ابعث مطلبك توّا» — «التالي: التشطيبات» نحّيناه
    // (التشطيبات تقعد خطوة في الشريط فوق، اختيارية)
    const house = SIM.slice(SIM.indexOf('const houseSheet = () =>'), SIM.indexOf('const paySheet = () =>'))
    expect(house).toContain('{j.sendNow}')
    expect(house.indexOf('id="sim-send" href={sendHref}')).toBeGreaterThan(0)
    expect(house).not.toContain('nextFinish(')
    // owner 10/12/2026: «احجز استشارة» is a gold button in «sx-next» under the result; above it, one big action stays
    const above = house.slice(0, house.indexOf('<section className="sx-next"'))
    expect(above.match(/className="wz-next/g)).toHaveLength(1)
    expect(SIM).toContain("{ key, label: j.steps[key as 'send'], state: 'todo', href: after ? sendHref : null }")
    expect(ar.journey.sendNow).toBe('ابعث مطلبك توّا')
    expect(ar.journey.choicesFirst).toBe('اختار شنوّة تحبّ في دارك قبل')
    expect(ar.journey.whatNow).toBe('شنوّة تحبّ تعمل توّا؟')
  })

  it('الحريف يمشي مباشرة لشاشة «ابعثلنا»، والزائر يعمل حسابه ثمّ يصل إليها — بنفس مدخلات التقدير', () => {
    expect(SIM).toContain("const houseSend = requestHref(`travaux=construction&${new URLSearchParams([...query].filter(([key]) => key !== 'kind')).toString()}`)")
    expect(SIM).toContain("const sendHref = kind === 'construction' ? asClient(houseSend) : kind === 'cloture' ? asClient(clotureSend) : asClient(shopSend)")
    // الزرّ يبان لأيّ حساب (صاحب المشروع جرّب بحساب الفريق وما لقاهش، 23/11/2026): حساب غير حساب حريف
    // يتعدّى على «أنت داخل بهذا الحساب» ويرجع لنفس الشاشة — ولا يبعث باسم حريف (الشاشة نفسها للحريف وحده)
    expect(SIM).toContain('const asClient = (target: string) => (citizen ? target : otherAccount ? `/${locale}/connexion?next=${encodeURIComponent(target)}` : `/${locale}/client/entrer?next=${encodeURIComponent(target)}`)')
    // الزرّ ديما موجود تحت التقدير وتحت «كيفاش نخلّص؟»، موش بشرط
    expect(SIM).toContain('<Link className="wz-next wz-next--dark" id="sim-send" href={sendHref}>')
    expect(SIM).toContain('<Link className="wz-next wz-next--dark" id="sim-pay-send" href={sendHref}>')
    expect(SIM).not.toMatch(/&& \(\s*<Link className="wz-next wz-next--dark" id="sim-(pay-)?send"/)
    expect(SIM).toContain('{j.sendOtherAccount}')
    // لا اسم ولا رقم في العنوان: مدخلات المحاكي وحدها
    expect(sendQuery({ work_kind: 'construction', housing_type: 'maison', area_m2: 120, floors: 1, construction_method: 'bloc', space_kind: null, stage: 'gros_oeuvre' })).toBe('travaux=construction&type=maison&area=120&floors=1&method=bloc&stage=gros_oeuvre')
    expect(sendQuery({ work_kind: 'amenagement', housing_type: 'autre', area_m2: 90, floors: 1, space_kind: 'cafe' })).toBe('travaux=amenagement&espace=cafe&surface=90')
  })

  it('من الكاتالوج زادة: «ابعث مطلبك» ديما موجودة، للحريف وللزائر', () => {
    expect(CATALOGUE).toContain('<Link id="journey-send" href={sendHref}')
    // الزائر: بداره كما حسبها، أو بلوحته إن اختار قطعاً بلا حساب (23/11/2026)
    expect(CATALOGUE).toContain('`/${locale}/client/entrer?next=${encodeURIComponent(mine.size > 0 ? boardSend : sendTarget)}`')
    expect(CATALOGUE).toContain('{j.choicesOptional}')
    // من عنده حساب لا يضيّع مشروعه في صفحة التسجيل
    expect(read('app/[locale]/client/inscription/page.tsx')).toContain('href={`/${locale}/connexion?next=${encodeURIComponent(next)}`}')
  })
})

describe('حساب الفريق أو الشريك: يبدّل الحساب ويرجع لنفس الشاشة', () => {
  it('الخروج يحفظ الوجهة إن كانت وجهة حريف من الموقع، وإلّا يرميها', () => {
    const auth = read('lib/actions/auth.ts')
    const logout = auth.slice(auth.indexOf('export async function logoutAction('), auth.indexOf('export async function devLoginAction('))
    expect(logout).toContain("const keep = next !== '' && citizenNext(next, locale) === next ? `?next=${encodeURIComponent(next)}` : ''")
    expect(logout).toContain("redirect(`/${locale}/${AFTER_LOGOUT.includes(back) ? back : 'connexion'}${keep}`)")
    // نفس الفحص الذي تمرّ به وجهة الدخول: فضاء الحريف، المحاكي أو الكاتالوج بلغته — لا عنوان خارجي
    expect(citizenNext('/ar/client/demandes/nouvelle?travaux=construction&type=maison&area=120', 'ar')).toBe('/ar/client/demandes/nouvelle?travaux=construction&type=maison&area=120')
    for (const bad of ['https://evil.example/ar/client', '//evil.example', '/ar/admin', '/fr/client', '/ar/client//x']) expect(citizenNext(bad, 'ar'), bad).toBe('/ar/client')
  })

  it('«أنت داخل بهذا الحساب» تقول علاش، وتحمل الوجهة في زرّ الخروج', () => {
    const gate = read('components/AccountGate.tsx')
    expect(gate).toContain("{next && !session.citizenId ? t.auth.alreadyClient : t.auth.alreadyBody}")
    expect(gate).toContain('{next && <input type="hidden" name="next" value={next} />}')
    expect(read('app/[locale]/connexion/page.tsx')).toContain("back=\"connexion\" next={typeof next === 'string' ? next : undefined}>")
    expect(read('app/[locale]/client/inscription/page.tsx')).toContain('back="client/inscription" next={asked || undefined} />')
    for (const dict of [ar, fr]) {
      expect(dict.auth.alreadyClient).toBeTruthy()
      expect(dict.journey.sendOtherAccount).toBeTruthy()
    }
  })
})

describe('المرحلة اللي اختارها تمشي معاه حتّى «ابعثلنا»', () => {
  it('الكعكة واللوحة يحملانها — وما لا يُعرض في المحاكي لا يُحمل', () => {
    expect(publicStage('gros_oeuvre')).toBe('gros_oeuvre')
    expect(publicStage('semi_fini')).toBe('semi_fini')
    // «مع التشطيب» (05/12/2026): الحاسبة الذكية تحسب التشطيب بالمستوى، فالمرحلة تمشي معاه هي زادة (الأشطر الثلاثة)
    expect(publicStage('fini')).toBe('fini')
    for (const junk of ['', 'x', null, undefined, 3]) expect(publicStage(junk), String(junk)).toBe('')
    const carried = cleanCarried({ housing_type: 'maison', area_m2: '120', floors: '1', construction_method: 'bloc', stage: 'gros_oeuvre' })
    expect(carried?.stage).toBe('gros_oeuvre')
    expect(decodeCarried(encodeCarried(carried!))).toEqual(carried)
    expect(cleanCarried({ housing_type: 'maison', area_m2: '120', floors: '1', stage: 'fini' })?.stage).toBe('fini')
    expect(cleanCarried({ housing_type: 'maison', area_m2: '120', floors: '1', stage: 'tout' })?.stage).toBe('')
    // المحلّ بلا أشغال كبرى: لا مرحلة
    expect(cleanCarried({ work_kind: 'amenagement', space_kind: 'cafe', area_m2: '90', stage: 'gros_oeuvre' })?.stage).toBe('')
    // كعكة قديمة بلا مرحلة تبقى صالحة
    expect(decodeCarried('{"work_kind":"construction","housing_type":"maison","area_m2":120,"floors":1,"construction_method":"","space_kind":null}')?.stage).toBe('')
  })

  it('رابط التقدير يرجّعه لنفس المرحلة: من الكعكة أو من لوحته', () => {
    const house = { work_kind: 'construction' as const, housing_type: 'maison', area_m2: 120, floors: 1, space_kind: null }
    expect(simulatorQuery({ ...house, stage: 'gros_oeuvre' })).toBe('kind=construction&type=maison&area=120&floors=1&stage=gros_oeuvre')
    expect(simulatorQuery({ ...house, completion_stage: 'semi_fini' })).toBe('kind=construction&type=maison&area=120&floors=1&stage=semi_fini')
    expect(simulatorQuery({ ...house, completion_stage: null })).toBe('kind=construction&type=maison&area=120&floors=1')
  })

  it('من المحاكي للوحة: الزرّ يحملها، والعمليات تكتبها بعد الفحص', () => {
    // التشطيبات موش من المحاكي (المدير 09/12/2026): المحاكي ما عادش يبعث للوحة؛ العملية تبقى كيما هي
    expect(SIM).not.toContain('startChoicesAction')
    expect(BOARD).toContain("stage: str(form, 'stage'),")
    expect(BOARD).toContain("const stage = shop ? '' : publicStage(str(form, 'stage'))")
    expect(BOARD).toContain('...(stage ? { completion_stage: stage, estimate_choices: choices } : {}),')
    expect(readFileSync('lib/board-draft.ts', 'utf8')).toContain('...(carried.stage ? { completion_stage: carried.stage, estimate_choices: carried.estimate_choices } : {}),')
    expect(read('lib/board-queries.ts')).toContain('work_kind, space_kind, completion_stage, estimate_choices, model_id,')
  })
})

describe('شاشة «ابعثلنا»: مشروعه فوق، ثمّ «عندك بلان؟ عندك معماري؟»', () => {
  it('مشروعه ملخَّص في أعلى الشاشة قبل الأسئلة، والتقدير يُعاد حسابه على الخادم', () => {
    expect(FORM.indexOf('<div id="send-recap"')).toBeGreaterThan(0)
    expect(FORM.indexOf('<div id="send-recap"')).toBeLessThan(FORM.indexOf('<form id="nr-house"'))
    expect(FORM).toContain('await runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: sp.method, normalOnly: true })')
    expect(FORM).toContain('current="send"')
    // نوع الدار ومساحتها لا يُسأل عنهما مرّتين
    expect(FORM).toContain('{!guided && (')
    expect(FORM).toContain('{j.noFinishes}')
  })

  it('السؤالان واجبان، والبلان والمعماري من القائمة اختياريان', () => {
    const questions = FORM.slice(FORM.indexOf('const houseQuestions = ('), FORM.indexOf('const submit = (label: string) => ('))
    expect(questions).toContain('<input type="radio" name="has_plan" value={v} required')
    expect(questions).toContain('<input type="radio" name="has_architect" value={v} required')
    expect(questions).toContain('name="plan_file"')
    expect(questions).toContain('<option value="">{j.teamProposes}</option>')
    expect(questions).not.toMatch(/name="architect_id"[^>]*required/)
    expect(ar.journey.hasArchitect).toBe('عندك معماري؟')
    expect(ar.journey.architectNo).toBe('لا، نحبّ معماري من اللَّبنة')
    for (const dict of [ar, fr]) expect(dict.err.architect_required).toBeTruthy()
  })

  it('نموذج واحد للدار: من «مشروعي» يبعث اللوحة، وغيره يودع المطلب', () => {
    expect(FORM).toContain('<form id="nr-house" action={draft ? sendBoardAction : depositRequestAction}')
    expect(FORM).toContain("const board = plain && sp.projet === '1' ? await getMyBoard(session.citizenId) : null")
    // لوحته تُقرأ من الجلسة: لا معرّف مشروع في العنوان ولا في النموذج
    expect(FORM).not.toMatch(/name="(project_id|citizen_id)"/)
  })
})

describe('البعث: ما يوصل للفريق هو ما حسبه الخادم', () => {
  it('من التقدير: الحساب يُعاد، والتقدير يُحفظ ويُرفق بالمطلب — لا مجموع من النموذج', () => {
    expect(deposit).toContain("const fromEstimate = workKind === 'construction' && str(form, 'from_estimate') === '1' && !simulationId && !offerId && !modelId")
    expect(deposit).toContain('const run = fromEstimate ? await runSimulation(')
    expect(deposit).toContain('const estimateId = run ? await storeSimulation(session.citizenId, run) : null')
    expect(deposit).toContain('...(simulationId || estimateId ? { simulation_id: simulationId || estimateId } : {}),')
    expect(deposit).not.toMatch(/(form\.get|str\(form, )'(total|result|low|high)'/)
    // الخطأ يرجّعه لنفس الشاشة بنفس التقدير
    expect(deposit).toContain('ESTIMATE_INPUTS.includes(key) || isEstimateKey(key)')
    // النوع والمساحة من الحساب، لا من خانة
    expect(deposit).toContain("const type = shopOrFence ? 'autre' : run ? run.type : str(form, 'housing_type')")
  })

  it('من عنده معماريه: ما بقي مختاراً في القائمة لا يُربط، فلا يوصل طلب اتّصال لمعماري ما طلبوش', () => {
    expect(ANSWERS).toContain("const architectId = architectAnswer === 'oui' ? '' : str(form, 'architect_id')")
    expect(ANSWERS).toContain("if (ask.architect && architectAnswer !== 'oui' && architectAnswer !== 'non') return { ok: false, error: 'architect_required' }")
    expect(ANSWERS).toContain("import 'server-only'")
  })

  it('«مشروعي»: الدار تُبعث ولو بلا تشطيبات، بنفس الأسئلة؛ والمحلّ بقطعة على الأقلّ', () => {
    expect(send).toContain("const house = board.project.work_kind !== 'amenagement'")
    expect(send).toMatch(/if \(!house\) \{\s*if \(!board\.lines\.some\(\(l\) => l\.available\)\) redirect\(withFlash\(page, 'err', 'project_empty'\)\)/)
    expect(send).toContain('const asked = house ? await readPlanAnswers(form, { architect: true }) : null')
    // المرحلة من لوحته هو، والتقدير يُعاد حسابه — لا شيء من النموذج
    expect(send).toContain("const stage = house ? publicStage(board.project.completion_stage) : ''")
    expect(send).not.toMatch(/str\(form, '(stage|housing_type|area_m2|floors)'\)/)
    // الصفحة: زرّ الدار يفتح «ابعثلنا»، ولا يتعطّل بسلّة فارغة
    expect(PROJECT).toContain('<Link id="board-send" href={`/${locale}/client/demandes/nouvelle?travaux=construction&projet=1`}')
    expect(PROJECT).toContain('{t.journey.emptyBasketOk}')
  })
})

describe('«وصلنا مطلبك»: النتيجة في أعلى الشاشة، والفريق يلقى كلّ شيء', () => {
  it('صفحة مطلبه: الرقم والملخّص الكامل فوق ما دام جديداً، وقائمة واحدة لا اثنتان', () => {
    expect(MINE.indexOf('<div id="request-received"')).toBeGreaterThan(0)
    expect(MINE.indexOf('<div id="request-received"')).toBeLessThan(MINE.indexOf('<section className="cx-box cx-rq-now"'))
    // compact (owner, 08/12/2026): the summary once, in its fold, open while the request is new
    // folded while the finishes question shows (finishes per project, 08/12/2026: one screen); on a phone folded, open
    // from 1024px (client compact, 09/12/2026)
    expect(MINE).toContain("{fold({ id: 'request-recap', ai: 'blueprint', label: t.requests.details, wide: fresh && !askFinishes, children: details })}")
    expect(read('styles/v4/client-space.css')).toContain('.cx-fold[data-wide-open]::details-content { display: block; content-visibility: visible; }')
    expect(MINE.match(/children: details\b/g)).toHaveLength(1)
    for (const piece of ['{t.journey.stageWanted}', '{t.journey.hasArchitect}', '{t.build.label}', '{t.works.hasPlan}', '{t.space.attachedSimulation}']) expect(MINE, piece).toContain(piece)
    expect(ar.journey.receivedTitle).toBe('وصلنا مطلبك')
  })

  it('ورقة المطلب عند الفريق: المرحلة المطلوبة، الطريقة، و«عندك معماري؟»', () => {
    expect(ADMIN).toContain('housing_simulations(area_m2, floors, result, completion_stage, construction_method)')
    for (const piece of ['{t.journey.stageWanted}', '{t.journey.hasArchitect}', 'request.has_architect ? t.journey.architectYes : t.journey.architectNo']) expect(ADMIN, piece).toContain(piece)
  })

  it('القاعدة: عمودان اختياريان، وما سبق يبقى كما هو', () => {
    expect(SQL).toContain('alter table housing_requests add column if not exists has_architect boolean;')
    expect(SQL).toContain("add column if not exists completion_stage text check (completion_stage is null or completion_stage in ('gros_oeuvre', 'semi_fini', 'fini'));")
    expect(SQL).not.toMatch(/not null|drop |delete |update /i)
  })

  it('الكلمات بالعربي والفرنسي، بنفس المفاتيح', () => {
    expect(Object.keys(fr.journey).sort()).toEqual(Object.keys(ar.journey).sort())
    for (const key of ['whatNow', 'sendNow', 'sendNowBody', 'choicesFirst', 'choicesFirstBody', 'sendTitle', 'sendLede', 'noFinishes', 'withChoices', 'whereTitle', 'planTitle', 'pickArchitect', 'teamProposes', 'sendSubmit', 'receivedBody', 'requestNumber', 'stageWanted', 'emptyBasketOk', 'sendShort', 'choicesOptional'] as const) {
      expect(ar.journey[key], key).toBeTruthy()
      expect(fr.journey[key], key).toBeTruthy()
    }
  })
})
