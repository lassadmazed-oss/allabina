import { priceDoor } from '@/lib/ds/build-way'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { boardTotals } from '@/lib/board'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { AMENAGEMENT_AREA, CLOTURE_LENGTH, SPACE_KINDS, WORK_KINDS, clotureCost, isSpaceKind, isWorkKind, workLabel } from '@/lib/work-kinds'

/**
 * وجهة صاحب المشروع، 20/11/2026 (كلام منطوق):
 *   «هم حاجتين مهمّين برشا: السور والأميناجمون. واحد يحبّ يعمل سور، نعطيوه التكلفة بالمتر لينيير.
 *   واحد يحبّ يعمل أميناجمون نتاع صالون دو تي … ما نخرّجوش عندنا جروز أوفر، أمّا نمشيو طول في
 *   الاختيار، وفي علاقته بالأرشيتاكت والأرشيتاكت أنتيريور، وبالمشروع. كيف كيف ينجم يكون عنده مطلب.»
 *   «كلّ بوطون نزلو عليه يهزّنا لانترفاس أخرى، مش لازمني نهبط لوطة … الكو يهزّني للريزلتا،
 *   والريزلتا تهزّني لريزلتا أخرى.»
 */

const read = (file: string) => readFileSync(file, 'utf8')
const strip = (s: string) => s.replace(/[⁦-⁩]/g, '')
const SQL = read('supabase/migrations/20261130090000_travaux.sql')
const SIM = read('app/[locale]/simulateur/simulateur-view.tsx')
// «ابعثلنا» order F (07/12/2026): the page loads, SendView draws the form
const REQUEST = read('app/[locale]/client/(espace)/demandes/nouvelle/page.tsx') + read('components/espaces/client/SendView.tsx')
const PORTAL = read('lib/actions/citizen-portal.ts')
const bodyOf = (src: string, name: string) => {
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function ', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

describe('ثلاثة أنواع: دار، سور، تهيئة محلّ', () => {
  it('نفس القوائم في الكود وفي القاعدة', () => {
    expect([...WORK_KINDS]).toEqual(['construction', 'cloture', 'amenagement'])
    expect(SQL).toContain("check (work_kind in ('construction', 'cloture', 'amenagement'))")
    // اللوحة دارٌ أو محلّ: السور لا كاتالوج له
    expect(SQL).toContain("check (work_kind in ('construction', 'amenagement'))")
    const spaces = `(${SPACE_KINDS.map((s) => `'${s}'`).join(', ')})`
    expect(SQL.split(spaces).length - 1).toBe(2)
    expect(isWorkKind('renovation')).toBe(false)
    expect(isSpaceKind('cafe')).toBe(true)
    for (const dict of [ar, fr]) {
      for (const k of WORK_KINDS) expect(dict.works.kinds[k], k).toBeTruthy()
      for (const s of SPACE_KINDS) expect(dict.works.spaces[s], s).toBeTruthy()
    }
  })

  it('سورٌ بلا طول، أو تهيئةٌ بلا نوع محلّ، لا تقبلهما القاعدة', () => {
    expect(SQL).toContain("check (work_kind <> 'cloture' or linear_meters is not null)")
    expect(SQL).toContain("check (work_kind <> 'amenagement' or space_kind is not null)")
    expect(SQL.match(/check \(work_kind <> 'amenagement' or space_kind is not null\)/g)?.length).toBe(2)
  })

  it('في القوائم: «سور · 380 متر طولي»، «تهيئة محلّ · مقهى»، أو نوع السكن', () => {
    expect(strip(workLabel({ work_kind: 'cloture', housing_type: 'autre', linear_meters: 380 }, ar))).toBe('سور · 380 متر طولي')
    expect(workLabel({ work_kind: 'amenagement', housing_type: 'autre', space_kind: 'cafe' }, ar)).toBe('تهيئة محلّ · مقهى أو صالون شاي')
    expect(workLabel({ work_kind: 'construction', housing_type: 'villa' }, ar)).toBe(ar.requests.types.villa)
    // مطالب قديمة بلا نوع: دار
    expect(workLabel({ housing_type: 'maison' }, fr)).toBe(fr.requests.types.maison)
    for (const file of ['app/[locale]/admin/demandes/page.tsx', 'app/[locale]/admin/demandes/[id]/page.tsx', 'app/[locale]/client/(espace)/demandes/[id]/page.tsx', 'components/client/RequestsBlock.tsx', 'app/[locale]/admin/clients/[id]/page.tsx']) {
      const src = read(file)
      expect(src, file).toMatch(/workLabel\((r|request), t\)/)
      expect(src, file).not.toMatch(/types as Record<string, string>\)\[(r|request)\.housing_type\]/)
    }
  })
})

describe('السور: بالمتر الطولي', () => {
  it('الطول × ثمن المتر؛ وثمن صفر لا يعطي رقماً', () => {
    expect(clotureCost(380, 85)).toBe(32300)
    expect(clotureCost(380, 0)).toBeNull()
    expect(clotureCost(0, 85)).toBeNull()
    expect(CLOTURE_LENGTH.min).toBeLessThanOrEqual(380)
    expect(CLOTURE_LENGTH.max).toBeGreaterThanOrEqual(380)
  })

  it('لا ثمن مزروع: صفر حتّى يكتبه صاحب المشروع، ولا يُعرض قبل نشر المحاكي', () => {
    expect(SQL).toContain('add column cloture_ml_rate numeric(12, 3) not null default 0')
    expect(SQL).not.toMatch(/update simulator_settings set cloture_ml_rate/)
    expect(SIM).toContain('const clotureRate = open ? config.cloture_ml_rate : 0')
    expect(SIM).toContain('{w.clotureNoRate}')
  })

  it('الإدارة تكتبه مع أثمان المحاكي، ويدخل السجلّ', () => {
    const action = read('lib/actions/simulator.ts')
    expect(action).toContain("const cloture = number(form, 'rate_cloture', MAX_M2)")
    expect(action).toContain('cloture_ml_rate: cloture,')
    expect(action).toContain('after: { settings: { floor_extra_rate: floorExtra, margin_rate: margin, tax_mode: taxMode, advance_percent: advance }, rates, cloture_ml_rate: cloture, factors }')
    expect(read('app/[locale]/admin/simulateur/page.tsx')).toContain('<input id="rate-cloture" name="rate_cloture"')
  })
})

describe('التهيئة: بلا أشغال كبرى، مباشرة إلى الاختيارات والمعماري الداخلي', () => {
  const sim = { rates: { gros_oeuvre_m2: 500, second_oeuvre_m2: 300, finitions_m2: 0 }, typeFactor: 1, floorExtraRate: 0 }
  const lines = [{ amount: 7200, available: true }]

  it('في «مشروعي»: لا أساس، المجموع اختياراته', () => {
    const house = boardTotals({ housing_type: 'maison', area_m2: 120, floors: 1 }, lines, sim)
    expect(house.base).toBeGreaterThan(0)
    expect(house.total).toBe(house.base + 7200)
    const shop = boardTotals({ housing_type: 'autre', area_m2: 140, floors: 1, work_kind: 'amenagement', space_kind: 'cafe' }, lines, sim)
    expect([shop.gros_oeuvre, shop.second_oeuvre, shop.base, shop.standardFini]).toEqual([0, 0, 0, 0])
    expect(shop.total).toBe(7200)
    // اللوحة تقول ذلك، في الأماكن الثلاثة التي تُعرض فيها
    expect(read('components/BoardView.tsx')).toContain('{!amenagement && row(c.baseTitle, totals.base)}')
    for (const file of ['app/[locale]/admin/demandes/[id]/page.tsx', 'app/[locale]/projet/[token]/page.tsx', 'app/[locale]/client/(espace)/projet/page.tsx']) {
      expect(read(file), file).toContain("amenagement={board.project.work_kind === 'amenagement'}")
    }
  })

  it('في المحاكي: لا رقم، وأزرار إلى الاختيارات، المعماري الداخلي، المعماري والمطلب', () => {
    // حتّى آخر بطاقة النتيجة (قبل «الخطوة الجاية» وشاشة «كيفاش نخلّص؟» متاع الدار)
    // التصميم (07/12/2026): بطاقة «التقدير المفصّل» متاع المحلّ (shopSheet) — بلا مبلغ
    const shop = SIM.slice(SIM.indexOf('const shopSheet = () =>'), SIM.indexOf('const gate = () =>'))
    expect(shop).not.toContain('formatMoney')
    expect(shop).not.toContain('<Dt ')
    // التشطيبات موش من المحاكي (صاحب المشروع 08/12/2026، المدير 09/12/2026): تتختار بعد ما يتبعث المطلب
    expect(shop).not.toContain('nextFinish(')
    expect(SIM).not.toContain('value="choix"')
    expect(shop).toContain('`/${locale}/architectes?type=interieur`')
    expect(shop).toContain('`/${locale}/architectes`')
    expect(shop).toContain('id="sim-next" href={sendHref}')
    expect(SIM).toContain('const shopSend = requestHref(`travaux=amenagement&espace=${space}&surface=${surfaceValue}`)')
    expect(AMENAGEMENT_AREA.min).toBeGreaterThanOrEqual(20)
  })

  it('اللوحة تحفظ النوع، والمطلب الذي تبعثه يحمله', () => {
    const board = read('lib/actions/board.ts')
    expect(board).toContain("if (shop && !isSpaceKind(spaceKind)) redirect(withFlash(page, 'err', 'space_kind'))")
    expect(board).toContain("work_kind: shop ? 'amenagement' : 'construction',")
    expect(board).toContain("await sb().from('housing_requests').update({ work_kind: 'amenagement', space_kind: board.project.space_kind })")
  })
})

describe('«كلّ بوطون يهزّك لانترفاس أخرى»', () => {
  it('النوع في «ابدأ مشروعك» (مسار واحد، 21/11/2026)، ثمّ المعطيات والتقدير هنا — والنموذج لا يُعرض مع النتيجة', () => {
    // شاشة الأنواع واحدة: المحاكي بلا نوع يرجع إلى «ابدأ مشروعك»
    expect(SIM).toContain('if (asked0 === null) permanentRedirect(start)')
    expect(SIM).not.toContain("{view === 'kinds' && (")
    // و«كيفاش نخلّص؟» شاشة ثالثة للدار (?pay=1، 24/11/2026 — tests/paiement.test.ts)
    expect(SIM).toContain("const view: 'form' | 'result' | 'pay' = done && !editing ? (paying ? 'pay' : 'result') : 'form'")
    // التصميم (07/12/2026): المعالج (SimWizard) في «المعطيات» برك، والبطاقات في «التقدير»
    expect(SIM).toContain("view === 'form' && !(kind === 'construction' && stages.length === 0) ? (")
    // 23/11/2026: النتيجة تُعرض ما لم يكن الباب قبل التقدير مفتوحاً على زائر (tests/sms-code.test.ts)
    expect(SIM).toContain("{!gated && view === 'result' && kind === 'construction' && houseSheet()}")
    // المعالج يبعث للعنوان (GET) ويفتح على النتيجة مباشرة، لا في أسفل الصفحة
    expect(read('components/ds/wizard/SimWizard.tsx')).toContain('const submit = () => router.push(`${path}?${query().toString()}#resultat`)')
    expect(SIM).toContain('<article className="wz-card sheet" aria-labelledby="sheet-title" id="resultat">')
    expect(SIM).toContain('<WzHero')
    expect(SIM).toContain('<section className="wz" id="sim-steps"')
    expect(read('components/JourneySteps.tsx')).toContain('flex scroll-mt-20 flex-wrap')
    // والنتيجة ترجع إلى معطياتها بضغطة
    expect(SIM).toContain('const editHref = `${path}?${kindQuery}&edit=1#main`')
  })

  it('روابط قديمة (?type=…، ?method=bloc) تفتح الدار مباشرة', () => {
    expect(SIM).toContain("const legacy = ['type', 'area', 'floors', 'stage', 'method'].some((k) => one(sp[k]) !== '')")
    // الصفحة الأولى ما عادش فيها بطاقات الطرق (التصميم، 06/12/2026): الروابط ?method= في /methodes
    expect(read('app/[locale]/methodes/page.tsx')).toContain('href={`/${locale}${priceDoor(x.code)}`}')
    // الحاسبة بالتقليدي برك (18/12/2026): البلوك يتحسب في «المنزل الاقتصادي السريع»
    expect([priceDoor('traditionnel'), priceDoor('bloc')]).toEqual(['/simulateur?method=traditionnel', '/maison-eco'])
  })

  it('المطلب: النوع شاشة، ثمّ نموذجه — ومن المحاكي يصل بمعطياته', () => {
    expect(REQUEST).toContain("{kind === null && (")
    for (const k of WORK_KINDS) expect(REQUEST, k).toContain(`{kind === '${k}' && (`)
    expect(REQUEST).toContain("simulationId || offerId || modelId ? 'construction'")
    expect(SIM).toContain("requestHref(`travaux=cloture&ml=${lengthValue}`)")
  })

  it('خطأ في المطلب يرجع إلى نفس الشاشة بنوعها، لا إلى صفحة فارغة', () => {
    const deposit = bodyOf(PORTAL, 'depositRequestAction')
    expect(deposit).toContain("else if (isRequestWorkKind(workKind)) again.set('travaux', workKind)")
    expect(deposit).toContain("redirect(withFlash(page, 'err', 'cloture_length'))")
    expect(deposit).toContain("...(workKind === 'cloture' ? { work_kind: 'cloture', linear_meters: linear } : {}),")
    expect(deposit).toContain("...(workKind === 'amenagement' ? { work_kind: 'amenagement', space_kind: spaceKind } : {}),")
    for (const dict of [ar, fr]) for (const code of ['cloture_length', 'space_kind']) expect((dict.err as Record<string, string>)[code], code).toBeTruthy()
  })

  it('حفظ المحاكاة: الخطأ يرجع إلى نفس النتيجة بمدخلاتها', () => {
    const save = bodyOf(PORTAL, 'saveSimulationAction')
    expect(save).toContain("const simulator = `/${locale}/simulateur?${inputs.toString()}`")
    expect(save).toContain('#sim-steps`)')
  })
})
