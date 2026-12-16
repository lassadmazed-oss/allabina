import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CARTE_TEXT } from '@/lib/i18n/carte'

/**
 * «بطاقة اللّبنة»: الرسمة الجديدة (Saif 11/12/2026، «can you take this design exactly of the card», صورتين): أسود،
 * لوحات بالمايل وخطّ ذهبي، الشعار ذهبي، إطار «بطاقة امتيازات»، الاسم بالأبيض، الرقم والتاريخ (العنوان ذهبي)، رمز QR في
 * مربّع أبيض بحاشية ذهبية. نفس الرسمة في «بطاقتي»، الإدارة، ورقة الطباعة، صفحة البطاقة والصفحة الأولى.
 */
const root = join(__dirname, '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const FACE = read('components/carte/CardFace.tsx')
const CSS = read('styles/carte-face.css')

describe('the card face like his picture', () => {
  it('every face draws the same art, the gold mark and the «Carte avantages» frame', () => {
    // CardPromoBack: the home card's back with the QR (Saif 16/12/2026)
    for (const face of ['CardFront', 'CardPreview', 'CardPromo', 'CardPromoBack', 'CardBack']) expect(FACE).toContain(`export function ${face}(`)
    expect(FACE.match(/<CardArt id=\{id\}/g)?.length).toBe(5)
    expect(FACE.match(/<Top locale=\{locale\} id=\{id\} \/>/g)?.length).toBe(5)
    expect(FACE).toContain('<span className="bqf-pill">{c.face.kind}</span>')
    // the official mark (circle in the middle), in metallic gold — not the old flat LogoMark
    expect(FACE).toContain("const MARK = 'M44.86 17A22 22 0 1 0 44.86 31H36.7A14.5 14.5 0 1 1 36.7 17Z'")
    expect(FACE).not.toContain('import { LogoMark')
  })

  it('the front: the gold line comes down from the top (second picture); the back: it rises from the bottom (first)', () => {
    expect(FACE).toContain('const bar = rise ? { x1: 592, y1: 540, x2: 856, y2: 246 } : { x1: 402, y1: 0, x2: 724, y2: 300 }')
    expect(FACE).toContain('<CardArt id={id} rise />')
    // the art keeps the card's own ratio, so it never stretches
    expect(FACE).toContain('viewBox="0 0 856 540" preserveAspectRatio="none"')
  })

  it('labels in gold, values in white; the date isolated so it never flips', () => {
    expect(CSS).toMatch(/\.bqf-meta dt \{[^}]*color: var\(--bqf-gold\);/)
    expect(FACE).toContain('<dd>{ltr(validUntil)}</dd>')
    expect(FACE).toContain('<dd>{ltr(number)}</dd>')
  })

  it('the QR sits in a white square with a gold border', () => {
    expect(FACE).toContain('<span className="bqf-qr">\n            <QrCode value={qr} label={c.face.scan} />')
    expect(CSS).toMatch(/\.bqf-qr \{[^}]*border: 0\.55cqw solid var\(--bqf-gold\);[^}]*background: #fff;/)
  })

  it('in Arabic the card turns like a mirror (the art follows the page), and it prints with its colours', () => {
    expect(CSS).toContain("[dir='rtl'] .bqf-art {\n  transform: scaleX(-1);\n}")
    expect(CSS).toContain('print-color-adjust: exact;')
    expect(CSS).toContain('aspect-ratio: 85.6 / 54')
  })

  it('«بطاقة امتيازات» in both languages', () => {
    expect(CARTE_TEXT.ar.face.kind).toBe('بطاقة امتيازات')
    expect(CARTE_TEXT.fr.face.kind).toBe('Carte avantages')
  })
})

describe('the same card on the public pages', () => {
  it('the card page and the home section use CardPromo, the old drawn card is gone', () => {
    const page = read('app/[locale]/carte-labina/page.tsx')
    const home = read('components/ds/home/HomeCarte.tsx')
    expect(page).toContain('<CardPromo locale={locale} valid={fillText(c.pub.mockValid, { n: CARD_MONTHS })} id="bq-card-gold" />')
    expect(home).toContain('className="hc-promo"')
    for (const f of [page, home, read('styles/ds-carte.css')]) expect(f).not.toContain('bq-card-chip')
  })

  it('the home card has its own class (hc-card is the calculator form)', () => {
    const css = read('styles/v4/home-carte.css')
    expect(css).not.toContain(':where(.ds) .hc-card {')
    expect(css).toContain(':where(.ds) .bqf.hc-promo {')
  })
})
