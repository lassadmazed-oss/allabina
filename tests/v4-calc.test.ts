import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CALC_STARTS, CALC_TYPES, LEVEL_LINK, calcQuery, levelQuery, type CalcState } from '@/lib/ds/house-calc'
import { planWantedStart } from '@/lib/ds/plan-start'
import { isEstimateKey } from '@/lib/journey'
import { HASIBA_KEYS, STANDINGS, choicesToQuery, type HasibaChoices } from '@/lib/hasiba'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * أمر F (صاحب المشروع 07/12/2026، «Yes, no password»): «احسب داري» ← الحاسبة في شاشة وحدة ← التقدير ← «ابعثلنا»
 * (الاسم، الرقم، الولاية). نفس الحساب متاع المحاكي، والفعل متاع المدير (lib/actions/send-estimate.ts) هو اللي يعاود يحسب.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const PAGE = read('app/[locale]/commencer/maison/page.tsx')
const CALC = read('components/ds/calc/HouseCalc.tsx')
const SHEET = read('components/ds/calc/EstimateSendSheet.tsx')
const TOP = read('components/ds/home/HomeTop.tsx')
const HEADER = read('components/PublicHeader.tsx')
const WIZARD = read('components/ds/wizard/SimWizard.tsx')

const H: HasibaChoices & { wilaya: string } = {
  wilaya: '82-djerba',
  walls: 'blocs',
  foundation: 'semelles',
  sanitary: 'std',
  standing: 'moyen',
  flooring: 'gres60',
  alu: 'alu40',
  door: 'std',
  bpe: true,
  etanch: false,
  somfy: false,
  clim: true,
  solar: false,
}
const state = (over: Partial<CalcState> = {}): CalcState => ({ type: 'maison', area: 150, floors: 2, h: H, method: 'bloc', stage: 'finitions', start: '', ...over })

describe('الرابط من الأجوبة (lib/ds/house-calc.ts)', () => {
  it('النوع، المساحة، الطوابق، المرحلة والطريقة، ثمّ «المزيد» كامل وh_set=1', () => {
    const q = calcQuery(state())
    expect(q.slice(0, 5)).toEqual([
      ['type', 'maison'],
      ['area', '150'],
      ['floors', '2'],
      ['stage', 'finitions'],
      ['method', 'bloc'],
    ])
    expect(q).toEqual(expect.arrayContaining([...choicesToQuery(H), ['h_set', '1']]))
    // خانة مطفيّة = «لا» (موش الإعداد الافتراضي)
    expect(q).toContainEqual([HASIBA_KEYS.etanch, '0'])
    expect(q).toContainEqual([HASIBA_KEYS.clim, '1'])
  })

  it('الحاسبة الذكية مسكّرة: بلا h_… ؛ «وقتاش تبدا» برك كي يكون جواب معروف', () => {
    const q = calcQuery(state({ h: null, start: 'later' }))
    expect(q.some(([k]) => k.startsWith('h_'))).toBe(false)
    expect(q.some(([k]) => k === 'debut')).toBe(false)
    expect(calcQuery(state({ start: 'm3' }))).toContainEqual(['debut', 'm3'])
  })

  it('اللي يتبعث = اللي يتحسب: estimateInputs (الفعل، lib/estimate-send.ts) ياخذ كلّ خانة من الرابط، وdebut لا', () => {
    // نفس الشرط متاع estimateInputs (ملفّ server-only، ما يتستوردش هنا): ESTIMATE_FIELDS ولّا isEstimateKey
    expect(read('lib/estimate-send.ts')).toContain("if ((ESTIMATE_FIELDS as readonly string[]).includes(key) || isEstimateKey(key)) out[key] = value.slice(0, 200)")
    const fields = ['type', 'area', 'floors', 'stage', 'method']
    const q = calcQuery(state({ start: 'm6' }))
    for (const [k] of q) expect(fields.includes(k) || isEstimateKey(k), k).toBe(k !== 'debut')
  })

  it('«وقتاش تبدا» ← wanted_start (YYYY-MM)، و«مازلت نخمّم» بلا تاريخ', () => {
    for (const s of CALC_STARTS) expect(planWantedStart(s, new Date('2026-12-07T10:00:00Z'))).toMatch(/^\d{4}-\d{2}$/)
    expect(planWantedStart('', new Date('2026-12-07T10:00:00Z'))).toBeNull()
  })

  it('«التشطيب» في التقدير: المستوى والأرضيات والنوافذ والأبواب اللي تمشي معاه، والباقي كيما هو', () => {
    const current = calcQuery(state())
    const next = levelQuery([...current, ['edit', '1']], 'haut')
    expect(next).toEqual(expect.arrayContaining([['h_std', 'haut'], ['h_sol', 'marbre'], ['h_alu', 'prestige'], ['h_door', 'tunisien']]))
    expect(next.filter(([k]) => k === 'h_std')).toHaveLength(1)
    expect(next.some(([k]) => k === 'edit')).toBe(false)
    expect(next).toContainEqual(['area', '150'])
    for (const level of STANDINGS) expect(LEVEL_LINK[level]).toBeTruthy()
    // المحاكي والحاسبة: نفس الرابط (ما يتعاودش في زوز بلايص)
    expect(WIZARD).toContain("import { LEVEL_LINK } from '@/lib/ds/house-calc'")
    expect(WIZARD).not.toMatch(/const LEVEL_LINK/)
  })
})

describe('الحاسبة: شاشة وحدة، والـ13 الأخرى تحت «المزيد»', () => {
  it('ثلاث أسئلة ظاهرة: النوع، المساحة، الطوابق', () => {
    const shown = CALC.slice(CALC.indexOf('<form className="hc-card"'), CALC.indexOf('{more && ('))
    expect(shown.match(/<Wz(Pills|Range|Cards|Select|Toggles)\b/g)).toEqual(['<WzPills', '<WzRange', '<WzPills'])
    expect(CALC_TYPES).toEqual(['maison', 'villa', 'duplex'])
  })

  it('«المزيد»: الـ13 سؤال متاع المحاكي، ما تنحّى حتّى واحد، والمحاكي الكامل بنفس الأجوبة', () => {
    const more = CALC.slice(CALC.indexOf('{more && ('), CALC.indexOf('<div className="hc-acts">'))
    for (const key of ['wilaya', 'walls', 'foundation', 'sanitary', 'standing', 'flooring', 'alu', 'door']) expect(more, key).toContain(`HASIBA_KEYS.${key}`)
    expect(more).toContain("(['bpe', 'etanch', 'somfy', 'clim', 'solar'] as const).map((k) => ({ name: HASIBA_KEYS[k]")
    expect(more).toContain('name="method"')
    expect(more).toContain('name="stage"')
    expect(more).toContain('name="debut"')
    expect(more).toContain('href={`${simPath}&${query()}&edit=1`}')
    expect(CALC).toContain('aria-expanded={more} aria-controls="hc-more"')
  })
})

describe('/commencer/maison: ما عادش صفحة، تحويل للمحاكي', () => {
  // صاحب المشروع 08/12/2026: «remove this bulshit https://www.allabina.site/ar/commencer/maison?nouveau=1 since we dont need it».
  // الحاسبة بثلاثة أسئلة تنحّات من الصفحة؛ الرابط يقعد يحوّل باش حتّى رابط قديم ما يطيح.
  it('لا حاسبة، لا ورقة، لا تقدير: redirect برك', () => {
    expect(PAGE).not.toMatch(/HouseCalc|EstimateSendSheet|runEstimate|PublicHeader|generateMetadata/)
    expect(PAGE).toContain("const answers = new URLSearchParams({ kind: 'construction' })")
    expect(PAGE).toContain('redirect(`/${locale}/simulateur?${answers.toString()}`)')
  })

  it('الأجوبة القديمة (type، area، floors، h_…، edit=1) تمشي للمحاكي كما هي، وnouveau لا', () => {
    expect(PAGE).toContain("if (k !== 'nouveau' && k !== 'kind' && value !== '') answers.set(k, value)")
  })

  it('«ابدأ مشروعك» بلا أجوبة يكمّل من وين وقف؛ ?nouveau=1 = المحاكي ديما', () => {
    expect(PAGE).toMatch(/if \(answers\.size === 1 && one\(sp\.nouveau\) !== '1'\) \{\s+const target = await resumeFor\(locale, await getSession\(\)\)\s+if \(target\) redirect\(target\)/)
    expect(read('app/[locale]/commencer/suite/page.tsx')).toContain('const target = await resumeFor(locale, session)')
    expect(HEADER.match(/href=\{to\('\/commencer\/maison'\)\}/g)).toHaveLength(2)
    expect(HEADER).not.toContain("href={to('/commencer')}")
  })

  it('«أحسب داري» وكرت «بناء دار» وصفحة الأنواع: المحاكي طول، بلا ما يتعدّاو على /commencer/maison', () => {
    expect(TOP).not.toContain('hero-other')
    expect(TOP).toContain("const CALC_HREF = '/simulateur?kind=construction'")
    expect(TOP).toContain('<Link className="btn-hero magnetic" href={to(CALC_HREF)}>')
    expect(TOP).not.toContain('to(`/commencer/maison')
    expect(TOP.match(/href=\{to\(CALC_HREF\)\}|href: to\(CALC_HREF\),/g)).toHaveLength(2)
    expect(read('app/[locale]/projets/types.ts')).toContain("construction: '/simulateur?kind=construction',")
  })
})

describe('الورقة «ابعثلنا» (عقد المدير)', () => {
  it('الأفعال الثلاثة من lib/actions/send-estimate.ts بـuseActionState من {}', () => {
    expect(SHEET.startsWith("'use client'")).toBe(true)
    for (const name of ['sendEstimateAction', 'verifyEstimateCodeAction', 'resendEstimateCodeAction']) expect(SHEET).toContain(`useActionState<SendEstimateState, FormData>(${name}, {})`)
  })

  it('الاسم، الرقم، الولاية برك (و«وقتاش تبدا» كان جاوب)، بلا كلمة سرّ وبلا «زيد تفاصيل»', () => {
    const fields = [...SHEET.matchAll(/<(?:input|select)[^>]*\sname="([a-z_]+)"/g)].map((m) => m[1])
    expect(new Set(fields)).toEqual(new Set(['locale', 'from_estimate', 'wanted_start', 'full_name', 'phone', 'governorate_code', 'code_id', 'code']))
    expect(SHEET).not.toMatch(/type="password"|name="password"/)
    expect(SHEET).toContain('<input key={k} type="hidden" name={k} value={v} />')
    expect(SHEET).toContain('<BotField />')
  })

  it('الأجوبة: الكود في نفس الورقة، كوكي فاتت ← من الأوّل، رقم معروف ← «ادخل» ويرجع للتقدير', () => {
    expect(SHEET).toContain("setError(checked.error === 'generic' ? 'expired' : checked.error)")
    expect(SHEET).toContain("setCode({ id: sent.codeId, phone: sent.values?.phone ?? fields.phone })")
    expect(SHEET).toContain("{error === 'phone_known' ? (")
    expect(SHEET).toContain('<Link href={loginHref}>{words.login}</Link>')
    // اللي كتبو يقعد في المتصفّح (رقم معروف ← «ادخل» ← رجع)
    expect(SHEET).toContain('writeWizard(SEND_MEMORY, next)')
  })

  it('داخل حسابو: سطر باسمو ونمرتو و«بدّل» ← معطياتي، والولاية كان ما عندوش', () => {
    expect(SHEET).toContain('<Link href={profileHref}>{words.change}</Link>')
    expect(SHEET).toContain('{(!known || !known.governorate) && (')
  })

  it('الكود والرقم يتنظّفو كيف خانات الدخول: أيّ سرعة، لصق، أرقام عربية (owner 08/12/2026، lib/typing.ts)', () => {
    // الكود: خانة وحدة باسم «code» (الخادم يلمّ getAll('code'))، بلا maxLength (اللصق يتقصّ قبل ما يتنظّف)
    expect(SHEET).toContain('<input ref={codeBox} className="hc-input hc-code" name="code"')
    expect(SHEET).toContain('const v = codeDigits(box.value, CODE_DIGITS)')
    expect(SHEET).toContain('paintAfterTyping(')
    expect(SHEET).not.toMatch(/name="code"[^>]*maxLength/)
    // الرقم: الأرقام الثمانية، موش وسط الكتيبة
    expect(SHEET).toContain('(e.nativeEvent as InputEvent).isComposing ? e.target.value : telDigits(e.target.value)')
    expect(SHEET).toContain('onBlur={(e) => edit({ phone: telDigits(e.target.value) })}')
  })
})

describe('الكلام (lib/i18n/v4/public.ts)', () => {
  it('نفس المفاتيح بالعربي والفرنسي، والأخطاء كلّها موجودة', () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v).map((x) => `${k}.${x}`) : [k]))
    expect(keys(fr.v4public.calc).sort()).toEqual(keys(ar.v4public.calc).sort())
    expect(ar.v4public.calc.homeCta).toBe('احسب داري')
    expect(ar.v4public.calc.other).toBe('مشروع آخر')
    for (const code of ['citizen_name', 'phone_invalid', 'zone_required', 'phone_known', 'human_check', 'form_busy', 'form_too_many', 'simulator_closed', 'simulator_invalid', 'sms_code_invalid', 'account_suspended', 'code_wait', 'code_too_many', 'code_cap', 'code_unavailable', 'code_send_failed', 'generic']) {
      expect((ar.err as Record<string, string>)[code], code).toBeTruthy()
      expect((fr.err as Record<string, string>)[code], code).toBeTruthy()
    }
  })
})

describe('«شركاؤنا» (صاحب المشروع 08/12، عبر الوكيل 4)', () => {
  const CARD = read('components/ds/home/HomeShuraka.tsx')
  const CSS = read('styles/ds-v4.css')
  it('البطاقات تطلع كي يوصلها السكرول وتترفع تحت الفأرة، وبلا حركة لمن طلبها', () => {
    // 10/12/2026: each part comes in when it reaches the screen (the head, each family, the strip, the banner), not the whole section
    expect(CARD).toContain('<section className="pn" id="shuraka" aria-labelledby="pn-title">')
    expect(CARD).toContain('<div key={f.key} className="pnf-fam" id={`shuraka-${f.key}`} data-animate>')
    // 10/12/2026: صفّ وحيد لكلّ عائلة، فما عادش بطاقات تتخبّى في التليفون (pn-more)
    expect(CARD).toContain("<li key={c.id} data-up style={v({ '--d': `${0.06 + Math.min(i, 7) * 0.06}s` })}>")
    expect(CSS).toContain(':where(.ds) .pn-card:hover { transform: translateY(-7px);')
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s+:where\(\.ds\) \.pn-card:hover/)
  })

  it('«كلّ الشركاء» زرّ فحمي؛ «عندك شركة؟» شريط يفسّر بزرّ ذهبي، بنفس وعد /pro', () => {
    expect(CSS).toContain(':where(.ds) .pn-all--solid {')
    expect(CARD).toContain('<h3 id="pn-banner-t">{x.join}</h3>')
    expect(CARD).toContain('<p>{x.bannerText}</p>')
    for (const d of [ar, fr]) {
      expect(d.v4public.home.bannerPoints).toHaveLength(3)
      expect(d.v4public.home.bannerCta.length).toBeGreaterThan(3)
    }
  })
})
