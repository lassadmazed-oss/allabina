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
const HEADER = read('components/PublicHeader.tsx')
const CSS = read('app/globals.css')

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
    expect(SIM).toContain('<SimSummary')
    // الأمثلة («ابدأ من مثال») تعبّي النموذج برك: edit=1، والحساب كي يضغط
    expect(SIM).toContain("q.set('edit', '1')")
  })

  it('المساحة: الشريط والأمثلة يبدّلو الخانة اللي تتبعث (name="area")، والملخّص يتبعهم', () => {
    expect(AREA).toContain('name={name}')
    expect(SIM).toMatch(/<SimAreaInput[\s\S]*?name="area"/)
    expect(AREA).toContain("new Event('sim:change', { bubbles: true })")
    expect(SUMMARY).toContain("'sim:change'")
  })

  it('البطاقتين الفحميتين تقعدو ثابتين على الحاسوب: حتّى «position» على .sim-dark (كان يقتل lg:sticky)', () => {
    expect(SIM).toContain('id="sim-summary" className="sim-dark rounded-2xl p-5 sm:p-6 lg:sticky lg:top-24')
    expect(SIM).toContain('id="sim-result-card" className="sim-dark rounded-2xl p-5 sm:p-6 lg:sticky lg:top-24')
    const block = CSS.slice(CSS.indexOf('\n.sim-dark {'), CSS.indexOf('}', CSS.indexOf('\n.sim-dark {')))
    expect(block.length).toBeGreaterThan(20)
    expect(block).not.toMatch(/\bposition\s*:/)
  })

  it('«كيف يتوزّع التقدير»: نسب أجزاء البرنامج نفسها (نفس أجزاء التفصيل)، والكلمات الجديدة بلا «تشطيب كامل»', () => {
    expect(SIM).toContain('id="sim-split"')
    expect(SIM).toContain('splitParts.map(')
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
