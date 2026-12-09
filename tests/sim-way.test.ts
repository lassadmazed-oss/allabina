import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WAY_WALLS, methodOfWalls, paired, wallsOf } from '@/lib/ds/build-way'
import { simHasibaQuery, simLive, type SimHasibaState } from '@/lib/ds/sim-query'
import { HASIBA_DEFAULTS } from '@/lib/hasiba'
import { v4simStepsAr, v4simStepsFr } from '@/lib/i18n/v4/sim-steps'

/**
 * «كيفاش تتبنى؟» سؤال واحد (owner 09/12/2026, through the manager: «try to mix them and make sure to put all the details,
 * don't strip the details»). «مادّة بناء الحيوط» (blocs / briques) and «طريقة البناء» (traditionnel / bloc −7 %) asked the
 * same thing: now ONE question, two rich cards, and one pick sets both the method and the walls — so the live estimate, the
 * address the server recomputes from, the materials and the request always carry a matching pair.
 */

const WIZ = readFileSync('components/ds/wizard/SimWizard.tsx', 'utf8')
const CSS = readFileSync('styles/v4/sim-steps.css', 'utf8')
const base = (over: Partial<SimHasibaState>): SimHasibaState => ({ ...HASIBA_DEFAULTS.defaults, type: 'maison', wilaya: '61', area: 120, floors: 1, method: 'traditionnel', stage: 'fini', ...over })

describe('«كيفاش تتبنى؟»: الطريقة وحيوطها سؤال واحد', () => {
  it('كلّ طريقة بحيوطها: التقليدي بالآجور، البلوك بالبلوك — كيما يقول وصفها في القاعدة', () => {
    expect(WAY_WALLS).toEqual({ traditionnel: 'briques', bloc: 'blocs' })
    expect(wallsOf('traditionnel')).toBe('briques')
    expect(wallsOf('bloc')).toBe('blocs')
    expect(wallsOf('inconnue')).toBeNull()
    // الزوج متّفق ديما: الحيوط تتبع الطريقة (حتّى اختيار قديم ولّا الاختيار العادي «بلوك» مع التقليدي)
    expect(paired(base({ method: 'traditionnel', walls: 'blocs' })).walls).toBe('briques')
    expect(paired(base({ method: 'bloc', walls: 'briques' })).walls).toBe('blocs')
    expect(paired(base({ method: 'inconnue', walls: 'blocs' })).walls).toBe('blocs')
    // نموذج جاهز: حيوطو تعطي طريقتو، ما دامت مفعّلة من الإدارة
    expect(methodOfWalls('blocs', ['traditionnel', 'bloc'])).toBe('bloc')
    expect(methodOfWalls('briques', ['traditionnel', 'bloc'])).toBe('traditionnel')
    expect(methodOfWalls('blocs', ['traditionnel'])).toBeNull()
  })

  it('الثمن: التقليدي بالآجور نفس الثمن العادي (زيادة الآجور 0)، والبلوك ينقص 7 % من الأشغال الكبرى برك؛ الكعبات تتبدّل', () => {
    // دار 120 م² أرضي صفاقس، كلّ شيء عادي: نفس 213 360 TTC اللي كان قبل (tests/sim-steps.test.ts)
    expect(HASIBA_DEFAULTS.go.briques).toBe(0)
    const before = simLive(base({}), HASIBA_DEFAULTS, 19)
    const trad = simLive(paired(base({})), HASIBA_DEFAULTS, 19)
    expect(trad.ttc.total).toBe(213360)
    expect(trad.ttc).toEqual(before.ttc)
    const bloc = simLive(paired(base({ method: 'bloc' })), HASIBA_DEFAULTS, 19, 7)
    expect(bloc.ttc.p1).toBeCloseTo(trad.ttc.p1 * 0.93, 2)
    expect(bloc.ttc.p2).toBe(trad.ttc.p2)
    expect(bloc.ttc.p3).toBe(trad.ttc.p3)
    // الكعبات: 68 آجورة / 44 بلوكة في المتر المربّع
    expect(trad.quantities.wallUnits).toBe(120 * HASIBA_DEFAULTS.quantities.briques)
    expect(bloc.quantities.wallUnits).toBe(120 * HASIBA_DEFAULTS.quantities.blocs)
    expect([HASIBA_DEFAULTS.quantities.briques, HASIBA_DEFAULTS.quantities.blocs]).toEqual([68, 44])
    // الرابط اللي يعاود منو الخادم فيه الزوج
    const q = simHasibaQuery(paired(base({ method: 'bloc' })))
    expect([q.get('method'), q.get('h_walls')]).toEqual(['bloc', 'blocs'])
    expect(simHasibaQuery(paired(base({}))).get('h_walls')).toBe('briques')
  })

  it('في المعالج: سؤال واحد ببطاقتين فيهم كلّ شيء، واختيار واحد يعطي الزوز', () => {
    expect(WIZ).toContain("import { methodOfWalls, paired, wallsOf } from '@/lib/ds/build-way'")
    expect(WIZ).toContain('const hp = useMemo(() => (hs ? paired(hs) : null), [hs])')
    expect(WIZ).toContain('<Choices id="way" name="method" legend={x.q.way} cols={2} options={ways} value={has(\'method\') ? hs.method : null} onPick={pickWay} />')
    expect(WIZ).toContain("if (w) setH({ method: m, walls: w }, 'method', 'walls')")
    expect(WIZ).toContain("done: ways.length > 0 ? has('method') : has('walls'),")
    // البطاقة: الاسم والنسبة من القاعدة، الحيوط وشرحها، وصف الطريقة، الكعبات في دارو، وزيادة الآجور كي تتحطّ
    expect(WIZ).toContain('t: m.name,')
    expect(WIZ).toContain('badge: m.badge ?? undefined,')
    expect(WIZ).toContain('<b>{h.wallsOpts[w].name}</b> · {h.wallsOpts[w].hint}')
    expect(WIZ).toContain('{m.summary && <span className="sx-way-l">{m.summary}</span>}')
    expect(WIZ).toContain("x.way.count.replace('{n}', formatQuantity(Math.round(qty * per)))")
    expect(WIZ).toContain("const extra = w === 'briques' ? params.go.briques : 0")
    // ما فمّاش حتّى طريقة مفعّلة: سؤال الحيوط وحدو كيف قبل
    expect(WIZ).toMatch(/\) : \(\s+<Choices id="walls" name=\{HASIBA_KEYS\.walls\}/)
    // «الأساسات والخرسانة»: الأساسات والخرسانة الجاهزة، والسبعة خطوات كيما هي
    expect(WIZ).toContain("done: has('foundation') && has('bpe'),")
    const way = WIZ.indexOf("        id: 'method',\n        title: x.s.method,\n        icon: 'bricks',")
    expect(way).toBeGreaterThan(-1)
    expect(WIZ.indexOf("        id: 'build',\n        title: x.s.build,\n        icon: 'crane',")).toBeGreaterThan(way)
    // النموذج: الحيوط تعطي الطريقة
    expect(WIZ).toContain('const way = set.walls ? methodOfWalls(set.walls, methods.map((m) => m.code)) : null')
    expect(CSS).toContain('.sx-q[data-q="way"] .sx-opt')
  })

  it('العربي والفرنسي', () => {
    expect(v4simStepsAr.s.method).toBe('كيفاش تتبنى؟')
    expect(v4simStepsAr.s.build).toBe('الأساسات والخرسانة')
    expect(v4simStepsFr.s.build).toBe('Fondations et béton')
    expect(v4simStepsAr.q.way).toBe('الطريقة والحيوط')
    expect(v4simStepsFr.q.way).toBe('Méthode et murs')
    for (const d of [v4simStepsAr, v4simStepsFr]) {
      expect(d.way.count).toContain('{n}')
      expect(d.way.count).toContain('{m}')
      expect(d.way.perM2).toContain('{m}')
      expect(d.way.extra).toContain('{n}')
    }
  })
})
