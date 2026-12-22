import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { boardTotals } from '@/lib/board'
import { DEFAULT_METHOD, DISCOUNT_MAX, dimensionsCm, discountOk, durationGainOk, pickMethod, type ConstructionMethod } from '@/lib/construction'
import { formatPercent, formatPercentDrop } from '@/lib/format'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { simulate, type SimOption, type SimParams } from '@/lib/simulator'

/**
 * طريقة البناء — طلب صاحب المشروع (19/11/2026): «عندنا زوز طرق في البناء: البناء التقليدي
 * والبناء بالبلوك»، ثمّ بعد أن رأى النسخة الأولى: «الـ15% على الأشغال الكبرى، لي غروزوفر …
 * الباقي الكلّ كيف كيف».
 *
 * ومن 22/12/2026 النسبة على النصف جاهز الكلّ: «100 مترو بالاوردينير 91,000 في السمي فيني، بالبلوك 91,000 بليس 5%».
 *
 * ما يُحرس: أنّ النسبة تُطبَّق على الأشغال الكبرى والثانوية وحدهما وبالملّيم، أنّها تأتي من القاعدة لا من
 * العنوان ولا من الشفرة، أنّ التقليدي يبقى المرجع، وأنّ المعطيات الفنّية المنقولة من الموقع
 * القديم لا يُعرض منها إلّا ما اكتملت وثائقه.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const sql = read('supabase/migrations/20261125090000_methodes_construction.sql')
const technical = read('supabase/migrations/20261125100000_methodes_technique.sql')

// أرقام صاحب المشروع (18/11/2026): 650 · 340 · 410 للمتر، والهامش عشرة في المئة
const params: SimParams = { rates: { gros_oeuvre_m2: 650, second_oeuvre_m2: 340, finitions_m2: 410 }, typeFactor: 1, floorExtraRate: 0, marginRate: 10, options: [] }
const house = { area: 120, floors: 1, stage: 'fini' as const, choices: {} }

const method = (code: string, discount_rate: number, is_active = true): ConstructionMethod => ({
  code,
  name_ar: code,
  name_fr: code,
  summary_ar: '',
  summary_fr: '',
  principle_ar: null,
  principle_fr: null,
  discount_rate,
  time_note_ar: null,
  time_note_fr: null,
  duration_gain_rate: null,
  sort: 0,
  is_active,
})

describe('النصف جاهز بالبلوك يتبدّل على التقليدي بالنسبة المعلَنة', () => {
  it('دار بـ120 م²: الأشغال الكبرى والثانوية تتبدّل بالنسبة، والتشطيبات كيف كيف', () => {
    const traditional = simulate(house, params)
    const bloc = simulate(house, { ...params, methodDiscountRate: 15 })
    expect([traditional.gros_oeuvre, traditional.second_oeuvre, traditional.finitions]).toEqual([78000, 40800, 49200])
    expect([bloc.gros_oeuvre, bloc.second_oeuvre, bloc.finitions]).toEqual([66300, 34680, 49200])
    // المجموع ينقص بما نقصه النصف جاهز، لا أكثر
    expect(traditional.total).toBe(168000)
    expect(bloc.total).toBe(150180)
    expect(traditional.total - bloc.total).toBe(17820)
    expect([bloc.low, bloc.high]).toEqual([135162, 165198])
  })

  it('في المراحل الثلاث معاً: الهيكل وحده، ثمّ معه الثانوية، والتشطيبات ما تزيد حتّى فرق', () => {
    const traditional = simulate(house, params)
    const bloc = simulate(house, { ...params, methodDiscountRate: 15 })
    expect(bloc.stages.map((s) => s.total)).toEqual([66300, 100980, 150180])
    expect(traditional.stages.map((s, i) => s.total - bloc.stages[i].total)).toEqual([11700, 17820, 17820])
  })

  it('صفر أو بلا نسبة = التقليدي نفسه، ملّيماً بملّيم', () => {
    expect(simulate(house, { ...params, methodDiscountRate: 0 })).toEqual(simulate(house, params))
  })

  it('الطوابق تزيد الأشغال الكبرى أوّلاً، ثمّ تنقص منها النسبة', () => {
    const withFloors = { ...params, floorExtraRate: 5 }
    const traditional = simulate({ ...house, floors: 3 }, withFloors)
    const bloc = simulate({ ...house, floors: 3 }, { ...withFloors, methodDiscountRate: 15 })
    expect(traditional.gros_oeuvre).toBe(85800)
    expect(bloc.gros_oeuvre).toBe(72930)
  })

  it('ما يزيده صاحب المشروع من خيارات لا ينقص', () => {
    const option: SimOption = { code: 'garage', name_ar: 'مرآب', name_fr: 'Garage', input: 'toggle', mode: 'fixed', bucket: 'extras', amount: 10000, included: 0, max_count: 1 }
    const withOption = { ...house, choices: { garage: 1 } }
    const bloc = simulate(withOption, { ...params, options: [option], methodDiscountRate: 15 })
    expect(bloc.total).toBe(160180)
    expect(bloc.extras).toBe(10000)
  })

  it('بالملّيم، بلا كسور عائمة — ولا نسبة خارج الحدود تقلب الحساب', () => {
    const odd = simulate({ ...house, area: 87.35 }, { ...params, methodDiscountRate: 12.5 })
    expect(Math.abs(odd.total * 1000 - Math.round(odd.total * 1000))).toBeLessThan(1e-6)
    // 22/12/2026: سالبة = أغلى من التقليدي (البلوك −5)، وبستّين بالأكثر
    expect(simulate(house, { ...params, methodDiscountRate: -20 }).gros_oeuvre).toBe(Math.round(simulate(house, params).gros_oeuvre * 1.2))
    expect(simulate(house, { ...params, methodDiscountRate: -500 }).gros_oeuvre).toBe(Math.round(simulate(house, params).gros_oeuvre * 1.6))
    expect(simulate(house, { ...params, methodDiscountRate: Number.NaN }).total).toBe(168000)
    // مئة في المئة وما فوقها: الأشغال الكبرى صفر، لا سالبة
    expect(simulate(house, { ...params, methodDiscountRate: 500 }).gros_oeuvre).toBe(0)
  })

  it('وفي «مشروعي»: النصف جاهز من الأساس يتبدّل؛ اختيارات الحريف لا', () => {
    const sim = { rates: params.rates, typeFactor: 1, floorExtraRate: 0 }
    const lines = [{ amount: 11820, available: true }]
    const traditional = boardTotals({ housing_type: 'maison', area_m2: 120, floors: 1 }, lines, sim)
    const bloc = boardTotals({ housing_type: 'maison', area_m2: 120, floors: 1 }, lines, { ...sim, methodDiscountRate: 15 })
    expect(traditional.base).toBe(118800)
    expect([bloc.gros_oeuvre, bloc.second_oeuvre]).toEqual([66300, 34680])
    expect(bloc.base).toBe(100980)
    expect(bloc.choices).toBe(11820)
    expect(bloc.total).toBe(112800)
  })

  it('الشفرة تقول ذلك صراحةً: قسمان بالاسم، والتشطيبات برّا', () => {
    const code = read('lib/simulator.ts')
    expect(code).toContain("if (share !== 100) for (const part of ['gros_oeuvre', 'second_oeuvre'] as const) partBase[part] -= pct(partBase[part], 100 - share)")
    expect(code).not.toMatch(/for \(const part of PARTS\) partBase\[part\] -=/)
  })
})

describe('الطريقة تُقرأ من القاعدة، لا من العنوان', () => {
  const methods = [method('traditionnel', 0), method('bloc', 15), method('bois', 5, false)]

  it('رمز طريقة مفعَّلة يُقبل؛ غيره ← التقليدي', () => {
    expect(pickMethod(methods, 'bloc')?.code).toBe('bloc')
    expect(pickMethod(methods, '')?.code).toBe(DEFAULT_METHOD)
    expect(pickMethod(methods, 'bois')?.code).toBe(DEFAULT_METHOD)
    expect(pickMethod(methods, '<script>')?.code).toBe(DEFAULT_METHOD)
    expect(pickMethod(methods, undefined)?.code).toBe(DEFAULT_METHOD)
    expect(pickMethod([], 'bloc')).toBeNull()
  })

  it('المحاكي و«مشروعي» يمرّان بهذا الاختيار قبل أيّ حساب', () => {
    const data = read('lib/simulator-data.ts')
    // المحاكي العمومي بالتقليدي برك (سيف 18/12/2026)، /methodes ولوحة الحريف بالطرق الكلّ
    expect(data).toContain('const method = pickMethod(raw.normalOnly ? calculatorMethods(methods) : methods, raw.method)')
    expect(data).toContain('methodDiscountRate: method?.discount_rate ?? 0')
    // الطرق تتقرا مع الباقي في رحلة وحدة (السرعة، 25/11/2026)
    expect(read('lib/board-queries.ts')).toContain('const chosen = pickMethod(methods, project.construction_method)')
    expect(read('lib/board-queries.ts')).toContain('getChoiceCategories(false),\n    getConstructionMethods(),')
    expect(read('lib/actions/board.ts')).toContain("pickMethod(await getConstructionMethods(), str(form, 'construction_method'))")
    for (const page of ['app/[locale]/simulateur/simulateur-view.tsx', 'app/[locale]/methodes/page.tsx', 'app/[locale]/modeles/[slug]/page.tsx', 'app/[locale]/client/(espace)/projet/page.tsx']) {
      expect(read(page), page).not.toMatch(/sp\.(discount|rate|remise)/)
    }
  })

  it('ولا رقم «15» مكتوب في الشفرة: هو إعدادٌ في القاعدة', () => {
    for (const file of ['lib/construction.ts', 'lib/simulator.ts', 'lib/simulator-data.ts', 'lib/board.ts', 'app/[locale]/methodes/page.tsx', 'app/[locale]/methodes/[code]/page.tsx', 'app/[locale]/simulateur/simulateur-view.tsx']) {
      const code = read(file)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/[^\n]*/g, '')
      expect(code, file).not.toMatch(/\b15\b/)
      expect(code, file).not.toMatch(/0\.85/)
    }
    expect(ar.build.cheaper).not.toMatch(/\d/)
    expect(fr.build.cheaper).not.toMatch(/\d/)
  })

  it('ربح الوقت لا يُخترَع: فارغ إلى أن يُكتب في اللوحة', () => {
    expect(durationGainOk(null)).toBe(true)
    expect(durationGainOk(20)).toBe(true)
    expect(durationGainOk(0)).toBe(false)
    expect(durationGainOk(95)).toBe(false)
    // البذرة تحمل الجملة («أسرع») ولا تحمل نسبة
    expect(technical).toMatch(/update construction_methods set\s+time_note_ar = /)
    expect(technical).not.toMatch(/duration_gain_rate\s*=\s*\d/)
  })
})

describe('القاعدة: طريقتان، والتقليدي مرجع', () => {
  it('الطريقتان مزروعتان بنصوص الموقع القديم، والبلوك بخمسة عشر', () => {
    const seed = sql.slice(sql.indexOf('insert into construction_methods'), sql.indexOf('alter table housing_simulations'))
    expect(seed).toMatch(/'traditionnel', 'البناء التقليدي', 'Construction traditionnelle'/)
    expect(seed).toMatch(/'bloc', 'البناء بالبلوك', 'Construction en blocs'/)
    expect(seed).toMatch(/\n\s+0, 1\n/)
    expect(seed).toMatch(/\n\s+15, 2\n/)
  })

  it('المحاكاة المحفوظة، لوحة الحريف والمشروع تحمل طريقتها — والتقليدي لما سبق', () => {
    for (const table of ['housing_simulations', 'client_projects', 'projects']) {
      expect(sql).toMatch(new RegExp(`alter table ${table}\\s+add column construction_method text not null default 'traditionnel' references construction_methods \\(code\\)`))
    }
    expect(sql).toContain('alter table construction_methods enable row level security')
    expect(sql).toContain(`discount_rate >= 0 and discount_rate <= ${DISCOUNT_MAX}`)
  })

  it('اللوحة: بصلاحية تعريفات الأسعار؛ التقليدي نسبته صفر ولا يُعطَّل', () => {
    const actions = read('lib/actions/simulator.ts')
    const body = actions.slice(actions.indexOf('export async function saveConstructionMethodAction('), actions.indexOf('export async function saveSimulatorRatesAction('))
    expect(body).toContain("await requireStaff(locale, 'rates.simulator')")
    expect(body).toContain('const reference = code === DEFAULT_METHOD')
    expect(body).toContain('const written = reference ? 0 :')
    expect(body).toContain("str(form, 'difference_way') === 'more' && written > 0 ? -written : written")
    expect(body).toContain("is_active: reference || str(form, 'is_active') === 'on'")
    expect(body).toContain('discountOk(rate)')
    expect(body).toContain('durationGainOk(gain)')
    expect(discountOk(15)).toBe(true)
    expect(discountOk(-5)).toBe(true)
    expect([discountOk(61), discountOk(-61)]).toEqual([false, false])
    expect(discountOk(Number.NaN)).toBe(false)
  })
})

describe('المعطيات الفنّية المنقولة من الموقع القديم', () => {
  it('المصنّعان، عروضهما، والوثائق الثلاث بمراجعها', () => {
    expect(technical).toContain("('DRISS', 'دريس أغلو', 'Driss Agglo'")
    expect(technical).toContain("('SIREP', 'سيراب بريفا', 'SIREP-PREFA'")
    for (const ref of ['DRISS AGGLO-02-OMB/2023', 'DRISS AGGLO-01-PPE/2023', 'DRISS AGGLO-3-MCT/2023']) expect(technical).toContain(`'avis_technique', '${ref}'`)
    // علامات القديم (أجهزة منزلية في نفس جدوله) لا تدخل: من له عرضٌ في طريقة بناء وحده
    for (const brand of ['ARTMAR', 'CONDOR', 'TORNADO', 'GREE']) expect(technical).not.toContain(`'${brand}'`)
  })

  it('كلّ رقم معلَّق على عرض ووثيقة: العناصر، البحور، الكمّيات', () => {
    const count = (table: string) => {
      const start = technical.indexOf(`insert into ${table} `)
      const block = technical.slice(start, technical.indexOf(') as v', start))
      return block.split('\n').filter((l) => /^ {2}\('(DRISS|SIREP)'/.test(l)).length
    }
    expect(count('method_components')).toBe(28)
    expect(count('method_span_limits')).toBe(15)
    // في القديم 39 سطراً: «entraxe_cm» مكرّر 33 مرّة. هنا سبعة، وفهرس يمنع التكرار
    expect(count('method_quantity_rules')).toBe(7)
    expect(technical).toContain("create unique index method_quantity_rules_key on method_quantity_rules (offering_id, rule_key, coalesce(variant, ''))")
    expect(technical).toMatch(/method_span_limits[\s\S]*document_id int not null references method_documents/)
  })

  it('التاريخ والحدود على الطريقتين، والجداول كلّها بحماية الصفوف', () => {
    expect(technical).toMatch(/update construction_methods set history = \$json\$\[[\s\S]*?\]\$json\$::jsonb, constraints = [\s\S]*? where code = 'traditionnel';/)
    expect(technical).toMatch(/where code = 'bloc';/)
    expect(technical).toContain('"fire_resistance_hours": 1')
    for (const table of ['method_manufacturers', 'method_offerings', 'method_documents', 'method_components', 'method_span_limits', 'method_quantity_rules']) {
      expect(technical).toContain(`alter table ${table} enable row level security`)
    }
  })

  it('للعموم: الطريقة المفعَّلة، والعرض المنشور وحده', () => {
    const queries = read('lib/construction-queries.ts')
    const detail = queries.slice(queries.indexOf('export async function getMethodDetail('))
    expect(detail).toContain(".eq('is_active', true)")
    expect(detail).toContain(".eq('status', 'published')")
    expect(read('app/[locale]/methodes/[code]/page.tsx')).toContain('if (!detail) notFound()')
  })

  it('قياسات العنصر بالصنتيمتر، وما لم يُكتب لا يُعرض', () => {
    expect(dimensionsCm({ length_mm: 500, width_mm: 200, height_mm: 200 })).toBe('50 × 20 × 20')
    expect(dimensionsCm({ length_mm: 3500, width_mm: null, height_mm: 120 })).toBe('350 × 12')
    expect(dimensionsCm({ length_mm: 500, width_mm: 150, height_mm: 195 })).toBe('50 × 15 × 19,5')
    expect(dimensionsCm({ length_mm: null, width_mm: null, height_mm: null })).toBe('')
  })
})

describe('العرض', () => {
  it('النسبة تُكتب «15 %»، معزولة، بلا أصفار زائدة', () => {
    const strip = (s: string) => s.replace(/[⁦⁩ ]/g, ' ').replace(/\s+/g, ' ').trim()
    expect(strip(formatPercent(15))).toBe('15 %')
    expect(strip(formatPercent(12.5))).toBe('12,50 %')
    expect(formatPercent(15).startsWith('⁦')).toBe(true)
  })

  it('علامة النقصان داخل العزل: لا تخرج على يمين الرقم في جملة عربية', () => {
    const drop = formatPercentDrop(15)
    // الحرف الأوّل عازل، ثمّ العلامة مباشرةً، والعازل المغلِق في الآخر
    expect(drop.codePointAt(0)).toBe(0x2066)
    expect(drop.codePointAt(1)).toBe(0x2212)
    expect(drop.codePointAt(drop.length - 1)).toBe(0x2069)
    expect(drop).toContain('15')
    // ولا صفحة تكتب العلامة خارج العزل
    for (const f of ['app/[locale]/methodes/page.tsx', 'app/[locale]/modeles/[slug]/page.tsx', 'app/[locale]/client/(espace)/projet/page.tsx']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/[−-]\{formatPercent\(/)
    }
  })

  it('النصوص باللغتين، وتقول أين تُطبَّق النسبة', () => {
    for (const dict of [ar, fr]) {
      for (const key of ['label', 'title', 'lede', 'cheaper', 'saving', 'compare', 'applies', 'homeTitle', 'adminTitle', 'discount', 'faster', 'time', 'same', 'byChoices', 'finishNote', 'engineerNote'] as const) {
        expect(dict.build[key], key).toBeTruthy()
      }
      expect(dict.journal.actions['simulator.method']).toBeTruthy()
    }
    expect([ar.build.cheaper, ar.build.dearer, ar.build.applies].every((x) => x.includes('النصف جاهز'))).toBe(true)
    expect([fr.build.cheaper, fr.build.dearer].every((x) => x.startsWith('Semi-fini'))).toBe(true)
    expect(fr.build.applies).toContain('tout le semi-fini')
    expect(ar.build.applies).toContain('التشطيبات كيف كيف')
  })

  it('المحاكي يعرض الطريقة خطوةً، وما تربحه في النتيجة؛ والمقارنة تقول «كيف كيف» و«حسب اختياراتك»', () => {
    const page = read('app/[locale]/simulateur/simulateur-view.tsx')
    // التصميم (07/12/2026): الطريقة بطاقات في خطوة «الهيكل» متاع المعالج، وتمشي في العنوان (method=)
    const wizard = read('components/ds/wizard/SimWizard.tsx')
    // 7 خطوات (08/12/2026): «كيفاش تتبنى؟» خطوة فيها الطريقة (بطاقات) والخرسانة الجاهزة، والطريقة تمشي للعنوان
    // (lib/ds/sim-query.ts، نفس الرابط اللي يعاود منو الخادم)
    expect(wizard).toContain('<Choices id="method" legend={x.q.method} cols={2} dense options={methodOpts}')
    expect(read('lib/ds/sim-query.ts')).toContain("if (s.method) q.set('method', s.method)")
    expect(page).toContain('<span id="sim-saving">')
    expect(page).toContain("query.set('method', run.method.code)")
    const compare = read('app/[locale]/methodes/page.tsx')
    expect(compare).toContain('run.result.gros_oeuvre')
    // التصميم (methodes.html، 07/12/2026): «=» و«نفس السوم» كي المجموع هو بيدو للمليم، موش جملة مكتوبة
    expect(compare).toContain('const same = example.length > 1 && example.every(')
    expect(compare).toContain('{same && example.length === 2 && (')
    expect(compare).toContain('{b.byChoices}')
  })
})
