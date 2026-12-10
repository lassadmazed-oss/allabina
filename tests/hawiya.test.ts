import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * الهويّة الصفراء، الخطوتين 1 و2 (05/12/2026). صاحب المشروع بعث ملفّ تجربة (al_labina.html) وقال: «ابدا بالخطوة 1 و2،
 * والأرقام البرنامج … عجبتني l'expérience … الديزاين انتي تمشي وتصلحو». الشكل من ملفّو، والأرقام من البرنامج برك.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SIM = read('app/[locale]/simulateur/simulateur-view.tsx')
const SUMMARY = read('components/SimSummary.tsx')
const AREA = read('components/SimAreaInput.tsx')
// التصميم (07/12/2026): المعطيات والتقدير الحيني في معالج simulateur.html (wizard.js)
const WIZ = read('components/ds/wizard/SimWizard.tsx')
const WIZ_CSS = read('styles/ds/wizard.css')
const HEADER = read('components/PublicHeader.tsx')
// speed 10/12/2026: the old simulator form's rules (.sim-dark…) moved from app/globals.css to styles/v4/sim-legacy.css
const CSS = read('styles/v4/sim-legacy.css')

describe('الهويّة الصفراء: الرأس والحاسبة', () => {
  it('رقم الشركة في الرأس يتكتب من اليسار لليمين (ما يتقلبش)، وكي تضغط عليه يطلبو', () => {
    // رأس التصميم (06/12/2026): الرقم في كبسولة الزجاج (nu-phone) وفي قائمة الهاتف، الزوز روابط tel: ومن اليسار لليمين
    expect(HEADER).toContain('const phone = companyPhoneLabel()')
    expect(HEADER).toContain('<a className="nu-item nu-phone" href={companyPhoneHref()}')
    expect(HEADER).toMatch(/<span className="nu-num" dir="ltr">\s*\{phone\}\s*<\/span>/)
    expect(HEADER).toMatch(/<a href=\{companyPhoneHref\(\)\}>[\s\S]*?<span dir="ltr">\{phone\}<\/span>/)
  })

  it('«ملخّص مشروعك» بلا فلوس: التقدير يتحسب في الخادم ويبان في الشاشة الجاية (وباب الكود قبلو للزائر)', () => {
    for (const money of ['formatMoney', 'AmountWords', 'runSimulation', 'formatPercent']) expect(SUMMARY, money).not.toContain(money)
    // البطاقة الفحمية: «ملخّص مشروعك» بلا رقم في الدار العادية (الرقم في «التقدير المفصّل»، بعد الباب)؛ الحاسبة الذكية
    // والسور يحسبو في الحين (05/12/2026، «المبلغ يبان بالكل»)، والسور يقعد بلا ثمن قبل الكود كي الباب محلول
    expect(WIZ).toContain('const hasNumber = !!r || clotureTotal !== null')
    // سؤال بسؤال (08/12/2026): «التقدير الحيني» من الأوّل بـ0 د.ت كي فمّا رقم حيني، و«ملخّص مشروعك» كي ما فمّاش
    expect(WIZ).toContain('const live = !!hasiba || (!!cloture && cloture.rate > 0)')
    expect(WIZ).toContain('{live ? h.live : sim.summaryTitle}')
    expect(SIM).toContain('rate: liveGated ? 0 : clotureRate')
    // الأمثلة («نماذج مشاريع جاهزة») تعبّي المعطيات برك، والحساب المفصّل كي يضغط
    expect(WIZ).toContain('const PRESETS:')
    expect(WIZ).toContain('const submit = () => router.push(`${path}?${query().toString()}#resultat`)')
  })

  it('المساحة: الشريط والأمثلة يبدّلو الخانة اللي تتبعث (name="area")، والملخّص يتبعهم', () => {
    expect(AREA).toContain('name={name}')
    // 7 خطوات (08/12/2026): المساحة خانة تبدا فارغة (NumberQ) والمسطرة في نفس السطر، وتمشي للعنوان (area=، lib/ds/sim-query.ts)
    expect(WIZ).toContain('<NumberQ id="area"')
    expect(read('lib/ds/sim-query.ts')).toContain("q.set('area', String(s.area))")
    expect(AREA).toContain("new Event('sim:change', { bubbles: true })")
    expect(SUMMARY).toContain("'sim:change'")
  })

  it('البطاقتين الفحميتين تقعدو ثابتين على الحاسوب: حتّى «position» على .sim-dark (كان يقتل lg:sticky)', () => {
    // التصميم: البطاقة الفحمية (`.est`) والجنب (`.side`) ثابتين بـ position: sticky في wizard.css
    expect(WIZ).toContain('<aside className="est sx-est" id="est"')
    expect(WIZ_CSS).toContain(':where(.ds-c-wizard) .side { position: sticky;')
    expect(WIZ_CSS).toMatch(/position: sticky; top: calc\(var\(--header-h\) \+ 6px\); overflow: hidden;/)
    const block = CSS.slice(CSS.indexOf('\n.sim-dark {'), CSS.indexOf('}', CSS.indexOf('\n.sim-dark {')))
    expect(block.length).toBeGreaterThan(20)
    expect(block).not.toMatch(/\bposition\s*:/)
  })

  it('«كيف يتوزّع التقدير»: نسب أجزاء البرنامج نفسها (نفس أجزاء التفصيل)، والكلمات الجديدة بلا «تشطيب كامل»', () => {
    // التصميم: الشريط (`est-bar`) والنسب (`est-lots`) من ركائز الحاسبة نفسها
    expect(WIZ).toContain('<div className="est-bar" data-e="bar" aria-hidden="true">')
    expect(WIZ).toContain('{pillars.map((p, i) => (')
    expect(WIZ).toContain('(<bdi dir="ltr">{share(p[main])} %</bdi>)')
    for (const dict of [ar, fr]) {
      const words = [dict.sim.presetsTitle, dict.sim.presetsHint, dict.sim.summaryTitle, dict.sim.summaryNote, dict.sim.splitTitle].join(' ')
      expect(words).not.toMatch(/تشطيب كامل|مفتاح في اليد|clé en main|finition complète/i)
    }
  })

  it('الكلمات الجديدة بالعربي وبالفرنسي', () => {
    for (const dict of [ar, fr]) {
      expect(dict.app.callUs).toBeTruthy()
      for (const key of ['presetsTitle', 'presetsHint', 'areaShort', 'areaExact', 'summaryTitle', 'summaryNote', 'splitTitle'] as const) {
        expect(dict.sim[key], key).toBeTruthy()
      }
    }
  })
})
