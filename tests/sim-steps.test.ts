import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { v4simStepsAr, v4simStepsFr } from '@/lib/i18n/v4/sim-steps'
import { HASIBA_DEFAULTS, HASIBA_KEYS, TOGGLES, choicesFromRecord, computeHasiba } from '@/lib/hasiba'
import { simFloors, simHasibaQuery, simLive, type SimHasibaState } from '@/lib/ds/sim-query'

/**
 * المحاكي في 7 خطوات (agent 3; owner 08/12/2026: «a FULL REDESIGN, chopped into many steps, next next next, simple… starts
 * at 0, cleanly, on the side», then «Yes, 7 steps»). The manager's rules, pinned:
 *   · 7 steps of 2–3 questions, التالي / رجوع, ONE thin line «الخطوة 3 من 7» (the hero's stepper hides); all 15 questions kept;
 *   · it starts at 0: no 120 m², no type or floors picked; the estimate is 0 («جاوب وتشوف الثمن يكبر») until the area;
 *   · «ابدأ من نموذج»: a small link that opens the 4 models in a sheet; a model fills the answers and goes to the last step;
 *   · the estimate: a short sticky column on a computer (the rest under «التفاصيل»), a floating bar on a phone that opens it
 *     as a sheet and hides on the last step (the estimate sits under the questions there);
 *   · the same answers give the same address, so the same total, recomputed on the server — checked here with the numbers
 *     the old simulator gave on the local site (agent 3, 08/12/2026):
 *     دار 120 م² أرضي صفاقس → 179 294,118 HT / 213 360,000 TTC; every answer filled → 119 571,429 HT / 142 290,000 TTC.
 */

const VIEW_OFFER = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
const WIZ = readFileSync('components/ds/wizard/SimWizard.tsx', 'utf8')
const PARTS = readFileSync('components/ds/wizard/SimParts.tsx', 'utf8')
const VIEW = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
const CSS = readFileSync('styles/v4/sim-steps.css', 'utf8')

const keysOf = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keysOf(v, `${at}${k}.`) : [`${at}${k}`]))

/** كيف الخادم (lib/simulator-data.ts، hasibaRun): الأجوبة من العنوان، والمساحة والطوابق منو */
const server = (q: URLSearchParams) => {
  const choices = choicesFromRecord(Object.fromEntries(q), HASIBA_DEFAULTS)
  return computeHasiba({ ...choices, area: Number(q.get('area')), floors: Number(q.get('floors')) }, HASIBA_DEFAULTS, 19)
}
const base = (over: Partial<SimHasibaState>): SimHasibaState => ({ ...HASIBA_DEFAULTS.defaults, type: 'maison', wilaya: '', area: 120, floors: 1, method: 'traditionnel', stage: 'fini', ...over })

describe('المحاكي في 7 خطوات', () => {
  it('العربي والفرنسي نفس المفاتيح، وحتّى نصّ فارغ', () => {
    expect(keysOf(v4simStepsFr).sort()).toEqual(keysOf(v4simStepsAr).sort())
    for (const dict of [v4simStepsAr, v4simStepsFr]) {
      for (const key of keysOf(dict)) {
        const value = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], dict)
        expect(String(value).trim(), key).not.toBe('')
      }
    }
    expect(v4simStepsAr.zero).toBe('جاوب وتشوف الثمن يكبر')
    expect(v4simStepsAr.fromModel).toBe('ابدأ من نموذج')
    expect(v4simStepsAr.optional).toBe('اختياري')
    expect(v4simStepsAr.details).toBe('التفاصيل')
  })

  it('9 خطوات بالترتيب (المسبح والخلاص وحدهم من 22/12/2026)، زوز ولّا ثلاثة أسئلة في كلّ وحدة، وحتّى سؤال من الخمسطاش ما طاح', () => {
    let at = 0
    // «كيفاش تتبنى؟» (الطريقة وحيوطها، سؤال واحد من 09/12/2026) قبل «الأساسات والخرسانة»: tests/sim-way.test.ts
    for (const step of ['project', 'size', 'method', 'build', 'equip', 'pool', 'finish', 'end', 'pay']) {
      const i = WIZ.indexOf(`id: '${step}',`, at)
      expect(i, step).toBeGreaterThan(-1)
      at = i
    }
    // الخمسطاش سؤال، كلّ واحد بخانتو (data-q)
    for (const q of ['type', 'wilaya', 'area', 'floors', 'walls', 'found', 'method', 'bpe', 'plumb', 'extras', 'level', 'floor', 'windows', 'doors']) {
      expect(WIZ, q).toMatch(new RegExp(`<(Choices|PickList|NumberQ|Stepper)\\s+id="${q}"|\\n\\s+id="${q}"`))
    }
    expect(WIZ).toContain('const stageQ = (value: string | null, onPick: (s: string) => void, legend: string) => <Choices id="reach" name="stage"')
    expect(WIZ).toContain("{stages.length > 1 && stageQ(has('stage') ? hs.stage : null, (s) => setH({ stage: s as Stage }, 'stage'), x.q.stage)}")
    // كلّ سؤال بعنوانو الصغير (legend / label)، و«اختياري» على الزيادات
    expect(WIZ).toContain('optional={x.optional}')
    expect(PARTS).toContain('{optional && <small className="sx-opt-tag">{optional}</small>}')
    // السور والمحلّ: نفس الفلو، خطوة وحدة
    expect(WIZ).toContain("id: 'len',")
    expect(WIZ).toContain("id: 'shop',")
    expect(WIZ).toContain('<Choices id="shop" name="espace"')
    // المحاكي القديم (الحاسبة مسكّرة): نفس أسئلتو
    expect(WIZ).toContain("id: 'options',")
  })

  it('«كيفاش تحبّ تخلّص؟» سؤال وحدو (سيف 22/12/2026): العادي ولّا بالتقسيط، والاختيار يمشي في الرابط، والقسط يبان في النتيجة', () => {
    const own = WIZ.slice(WIZ.indexOf("id: 'pay',"), WIZ.indexOf("} else if (kind === 'construction' && basic && bs)"))
    expect(own).toContain('<FacilitePanel')
    expect(own).toContain('done: pay !== null,')
    expect(WIZ).toContain("if (facSet && pay === 'fac' && fac) q.set(FACILITE_PARAM, faciliteToParam(fac))")
    // مسكّر من الإدارة: لا سؤال ولا سطر
    expect(WIZ).toContain('props.facilite?.settings.enabled')
    expect(VIEW).toContain('initial: faciliteFromParam(one(sp[FACILITE_PARAM]), facilite)')
    const house = VIEW.slice(VIEW.indexOf('const houseSheet = () =>'), VIEW.indexOf('const paySheet = () =>'))
    expect(house).toContain('id="sim-fac-line" href={facHref}')
  })

  it('خطّ رقيق واحد «الخطوة 3 من 7»، والمراحل الكبار متاع الصفحة يتخبّاو وقت الأسئلة', () => {
    expect(WIZ).toContain('{N > 1 && <Progress at={at} total={N} word={x.step} of={x.of} />}')
    expect(PARTS).toContain('role="progressbar"')
    expect(CSS).toContain('.ds-c-wizard .sx-page .wz-hero .st-steps { display: none; }')
    expect(VIEW).toContain("className={`wz-page ${view === 'form' ? 'sx-page' : 'sx-res-page'}`}")
  })

  it('يبدا من الصفر: حتّى جواب مختار قبل ما يختار، والتقدير 0 حتّى المساحة', () => {
    expect(WIZ).toMatch(/kind === 'construction'\s*\? fresh\s*\? offer\s*\? OFFER_KEYS\s*: \[\]/)
    // «دار صحيحة» (?offre=bloc، سيف 22/12/2026) تجاوب على البلوك والنصف جاهز برك
    expect(WIZ).toContain("const OFFER_KEYS = ['method', 'walls', 'stage']")
    expect(VIEW_OFFER).toContain("{ method: 'bloc', walls: 'blocs', stage: 'semi_fini' }")
    for (const [q, state] of [
      ['type', 'hs.type'],
      ['walls', 'hs.walls'],
      ['foundation', 'hs.foundation'],
      ['sanitary', 'hs.sanitary'],
      ['standing', 'hs.standing'],
      ['flooring', 'hs.flooring'],
      ['alu', 'hs.alu'],
      ['door', 'hs.door'],
      ['method', 'hs.method'],
    ]) {
      expect(WIZ, q).toContain(`has('${q}') ? ${state} : null`)
    }
    expect(WIZ).toContain("value={has('floors') ? floorsOf(s) : null}")
    expect(WIZ).toContain("areaQ(has('area') ? hs.area : null,")
    expect(WIZ).toContain("value={has('wilaya') ? hs.wilaya : ''}")
    expect(WIZ).toContain("values={has('extras') ? EXTRAS.filter((k) => hs[k]) : []}")
    // the chosen method's discount (block 7 %, GitHub 08/12) goes in like on the server
    // (الأجوبة بزوج متّفق: الحيوط تتبع الطريقة، 09/12/2026)
    expect(WIZ).toContain("hasiba && hp && got.includes('area') ? simLive(hp, hasiba.params, vatRate, methodRate) : null")
    expect(WIZ).toContain("{kind === 'cloture' ? x.zeroCloture : x.zero}")
    // السور والمحلّ: لا 100 م ولا 100 م² محطوطة
    expect(VIEW).toContain('initial: lengthOk ? lengthValue : null }')
    expect(VIEW).toContain('{ initial: { espace: space || null, surface: surfaceOk ? surfaceValue : null } }')
    // أجوبة المحاكي القديم (14 سؤال، 120 م² وكلّ شيء مختار) ما ترجعش من المتصفّح كأنّها أجوبتو
    expect(WIZ).toContain('const KEY = `alb-sim-${kind}-8`')
    // «التالي» يستنّى أجوبة الخطوة (الزيادات اختيارية)
    expect(WIZ).toContain('const canNext = !!cur && (cur.done || !!cur.free)')
    expect(WIZ).toContain('aria-disabled={!canNext}')
    expect(WIZ).toContain("done: has('sanitary'),")
  })

  it('نفس الأجوبة ← نفس الرابط ← نفس الرقم في الجنب وفي «التقدير المفصّل» (دار 120 م² أرضي صفاقس)', () => {
    // اللي ما تجاوبش يتحسب بالاختيار العادي متاع الإدارة
    expect(WIZ).toContain("{ ...hasiba.params.defaults, type: 'maison', wilaya: '', area: 120, floors: 1, method: methods[0]?.code ?? '', stage: stages[0] }")
    // سيف 23/12/2026: يبدا بالأشغال الكبرى كيما حاسبة الصفحة الأولى، والمرحلة مكتوبة جنب الرقم
    expect(VIEW).toContain('? asking : run?.ok ? run.stage : stages[0]')
    expect(WIZ).toContain('...(chose ? null : { stage: hasiba.initial.stage }), ...offer })')
    expect(WIZ).toContain('{h.total} · {hs && r ? `${sim.stages[hs.stage].name} · `')
    expect(WIZ).toContain("if (kind === 'construction' && hp) return simHasibaQuery(hp)")
    const A = base({ wilaya: '61' })
    const q = simHasibaQuery(A)
    // نفس الرابط اللي كان يبعثو المحاكي القبلي (agent 3، الموقع المحلّي 08/12/2026)
    expect(q.toString()).toBe('kind=construction&type=maison&area=120&floors=1&method=traditionnel&stage=fini&h_set=1&h_wil=61&h_walls=blocs&h_fnd=semelles&h_san=pro&h_std=moyen&h_sol=gres60&h_alu=alu67&h_door=massif&h_bpe=1&h_etan=1&h_somfy=1&h_clim=1&h_solar=0')
    const live = simLive(A, HASIBA_DEFAULTS, 19)
    expect(server(q)).toEqual(live)
    expect(live.ht.total).toBe(179294.118)
    expect(live.ttc.total).toBe(213360)
  })

  it('نفس الحساب بكلّ الأجوبة معبّية، وفي الدوبلكس (طابقين على الأقلّ)', () => {
    const B = base({ type: 'villa', area: 180, floors: 2, method: 'bloc', stage: 'gros_oeuvre', wilaya: '51', walls: 'briques', foundation: 'radier', sanitary: 'std', standing: 'haut', flooring: 'marbre', alu: 'prestige', door: 'tunisien', bpe: false, etanch: true, somfy: false, clim: true, solar: true })
    const q = simHasibaQuery(B)
    expect(q.toString()).toBe('kind=construction&type=villa&area=180&floors=2&method=bloc&stage=gros_oeuvre&h_set=1&h_wil=51&h_walls=briques&h_fnd=radier&h_san=std&h_std=haut&h_sol=marbre&h_alu=prestige&h_door=tunisien&h_bpe=0&h_etan=1&h_somfy=0&h_clim=1&h_solar=1')
    const live = simLive(B, HASIBA_DEFAULTS, 19)
    expect(server(q)).toEqual(live)
    // المرحلة «الهيكل» برك: الجزء الأوّل
    // (665 طابق + 35 دوبلكس + 194 فرش) × 180 × 1,02 ÷ 1,19
    expect(live.ht.p1).toBe(137931.429)
    expect(live.ttc.p1).toBe(164138.4)
    const D = base({ type: 'duplex', floors: 1, wilaya: '11' })
    expect(simFloors(D)).toBe(2)
    expect(simHasibaQuery(D).get('floors')).toBe('2')
    expect(server(simHasibaQuery(D))).toEqual(simLive(D, HASIBA_DEFAULTS, 19))
    // المفاتيح كيف قبل
    expect(TOGGLES).toEqual(['bpe', 'etanch', 'somfy', 'clim', 'solar'])
    expect(HASIBA_KEYS.set).toBe('h_set')
    // الزيادات اللي ما علّمش عليها، كي يفوت الخطوة = لا (موش الاختيار العادي)
    expect(WIZ).toContain("if (!has('extras')) setH({ etanch: false, somfy: false, clim: false, solar: false }, 'extras')")
    // مستوى التشطيب يختار معاه الأرضيات والنوافذ والأبواب، كيف قبل
    expect(WIZ).toContain("...LEVEL_LINK[s as HState['standing']] }, 'standing', 'flooring', 'alu', 'door')")
  })

  it('«ابدأ من نموذج»: رابط صغير يحلّ النماذج الأربعة في ورقة، والنموذج يعبّي ويمشي للخطوة الأخيرة', () => {
    expect(WIZ).toContain('const PRESETS:')
    for (const id of ['eco80', 'mod120', 'villa180', 'lux260']) expect(WIZ).toContain(`{ id: '${id}', set:`)
    expect(WIZ).toContain('className="sx-models-btn" id="sim-presets" aria-haspopup="dialog" aria-expanded={models}')
    expect(WIZ).toContain('<div className="sx-models" id="sim-presets-list" role="dialog" aria-modal="true"')
    expect(WIZ).toContain("steps.findIndex((st) => st.id === 'end')")
    expect(WIZ).toContain("const PRESET_KEYS = ['type', 'area', 'floors', 'walls', 'foundation', 'bpe', 'sanitary', 'extras', 'standing', 'flooring', 'alu', 'door']")
  })

  it('التقدير الحيني: صغير على جنب، والباقي تحت «التفاصيل»؛ الموادّ اللي عندها قيمة برك', () => {
    expect(WIZ).toContain('<aside className="est sx-est" id="est" aria-labelledby="est-title">')
    expect(WIZ).toContain('<span className="sx-est-region" data-e="region">')
    expect(WIZ).toContain('<p className="sx-words" data-e="words">')
    expect(WIZ).toContain('<p className="sx-unit" data-e="unit">')
    expect(WIZ).toContain('<div className="est-bar" data-e="bar" aria-hidden="true">')
    expect(WIZ).toContain('<ul className="sx-parts" data-e="parts">')
    expect(WIZ).toContain('aria-expanded={more} aria-controls="sx-more"')
    expect(WIZ).toContain('.filter(([, n]) => Number.isFinite(n) && n > 0)')
    expect(WIZ).toContain('<button className="est-cta" type="button" data-go="estimate" disabled={!ready} onClick={finish}>')
    expect(CSS).toMatch(/@media \(min-width: 1024px\) \{[\s\S]*?\.ds-c-wizard \.sx \.est \{ position: sticky;/)
    // الشريط والورقة position: fixed: القسم ما يحبسهمش (content-visibility تحبس، وz-index يخلّي الفوتر فوقهم)
    expect(CSS).toContain('.ds-c-wizard .sx-page .wz { content-visibility: visible; contain-intrinsic-size: none; }')
    expect(CSS).toContain('.ds-c-wizard .sx-page .wz { z-index: auto; }')
  })

  it('التليفون: شريط عايم (المجموع والمتر) يحلّ التقدير، يتخبّى في الخطوة الأخيرة، وما يغطّيش «التالي»', () => {
    expect(WIZ).toContain('{!final && (')
    expect(WIZ).toContain('<button type="button" className="sx-bar" data-bar="" aria-controls="est" aria-expanded={sheet} onClick={() => setSheet(true)}>')
    expect(WIZ).toContain("if (e.key === 'Escape') {")
    expect(WIZ).toContain('<small className="sx-bar-unit">')
    expect(CSS).toMatch(/@media \(max-width: 1023\.98px\) \{[\s\S]*?\.ds-c-wizard \.sx \.est \{\s*position: fixed;/)
    expect(CSS).toContain('.ds-c-wizard .sx.is-final .est { position: relative;')
    expect(CSS).toContain('.ds-c-wizard .sx-page .wz { padding-bottom: 92px; }')
    // الرقم يعدّ ويتنفّض، وبلا حركة كي المتصفّح يطلب أقلّ حركة
    expect(WIZ).toContain("window.matchMedia('(prefers-reduced-motion: reduce)').matches")
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.sx-bar-n\.is-pop/)
    // بلا رقم (المحلّ، السور بلا ثمن): الشريط يقول أجوبتو، موش فارغ
    expect(WIZ).toContain('<b className="sx-bar-sum" data-e="brief">')
    expect(VIEW).toContain("import '@/styles/v4/sim-steps.css'")
  })

  it('الخانات: الطوابق − N +، المساحة والمسطرة في سطر، بطاقات كبار، والقائمة الطويلة الوحيدة هي الولاية', () => {
    expect(WIZ).toContain('<Stepper id="floors"')
    expect(PARTS).toContain('<div className="sx-num-row">')
    expect(PARTS.match(/<select/g)).toHaveLength(1)
    expect(WIZ).not.toContain('<select')
    expect(PARTS).toContain("'--cols-sm': size === 'sm' || dense ? cols : Math.min(cols, 2)")
    expect(CSS).toMatch(/@media \(max-width: 640px\) \{[\s\S]*?\.sx-opts--rows \{ grid-template-columns: minmax\(0, 1fr\);/)
    // البطاقات تتسمّى بالسؤال، والخطوة الجديدة تتقرا كي تتبدّل
    expect(PARTS).toContain('aria-labelledby={legend ? undefined : labelledBy}')
    expect(WIZ).toContain('<h2 id={T} ref={titleRef} tabIndex={-1}>')
    expect(WIZ).toContain('titleRef.current?.focus({ preventScroll: true })')
    // «رجوع» سهم برك في التليفون (الكلمة لقارئ الشاشة)
    expect(WIZ).toContain('<span className="sx-back-t">{wizard.back}</span>')
    expect(CSS).toContain('.ds-c-wizard .sx-nav .wz-next { height: 50px; min-width: 0; }')
  })

  it('«التقدير المفصّل»: المجموع الكبير أوّلاً، الأجزاء سطور تتحلّ، الباقي مطوي، وفعل واحد «ابعث مطلبك توّا»', () => {
    const house = VIEW.slice(VIEW.indexOf('const houseSheet = () =>'), VIEW.indexOf('const paySheet = () =>'))
    expect(house).toContain('id="sim-headline"')
    expect(house).toContain('sx-res-total')
    expect(house.indexOf('id="sim-headline"')).toBeLessThan(house.indexOf('{lots.map((x, i) => lot('))
    expect(house).toContain('id="sim-quick"')
    expect(VIEW).toContain('<details key={name} className="lot sx-lot" id={id} open={noRate}>')
    expect(house).toContain('<details className="sx-fold" id="sim-money">')
    // «خيارات أخرى» ما عادش مطويّة (صاحب المشروع 10/12/2026): «ابعث مطلبك توّا» يبقى الفعل الكبير (فحمي)، و«احجز استشارة» الذهبي في «sx-next» تحتو
    expect(house).not.toContain('sx-res-more')
    expect(house.match(/className="wz-next/g)).toHaveLength(2)
    expect(house).toContain('<Link className="wz-next wz-next--dark" id="sim-send" href={sendHref}>')
    expect(house.indexOf('<Link className="wz-next sx-act" id="h-consult"')).toBeGreaterThan(house.indexOf('id="sim-send"'))
    expect(house).not.toContain('nextFinish(')
    expect(house).not.toContain('sim-pay-choices')
    expect(CSS).toContain('.ds-c-wizard .sx-res-page .wz-hero .wz-chip { display: none; }')
  })

  it('التليفون، «التقدير المفصّل»: شريط عايم بالمجموع و«ابعث مطلبك توّا» (المدير 09/12/2026)', () => {
    const house = VIEW.slice(VIEW.indexOf('const houseSheet = () =>'), VIEW.indexOf('const clotureSheet = () =>'))
    const bar = house.slice(house.indexOf('<div className="sx-res-bar" id="sim-send-bar">'), house.indexOf('{/* بعد النتيجة (صاحب المشروع 10/12/2026)'))
    expect(bar).toContain('<Dt v={total} locale={locale} />')
    expect(bar).toContain('<Link className="sx-res-bar-go" href={sendHref}>')
    expect(bar).toContain('{j.sendNow}')
    // مخبّي على الكمبيوتر (الزرّ يبان)، عايم تحت على التليفون والتابلات، والصفحة تخلّي له بلاصة
    expect(CSS).toContain('.sx-res-bar { display: none; }')
    const phone = CSS.slice(CSS.lastIndexOf('@media (max-width: 1023.98px) {'))
    expect(phone).toContain('position: fixed; z-index: 60; left: 10px; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom));')
    expect(phone).toContain('.ds-c-wizard .sx-res-page .wz { padding-bottom: 92px; content-visibility: visible; contain-intrinsic-size: none; z-index: auto; }')
    // والمحلّ زادة بلا «التالي: التشطيبات»: التشطيبات بعد ما يتبعث المطلب
    expect(VIEW).not.toContain('التالي: التشطيبات')
  })
})

describe('«خيارات أخرى» → always shown under the result (owner 10/12/2026)', () => {
  const house = VIEW.slice(VIEW.indexOf('const houseSheet = () =>'), VIEW.indexOf('const paySheet = () =>'))
  const block = house.slice(house.indexOf('<section className="sx-next" id="sx-next" aria-labelledby="sx-next-h">'), house.indexOf('</section>'))

  it('no fold: three actions as the design system’s buttons, gold consult first, nothing removed', () => {
    expect(block).not.toContain('<details')
    const acts = block.slice(block.indexOf('<div className="sx-next-acts">'), block.indexOf('<h3 className="sx-next-h"'))
    expect(acts.indexOf('id="h-consult"')).toBeLessThan(acts.indexOf('id="h-whatsapp"'))
    expect(acts.indexOf('id="h-whatsapp"')).toBeLessThan(acts.indexOf('id="h-print"'))
    expect(acts).toContain('<a className="wz-back sx-act" id="h-whatsapp" href={companyWhatsappHref(waText)} target="_blank" rel="noopener noreferrer" aria-label={h.whatsapp}>')
    expect(acts).toContain("<Link className=\"wz-back sx-act\" id=\"h-print\" href={printHref} aria-label={L('اطبع ولّا خبّي PDF', 'Imprimer ou enregistrer en PDF')}>")
    // the citizen's «احفظ» and the staff note stay
    expect(acts).toContain('<button id="sim-save" type="submit" name="then" value="" className="wz-back sx-act">')
    expect(block).toContain('{!citizen && session ? <p className="est-note">{t.sim.staffNote}</p> : null}')
  })

  it('«تحبّ تشوف زادة؟»: the five explore links as tiles with the app’s AI icons, AR + FR', () => {
    expect(block).toContain("{L('تحبّ تشوف زادة؟', 'Envie d’en voir plus ?')}")
    for (const id of ["'h-lbina'", '`sim-other-stage-${x}`', "'sim-other-kind'", '`/${locale}/etapes`']) expect(block).toContain(id)
    expect(VIEW).toContain('<Ic3d name={icon} size={36} className="sx-tile-ic" />')
    expect(block).not.toContain('<svg')
    for (const icon of ["'roadmap'", "'bricks'", "'toolbox'", "icon: 'crane'", "icon: 'trowel'", "icon: 'key-gold'"]) expect(VIEW).toContain(icon)
  })

  it('compact: 4–5 tiles a row on a computer, 2 on a phone, the gold action alone on a phone row', () => {
    expect(CSS).toContain('.ds-c-wizard .sx-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr));')
    const phone = CSS.slice(CSS.indexOf('/* phones: the gold action on its own row'))
    expect(phone).toContain('.ds-c-wizard .sx-tiles { grid-template-columns: 1fr 1fr; }')
    expect(phone).toContain('.ds-c-wizard .sx-next-acts > .wz-next { grid-column: 1 / -1; justify-content: center; }')
    expect(phone).toContain('.ds-c-wizard .sx-tiles > li:last-child:nth-child(odd) { grid-column: 1 / -1; }')
    expect(CSS).not.toContain('.sx-res-more')
  })
})
