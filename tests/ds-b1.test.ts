import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * نقل التصميم، الدفعة 1 (07/12/2026، «use every design I made exactly … a full remake»): كلّ صفحة مصمّمة ولّات صفحة
 * الموقع — نفس الأقسام والكلاسات والـCSS (styles/ds/<page>.css منقولة كيما هي)، المعطيات من القاعدة، والنماذج للأفعال
 * اللي كانت. هنا نحرسو: الغلاف والـCSS متاع كلّ صفحة، السرعة (الصفحات المخبّية ما تقراش الجلسة)، الحروف تحت المبالغ،
 * والحاجات اللي زدناها على التصميم باش ما يضيع شيء كان الموقع يعملو.
 */
const read = (file: string) => readFileSync(file, 'utf8')
const count = (source: string, needle: string) => source.split(needle).length - 1

const PAGES: [string, string, string[]][] = [
  ['app/[locale]/commencer/commencer-view.tsx', 'className="ds ds-c-start ds-c-wizard"', ['start.css', 'wizard.css']],
  ['app/[locale]/simulateur/simulateur-view.tsx', 'className="ds ds-c-start ds-c-wizard"', ['start.css', 'wizard.css']],
  ['app/[locale]/choix/choix-view.tsx', 'className="ds ds-c-choix"', ['choix.css']],
  ['app/[locale]/choix/[ref]/page.tsx', 'className="ds ds-c-catalogue"', ['catalogue.css']],
  ['app/[locale]/choix/[ref]/devis/quote-view.tsx', 'className="ds ds-c-start ds-c-wizard"', ['start.css', 'wizard.css']],
  ['app/[locale]/modeles/models-list.tsx', 'className="ds ds-c-modeles ds-c-picker"', ['modeles.css', 'picker.css']],
]

describe('كلّ صفحة بغلاف التصميم والـCSS متاعو', () => {
  it.each(PAGES)('%s', (file, wrapper, sheets) => {
    const src = read(file)
    expect(src).toContain(wrapper)
    for (const sheet of sheets) expect(src, sheet).toContain(`import '@/styles/ds/${sheet}'`)
    // الرأس الطافي متاع التصميم (overlay)، والـCSS القديم (Tailwind الصفحة) راح
    expect(src).toMatch(/<PublicHeader [^>]*overlay/)
    expect(src).not.toContain('min-h-dvh bg-canvas')
  })

  it('ملفّات التصميم منقولة كيما هي، والزايد في ds-extra.css وحدو', () => {
    for (const sheet of ['choix', 'catalogue', 'wizard', 'start', 'modeles']) expect(read(`styles/ds/${sheet}.css`), sheet).toContain('منقول كيما هو من التصميم')
    const extra = read('styles/ds-extra.css')
    for (const scope of [':where(.ds-c-choix)', ':where(.ds-c-catalogue)', ':where(.ds-c-wizard)']) expect(extra, scope).toContain(scope)
    // الفرنساوي: الكلام أطول — يتقسم في نفس شكل التصميم
    expect(extra).toContain("[dir='ltr'] :where(.ds-c-choix) .ch-acts { flex-direction: column;")
    expect(extra).toContain("[dir='ltr'] :where(.ds-c-catalogue) .ds-art-card .ch-qv-acts > * { flex: 1 1 100%; }")
  })

  it('القائمة المنسدلة بسهم التصميم ما تاخذش سهم ثاني من globals.css', () => {
    // globals.css يرسم سهم كخلفية على كلّ select بخصوصيّة أعلى من :where متاع التصميم؛ الكاتالوج والشركاء
    // والمعماريين والمحاكي عندهم svg «chev» جنب الـselect — كان يطلع سهمين.
    expect(read('app/globals.css')).toContain('select:not([multiple]):not([size]) {')
    expect(read('styles/ds-extra.css')).toContain(".ds select:not([multiple]):not([size]):has(~ svg[class*='chev']) { background-image: none; }")
  })
})

describe('السرعة: الصفحات المخبّية ما تقراش الجلسة', () => {
  it('صفحة القطعة والديفي الفارغ وفروز الكاتالوج والمحاكي مخبّيين', () => {
    for (const file of ['app/[locale]/choix/[ref]/page.tsx', 'app/[locale]/choix/[ref]/devis/page.tsx', 'app/[locale]/choix/f/[key]/page.tsx', 'app/[locale]/simulateur/k/[kind]/page.tsx', 'app/[locale]/simulateur/r/[key]/page.tsx']) {
      const src = read(file)
      expect(src, file).toContain('export const revalidate = 300')
      expect(src, file).toMatch(/export (async )?function generateStaticParams/)
      expect(src, file).not.toContain('getSession(')
      expect(src, file).not.toMatch(/\bcookies\(\)|\bheaders\(\)/)
    }
    // الكاتالوج: الجلسة والسلّة في ./filtre برك (personal)
    const choix = read('app/[locale]/choix/choix-view.tsx')
    expect(choix).toContain('personal ? getSession() : undefined')
    expect(choix).toContain('!personal ? Promise.resolve(new Set<string>())')
  })

  it('الجافاسكريبت في الكاتالوج: حبّة الترتيب و«مشروعي» برك، وزرّ القطعة يعرف الحساب في المتصفّح', () => {
    const client = read('components/ds/choix/ChoixClient.tsx')
    expect(client.startsWith("'use client'")).toBe(true)
    expect(client.match(/export function \w+/g)).toEqual(['export function SortBar', 'export function Tray'])
    const add = read('components/ds/choix/ArticleAdd.tsx')
    expect(add.startsWith("'use client'")).toBe(true)
    expect(add).toContain('useHeaderAccount()')
    expect(add).toContain('usePicks()')
    // صفحة القطعة بلا ArticlePick القديم: زرّ وحيد
    expect(read('components/PublicPicks.tsx')).not.toContain('export function ArticlePick')
  })
})

describe('كلّ مبلغ وتحتو حروفو (21/11/2026)', () => {
  // المبالغ بلا حروف وسببها: حبّة «مشروعي» الطايرة في الكاتالوج (نفس المجموع في الورقة بحروفو)
  const WITHOUT: Record<string, number> = { 'app/[locale]/choix/choix-view.tsx': 1 }
  it.each(['app/[locale]/choix/choix-view.tsx', 'app/[locale]/choix/[ref]/page.tsx', 'app/[locale]/choix/[ref]/devis/quote-view.tsx'])('%s', (file) => {
    const src = read(file)
    const amounts = count(src, 'fmt(') + count(src, '<Dt ')
    expect(count(src, '<Words '), file).toBeGreaterThanOrEqual(amounts - (WITHOUT[file] ?? 0))
    // الرقم يتقرا من اليسار حتّى في العربي (8 900,000 ما يتقلبش)
    expect(src).not.toContain('<bdi>{fmt(')
  })
})

describe('ما يضيع شيء كان الموقع يعملو', () => {
  it('الكاتالوج: «زيد لمشروعي» يزيد ولّا ينحّي ويرجع لنفس الصفحة', () => {
    const choix = read('app/[locale]/choix/choix-view.tsx')
    // without a page change (09/12/2026): the toggle and the tray's ✕ (components/ds/choix/PickToggle.tsx), still forms
    expect(choix).toContain('<PickToggle locale={locale} articleId={a.article_id} back={here}')
    expect(count(choix, 'back={here}')).toBe(2)
    expect(read('components/ds/choix/PickToggle.tsx')).toContain('action={on ? unpickArticleAction : pickArticleAction}')
    // الزائر والحريف: الحذف يرجع لـ`back` (وبلاش ← «مشروعك»/لوحته كيف قبل)
    expect(read('lib/actions/basket.ts')).toContain('const page = backTo(form, locale)')
    expect(read('lib/actions/board.ts')).toContain("redirect(withFlash(backTo(form, locale), 'ok', 'choice_removed'))")
  })

  it('الكاتالوج: مشروعه في المسار، «ابعث مطلبك»، الشركة المفتوحة وصفحتها، ومجموعاتها', () => {
    const choix = read('app/[locale]/choix/choix-view.tsx')
    for (const id of ['id="journey-project"', 'id="journey-start"', 'id="journey-send"', 'id="catalogue-brand"', 'id="active-filters"', 'id="catalogue-more"']) expect(choix, id).toContain(id)
    // «مشروعي»: الحبّة والورقة (components/ds/choix/ChoixClient.tsx) كي يكون فمّا اختيار
    expect(choix).toContain('{picks.length > 0 && (')
    expect(read('components/ds/choix/ChoixClient.tsx')).toContain('id="catalogue-basket"')
    expect(choix).toContain('byFamily(shown)')
    expect(choix).toContain('{info?.verified && verified}')
  })

  it('صفحة القطعة: كلّ التصاور، قبل/بعد، الشركة وكاتالوجها، و«قطع أخرى»', () => {
    const article = read('app/[locale]/choix/[ref]/page.tsx')
    for (const id of ['id="article-photos"', 'id="article-thumbs"', 'id="article-neighbours"', 'id="article-company"', 'id="article-actions"', 'id="article-others"', 'id="article-quote"']) expect(article, id).toContain(id)
    expect(article).toContain('<ArticleAddNote ')
  })

  it('«اطلب ديفي»: نفس الفعل والخانات، والتعمير من الحساب', () => {
    const quote = read('app/[locale]/choix/[ref]/devis/quote-view.tsx')
    expect(quote).toContain('<form action={requestQuoteAction} className="send-form" id="quote-form">')
    for (const name of ['name="full_name"', 'name="phone"', 'name="email"', 'name="message"', 'name="company_url"']) expect(quote, name).toContain(name)
    expect(quote).toContain('<Turnstile />')
    expect(quote).toContain("{session === undefined && <PrefillFromAccount fields={{ 'quote-name': 'fullName', 'quote-email': 'email' }} />}")
  })
})
