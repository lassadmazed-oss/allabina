import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { v4simStepsAr, v4simStepsFr } from '@/lib/i18n/v4/sim-steps'
import { HASIBA_KEYS, TOGGLES } from '@/lib/hasiba'

/**
 * المحاكي سؤال بسؤال (agent 3, owner 08/12/2026: «I like the simple look, how it's stepped in multiple steps, but where are
 * all the rest of the questions, and where is the simulator on the side»). The manager's rules, pinned:
 *   · every question the simulator asked is still asked, one per screen (two when they go together);
 *   · it starts at 0: no 120 m², no answer picked before the client picks it; the estimate is 0 until the area;
 *   · «نماذج مشاريع جاهزة» is an optional shortcut, not the first wall;
 *   · the live estimate: a side column on a computer, a bar at the bottom of a phone that opens the whole estimate;
 *   · the same answers give the same address (so the same total, recomputed on the server) as before.
 * The totals themselves were checked on the local site, before and after (agent 3's report, 08/12/2026):
 *   دار 120 م² أرضي صفاقس → 179 294,118 HT / 213 360,000 TTC; every answer filled → 119 571,429 HT / 142 290,000 TTC.
 */

const WIZ = readFileSync('components/ds/wizard/SimWizard.tsx', 'utf8')
const PARTS = readFileSync('components/ds/wizard/SimParts.tsx', 'utf8')
const VIEW = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
const CSS = readFileSync('styles/v4/sim-steps.css', 'utf8')

const keysOf = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keysOf(v, `${at}${k}.`) : [`${at}${k}`]))

describe('المحاكي سؤال بسؤال', () => {
  it('العربي والفرنسي نفس المفاتيح، وحتّى نصّ فارغ', () => {
    expect(keysOf(v4simStepsFr).sort()).toEqual(keysOf(v4simStepsAr).sort())
    for (const dict of [v4simStepsAr, v4simStepsFr]) {
      for (const key of keysOf(dict)) {
        const value = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], dict)
        expect(String(value).trim(), key).not.toBe('')
      }
    }
  })

  it('حتّى سؤال ما طاح: الخمسطاش سؤال متاع الحاسبة، كلّ واحد بخطوتو، بالمراحل الأربعة', () => {
    for (const key of ['type', 'wilaya', 'area', 'floors', 'walls', 'foundation', 'bpe', 'method', 'sanitary', 'extras', 'standing', 'flooring', 'alu', 'door', 'stage']) {
      expect(WIZ, key).toContain(`'${key}'`)
    }
    for (const step of ['type', 'wilaya', 'area', 'floors', 'build', 'bpe', 'method', 'sanitary', 'extras', 'standing', 'flooring', 'alu', 'door', 'stage']) {
      expect(WIZ, step).toContain(`id: '${step}'`)
    }
    expect(WIZ).toContain('groupNames = [wizard.stepBase, wizard.stepStructure, wizard.stepEquip, wizard.stepFinish]')
    // زوز أسئلة في شاشة وحدة برك: الحيوط والأساسات (كلّ واحد بعنوانو الصغير)
    expect(WIZ.match(/legend=\{/g)).toHaveLength(2)
    // والمحاكي القديم (الحاسبة مسكّرة)، السور والمحلّ: نفس الأسئلة متاعهم
    for (const step of ['options', 'len', 'espace', 'surface']) expect(WIZ, step).toContain(`id: '${step}'`)
  })

  it('يبدا من الصفر: حتّى جواب مختار قبل ما يختار، والتقدير 0 حتّى المساحة', () => {
    expect(WIZ).toMatch(/kind === 'construction'\s*\? fresh\s*\? \[\]/)
    for (const [q, state] of [
      ['type', 'hs.type'],
      ['floors', 'String(floorsOf(hs))'],
      ['walls', 'hs.walls'],
      ['foundation', 'hs.foundation'],
      ['sanitary', 'hs.sanitary'],
      ['standing', 'hs.standing'],
      ['flooring', 'hs.flooring'],
      ['alu', 'hs.alu'],
      ['door', 'hs.door'],
      ['stage', 'hs.stage'],
      ['method', 'hs.method'],
    ]) {
      expect(WIZ, q).toContain(`has('${q}') ? ${state} : null`)
    }
    expect(WIZ).toContain("has('area') ? hs.area : null")
    expect(WIZ).toContain("values={has('extras') ? EXTRAS.filter((k) => hs[k]) : []}")
    expect(WIZ).toContain("hasiba && hs && got.includes('area') ? computeHasiba(")
    // السور والمحلّ: لا 100 م ولا 100 م² محطوطة
    expect(VIEW).toContain('initial: lengthOk ? lengthValue : null }')
    expect(VIEW).toContain('{ initial: { espace: space || null, surface: surfaceOk ? surfaceValue : null } }')
    expect(VIEW).not.toMatch(/: 100 \}/)
    // أجوبة المحاكي القديم (120 م² وكلّ شيء مختار) ما ترجعش من المتصفّح كأنّها أجوبتو
    expect(WIZ).toContain('const KEY = `alb-sim2-${kind}`')
    // «التالي» يستنّى جواب، إلّا الإضافات («ولّا فوت»)
    expect(WIZ).toContain('const canNext = !!cur && (cur.done || !!cur.free)')
    expect(WIZ).toContain('aria-disabled={!canNext}')
  })

  it('نفس الأجوبة ← نفس الرابط ونفس الحساب: اللي ما تجاوبش يتحسب بالاختيار العادي متاع الإدارة', () => {
    expect(WIZ).toContain("{ ...hasiba.params.defaults, type: 'maison', wilaya: '', area: 120, floors: 1, method: methods[0]?.code ?? '', stage: stages[stages.length - 1] }")
    expect(WIZ).toContain('computeHasiba({ ...hs, floors: floorsOf(hs), area: Math.min(Math.max(hs.area, AREA_MIN), AREA_MAX) }, hasiba.params, vatRate)')
    // العنوان كيف قبل: نفس المفاتيح بنفس الترتيب
    const order = ["q.set('type', hs.type)", "q.set('area', String(hs.area))", "q.set('floors', String(floorsOf(hs)))", "if (hs.method) q.set('method', hs.method)", "q.set('stage', hs.stage)", 'q.set(HASIBA_KEYS.set, \'1\')', 'if (hs.wilaya) q.set(HASIBA_KEYS.wilaya, hs.wilaya)']
    let at = 0
    for (const line of order) {
      const i = WIZ.indexOf(line, at)
      expect(i, line).toBeGreaterThan(-1)
      at = i
    }
    expect(WIZ).toContain("for (const tg of TOGGLES) q.set(HASIBA_KEYS[tg], hs[tg] ? '1' : '0')")
    expect(TOGGLES).toEqual(['bpe', 'etanch', 'somfy', 'clim', 'solar'])
    expect(HASIBA_KEYS.set).toBe('h_set')
    // الإضافات اللي ما علّمش عليها، كي يفوت السؤال = لا (موش الاختيار العادي)
    expect(WIZ).toContain("if (!has('extras')) setH({ etanch: false, somfy: false, clim: false, solar: false }, 'extras')")
    // مستوى التشطيب يختار معاه الأرضيات والنوافذ والأبواب، كيف قبل
    expect(WIZ).toContain("...LEVEL_LINK[s as HState['standing']] }, 'standing', 'flooring', 'alu', 'door')")
  })

  it('«ابدأ من نموذج جاهز»: اختياري، تحت السؤال الأوّل، ويمشي للسؤال اللي ما تجاوبش', () => {
    expect(WIZ).toContain('const PRESETS:')
    expect(WIZ).toContain('{presetsOpen && (')
    expect(WIZ).toContain('aria-expanded={presetsOpen}')
    expect(WIZ).toContain('const firstOpen = steps.findIndex(')
    expect(v4simStepsAr.presets).toBe('ابدأ من نموذج جاهز')
  })

  it('التقدير على جنب في الحاسوب، وشريط تحت في التليفون يحلّ التفاصيل كاملة', () => {
    expect(WIZ).toContain('<div className="sx-bar" data-bar="">')
    expect(WIZ).toContain('aria-controls="est" aria-expanded={sheet} onClick={() => setSheet(true)}')
    expect(WIZ).toContain("if (e.key === 'Escape') setSheet(false)")
    expect(CSS).toMatch(/@media \(min-width: 1024px\) \{[\s\S]*?\.ds-c-wizard \.sx \.est \{ position: sticky;/)
    expect(CSS).toMatch(/@media \(max-width: 1023\.98px\) \{[\s\S]*?\.ds-c-wizard \.sx \.est \{\s*position: fixed;/)
    // الشريط والورقة position: fixed: القسم ما يحبسهمش (content-visibility تحبس، وz-index يخلّي الفوتر فوقهم)
    expect(CSS).toContain('.ds-c-wizard .sx-page .wz { content-visibility: visible; contain-intrinsic-size: none; }')
    expect(CSS).toContain('.ds-c-wizard .sx-page .wz { z-index: auto; }')
    // بلا رقم (المحلّ، السور بلا ثمن): الشريط يقول أجوبتو، موش فارغ
    expect(WIZ).toContain('<b className="sx-bar-sum" data-e="brief">')
    expect(VIEW).toContain("import '@/styles/v4/sim-steps.css'")
    expect(VIEW).toContain("className={`wz-page${view === 'form' ? ' sx-page' : ''}`}")
  })

  it('البطاقات تتسمّى بالسؤال، والسؤال الجديد يتقرا كي يتبدّل', () => {
    expect(PARTS).toContain('aria-labelledby={legend ? undefined : labelledBy}')
    expect(WIZ).toContain('<h2 id={T} ref={titleRef} tabIndex={-1}>')
    expect(WIZ).toContain('titleRef.current?.focus({ preventScroll: true })')
    // زوز صناديق في السطر في التليفون
    expect(PARTS).toContain("'--cols-sm': size === 'sm' ? cols : Math.min(cols, 2)")
    expect(CSS).toContain('.sx-opts { grid-template-columns: repeat(var(--cols-sm, 2), minmax(0, 1fr)); }')
  })

  it('في التليفون كلّ سؤال يدخل فوق الشريط، حتّى بالفرنسي (الحيوط، الإضافات، وين يوصل البناء)', () => {
    // الأجوبة اللي تحتها سطر: واحد في السطر (في زوز أعمدة رقاق يطولو مرّتين)
    expect(PARTS).toContain("size !== 'sm' && options.some((o) => o.s) ? ' sx-opts--rows' : ''")
    expect(CSS).toMatch(/@media \(max-width: 640px\) \{[\s\S]*?\.sx-opts--rows \{ grid-template-columns: minmax\(0, 1fr\);/)
    // «رجوع» سهم برك (الكلمة تبقى لقارئ الشاشة)، و«شوف التقدير المفصّل» ما يخرجش من البطاقة
    expect(WIZ).toContain('<span className="sx-back-t">{wizard.back}</span>')
    expect(WIZ).toContain('<span className="sx-back-t">{text.otherProject}</span>')
    expect(CSS).toContain('.ds-c-wizard .sx-nav .wz-next { min-width: 0; }')
  })
})
