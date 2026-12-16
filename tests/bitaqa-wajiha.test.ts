import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cardOfferSummary } from '@/lib/carte'
import { CARTE_TEXT } from '@/lib/i18n/carte'

/**
 * «بطاقة اللّبنة» — الواجهة (Saif 11/12/2026, «باهي ابدا بالخطّة»):
 * - «بطاقتي»: تصميم جديد بلا بطاقة، و«اطلب البطاقة» و«شوف الشركاء والتخفيضات» يحلّو نوافذ في نفس الفضاء؛
 * - الصفحة الأولى: قسم «بطاقة اللّبنة» بعد «قصص النجاح»، و«اعرف أكثر» ← /carte-labina؛
 * - /carte-labina: الصفحة اللي تشرح كلّ شي (4 خطوات، شنوّة تربح، الشركاء، أسئلة، طلب في الآخر).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MINE = read('app/[locale]/citoyen/(espace)/carte/page.tsx')
const HOME = read('app/[locale]/page.tsx')
const HOME_CARTE = read('components/ds/home/HomeCarte.tsx')
const PUBLIC = read('app/[locale]/carte-labina/page.tsx')
const ACTIONS = read('lib/actions/carte.ts')
const LIST = read('components/carte/CardPartnersList.tsx')

describe('«بطاقتي»: the two buttons open windows in the same space', () => {
  it('both buttons are SheetOpen, and both windows are on the page', () => {
    expect(MINE).toMatch(/<SheetOpen target=\{ASK_SHEET\}/)
    expect(MINE).toMatch(/<SheetOpen target=\{PARTNERS_SHEET\}/)
    expect(MINE).toMatch(/<Sheet id=\{ASK_SHEET\}/)
    expect(MINE).toMatch(/<Sheet id=\{PARTNERS_SHEET\}[^\n]*wide tall/)
  })
  it('no link sends him to another page for these two', () => {
    expect(MINE).not.toMatch(/carte-labina\/demande/)
    expect(MINE).not.toMatch(/carte-labina#bq-partners/)
    expect(MINE).not.toMatch(/href=\{ask\}|href=\{partners\}/)
  })
  it('the request window sends the form here and comes back to «بطاقتي»', () => {
    expect(MINE).toMatch(/<form action=\{requestCardAction\}[^>]*>\s*<input type="hidden" name="locale" value=\{locale\} \/>\s*<input type="hidden" name="from" value="space" \/>/)
    expect(ACTIONS).toMatch(/const fromSpace = str\(form, 'from'\) === 'space'/)
    expect(ACTIONS).toMatch(/const page = fromSpace \? `\/\$\{locale\}\/citoyen\/carte` : `\/\$\{locale\}\/carte-labina\/demande`/)
  })
  it('the window can only be asked when there is no card (or a cancelled one) and no open request', () => {
    expect(MINE).toMatch(/const canAsk = \(!card \|\| state === 'cancelled'\) && !open/)
    expect(MINE).toMatch(/\{canAsk && \(\s*<Sheet id=\{ASK_SHEET\}/)
  })
  it('no card: his name on the card, no number yet, the price with its words', () => {
    expect(MINE).toMatch(/<CardPreview locale=\{locale\} name=\{me\?\.full_name \?\? ''\} note=\{m\.preview\} \/>/)
    expect(read('components/carte/CardFace.tsx')).toMatch(/ltr\('LB-•••••'\)/)
    const none = MINE.slice(MINE.indexOf('id="bq-mine-none"'))
    expect(none.slice(0, none.indexOf('</section>'))).toMatch(/<AmountWords amount=\{CARD_PRICE_TTC\}/)
  })
  it('the partners window: search, discount, no call link on an example partner', () => {
    expect(LIST).toMatch(/type="search"/)
    expect(MINE).toMatch(/phone: p\.phone && !p\.example \?/)
  })
})

describe('home: the card section', () => {
  it('right after «قصص النجاح» (which stays right under «شركاؤنا») and before «من فكرتك… إلى دارك»', () => {
    const nijah = HOME.indexOf('<HomeNijah ')
    const carte = HOME.indexOf('<HomeCarte ')
    expect(nijah).toBeGreaterThan(HOME.indexOf('<HomeShuraka '))
    expect(carte).toBeGreaterThan(nijah)
    expect(carte).toBeLessThan(HOME.indexOf('<HomeJourney '))
    // Saif 16/12/2026: كارطة «لبنة بلبنة» طلعت قبل «شركاؤنا»
    expect(HOME.indexOf('<HomeLbinaPromo ')).toBeLessThan(HOME.indexOf('<HomeShuraka '))
  })
  it('«اعرف أكثر» opens the page that explains the card; «نحبّ البطاقة» the request', () => {
    expect(HOME_CARTE).toMatch(/const page = `\/\$\{locale\}\/carte-labina`/)
    expect(HOME_CARTE).toMatch(/<Link href=\{page\} className="btn btn-primary btn-lg" id="hc-more">/)
    expect(HOME_CARTE).toMatch(/href=\{`\$\{page\}\/demande`\}/)
    expect(HOME_CARTE).toMatch(/<AmountWords amount=\{CARD_PRICE_TTC\}/)
  })
  it('the figures only when there is a real partner', () => {
    expect(HOME_CARTE).toMatch(/\{count > 0 && \(/)
  })
})

describe('the partner count on the home', () => {
  it('examples do not count; the best discount among the real ones', () => {
    expect(cardOfferSummary([])).toEqual({ count: 0, best: 0 })
    expect(
      cardOfferSummary([
        { discount: 15, example: true },
        { discount: 10, example: false },
        { discount: 7.5, example: false },
      ]),
    ).toEqual({ count: 2, best: 10 })
  })
})

describe('/carte-labina: the page that explains everything', () => {
  it('steps, what you gain, partners, questions, and a request at the end', () => {
    const ids = ['id="bq-why"', 'id="bq-partners"', 'id="bq-faq"', 'id="bq-end"']
    for (const id of ids) expect(PUBLIC).toContain(id)
    const at = ids.map((id) => PUBLIC.indexOf(id))
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(PUBLIC).toContain('id="bq-want-end"')
    expect(PUBLIC).toMatch(/<details key=\{f\.q\} className="bq-faq-item"/)
  })
  it('the same partner list everywhere (lib/carte-partners.ts)', () => {
    expect(PUBLIC).toMatch(/const partners = await cardPartners\(locale\)/)
    expect(MINE).toMatch(/cardPartners\(locale\)/)
    expect(HOME).toMatch(/cardOfferSummary\(await cardPartners\(locale\)\)/)
  })
})

describe('texts', () => {
  const ar = CARTE_TEXT.ar
  const fr = CARTE_TEXT.fr
  it('Arabic and French have the same parts', () => {
    expect(fr.pub.steps.length).toBe(ar.pub.steps.length)
    expect(ar.pub.steps.length).toBe(4)
    expect(fr.pub.why.length).toBe(ar.pub.why.length)
    expect(fr.pub.faq.length).toBe(ar.pub.faq.length)
    expect(fr.home.points.length).toBe(ar.home.points.length)
    expect(fr.mine.perks.length).toBe(ar.mine.perks.length)
    expect(ar.mine.perks.length).toBe(3)
    expect(Object.keys(fr.home).sort()).toEqual(Object.keys(ar.home).sort())
  })
  it('Arabic counts are written with the plural form', () => {
    expect(ar.home.count).toMatch(/^\{n\} \{n\|[^|]+\|[^}]+\}/)
    expect(fr.home.count).toMatch(/^\{n\} \{n\|[^|]+\|[^}]+\}/)
  })
  it('no plain space inside a number', () => {
    const all = JSON.stringify([ar.pub, ar.home, ar.mine, fr.pub, fr.home, fr.mine])
    expect(all).not.toMatch(/\d \d{3}\b/)
  })
})
