import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { citizenNext } from '@/lib/form'
import { formatNumber } from '@/lib/format'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  LBINA_DEFAULTS,
  LBINA_STAGES,
  checkpointCount,
  filterStages,
  lbinaPlan,
  lbinaToken,
  nextSafe,
  normalizeLbina,
  parseLbinaToken,
  pctSum,
  stageCosts,
  stageNo,
  stageStatus,
} from '@/lib/lbina'
import { fill, lbinaRequestText, lbinaStageWaText, lbinaWaText, plain, stageText, tpl } from '@/lib/lbina-text'

/**
 * برنامج «لبنة بلبنة» (05/12/2026، ملفّ صاحب المشروع 20.html: «نحبّك تخدمها كيف ما هي … وتربطها بالإدارة وتربطها tous
 * les intervenants»). نحرسو: أرقام ملفّو كيما هي، حسابو (recalculatePlan) بالضبط، الإعداد المكسور يرجع للأصل، الأرقام ما
 * تنقلبش، والربط بالإدارة وبالمتدخّلين وباستمارة الطلب.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const P = LBINA_DEFAULTS
const his = { area: 100, rate: 1380, cash: 24_000, monthly: 900 }
const LRI = '⁦'
const PDI = '⁩'
const NNBSP = ' '

describe('أرقام ملفّو كيما هي', () => {
  it('20 مرحلة، مجموع الأنصبة 100، 179 يوم، أربعة أركان بخمسة مراحل', () => {
    expect(P.stages).toHaveLength(LBINA_STAGES)
    expect(P.stages.map((s) => s.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(pctSum(P.stages.map((s) => s.pct))).toBe(100)
    expect(P.stages.reduce((sum, s) => sum + s.days, 0)).toBe(179)
    for (const phase of ['p1', 'p2', 'p3', 'p4']) expect(P.stages.filter((s) => s.phase === phase)).toHaveLength(5)
    expect(P.stages.map((s) => s.pct)).toEqual([1.5, 2.5, 3, 6, 5, 5, 6.5, 10, 2.5, 4, 4.5, 4, 5.5, 4.5, 8.5, 8.5, 4.5, 6.5, 4, 3.5])
  })

  it('المساحات، سوم المتر، الفلوس والادخار', () => {
    expect(P.areas.map((a) => a.m2)).toEqual([80, 100, 120, 150])
    expect(P.defaultArea).toBe(100)
    expect(P.standings.map((s) => [s.code, s.rate])).toEqual([
      ['eco', 1380],
      ['moyen', 1750],
      ['haut', 2350],
    ])
    expect(P.cash).toMatchObject({ min: 2000, step: 500, start: 24_000 })
    expect(P.cash.quick.map((q) => q.amount)).toEqual([5000, 15_000, 30_000, 65_000, 110_000])
    expect(P.monthly).toEqual({ min: 300, max: 4000, step: 50, start: 900 })
    expect(P.lockStage).toBe(15)
    expect(P.packs).toEqual([2, 5, 10])
  })

  it('محطّات التوقّف الآمنة كيما في معطيات ملفّو، وnextSafe يتحسب منها', () => {
    expect(P.stages.filter((s) => s.checkpoint).map((s) => s.id)).toEqual([2, 5, 8, 10, 14, 15, 20])
    expect(checkpointCount(P.stages)).toBe(7)
    // nextSafe في ملفّو، مرحلة بمرحلة
    expect(P.stages.map((s) => nextSafe(P.stages, s.id))).toEqual([2, 2, 5, 5, 5, 8, 8, 8, 10, 10, 14, 14, 14, 14, 15, 20, 20, 20, 20, 20])
  })

  it('كلّ مرحلة بنصوصها بالعربي والفرنسي، ثلاث موادّ، وناسها', () => {
    for (const s of P.stages) {
      for (const key of ['title_ar', 'title_fr', 'desc_ar', 'desc_fr', 'motivation_ar', 'motivation_fr'] as const) expect(s[key].length, `${s.id} ${key}`).toBeGreaterThan(10)
      expect(s.materials_ar).toHaveLength(3)
      expect(s.materials_fr).toHaveLength(3)
      expect(s.who.length, `who ${s.id}`).toBeGreaterThan(0)
    }
    expect(P.stages[0].title_ar).toBe('قيس الأراضي، التحديد وسبر التربة')
    expect(P.stages[19].title_ar).toBe('الدهن النهائي، التهيئة الخارجية وتسليم المفتاح')
    // المعماري في مرحلة الأمثلة والرخصة، والكاتالوج في مراحل التشطيب
    expect(P.stages[1].who).toContain('architecte')
    expect(P.stages[14].cats).toEqual(['portes', 'fenetres'])
    expect(P.stages[15].cats).toEqual(['revetement-sol', 'faience'])
  })

  it('بلا إيموجي ولا أسهم بالحروف في النصوص (يجيبو ملفّ خطّ زايد)، والآلاف بلا فاصلة', () => {
    const odd = /[←-⇿⌀-➿⤀-⯿℀-↏]|\p{Extended_Pictographic}/u
    const texts = JSON.stringify(P) + JSON.stringify(ar.lbina) + JSON.stringify(fr.lbina)
    expect([...texts].filter((ch) => odd.test(ch))).toEqual([])
    expect(JSON.stringify(P)).not.toMatch(/\d,\d{3}\b/)
  })
})

describe('حساب ملفّو (recalculatePlan)', () => {
  it('المثال متاعو: 100 م² اقتصادي، 24 000 حاضرين', () => {
    const plan = lbinaPlan(P, his)
    expect(plan.total).toBe(138_000)
    expect(plan.costs.slice(0, 5)).toEqual([2070, 3450, 4140, 8280, 6900])
    expect(plan.cumul[3]).toBe(17_940)
    expect(plan.cumul[4]).toBe(24_840)
    expect(plan.cumul[19]).toBe(138_000)
    expect(plan.unlocked).toBe(4)
    expect(plan.remainder).toBe(6060)
    expect(plan.pctOfHouse).toBe(17)
    expect(plan.next).toEqual({ stage: 5, pct: 88, missing: 840 })
    // المرحلة 4 موش محطة توقف: أقرب وحدة هي 5
    expect(plan.safe).toEqual({ kind: 'next', stage: 5, cost: 840, months: 1 })
    expect(plan.monthsToLock).toBe(Math.ceil((100_740 - 24_000) / 900))
    expect(plan.monthsToKey).toBe(Math.ceil((138_000 - 24_000) / 900))
  })

  it('باقات الانطلاق = التراكمي حتّى 2، 5 و10', () => {
    const plan = lbinaPlan(P, his)
    expect(P.packs.map((until) => plan.cumul[until - 1])).toEqual([5520, 24_840, 63_480])
  })

  it('فلوس أقلّ من اللبنة الأولى: حتّى مرحلة، وأقرب محطة توقف هي الأولى في البرنامج', () => {
    const plan = lbinaPlan(P, { ...his, cash: 2000 })
    expect(plan.unlocked).toBe(0)
    expect(plan.next).toEqual({ stage: 1, pct: 97, missing: 70 })
    expect(plan.safe).toEqual({ kind: 'next', stage: 2, cost: 3520, months: 4 })
  })

  it('وصل لمحطة توقف آمنة', () => {
    const plan = lbinaPlan(P, { ...his, cash: 24_840 })
    expect(plan.unlocked).toBe(5)
    expect(plan.safe).toEqual({ kind: 'here', stage: 5 })
  })

  it('الفلوس تغطّي الدار كاملة (وما تفوتش كلفتها)', () => {
    const plan = lbinaPlan(P, { ...his, cash: 999_999 })
    expect(plan.cash).toBe(138_000)
    expect(plan.unlocked).toBe(20)
    expect(plan.next).toBeNull()
    expect(plan.safe).toEqual({ kind: 'full' })
    expect(plan.pctOfHouse).toBe(100)
    expect(plan.monthsToLock).toBe(0)
    expect(plan.monthsToKey).toBe(0)
  })

  it('مجموع العشرين يساوي الكلفة بالدينار في كلّ مساحة ومستوى (آخر مرحلة تاخذ فارق التقريب)', () => {
    for (const a of P.areas) {
      for (const s of P.standings) {
        const total = a.m2 * s.rate
        const costs = stageCosts(P.stages, total)
        expect(costs.reduce((sum, c) => sum + c, 0), `${a.m2} × ${s.rate}`).toBe(total)
        const plan = lbinaPlan(P, { area: a.m2, rate: s.rate, cash: total, monthly: 900 })
        expect(plan.unlocked).toBe(20)
      }
    }
  })

  it('حالة كلّ مرحلة: مموّلة · مموّلة جزئياً · بعد قدّاش من شهر', () => {
    const plan = lbinaPlan(P, his)
    expect(stageStatus(plan, 4)).toEqual({ kind: 'funded' })
    expect(stageStatus(plan, 5)).toEqual({ kind: 'partial', pct: 88 })
    expect(stageStatus(plan, 6)).toEqual({ kind: 'wait', months: Math.ceil((plan.cumul[5] - 24_000) / 900) })
  })

  it('فلاتر الخارطة كيما في ملفّو', () => {
    const plan = lbinaPlan(P, his)
    expect(filterStages(P, plan, 'all')).toHaveLength(20)
    // «اللي يغطّيهم فلوسي»: اللي بدات تتغطّى (التراكمي اللي قبلها < الفلوس)
    expect(filterStages(P, plan, 'affordable').map((s) => s.id)).toEqual([1, 2, 3, 4, 5])
    expect(filterStages(P, plan, 'checkpoints').map((s) => s.id)).toEqual([2, 5, 8, 10, 14, 15, 20])
    expect(filterStages(P, plan, 'p3').map((s) => s.id)).toEqual([11, 12, 13, 14, 15])
    expect(filterStages(P, lbinaPlan(P, { ...his, cash: 0 }), 'affordable')).toEqual([])
  })
})

describe('الإعداد من الإدارة', () => {
  it('إعداد فارغ ولّا مكسور يرجع لأرقام ملفّو', () => {
    expect(normalizeLbina(null)).toEqual(P)
    expect(normalizeLbina('x')).toEqual(P)
    expect(normalizeLbina({ stages: 'no', areas: [{ m2: -4 }], packs: [9, 9, 9] })).toEqual(P)
    expect(normalizeLbina(JSON.parse(JSON.stringify(P)))).toEqual(P)
  })

  it('رقم يتبدّل يتقبل، وفي حدودو', () => {
    const next = normalizeLbina({ ...P, standings: [{ code: 'eco', rate: 1500 }, { code: 'haut', rate: 99_999_999 }] })
    expect(next.standings.map((s) => s.rate)).toEqual([1500, 1750, 2350])
    expect(next.standings[0].label_ar).toBe(P.standings[0].label_ar)
  })

  it('أنصبة مجموعها موش 100 ترجع لأنصبة ملفّو (بلاها مجموع المراحل ما يساويش الدار)', () => {
    const stages = P.stages.map((s) => (s.id === 1 ? { ...s, pct: 50 } : s))
    expect(normalizeLbina({ ...P, stages }).stages.map((s) => s.pct)).toEqual(P.stages.map((s) => s.pct))
    // مجموع 100 بتوزيع آخر: يتقبل
    const moved = P.stages.map((s) => (s.id === 1 ? { ...s, pct: 2 } : s.id === 2 ? { ...s, pct: 2 } : s))
    expect(normalizeLbina({ ...P, stages: moved }).stages.slice(0, 2).map((s) => s.pct)).toEqual([2, 2])
  })

  it('المتدخّلين والأصناف: المعروف برك', () => {
    const stages = P.stages.map((s) => (s.id === 3 ? { ...s, who: ['banque', 'pirate'], cats: ['cuisine', 'x'] } : s))
    const next = normalizeLbina({ ...P, stages })
    expect(next.stages[2].who).toEqual(['banque'])
    expect(next.stages[2].cats).toEqual(['cuisine'])
  })

  it('الإجراءات: نفس صلاحيات الحاسبة، القديم في السجلّ، وما يتكتب شيء فوق قراءة فاشلة', () => {
    const actions = read('lib/actions/lbina.ts')
    expect(actions).toContain("await requireStaff(locale, 'rates.simulator')")
    expect(actions).toContain("await requireStaff(locale, 'rates.publish')")
    expect(actions).toContain("await audit(actor, 'lbina.save', 'lbina', null, { before: current.params, after: next, note:")
    expect(actions).toContain("await audit(actor, 'lbina.reset', 'lbina', null, { before: current.params })")
    expect(actions.match(/if \(current\.failed\) redirect/g)).toHaveLength(3)
    expect(actions).toContain("if (pctSum(stages.map((s) => s.pct)) !== 100) throw new Invalid('lbina_pct')")
    expect(actions).toContain('revalidatePublic(`/${l}/brique-par-brique`)')
    for (const key of ['lbina_number', 'lbina_pct', 'lbina_areas', 'lbina_bounds', 'lbina_packs'] as const) {
      expect(ar.err[key]).toBeTruthy()
      expect(fr.err[key]).toBeTruthy()
    }
  })

  it('الترحيل يزيد برك: جدول واحد بالأرقام نفسها، محميّ', () => {
    const sql = read('supabase/migrations/20270323090000_lbina.sql')
    expect(sql).toContain('create table lbina_settings (')
    expect(sql).toContain('alter table lbina_settings enable row level security;')
    expect(sql).not.toMatch(/\b(drop|delete|truncate|alter table (?!lbina_settings))/i)
    const json = /values \(true, true, '(.*)'::jsonb\);/s.exec(sql)?.[1].replace(/''/g, "'")
    // «tax» موش في ملفّو: جوابو (05/12/2026 العشية) «بالأداء TTC»، والإعداد المسجّل بلاه ياخذو
    const { tax, ...fromFile } = P
    expect(tax).toBe('ttc')
    expect(JSON.parse(json ?? 'null')).toEqual(fromFile)
  })

  it('الإدارة: الصفحة في القائمة وفي باب الكاتالوج', () => {
    expect(read('lib/admin-nav.ts')).toContain('href: `${base}/lbina`, label: t.lbinaAdmin.nav')
    expect(read('lib/admin-doors.ts')).toContain("'hasiba', 'lbina', 'prix-marche'")
    const page = read('app/[locale]/admin/lbina/page.tsx')
    expect(page).toContain("await requireStaff(locale, 'estimates.read')")
    expect(page).toContain('<fieldset disabled={!canEdit}')
    for (const id of ['l-status', 'l-try', 'l-base', 'l-stages', 'l-texts', 'l-reset']) expect(page).toContain(`id="${id}"`)
  })
})

describe('الأرقام ما تنقلبش', () => {
  it('tpl: أرقام النصّ تتعزل، والقيم تتعبّى من بعد', () => {
    expect(fill('المرحلة {n} من {stages}', { n: 4, stages: 20 })).toBe('المرحلة 4 من 20')
    expect(fill('{x} و{y}', { x: 1 })).toBe('1 و{y}')
    expect(tpl('محمية هندسياً 100% وتنجم')).toBe(`محمية هندسياً ${LRI}100%${PDI} وتنجم`)
    // القيمة المعزولة ما تتعزلش مرّتين
    expect(tpl('ينقصك {amount} د.ت', { amount: `${LRI}24${NNBSP}000${PDI}` })).toBe(`ينقصك ${LRI}24${NNBSP}000${PDI} د.ت`)
  })

  it('النصّ العادي (واتساب، وصف الطلب): بلا علامات العزل، والآلاف بفراغ رفيع ما يتقسمش', () => {
    expect(plain(`${LRI}24${NNBSP}000${PDI}`)).toBe(`24${NNBSP}000`)
    const plan = lbinaPlan(P, his)
    const wa = lbinaWaText(ar.lbina, plan)
    expect(wa).toContain(`عندي حالياً 24${NNBSP}000 د.ت تغطي 4 مراحل`)
    expect(wa).not.toMatch(/[⁦-⁩]/)
    const stage = lbinaStageWaText(ar.lbina, 'ar', plan, P.stages[4])
    expect(stage).toContain(`التقدير 6${NNBSP}900 د.ت`)
    expect(stage).toContain('المرحلة 5:')
    expect(lbinaWaText(fr.lbina, plan)).toContain(`24${NNBSP}000 DT`)
  })

  // الصفحة = brique-par-brique.html متاع التصميم (07/12/2026): المبالغ بالفراغ كيما brique.js (nb)، ورسائل واتساب بـformatNumber
  it('المكوّن: كلّ مبلغ بـnb (كيما التصميم)، واتساب بـformatNumber، والمبالغ الكبار بحروفها', () => {
    const ui = read('components/ds/brique/BriqueProgram.tsx')
    expect(ui).toContain("import { nb } from '@/lib/ds/copy'")
    expect(ui).toContain('cash: formatNumber(plan.cash)')
    expect(ui).not.toMatch(/toLocaleString\(|Intl\.NumberFormat/)
    expect(ui).not.toMatch(/localStorage|document\.cookie/)
    expect(ui.match(/\{words\(/g)?.length).toBeGreaterThanOrEqual(8)
  })
})

describe('الصفحة العمومية والربط', () => {
  const page = read('app/[locale]/brique-par-brique/page.tsx')
  const ui = read('components/ds/brique/BriqueProgram.tsx')
  const data = read('lib/ds/brique-design.ts')

  it('صفحة مخبّية تقرا من الحافظة، ومسكّرة ما تورّيش أرقام', () => {
    expect(page).toContain('export const revalidate = 300')
    expect(page).toContain("pageSeo(locale, '/brique-par-brique', t)")
    expect(page).toContain('publicLbina()')
    expect(page).toContain('if (!config.enabled)')
    expect(page).toContain('<PublicHeader locale={locale} t={t} path="/brique-par-brique" overlay solid />')
    expect(page).toContain('id="lbina-closed"')
    expect(read('lib/public-cache.ts')).toContain("keptOr('lbina', () => loadLbina(), () => LBINA_FALLBACK)")
    expect(read('lib/lbina-data.ts')).toContain('if (error) throw new Error(')
  })

  it('في القائمة، في أسفل الصفحة، في البحث وفي llms.txt', () => {
    const header = read('components/PublicHeader.tsx')
    // في الرأس: «اكتشف» وبطاقة البرنامج فيه (التصميم، 06/12/2026)
    expect(header.match(/to\('\/brique-par-brique'\)/g)).toHaveLength(2)
    // أسفل الصفحة = أسفل التصميم، والبرنامج تزاد فيه في عمود «اكتشف» (قطعة ناقصة، 06/12/2026)
    expect(read('components/SiteFooter.tsx')).toContain("{ href: to('/brique-par-brique'), label: L('لبنة بلبنة', t.lbina.nav) }")
    expect(read('lib/public-paths.ts')).toContain("'brique-par-brique',")
    expect(read('lib/seo.ts')).toContain("'/brique-par-brique',")
    expect(ar.seo.pages['/brique-par-brique']).toBeTruthy()
    expect(fr.seo.pages['/brique-par-brique']).toBeTruthy()
    expect(read('public/llms.txt')).toContain('https://www.allabina.site/ar/brique-par-brique')
  })

  it('أقسام ملفّو الكلّ موجودة (بأقسام التصميم وبالروابط القديمة)', () => {
    for (const id of ['pocket', 'pocket-config', 'lbina-verdict', 'house', 'roadmap-20', 'lbina-spot', 'visual-simulator', 'packs', 'starter-packs', 'team', 'intervenants', 'lbina-booklet']) expect(ui, id).toContain(`id="${id}"`)
    expect(ui).toContain('export const AUTO_MS = 1350')
    expect(ui).toContain('<LbinaHouse')
    expect(ui).toContain('window.print()')
    // الدفتر يتطبع وحدو: برّا الصفحة (body)، والباقي الكلّ يتخبّى على الورقة
    expect(ui).toContain('className="bq-booklet"')
    expect(ui).toContain('document.body,')
    expect(read('styles/ds-b3.css')).toContain('body:has(> .bq-booklet) > *:not(.bq-booklet) { display: none !important; }')
  })

  it('رسم الدار: العشرين طبقة، المفتاح مرسوم، والواجهة الخارجية من المرحلة 14', () => {
    const house = read('components/LbinaHouse.tsx')
    expect(house.match(/className=\{layer\(\d+(, true)?\)\}/g)).toHaveLength(20)
    expect(house.match(/className=\{layer\(\d+, true\)\}/g)).toHaveLength(4)
    expect(house).toContain('export const LBINA_FACADE_STAGE = 14')
    expect(house).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(house).toContain('{texts.congrats}')
    const css = read('app/globals.css')
    expect(css).toContain('.lbina-layer.is-visible {')
    expect(css).toContain('.lbina-layer.is-current {')
    // النبض بـtransform-box: التحويل متاع CSS ما يطيّرش الشارة لركن الرسم
    expect(css).toMatch(/\.lbina-pulse \{\s*transform-box: fill-box;/)
  })

  it('tous les intervenants: كلّ متدخّل بصفحتو، والأصناف بالكاتالوج', () => {
    expect(ui).toContain('id="intervenants"')
    expect(data).toContain('href: to(LBINA_WHO_PATH[w])')
    expect(data).toContain("href: `${to('/choix')}?categorie=${c}`")
    expect(ui).toContain("to('/financement')")
    const lib = read('lib/lbina.ts')
    for (const path of ['/presentation#equipe', '/architectes', '/annuaire', '/partenaires', '/financement']) expect(lib).toContain(`'${path}'`)
    for (const who of ['equipe', 'architecte', 'annuaire', 'fournisseurs', 'banque'] as const) {
      expect(ar.lbina.who[who].name).toBeTruthy()
      expect(fr.lbina.who[who].name).toBeTruthy()
    }
  })

  it('«ابدأ بأوّل لبنة» ← استمارة الطلب بالمساحة والفلوس والملخّص (الإدارة تقراه)', () => {
    expect(ui).toContain("travaux: 'construction', surface: String(plan.area), budget: String(plan.cash), lbina: lbinaToken(plan)")
    const form = read('app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx') + read('components/espaces/client/SendView.tsx')
    expect(form).toContain('parseLbinaToken(sp.lbina, lbinaConfig.params)')
    // ومن «ديفي على البلان» (07/12/2026) الأجوبة اللي ما عندهاش خانة تجي في نفس الوصف
    expect(form).toContain('note: lbinaNote || planNote,')
    expect(form).toContain('defaultValue={values.note}')
    expect(form).toContain('id="nr-lbina"')
  })

  it('الزائر يتعدّى على التسجيل ويرجع للاستمارة بأرقامو: حتّى زرّ «ابدأ» ما يمشي للاستمارة طول', () => {
    // الصفحة مخبّية والحساب يتعرف في المتصفّح (CitizenLink)؛ برابط مباشر الزائر يوصل لـ /connexion وأرقامو تضيع
    expect(ui).toContain("const signupHref = `${to('/citoyen/entrer')}?next=${encodeURIComponent(startHref)}`")
    // زرّ واحد في الكود (startBtn) يتحطّ مرّتين كيما التصميم: في الجواب وفي النداء الأخير
    expect(ui.match(/<CitizenLink [^>]*citizenHref=\{startHref\} visitorHref=\{signupHref\}/g)?.length).toBe(1)
    expect(ui.match(/\{startBtn\(/g)?.length).toBe(2)
    expect(ui).not.toContain('<Link id="lbina-start"')
    expect(ui).not.toMatch(/<Link href=\{startHref\}/)
    // والتسجيل يقبل الوجهة هذي (lib/form.ts)
    const target = '/ar/citoyen/demandes/nouvelle?travaux=construction&surface=100&budget=24000&lbina=100-1380-24000-900'
    expect(citizenNext(target, 'ar')).toBe(target)
  })

  it('الرمز في الرابط: أرقام برك، من اختيارات البرنامج', () => {
    const plan = lbinaPlan(P, his)
    expect(lbinaToken(plan)).toBe('100-1380-24000-900')
    expect(parseLbinaToken('100-1380-24000-900', P)).toEqual(his)
    for (const bad of [undefined, '', '100-1380-24000', '100-1380-24000-900-1', '101-1380-24000-900', '100-1381-24000-900', '100-1380-24000-0', "100-1380-24000-900'; drop"]) {
      expect(parseLbinaToken(bad, P), String(bad)).toBeNull()
    }
  })

  it('ملخّص الطلب: من الأرقام المحسوبة، بالعربي والفرنسي', () => {
    const plan = lbinaPlan(P, his)
    const note = lbinaRequestText(ar.lbina, 'ar', P, plan)
    expect(note).toContain('برنامج «لبنة بلبنة»: مسكن 100 م²، اقتصادي عصري متقن')
    expect(note).toContain(`138${NNBSP}000 د.ت`)
    expect(note).toContain(`عندي اليوم 24${NNBSP}000 د.ت: تغطّي 4 مراحل كاملة من 20`)
    expect(note.length).toBeLessThan(1000)
    expect(lbinaRequestText(fr.lbina, 'fr', P, plan)).toContain('logement de 100 m², Économique moderne soigné')
  })

  it('من الحاسبة ومن «مراحل البناء» رابط للبرنامج', () => {
    expect(read('components/HasibaResult.tsx')).toContain('href={`/${locale}/brique-par-brique`}')
    expect(read('app/[locale]/etapes/page.tsx')).toContain('href={`/${locale}/brique-par-brique`}')
  })

  it('النصوص: نصوص ملفّو، بلا «الأكثر طلباً» (ما تباعتش باقة بعد)، وثلاث باقات', () => {
    expect(ar.lbina.eyebrow).toBe('برنامج «لبنة بلبنة» — ما عادش تستنى 180 مليون باش تبدأ دارك!')
    expect(ar.lbina.h1a).toBe('نحسبوها قبل ما نبنيوها..')
    expect(ar.lbina.packs).toHaveLength(3)
    expect(fr.lbina.packs).toHaveLength(3)
    expect(JSON.stringify(ar.lbina)).not.toContain('الأكثر طلب')
    // عدد محطّات التوقّف يتحسب من المعطيات، موش مكتوب
    expect(ar.lbina.lede).toContain('{stops} محطات توقف آمنة')
    expect(ar.lbina.filterCheckpoints).toContain('({stops})')
    expect(stageText(P.stages[0], 'fr').title).toBe('Bornage, implantation et étude de sol')
    expect(stageText({ ...P.stages[0], title_fr: '' }, 'fr').title).toBe(P.stages[0].title_ar)
    expect(stageNo(5)).toBe('05')
  })
})

/**
 * بلوك البرنامج في الصفحة الرئيسية (05/12/2026، «زيد بلوك للبرنامج في الصفحة الرئيسية»). نحرسو: بلاصتو (تحت «مراحل
 * الأشغال»)، يتخبّى كي البرنامج يتسكّر من الإدارة، أرقامو من إعداد الإدارة (موش مكتوبة)، والصفحة الرئيسية ما تثقالش.
 */
describe('بلوك البرنامج في الصفحة الرئيسية', () => {
  const page = read('app/[locale]/page.tsx')
  const block = read('components/HomeLbina.tsx')

  // الصفحة الأولى = index.html متاع التصميم (06/12/2026): البرنامج (زوز أقسام، components/ds/home/HomeLbinaDs.tsx) بعد
  // «تحبّ تبني، تكمّل ولا تجدّد؟» وقبل «مراحل الأشغال»، والأرقام من نفس إعداد الإدارة
  // صاحب المشروع 08/12/2026 («flip these places»): الكارطة (HomeLbinaPromo) بعد «شركاؤنا»، و«دارك تتبنى» (HomeLbinaDs) بعد «مشاريعكم»
  // صاحب المشروع 08/12/2026 («remove this section»): «مراحل الأشغال» تنحّات
  // صاحب المشروع 08/12/2026: «من فكرتك… إلى دارك» تحت الكارطة طول، فـ«دارك تتبنى» يجي قبل «مع شكون تتعامل؟»
  // Saif 16/12/2026: الكارطة بعد «المنزل الاقتصادي السريع» وقبل «شركاؤنا»
  it('الكارطة بعد «المنزل الاقتصادي السريع» وقبل «شركاؤنا»، «دارك تتبنى» بعد «مشاريعكم» وقبل «مع شكون تتعامل؟»، وكي يتسكّر البرنامج ما يظهرش', () => {
    const shuraka = page.indexOf('<HomeShuraka ')
    const promo = page.indexOf('<HomeLbinaPromo ')
    expect(promo).toBeGreaterThan(page.indexOf('<HomeMaisonEco '))
    expect(promo).toBeLessThan(shuraka)
    const journey = page.indexOf('<HomeJourney ')
    expect(journey).toBeGreaterThan(promo)
    expect(page.indexOf('<HomeOffers ')).toBeGreaterThan(journey)
    expect(page).toContain('{lbina.enabled && <HomeLbinaPromo locale={locale} params={lbina.params} />}')
    const projects = page.indexOf('<HomeProjects ')
    const lbina = page.indexOf('<HomeLbinaDs ')
    const team = page.indexOf('<HomeTeam ')
    expect(projects).toBeGreaterThan(-1)
    expect(lbina).toBeGreaterThan(projects)
    expect(team).toBeGreaterThan(lbina)
    expect(page).not.toContain('<HomePhasesDs ')
    expect(page).toContain('{lbina.enabled && <HomeLbinaDs locale={locale} params={lbina.params} />}')
    // نفس القراءة المخبّية متاع صفحة البرنامج، مع بقيّة قراءات الصفحة (موجة وحدة)
    expect(page).toMatch(/await Promise\.all\(\[[^\]]*publicLbina\(\)[^\]]*\]\)/)
  })

  // صاحب المشروع 08/12/2026: القسمين القدام رجعوا كيف ما كانوا (بالحركة)، كلّ واحد وحدو.
  // - HomeLbinaDs (الافتراضي) = «كيفاش يعمل البرنامج؟»: الشاشة الكحلة، الـ3 أزرار اللي يدوروا وحدهم، وشريط الثقة.
  // - HomeLbinaPromo = الكارطة (24 000 و«4 من 20») و«جرّب حاسبتنا». page.tsx يحطّو لوطة. صاحب المشروع 08/12: بلا «180 مليون»
  //   وبلا تصويرة الدار، «برنامج «لبنة بلبنة»» هو العنوان، والكلّ في الوسط.
  it('القسمين القدام رجعوا: «كيفاش يعمل» بالحركة، و«180 مليون» وحدو (HomeLbinaPromo)', () => {
    const ds = read('components/ds/home/HomeLbinaDs.tsx')
    expect(ds).toContain("const page = `/${locale}/brique-par-brique`")
    // نفس المثال متاع الحاسبة (إعداد الإدارة)، والمبلغ بحروفو
    expect(ds).toContain('lbinaPlan(params, { area: params.defaultArea, rate: standing.rate, cash: params.cash.start, monthly: params.monthly.start })')
    expect(ds).toContain('<AmountWords amount={plan.cash} locale={locale}')
    expect(ds).not.toContain("'use client'")
    // «كيفاش يعمل البرنامج؟»: الشاشة تدور وحدها (lib/ds/runtime.ts)، و«شوف المراحل الـ20 كاملة» → صفحة البرنامج
    const how = ds.slice(ds.indexOf('export default function HomeLbinaDs('), ds.indexOf('export function HomeLbinaPromo('))
    expect(how).toContain('<section className="lb lb-how lbs-how" id="method"')
    expect(how).toContain('<div className="hw" data-hw data-cost={cost} data-left={left} data-done={done}>')
    expect(how).toContain('<Link className="hw-more" href={page}>')
    // «180 مليون»: قسم وحدو، بنفس params، بالكارطة (24 000، 4 من 20) والزرّ للحاسبة
    expect(ds).toContain('export function HomeLbinaPromo({ locale, params }: { locale: Locale; params: LbinaParams })')
    const promo = ds.slice(ds.indexOf('export function HomeLbinaPromo('))
    expect(promo).toContain('<section className="lb lbs-promo" id="lbina-promo" aria-labelledby="lbina-promo-title"')
    expect(promo).toContain('<h2 className="lb-pill lbp-head" id="lbina-promo-title" data-up>')
    expect(promo).toContain('className="lb-card"')
    expect(promo).toContain('<span data-count={plan.cash}>')
    expect(promo).not.toMatch(/lb-title|lb-brush|lb-spark|lb-photo|lb-shape|maison-1100|180 مليون/)
    expect(promo).toContain('href={`${page}#pocket`}')
    // الكتلة الصفراء اللي كانت راكبة على الحدّ بين القسمين تنحّات: توّا ما عادش متلاصقين
    expect(ds).not.toContain('className="lb-seam')
    // الألوان والشمس حسب البلاصة الجديدة
    expect(ds).toContain("import '@/styles/v4/home-lbina.css'")
    const css = read('styles/v4/home-lbina.css')
    expect(css).toContain(':where(.ds) .lb.lbs-how {')
    // «مراحل الأشغال» تنحّات (صاحب المشروع 08/12/2026): الشمس اللي كانت مقسومة بيناتهم تنحّات من الزوز
    expect(ds + read('components/ds/home/HomeMiddle.tsx')).not.toContain('className="lb-sun')
    expect(css).not.toContain('.lb-sun')
    expect(css).toContain(':where(.ds) .lb.lbs-promo {')
    // كلّ قسم يبدا ويوفى بلون جيرانو — الكارطة بين «شركاؤنا» و«من فكرتك…» (paper)، و«دارك تتبنى» بين «مشاريعكم»
    // (أبيض) و«مع شكون تتعامل؟» (كحلة، حدّ التصميم)
    expect(css).toContain(':where(.ds) .lb.lbs-promo { background: linear-gradient(180deg, var(--paper) 0%, #FFFCF4 22%, #FBF5E6 72%, var(--paper) 100%); }')
    expect(css).toContain(':where(.ds) .lb.lbs-how { background: linear-gradient(180deg, #FFFFFF 0%, #FBF5E6 24%, #FFFCF4 78%, #FFFFFF 100%); }')
    // «من فكرتك…» تحت الكارطة: تبدا paper، الضوّ الأصفر والطوب يتلاشاو قبل الحدود
    expect(css).toContain(':where(.ds) :is(.pn, .lbs-promo) + .journey { background: linear-gradient(180deg, var(--paper) 0%, #FFFFFF 24%, var(--paper) 75%); }')
    expect(css).toContain(':where(.ds) :is(.pn, .lbs-promo) + .journey::before {')
    expect(css).toContain(':where(.ds) :is(.pn, .lbs-promo) + .journey::after {')
    expect(css).not.toContain('.lbs-how + .journey')
    expect(css).toContain(':where(.ds) .lbp-in { display: flex; flex-direction: column; align-items: center; text-align: center; }')
  })

  it('خفيف: بلا JavaScript في المتصفّح، بلا تصاور', () => {
    expect(block).not.toContain("'use client'")
    expect(block).not.toMatch(/<img|next\/image|fileImage|useState|useEffect/)
    // الحيط زينة: الجملة تحتو تقول نفس الحاجة لقارئ الشاشة
    expect(block).toContain('className="home-lbina-wall" aria-hidden="true"')
  })

  it('المثال = الحالة اللي تتحلّ بيها الحاسبة (إعداد الإدارة)، والمبلغ بحروفو', () => {
    expect(block).toContain('lbinaPlan(params, { area: params.defaultArea, rate: standing.rate, cash: params.cash.start, monthly: params.monthly.start })')
    expect(block).toContain('const standing = params.standings[0]')
    expect(block).toContain('<AmountWords amount={plan.cash} locale={locale}')
    // بأرقام ملفّو: 24 000 د.ت ← 4 مراحل كاملة، والخامسة معبّية بنسبتها
    const plan = lbinaPlan(P, { area: P.defaultArea, rate: P.standings[0].rate, cash: P.cash.start, monthly: P.monthly.start })
    expect(plan.cash).toBe(24_000)
    expect(plan.unlocked).toBe(4)
    expect(plan.next?.stage).toBe(5)
    expect(plan.next?.pct).toBeGreaterThan(0)
    expect(plan.next?.pct).toBeLessThan(100)
    // الأرقام معزولة: ما تنقلبش وسط العربي
    expect(block).toContain('const base = { stages: formatNumber(LBINA_STAGES), stops: formatNumber(checkpointCount(params.stages)) }')
    expect(block).toContain('tpl(h.example, { ...base, cash: formatNumber(plan.cash), n: formatNumber(plan.unlocked) })')
    const line = tpl(ar.lbina.home.example, { cash: formatNumber(plan.cash), n: formatNumber(plan.unlocked), stages: formatNumber(LBINA_STAGES) })
    expect(line).toBe(`بـ ${LRI}24${NNBSP}000${PDI} د.ت تنجز ${LRI}4${PDI} مراحل كاملة من ${LRI}20${PDI}`)
  })

  it('الأزرار تحلّ الحاسبة والخارطة في صفحة البرنامج', () => {
    const program = read('components/ds/brique/BriqueProgram.tsx')
    expect(block).toContain('href={`${page}#pocket-config`}')
    expect(block).toContain('href={`${page}#roadmap-20`}')
    expect(block).toContain('const page = `/${locale}/brique-par-brique`')
    // الصفحة بالتصميم الجديد: الروابط القديمة تقعد توصل (الحاسبة والحيط)
    expect(program).toContain('<div className="bq-calc" id="pocket-config"')
    expect(program).toContain('<div className="bq-plan-in" id="roadmap-20">')
  })

  it('النصوص: جملة ملفّو، بالعربي والفرنسي بنفس المفاتيح، والمبلغ ما يتقصّش على سطرين', () => {
    expect(Object.keys(fr.lbina.home)).toEqual(Object.keys(ar.lbina.home))
    expect(`${ar.lbina.home.title} ${ar.lbina.home.titleHl}`).toBe('ما عادش تستنى 180 مليون باش تبدأ دارك!')
    expect(fr.lbina.home.title).toContain('180 000 DT')
    for (const h of [ar.lbina.home, fr.lbina.home]) {
      expect(h.example).toContain('{cash}')
      expect(h.example).toContain('{n}')
      expect(h.example).toContain('{stages}')
      expect(h.ctaStages).toContain('{stages}')
      expect(h.legendStop).toContain('({stops})')
      expect(h.exampleModel).toContain('{area}')
      expect(h.exampleModel).toContain('{standing}')
    }
  })
})
