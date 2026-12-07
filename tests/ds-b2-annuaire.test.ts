import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { howManyHtml, monograms } from '@/components/ds/annuaire/words'

/**
 * «دليل الشركات» = annuaire.html متاع التصميم (07/12/2026، الدفعة 2، «use every design I made exactly… a full
 * remake»): نفس الأقسام والكلاسات والحركة (annuaire.js)، بالشركات الحقيقية من الإدارة، والصفحة مخبّية.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const PAGE = read('app/[locale]/annuaire/page.tsx')
const LIVE = read('components/ds/annuaire/AnnuaireFilter.tsx')
const CSS = read('styles/ds-b2/annuaire.css')

describe('«دليل الشركات» كيما التصميم', () => {
  it('الغلاف والـCSS متاع التصميم، والأقسام الثلاثة بترتيبها', () => {
    expect(PAGE).toContain('<div className="ds ds-c-annuaire">')
    expect(PAGE).toContain("import '@/styles/ds/annuaire.css'")
    expect(PAGE).toContain("import '@/styles/ds-b2/annuaire.css'")
    expect(PAGE).toContain('<main id="main" className="an">')
    expect(PAGE).toContain('<PublicHeader locale={locale} t={t} path="/annuaire" overlay solid />')
    const order = ['<section className="an-hero"', '<section className="an-body" aria-labelledby="an-list-title" id="annuaire-list">', '<section className="an-join" id="annuaire-join"'].map((s) => PAGE.indexOf(s))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    for (const s of ['className="an-facts"', 'className="an-how"', 'className="an-find"', 'id="an-wil"', 'className="an-cats"', 'className="an-count"', 'className="an-clear"', 'className="an-grid"', 'className="an-empty"', 'className="an-note"'])
      expect(PAGE).toContain(s)
    // البطاقة: المربّع بالحروف بلون الصنف، الصنف، الاسم، النشاط، البلاصة، «اطلب عبر اللّبنة»
    for (const s of ['className={`an-mono an-mono--${look.key}`}', 'className="an-tag"', 'className="an-name"', 'className="an-what"', 'className="an-loc"', 'className="an-ask"'])
      expect(PAGE).toContain(s)
  })

  it('صفحة مخبّية: بلا جلسة ولا كوكيز ولا عنوان في الخادم — الفرز من العنوان يتقرا في المتصفّح', () => {
    expect(PAGE).toContain('export const revalidate = 300')
    expect(PAGE).not.toMatch(/getSession|next\/headers|cookies\(\)|searchParams/)
    expect(LIVE).toContain("'use client'")
    expect(LIVE).toContain('const p = new URLSearchParams(window.location.search)')
    expect(LIVE).toContain("for (const p of ['cat', 'w', 'q'] as const)")
    expect(LIVE).toContain("window.history.replaceState(window.history.state, '', u)")
    // «/» من الكلافيي يمشي للبحث
    expect(LIVE).toContain("if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return")
  })

  it('المعطيات من بطاقة كلّ شركة في الإدارة: لا تليفون، لا سوم، والطلب عن طريق اللّبنة', () => {
    expect(PAGE).toContain('const [entries, governorates, hasiba] = await Promise.all([publicDirectoryEntries(), publicGovernorates(), publicHasiba()])')
    expect(PAGE).not.toMatch(/e\.phone|tel:/)
    expect(PAGE).toContain('waHref: companyWhatsappHref(ask),')
    expect(PAGE).toContain('<a className="an-ask" href={c.waHref} target="_blank" rel="noopener noreferrer"')
    // البحث بنفس الطيّ في الزوز (الاسم بالزوز لغات، النشاط، البلاصة، الصنف)
    expect(PAGE).toContain('s: fold([name, e.name, badge, wilaya, address, cat].filter(Boolean).join(\' \')),')
    expect(LIVE).toContain('const words = fold(S.q).split(/\\s+/).filter(Boolean)')
  })

  it('زدنا: «شريك» وصفحة الشركة، وجهات الحاسبة في قائمة الولاية', () => {
    expect(PAGE).toContain("partnerHref: e.partner_ref ? to(`/partenaires/${partnerSlug(e.partner_ref)}`) : null,")
    expect(PAGE).toContain('<Link className="ds-an-page" href={c.partnerHref}>')
    expect(PAGE).toContain('{c.partnerHref && <span className="ds-an-partner">{a.partner}</span>}')
    expect(PAGE).toContain('<option key={r.code} value={`r:${r.code}`}>')
    expect(LIVE).toContain("if (S.w.startsWith('r:')) return (c.dataset.reg ?? '').split(' ').includes(S.w.slice(2))")
  })

  it('أيقونات الأصناف موجودة، والفرنسي بالمرايا، و44 px للصبع', () => {
    for (const ic of ['addressbook', 'wall', 'faucet', 'door', 'compass', 'magnifier', 'phone', 'headset', 'shield']) expect(existsSync(`public/ds/icons/ai/${ic}.webp`), ic).toBe(true)
    expect(PAGE).toContain('const L = pick(locale)')
    expect(PAGE).toContain('const name = fr ? (e.name_fr ?? e.name) : e.name')
    // الأسهم في الفرنسي: قاعدة وحدة للموقع الكلّ (styles/ds-extra.css)، بلا قلب ثاني في الصفحة (يتقلبو مرّتين)
    expect(read('styles/ds-extra.css')).toContain("[dir='ltr'] :where(.ds) :not(.arrow-swap) > svg:has(> use[href$='#i-arrow']) { scale: -1 1; }")
    expect(CSS).not.toMatch(/\[dir='ltr'\][^{]*(arrow-swap|i-arrow|\.i)[^{]*\{ (scale|transform: (scaleX|translateX))/)
    expect(CSS).toMatch(/@media \(pointer: coarse\) \{[^}]*min-height: 44px;/)
    for (const line of CSS.split('\n').filter((l) => /^[^\s/@}*].*\{/.test(l))) expect(line, line).toContain(':where(.ds-c-annuaire)')
  })
})

describe('الكلمات: قدّاش شركة، والحروف في المربّع', () => {
  it('العدد بالعربي: وحدة، زوز، جمع حتّى 10، ومفرد من 11', () => {
    expect(howManyHtml(0, false)).toBe('حتّى شركة')
    expect(howManyHtml(1, false)).toBe('<b>شركة وحدة</b>')
    expect(howManyHtml(2, false)).toBe('<b>شركتين</b>')
    expect(howManyHtml(7, false)).toBe('<b>7</b> شركات')
    expect(howManyHtml(33, false)).toBe('<b>33</b> شركة')
    expect(howManyHtml(0, true)).toBe('Aucune entreprise')
    expect(howManyHtml(1, true)).toBe('<b>1</b> entreprise')
    expect(howManyHtml(12, true)).toBe('<b>12</b> entreprises')
  })

  it('الحروف كيما التصميم: الكبار كيما هوما، كلمتين ← أوّل حرف من كلّ وحدة، وبلا تكرار', () => {
    expect(monograms(['CEC', 'SIKA Tunisie', 'GeoXpert', 'Ets JMAL', 'EL FOULADH', 'PANOBOIS (Meublatex)', 'SANIMED', 'COMAF'])).toEqual(['CEC', 'SIKA', 'GX', 'JM', 'EF', 'PB', 'SA', 'CO'])
    // نفس الحروف لشركة ثانية ← اللي بعدها
    const [a, b, c] = monograms(['SIREP Béton', 'Sud Béton', 'SYPHAX Beton'])
    expect(new Set([a, b, c]).size).toBe(3)
    // الاسم اللاتيني بين قوسين كي الاسم بالعربي
    expect(monograms(['شركة الأمان (Al Aman)'])).toEqual(['AA'])
    // بلا حروف لاتينية: أوّل حرف
    expect(monograms(['مقاولات الجنوب'])).toEqual(['م'])
  })
})
