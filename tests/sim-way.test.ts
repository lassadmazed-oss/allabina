import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WAY_WALLS, methodOfWalls, paired, wallsFor, wallsOf } from '@/lib/ds/build-way'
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
const VIEW = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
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

  it('الثمن: التقليدي بالآجور نفس الثمن العادي (زيادة الآجور 0)، والنسبة (هنا −7 %) على النصف جاهز برك؛ الكعبات تتبدّل', () => {
    // دار 120 م² أرضي صفاقس، كلّ شيء عادي: نفس 213 360 TTC اللي كان قبل (tests/sim-steps.test.ts)
    expect(HASIBA_DEFAULTS.go.briques).toBe(0)
    const before = simLive(base({}), HASIBA_DEFAULTS, 19)
    const trad = simLive(paired(base({})), HASIBA_DEFAULTS, 19)
    expect(trad.ttc.total).toBe(213360)
    expect(trad.ttc).toEqual(before.ttc)
    const bloc = simLive(paired(base({ method: 'bloc' })), HASIBA_DEFAULTS, 19, 7)
    expect(bloc.ttc.p1).toBeCloseTo(trad.ttc.p1 * 0.93, 2)
    expect(bloc.ttc.p2).toBeCloseTo(trad.ttc.p2 * 0.93, 2)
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
    expect(WIZ).toContain('const hp = useMemo(() => (hs ? paired(methods.length > 0 && !methods.some((m) => m.code === hs.method) ? { ...hs, method: methods[0].code } : hs) : null), [hs, methods])')
    expect(WIZ).toContain('<Choices id="way" name="method" legend={x.q.way} cols={2} options={ways} value={has(\'method\') ? hs.method : null} onPick={pickWay} />')
    expect(WIZ).toContain("if (w) setH({ method: m, walls: w }, 'method', 'walls')")
    expect(WIZ).toContain("done: ways.length === 0 ? has('walls') : ways.length === 1 || has('method'),")
    // البطاقة: الاسم والنسبة من القاعدة، الحيوط وشرحها، وصف الطريقة، الكعبات في دارو، وزيادة الآجور كي تتحطّ
    expect(WIZ).toContain('t: m.name,')
    expect(WIZ).toContain('badge: m.badge ?? undefined,')
    expect(WIZ).toContain('<b>{h.wallsOpts[w].name}</b> · {h.wallsOpts[w].hint}')
    expect(WIZ).toContain('{m.summary && <span className="sx-way-l">{m.summary}</span>}')
    // جملة الوقت من القاعدة («إنجاز أسرع: …»)
    expect(WIZ).toContain('{m.time && <span className="sx-way-l">{m.time}</span>}')
    expect(VIEW).toContain("time: (locale === 'fr' ? x.time_note_fr : x.time_note_ar) || null,")
    // سيف 22/12/2026 («remove this line»): البطاقة ما عادش تورّي «قرابة … كعبة للحيوط (… في المتر المربّع)»، لا هنا ولا في «إجاباتك»
    expect(WIZ).not.toContain('x.way.count')
    expect(WIZ).not.toContain('sx-way-n')
    expect(readFileSync('components/espaces/client/send-answers.ts', 'utf8')).not.toContain('x.way.count')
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

  it('البلوك مسكّر من الإدارة: التقليدي بالآجور يبان مختار بكلمة، موش سؤال بجواب واحد؛ وطريقة محفوظة تسكّرت ← التقليدي', () => {
    expect(WIZ).toContain(') : ways.length === 1 ? (')
    expect(WIZ).toContain('<div className="sx-opt is-on sx-way-one">')
    expect(WIZ).toContain('<p className="sx-hint">{x.way.only}</p>')
    expect(v4simStepsAr.way.only).toBe('هاذي الطريقة الوحيدة المتاحة توّا.')
    expect(v4simStepsFr.way.only).toBe('C’est la seule méthode proposée pour le moment.')
    // نموذج بالبلوك والبلوك مسكّر: ما ياخذش طريقة مسكّرة
    expect(methodOfWalls('blocs', ['traditionnel'])).toBeNull()
    // البلوك محفوظ في المتصفّح وتسكّر من بعد: الحساب بالتقليدي وحيوطو
    const stale = base({ method: 'bloc', walls: 'blocs' })
    const methods = [{ code: 'traditionnel' }]
    const fixed = paired(methods.length > 0 && !methods.some((m) => m.code === stale.method) ? { ...stale, method: methods[0].code } : stale)
    expect([fixed.method, fixed.walls]).toEqual(['traditionnel', 'briques'])
  })

  it('النماذج: حيوطها تعطي طريقتها — الثلاثة بالبلوك تتبدّل بالنسبة على النصف جاهز، lux260 كيما هو', () => {
    // النماذج من المعالج نفسو، كيما مكتوبة فيه
    const presets = [...WIZ.matchAll(/\{ id: '(\w+)', set: (\{[^}]*\}) \}/g)].map(([, id, set]) => [id, JSON.parse(set.replace(/(\w+):/g, '"$1":').replace(/'/g, '"'))] as const)
    expect(presets.map(([id]) => id)).toEqual(['eco80', 'mod120', 'villa180', 'lux260'])
    const rate: Record<string, number> = { traditionnel: 0, bloc: 7 }
    const totals = presets.map(([id, set]) => {
      const s = { ...HASIBA_DEFAULTS.defaults, wilaya: '', method: 'traditionnel', stage: 'fini', ...set } as SimHasibaState
      const way = methodOfWalls(s.walls, ['traditionnel', 'bloc']) as string
      // قبل: الطريقة ما تتجاوبش من النموذج (التقليدي) والحيوط متاعو؛ توّا: الطريقة من الحيوط
      return [id, way, simLive(s, HASIBA_DEFAULTS, 19).ttc.total, simLive(paired({ ...s, method: way }), HASIBA_DEFAULTS, 19, rate[way]).ttc.total]
    })
    expect(totals).toEqual([
      ['eco80', 'bloc', 108880, 103666.4],
      ['mod120', 'bloc', 213360, 204262.8],
      ['villa180', 'bloc', 335369.6, 321259.728],
      // الفرش (Radier) زاد 119 د.ت للمتر بالأداء (سيف 23/12/2026): 260 × 119 = 30 940
      ['lux260', 'traditionnel', 654907.2, 654907.2],
    ])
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

describe('an address without walls: they follow its method, not the stored «first walls» (manager 09/12/2026)', () => {
  it('missing or wrong walls → the method’s walls; walls written → kept; a method without walls → the stored ones', () => {
    expect(wallsFor(undefined, 'traditionnel', 'blocs')).toBe('briques')
    expect(wallsFor(undefined, 'bloc', 'briques')).toBe('blocs')
    expect(wallsFor('', 'traditionnel', 'blocs')).toBe('briques')
    expect(wallsFor('pierre', 'bloc', 'briques')).toBe('blocs')
    expect(wallsFor('blocs', 'traditionnel', 'briques')).toBe('blocs')
    expect(wallsFor(undefined, 'inconnue', 'blocs')).toBe('blocs')
    expect(wallsFor(undefined, null, 'blocs')).toBe('blocs')
  })

  it('the simulation reads it (every page that computes goes through runSimulation → hasibaRun)', () => {
    const data = readFileSync('lib/simulator-data.ts', 'utf8')
    expect(data).toContain('const choices = { ...picked, walls: wallsFor(raw.wayWalls ? undefined : raw.choices[HASIBA_KEYS.walls], method?.code, picked.walls) }')
    expect(data).toContain('const picked = choicesFromRecord(raw.choices, params)')
  })
})

describe('the simulator’s method badge is the shared wayBadge (manager 09/12/2026)', () => {
  it('one rule for the simulator and the build page, so they cannot drift', () => {
    expect(VIEW).toContain("import { wayBadge } from '@/lib/ds/build-way'")
    expect(VIEW).toContain('badge: wayBadge(x, t.build),')
    expect(VIEW).not.toContain('isSameCost(x)')
  })
})
