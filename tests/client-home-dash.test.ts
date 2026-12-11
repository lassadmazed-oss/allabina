import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { fillText } from '@/lib/format'

/**
 * «مشروعي» الجديدة (Saif 11/12/2026: «redesign this page … add more buttons make it more useful like a real mobile app …
 * the img is so bad», then «باهي ابدا بخطّة «مشروعي»»): the greeting and the card on a dark band, the projects (or «دارك
 * تبدا من هنا»), «وصول سريع» with eight 3D buttons, and the spaces. The models, the news and «كلّمنا» open a window.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const HOME = read('components/espaces/client/ProjectsHome.tsx')
const PAGE = read('app/[locale]/citoyen/(espace)/page.tsx')
const CSS = read('styles/v4/client-space.css')

describe('the top: greeting and card', () => {
  it('«صباح الخير» until noon in Tunis, then «مساء الخير», with his name', () => {
    expect(PAGE).toContain("timeZone: 'Africa/Tunis'")
    expect(PAGE).toContain('evening: tunisHour() >= 12,')
    expect(HOME).toContain('<small>{dash.evening ? d.evening : d.morning}</small>')
    expect(ar.v4espaces.cx.home.dash.morning).toBe('صباح الخير')
    expect(fr.v4espaces.cx.home.dash.evening).toBe('Bonsoir')
  })

  it('the card strip opens «بطاقتي»: valid until + saved, or «اطلب بطاقتك · 50 د.ت», the amount in words under it', () => {
    expect(HOME).toContain('<Link href={`${base}/carte`} className={`cxh-card${c ? \' is-on\' : \'\'}`} id="cxh-card"')
    expect(HOME).toContain('<AmountWords amount={CARD_PRICE_TTC} locale={locale} className="cxh-words" />')
    expect(HOME).toContain('<AmountWords amount={c.saved} locale={locale} className="cxh-words" />')
    // the saving is counted as on «بطاقتي» (confirmed purchases of all his cards)
    expect(PAGE).toContain('saved: savedTotal(uses) }')
  })
})

describe('«وصول سريع»', () => {
  it('eight buttons, each with a 3D icon', () => {
    for (const id of ['calc', 'models', 'choices', 'documents', 'card', 'news', 'settings', 'call']) expect(HOME).toContain(`{ id: '${id}', label: q.${id}`)
    expect(HOME).toContain('<Ai name={it.ai} size={34} />')
    expect(CSS).toMatch(/\.cxh-grid \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/)
  })

  it('the models, the news and «كلّمنا» open a window on the page; the rest are pages', () => {
    expect(HOME).toContain("{ id: 'models', label: q.models, ai: 'blueprint', sheet: MODELS_SHEET }")
    expect(HOME).toContain("{ id: 'news', label: q.news, ai: 'megaphone', sheet: NEWS_SHEET, count: dash.unread }")
    expect(HOME).toContain("{ id: 'call', label: q.call, ai: 'phone', sheet: CALL_SHEET, dark: true }")
    expect(HOME).toContain('<SheetOpen target={it.sheet} className={cls} id={`cxh-q-${it.id}`} label={label}>')
    for (const sheet of ['<ModelsSheet {...p} />', '<CallSheet {...p} />']) expect(HOME).toContain(sheet)
  })

  it('the news window is always there (the bell\'s «see all» still opens it by the address)', () => {
    expect(HOME).toContain('<NewsSheet locale={locale} t={t} news={p.news} page={base} space="client" byAddress={p.newsOpen} />')
    expect(read('components/espaces/HomeParts.tsx')).toContain("param={byAddress ? 'nouvelles' : undefined}")
  })

  it('«وثائقي» shows the red count of missing papers', () => {
    expect(HOME).toContain("{ id: 'documents', label: q.documents, ai: 'upload', href: `${base}/documents`, count: dash.missing, hot: true }")
  })
})

describe('the models window', () => {
  it('the newest published models: cover, title, m² and bedrooms, and a link to all of them', () => {
    expect(PAGE).toContain('firstModels(models, MODELS_SHOWN)')
    expect(HOME).toContain("<img {...fileImage(`/api/files/model/${m.cover}`, 'card', '(min-width: 760px) 200px, 45vw')} alt=\"\" loading=\"lazy\" decoding=\"async\" />")
    // the space reads the base, never the public cache (tests/vitesse)
    expect(PAGE).toContain('getPublishedModels(),')
    expect(HOME).toContain('href={`/${locale}/modeles`}')
  })

  it('the bedrooms are counted in each language', () => {
    expect(fillText(ar.v4espaces.cx.home.dash.models.rooms, { n: 4 })).toBe('4 بيوت')
    expect(fillText(ar.v4espaces.cx.home.dash.models.rooms, { n: 12 })).toBe('12 بيت')
    expect(fillText(fr.v4espaces.cx.home.dash.models.rooms, { n: 1 })).toBe('1 chambre')
    expect(fillText(fr.v4espaces.cx.home.dash.models.rooms, { n: 4 })).toBe('4 chambres')
  })
})

describe('the spaces and the computer', () => {
  it('the spaces only when he has more than one, the language always', () => {
    expect(PAGE).toContain('spaces: spaces.length > 1 ? spaces : null,')
    expect(HOME).toContain('<LangLink href={`/${other}/citoyen`} other={other} className="cxh-chip cxh-lang">')
  })

  it('on a computer: the band in two halves, projects | quick buttons, and the side bar keeps the spaces', () => {
    expect(CSS).toContain('.cxh-cols { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); align-items: start; gap: 18px; }')
    expect(CSS).toContain('  .cxh-spaces { display: none; }')
  })

  it('the same keys in both languages', () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v).map((x) => `${k}.${x}`) : [k]))
    expect(keys(fr.v4espaces.cx.home.dash)).toEqual(keys(ar.v4espaces.cx.home.dash))
  })
})
