import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { JOURNEY_STEPS, cleanCarried, cleanEstimateChoices, decodeCarried, encodeCarried, journeySteps, simulatorQuery } from '@/lib/journey'
import { AREA_MAX, FLOORS_MAX } from '@/lib/simulator'
import { PLAN_WORK_KINDS } from '@/lib/work-kinds'

/**
 * مسار واحد — صاحب المشروع، 21/11/2026: «المسار اللي عندنا موجود توّا نحبّ نرجّعو مسار واحد … مش احسب
 * الكلفة وحدها، واختار ما يدخل لدارك وحدها، وابدأ مشروعك وحدها. لا، مسار واحد: ابدأ مشروعك». وبعد
 * التقدير: «نلقاو هنا عدّل المعطيات ولا نوع آخر. كيفاش باش يدخل في الأكسيون؟».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const HOME = read('app/[locale]/page.tsx')
const HEADER = read('components/PublicHeader.tsx')
const START = read('app/[locale]/commencer/commencer-view.tsx')
const PLAN = read('components/ds/wizard/PlanWizard.tsx')
const SIM = read('app/[locale]/simulateur/simulateur-view.tsx')
const CATALOGUE = read('app/[locale]/choix/choix-view.tsx')
const BOARD_ACTIONS = read('lib/actions/board.ts')

describe('باب واحد: «ابدأ مشروعك»', () => {
  it('الصفحة الأولى: فعلٌ واحد للمشروع في الأعلى، والطريق بخطواته تحت', () => {
    // 24/11/2026: الواجهة تقدّم الفريق؛ الفعل الأوّل يبقى واحداً («احكيلنا على مشروعك» ← «ابدأ مشروعك»)،
    // والثاني يعرّف بالفريق ولا يفتح باباً آخر للمشروع. الواجهة = واجهة التصميم (06/12/2026): components/ds/home/HomeTop.tsx
    // صاحب المشروع 08/12/2026: الواجهة رجعت كيما الموقع المنشور («احكيلنا على مشروعك» ← /commencer)، و«تعرّف على فريقنا»
    // يهبط لـ«مع شكون تتعامل؟» (#team) في آخر الصفحة
    const top = read('components/ds/home/HomeTop.tsx')
    // صاحب المشروع 08/12/2026 (بعد): الزرّ الذهبي «أحسب داري» ← الحاسبة (?nouveau=1)، وسطر الأنواع تنحّى
    const hero = top.slice(top.indexOf('<div className="hero-ctas">'), top.indexOf('<div className="hero-slides"'))
    expect(hero.length).toBeGreaterThan(100)
    expect(hero).toContain('<Link className="btn-hero magnetic" href={to(CALC_HREF)}>')
    expect(hero.split('<Link ').length - 1).toBe(1) // «أحسب داري»؛ «تعرّف على فريقنا» رابط في نفس الصفحة
    expect(hero.match(/btn-hero/g)).toHaveLength(1)
    expect(hero).toContain('<a className="btn-glass" href="#team">')
    expect(hero).not.toContain('/simulateur')
    expect(hero).not.toContain('/choix')
    // الطريق: قسم التصميم «من فكرتك… إلى دارك» (خطواته السبعة متاعو، 06/12/2026) ويوفى بـ«ابدأ مشروعك»؛ صاحب المشروع
    // 08/12/2026: رجع في آخر الصفحة. و«ابدأ مشروعك» نفسها تبقى في أربع خطوات
    const middle = read('components/ds/home/HomeMiddle.tsx')
    const road = middle.slice(middle.indexOf('export function HomeJourney'), middle.indexOf('export function HomeTeam'))
    expect(road.length).toBeGreaterThan(100)
    expect(HOME).toContain('<HomeJourney locale={locale} />')
    expect(road).toContain('<Link className="btn-hero magnetic" href={`/${locale}/commencer`}>')
    expect(road).not.toMatch(/\/simulateur|\/choix/)
    expect(HEADER).toContain("to('/comment-ca-marche')")
    for (const dict of [ar, fr]) expect(dict.journey.trail.length).toBe(4)
  })

  it('الرأس وقائمته: لا «المحاكي» ولا «الاختيارات» وحدهما', () => {
    expect(HEADER).not.toContain("href={to('/simulateur')}")
    expect(HEADER).not.toContain("href={to('/choix')}")
    expect(HEADER).not.toMatch(/\{ href: to\('\/(simulateur|choix)'\)/)
    // التصميم (06/12/2026): «ابدأ مشروعك» فعل الرأس (nav-cta) وأوّل زرّ في قائمة الهاتف
    expect(HEADER).toContain("<Link className=\"nav-cta magnetic\" href={to('/commencer/maison')}>")
    expect(HEADER).toContain("<Link className=\"btn btn-primary\" href={to('/commencer/maison')}>")
    // الباب يبقى معلَّماً في خطوتيه
    expect(read('lib/nav-match.ts')).toContain('...(item.also ?? []).map((p) => [p, false] as const)')
    // فضاء الحريف خمسة أبواب «استوديو التصميم» (07/12/2026): «ابدأ مشروعك» من «مطالبي» (حساب جديد) — موش باب
    expect(read('app/[locale]/citoyen/(espace)/layout.tsx')).not.toMatch(/href: `\/\$\{locale\}\/(simulateur|choix)`/)
    expect(read('components/client/RequestsBlock.tsx')).toContain('href={`/${locale}/commencer`}')
  })

  it('الصفحات الجانبية تبعث إلى «ابدأ مشروعك»، لا إلى محاكٍ بلا نوع', () => {
    for (const page of ['comment-ca-marche', 'contact', 'modeles', 'offres', 'partenaires/[ref]', 'presentation', 'realisations', 'realisations/[slug]']) {
      // النماذج: القائمة المشتركة (بلا فرز وبالفرز، 04/12/2026)
      // صفحة الشريك = partenaire.html (07/12/2026): «عندك مشروع كامل؟» في PartnerDs
      const src = read(page === 'modeles' ? 'app/[locale]/modeles/models-list.tsx' : page === 'partenaires/[ref]' ? 'components/ds/partenaire/PartnerDs.tsx' : `app/[locale]/${page}/page.tsx`)
      expect(src, page).not.toContain('href={`/${locale}/simulateur`}')
      // الصفحات المنقولة من التصميم (07/12/2026) تكتب الروابط بـto('/…')
      expect(src.includes('href={`/${locale}/commencer`}') || src.includes("href={to('/commencer')}"), page).toBe(true)
      expect(src, page).not.toContain("href={to('/simulateur')}")
    }
  })

  it('كلّ الأنواع في شبكة واحدة: بناء، سور، تهيئة، عمارة، مصنع، توسعة، بناء موجود', () => {
    // commencer.html (07/12/2026): البطاقات المحسوبة والبطاقات على البلان في نفس `st-pick`
    expect(START).toContain('<div className="st-pick" id="project-kinds">')
    expect(START).toContain('...WORK_KINDS.map((k) => ({ key: k, href: `/${locale}/simulateur?kind=${k}`')
    expect(START).toContain('...PLAN_WORK_KINDS.map((k) => ({ key: k, href: `${path}?type=${k}`')
    expect(START).not.toMatch(/groupCalc|id="calc-kinds"|id="plan-kinds"/)
    expect(START).toContain("{x.key === 'amenagement' ? L('على اختياراتك', 'Selon vos choix') : x.calc ? L('تقدير في الحين', 'Estimation immédiate') : L('ديفي على البلان', 'Devis sur plan')}")
  })
})

describe('شريط الخطوات نفسه في المسار كلّه', () => {
  it('خطوات كلّ نوع', () => {
    expect(journeySteps(null)).toEqual(['project', 'data', 'estimate', 'choices', 'send'])
    expect(journeySteps('construction')).toEqual(['project', 'data', 'estimate', 'choices', 'send'])
    expect(journeySteps('amenagement')).toEqual(['project', 'data', 'estimate', 'choices', 'send'])
    // السور بلا اختيارات؛ وما على البلان ملخّص ثمّ «ابعثلنا»
    expect(journeySteps('cloture')).toEqual(['project', 'data', 'estimate', 'send'])
    for (const k of PLAN_WORK_KINDS) expect(journeySteps(k), k).toEqual(['project', 'data', 'recap', 'send'])
  })

  it('لكلّ خطوة اسمها بالعربية والفرنسية', () => {
    for (const dict of [ar, fr]) for (const step of JOURNEY_STEPS) expect(dict.journey.steps[step], step).toBeTruthy()
    for (const dict of [ar, fr]) expect(dict.app.tabStart.length).toBeLessThanOrEqual(11)
  })

  it('«ابدأ مشروعك»، المحاكي، الكاتالوج و«مشروعي»: نفس المكوّن', () => {
    // التصميم (07/12/2026): «ابدأ مشروعك» يرسم `st-steps` متاعو (5 خطوات، الأولى is-on)، و«ديفي على البلان» WzHero بخطوات devis.html
    expect(START).toContain("<li key={s} className={i === 0 ? 'is-on' : undefined} aria-current={i === 0 ? 'step' : undefined}>")
    expect(START).toContain("L('ابعثلنا', 'Envoyez-nous')]")
    expect(PLAN).toContain("{ key: 'project', label: L('مشروعك', 'Votre projet'), state: 'done', href: startNew }") // «مشروعك» = البداية ديما (V4، «المسار المسكّر»)
    expect(PLAN).toContain("{ key: 'recap', label: L('الملخّص', 'Le récapitulatif'), state: view === 'recap' ? 'on' : 'todo', onClick: done.length === 4 ? () => go('recap') : null }")
    expect(PLAN).toContain("{ key: 'send', label: L('ابعثلنا', 'Envoyez-nous'), state: 'todo', href: view === 'recap' ? sendHref : null }")
    // والمحاكي WzHero بخطوات simulateur.html: نفس journeySteps(kind)، «المعطيات» ترجّع للمعطيات بعد التقدير
    expect(SIM).toContain('const steps = journeySteps(kind)')
    expect(SIM).toContain("? { key, label: j.steps.data, state: view === 'form' ? 'on' : 'done', href: view === 'form' ? null : editHref }")
    expect(SIM).toContain("? { key, label: j.steps.estimate, state: view === 'form' ? 'todo' : 'on', href: view === 'pay' ? resultHref : null }")
    // الكاتالوج (choix.html، 07/12/2026) بلا شريط: الخطوة مكتوبة في بطاقة المشروع من نفس journeySteps
    expect(CATALOGUE).toContain("{steps.indexOf('choices') + 1}/{steps.length} · {j.steps.choices}")
    // «اختياراتي» بلا الشريط (التشطيبات لكلّ مشروع، 08/12/2026): سطر المشروع في بلاصتو («DEM-00002 · فيلا · المنستير»)
    expect(read('app/[locale]/citoyen/(espace)/projet/page.tsx')).not.toContain('JourneySteps')
    expect(read('app/[locale]/citoyen/(espace)/projet/page.tsx')).toContain('<b id="cx-project-line">{placeLine(r)}</b>')
    // المحاكي لم يعد يحمل قاموس خطواته
    expect('steps' in (ar.works as Record<string, unknown>)).toBe(false)
  })
})

describe('«كيفاش باش يدخل في الأكسيون؟» — الخطوة الجاية بعد التقدير', () => {
  it('الزرّ تحت الرقم مباشرة وفي آخر الشاشة، باسم ما يفعله', () => {
    // 23/11/2026: «ابعث مطلبك توّا» هي الخطوة الجاية، و«اختار التشطيبات قبل» اختيارية (tests/envoi-direct.test.ts)
    // التصميم (07/12/2026): أزرار آخر «التقدير المفصّل» (sheet-acts) — «بدّل المعطيات» و«اطبع» رجوع صغير (wz-back)،
    // و«ابعث مطلبك توّا» (فحمي) قبل «التالي: التشطيبات» (أصفر)؛ «نوع آخر» رابط صغير تحتهم
    const house = SIM.slice(SIM.indexOf('const houseSheet = () =>'), SIM.indexOf('const paySheet = () =>'))
    const acts = house.slice(house.indexOf('{acts('))
    expect(SIM).toContain('<Link className="wz-back" id="sim-edit" href={editHref}>')
    expect(acts.indexOf('{editLink}')).toBeGreaterThan(0)
    expect(acts.indexOf('id="sim-send"')).toBeGreaterThan(acts.indexOf('{editLink}'))
    // صاحب المشروع (08/12/2026): فعل واحد «ابعث مطلبك توّا»، بلا «التالي: التشطيبات»؛ «نوع آخر» تحتو، في «روابط أخرى»
    expect(acts).not.toContain('nextFinish(')
    expect(acts.indexOf("'sim-other-kind'")).toBeGreaterThan(acts.indexOf('id="sim-send"'))
    // «نوع آخر» = البداية ديما، موش «كمّل مشروعك» (V4، «المسار المسكّر»، lib/ds/journey-resume.ts)
    expect(SIM).toContain("{tile('kind', startNew, 'toolbox', w.otherKind, L('سور ولّا تهيئة', 'Clôture ou aménagement'), 'sim-other-kind')}")
    // الكلمة اختارها صاحب المشروع (21/11/2026): «اختار التشطيبات» — على الزرّ، في الشريط، وفي طريق الصفحة الأولى
    // 12/12/2026 (Saif): «اختار شنوّة تحبّ في دارك» عوض «اختار التشطيبات» — في كلّ بلاصة (tests/kol-ma-yodkhol-1212.test.ts)
    expect(ar.journey.nextChoices).toBe('اختار شنوّة تحبّ في دارك')
    expect(ar.journey.steps.choices).toBe('شنوّة تحبّ في دارك')
    for (const dict of [ar, fr]) {
      expect(dict.journey.nextChoicesShop).toBe(dict.journey.nextChoices)
      expect(dict.journey.trail[2]).toContain(dict.journey.steps.choices.toLowerCase())
    }
  })

  // المحلّ (التقرير الخارجي، 28/11/2026: «زر التقدير مشى للتشطيبات من غير مبلغ»): كيف الدار — المطلب أوّلاً
  // («ابدا دراسة التهيئة»)، والاختيارات اختيارية تحتو
  it('السور: الخطوة الجاية «ابعثلنا»؛ والمحلّ: دراسة التهيئة، والاختيارات اختيارية', () => {
    expect(SIM).toContain("const sendHref = kind === 'construction' ? asClient(houseSend) : kind === 'cloture' ? asClient(clotureSend) : asClient(shopSend)")
    expect(SIM).toContain('const clotureSend = requestHref(`travaux=cloture&ml=${lengthValue}`)')
    expect(SIM).toContain('const shopSend = requestHref(`travaux=amenagement&espace=${space}&surface=${surfaceValue}`)')
    const fence = SIM.slice(SIM.indexOf('const clotureSheet = () =>'), SIM.indexOf('const shopSheet = () =>'))
    expect(fence).toContain('<Link className="wz-next wz-next--dark" id="sim-next" href={sendHref}>')
    expect(fence).toContain('{w.depositCloture}')
    expect(fence).not.toContain('nextFinish(')
    const shop = SIM.slice(SIM.indexOf('const shopSheet = () =>'), SIM.indexOf('const gate = () =>'))
    expect(shop).toContain('<Link className="wz-next wz-next--dark" id="sim-next" href={sendHref}>')
    // التشطيبات موش من المحاكي (المدير 09/12/2026): المحلّ زادة بلا «التالي: التشطيبات»
    expect(shop).not.toContain('nextFinish(')
  })
})

describe('دار الزائر لا تضيع بين التقدير والاختيارات', () => {
  it('ما يُحمل: نفس حدود لوحة «مشروعي»', () => {
    expect(cleanCarried({ housing_type: 'maison', area_m2: '120', floors: '1', construction_method: 'bloc' })).toEqual({ work_kind: 'construction', housing_type: 'maison', area_m2: 120, floors: 1, construction_method: 'bloc', space_kind: null, stage: '', estimate_choices: {} })
    // الدوبلكس طابقان على الأقلّ
    expect(cleanCarried({ housing_type: 'duplex', area_m2: '180', floors: '1' })?.floors).toBe(2)
    // تهيئة محلّ: نوعه 'autre'، طابق واحد، ونوع المحلّ واجب
    expect(cleanCarried({ work_kind: 'amenagement', space_kind: 'cafe', housing_type: 'villa', area_m2: '90', floors: '4' })).toEqual({ work_kind: 'amenagement', housing_type: 'autre', area_m2: 90, floors: 1, construction_method: '', space_kind: 'cafe', stage: '', estimate_choices: {} })
    expect(cleanCarried({ work_kind: 'amenagement', space_kind: 'x', area_m2: '90' })).toBeNull()
    // ما لا يصلح لا يُحمل
    expect(cleanCarried({ housing_type: 'chateau', area_m2: '120', floors: '1' })).toBeNull()
    expect(cleanCarried({ housing_type: 'maison', area_m2: String(AREA_MAX + 1), floors: '1' })).toBeNull()
    expect(cleanCarried({ housing_type: 'maison', area_m2: '120', floors: String(FLOORS_MAX + 1) })).toBeNull()
    expect(cleanCarried({ housing_type: 'maison', area_m2: '120', floors: '1', construction_method: '<script>' })?.construction_method).toBe('')
  })

  it('الكعكة تُقرأ بنفس الفحص: لا ثمن فيها، وما عُبث به يُرمى', () => {
    const project = cleanCarried({ housing_type: 'villa', area_m2: '220', floors: '2', construction_method: 'traditionnel' })
    expect(project).not.toBeNull()
    expect(decodeCarried(encodeCarried(project!))).toEqual(project)
    expect(Object.keys(project!).sort()).toEqual(['area_m2', 'construction_method', 'estimate_choices', 'floors', 'housing_type', 'space_kind', 'stage', 'work_kind'])
    for (const junk of [undefined, '', 'x', '[]', '{"housing_type":"maison","area_m2":-5,"floors":1}', 'a'.repeat(500)]) expect(decodeCarried(junk), String(junk)).toBeNull()
    const carry = read('lib/journey-carry.ts')
    expect(carry).toContain("{ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: THIRTY_DAYS }")
  })

  it('رابط التقدير يُبنى من المشروع', () => {
    expect(simulatorQuery({ work_kind: 'construction', housing_type: 'maison', area_m2: 120, floors: 1, construction_method: 'bloc', space_kind: null })).toBe('kind=construction&type=maison&area=120&floors=1&method=bloc')
    expect(simulatorQuery({ work_kind: 'amenagement', housing_type: 'autre', area_m2: 90, floors: 1, space_kind: 'cafe' })).toBe('kind=amenagement&espace=cafe&surface=90')
    // أوديت 05/12/2026: اختيارات الحاسبة (`h_…`) تمشي مع الدار للكعكة واللوحة والمحاكي — والخانات الغريبة ما تدخلش
    const form = new FormData()
    for (const [k, v] of [['housing_type', 'maison'], ['area_m2', '200'], ['floors', '1'], ['stage', 'fini'], ['h_wil', '11'], ['h_std', 'haut'], ['h_door', 'tunisien'], ['opt_piscine', '1'], ['h_wil2', '<x>'], ['locale', 'ar'], ['$ACTION_ID_1', '']]) form.append(k, v)
    const carried = cleanCarried({ housing_type: 'maison', area_m2: '200', floors: '1', stage: 'fini', estimate_choices: form })
    expect(carried?.estimate_choices).toEqual({ h_wil: '11', h_std: 'haut', h_door: 'tunisien', opt_piscine: '1' })
    expect(decodeCarried(encodeCarried(carried!))).toEqual(carried)
    expect(simulatorQuery({ ...carried!, construction_method: 'traditionnel' })).toBe('kind=construction&type=maison&area=200&floors=1&method=traditionnel&stage=fini&h_wil=11&h_std=haut&h_door=tunisien&opt_piscine=1')
    expect(cleanCarried({ work_kind: 'amenagement', space_kind: 'cafe', area_m2: '90', estimate_choices: { h_wil: '11' } })?.estimate_choices).toEqual({})
    expect(cleanEstimateChoices({ h_wil: '11', h_std: 'a b', opt_x: 2, other: '1' })).toEqual({ h_wil: '11', opt_x: '2' })
    expect(cleanEstimateChoices(null)).toEqual({})
  })

  it('العملية: الزائر لا يكتب في القاعدة، والحريف يُحال إلى العملية المحروسة', () => {
    const body = BOARD_ACTIONS.slice(BOARD_ACTIONS.indexOf('export async function startChoicesAction('), BOARD_ACTIONS.indexOf('/** يفتح اللوحة أو يحدّث معطيات الدار'))
    expect(body).toContain("if (session?.citizenId) return saveBoardAction(form)")
    expect(body).toContain('if (project) await writeCarried(project)')
    expect(body).not.toMatch(/sb\(\)|audit\(/)
    // لا عنوان من النموذج: الوجهة الكاتالوج وحده
    expect(body).toContain('redirect(`/${locale}/choix`)')
    expect(body).not.toMatch(/str\(form, '(next|back|then)'\)/)
  })

  it('لوحته تُفتح بداره هو حين يعمل حسابه، والكعكة تُمحى', () => {
    // فتح اللوحة خارج ملفّ العمليات منذ 23/11/2026 (lib/board-draft.ts)
    const DRAFT = readFileSync('lib/board-draft.ts', 'utf8')
    const ensure = DRAFT.slice(DRAFT.indexOf('async function ensureDraft('), DRAFT.indexOf('export async function adoptVisitorBasket('))
    expect(ensure).toContain('const carried = await readCarried()')
    expect(ensure).toContain('details_confirmed: true,')
    expect(ensure).toContain('if (carried) await clearCarried()')
    // طريقة البناء: رمز طريقة مفعَّلة، لا ما كُتب في الكعكة كما هو
    expect(ensure).toContain('pickMethod(await getConstructionMethods(), carried.construction_method)')
  })

  it('الكاتالوج يعرض مشروعه فوق — ومن وصل بلا مشروع يُدعى إلى «ابدأ مشروعك»', () => {
    // المخبّية (الزائر بلا كعكات، السرعة 06/12/2026): بلا مشروع محمول؛ اللي عندو واحد ياخذ الشخصي (middleware)
    expect(CATALOGUE).toContain('const project = draft ? draft.project : personal && (!session || (isCitizen && !board)) ? await readCarried() : null')
    expect(CATALOGUE).toContain('<section className="ch-proj" id="journey-project"')
    expect(CATALOGUE).toContain('<p className="ch-proj-t" id="journey-start">')
    // الكلفة الكلّية من لوحته المحسوبة في الخادم، لا من الكعكة
    expect(CATALOGUE).toContain('<Dt v={draft.totals.total} locale={locale} />')
  })

  it('سياسة الخصوصية تذكر الكعكة الثانية', () => {
    // والثالثة: الجهاز المعروف لاسترجاع كلمة السرّ (23/11/2026)
    // والرابعة: باني الزائر (labina-panier، 30 يوماً) — دمج 23/11/2026
    // والخامسة: علامة «عندو حساب ولّا سلّة» للصفحات المخبّية (04/12/2026)
    // والسادسة: الإحالة من رابط شريك (P5، 07/12/2026، 60 يوماً)
    expect(ar.legal.cookies).toContain('ستّ كعكات')
    expect(ar.legal.cookies).toContain('كعكة إحالة')
    expect(ar.legal.cookies).toContain('تحفظ مشروعك')
    expect(ar.legal.cookies).toContain('تحفظ القطع التي تختارها')
    expect(ar.legal.cookies).toContain('علامة صغيرة لا تحمل أيّ معلومة عنك')
    expect(fr.legal.cookies).toContain('Six cookies')
  })
})
