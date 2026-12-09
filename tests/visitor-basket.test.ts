import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BASKET_MAX, addToBasket, decodeBasket, encodeBasket, removeFromBasket } from '@/lib/basket'

/**
 * الاختيار بلا حساب (صاحب المشروع، 23/11/2026): «ندخل، ننزل عليه، نعرفو، أمّا ما نجمش نختار … كيف
 * يختار الواحد يتحوّل في الباني نتاعو، وكيف يمشي للمشروع يلقى الباني نتاعو فيه».
 * الزائر يختار والقطع تُحفظ في متصفّحه؛ حين يعمل حسابه تدخل لوحته. هذه الاختبارات تحرس القاعدتين:
 * لا ثمن يأتي من المتصفّح، ولا عملية عمومية تمسّ غير كعكة صاحبها.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`

describe('باني الزائر: معرّفات القطع وحدها', () => {
  it('يُقرأ كما كُتب، بترتيب الاختيار وبلا تكرار', () => {
    expect(decodeBasket(encodeBasket([A, B]))).toEqual([A, B])
    expect(decodeBasket(`${A}.${A}.${B}`)).toEqual([A, B])
    expect(decodeBasket(A.toUpperCase())).toEqual([A])
  })

  it('ما لا يُفهم يُهمل: لا ثمن ولا كمّية ولا نصّ يدخل', () => {
    expect(decodeBasket(null)).toEqual([])
    expect(decodeBasket('')).toEqual([])
    expect(decodeBasket(`${A}.price=1.<script>.${B}`)).toEqual([A, B])
    expect(decodeBasket('x'.repeat(BASKET_MAX * 37 + 1))).toEqual([])
  })

  it('يضيف وينزع، ولا يتعدّى حدّه', () => {
    expect(addToBasket([A], B)).toEqual({ ids: [A, B], full: false })
    expect(addToBasket([A], A)).toEqual({ ids: [A], full: false })
    expect(addToBasket([A], 'not-an-id')).toEqual({ ids: [A], full: false })
    expect(removeFromBasket([A, B], A)).toEqual([B])
    const many = Array.from({ length: BASKET_MAX }, (_, i) => id(i))
    expect(addToBasket(many, A)).toEqual({ ids: many, full: true })
    expect(decodeBasket(encodeBasket(many)).length).toBe(BASKET_MAX)
    // كعكة أطول من حدّها ليست من عندنا: تُهمل كلّها
    expect(decodeBasket(encodeBasket([...many, A]))).toEqual([])
  })
})

describe('«اختار» لكلّ من يدخل: حريف، زائر، وغيرهما يُقال له لماذا', () => {
  const actions = read('lib/actions/basket.ts')
  const pick = actions.slice(actions.indexOf('export async function pickArticleAction'), actions.indexOf('export async function unpickArticleAction'))
  // the pick itself lives in lib/pick.ts (09/12/2026): the same for the form and for the button that stays on the page
  const core = read('lib/pick.ts')
  const visitor = core.slice(core.indexOf('export async function pickForVisitor'), core.indexOf('export async function unpickForVisitor'))
  const toggle = actions.slice(actions.indexOf('export async function togglePickAction'))

  it('الحريف إلى لوحته كما كان؛ الإدارة والشريك يُرَدّان قبل أيّ كتابة', () => {
    expect(pick.includes("if (session?.citizenId) return chooseArticleAction(form)")).toBe(true)
    expect(pick.includes("if (session) redirect(withFlash(back, 'err', 'choice_client_only'))")).toBe(true)
    expect(pick.indexOf('choice_client_only')).toBeLessThan(pick.indexOf('pickForVisitor('))
    // without a page change: the same, a team account told why before anything is written
    expect(toggle.indexOf("return { ok: false, err: 'choice_client_only' }")).toBeGreaterThan(-1)
    expect(toggle.indexOf("return { ok: false, err: 'choice_client_only' }")).toBeLessThan(toggle.indexOf('pickForVisitor('))
  })

  it('القطعة تُفحص في الكاتالوج المنشور قبل أن تُحفظ، ولا ثمن ولا كمّية يُقرآن من النموذج', () => {
    expect(visitor.indexOf('getCatalogueByIds([articleId])')).toBeGreaterThan(-1)
    expect(visitor.indexOf('getCatalogueByIds([articleId])')).toBeLessThan(visitor.indexOf('writeBasket('))
    expect(core).toMatch(/^import 'server-only'/m)
    expect(/price|quantity/.test(actions)).toBe(false)
    // لا قاعدة تُكتب من هنا: الكعكة وحدها
    expect(/sb\(\)|from\('/.test(actions)).toBe(false)
  })

  it('الرجوع إلى صفحة من صفحاتنا وحدها', () => {
    expect(actions.includes('^/${locale}/(projet|choix|partenaires|architectes|modeles)(/[a-z0-9-]+)?([?][a-z0-9=&_-]*)?$')).toBe(true)
  })

  it('الكعكة تُقرأ في الخادم وحده', () => {
    const cookie = read('lib/visitor-basket.ts')
    expect(cookie).toMatch(/^import 'server-only'/m)
    expect(cookie.includes('httpOnly: true')).toBe(true)
    expect(cookie.includes("sameSite: 'lax'")).toBe(true)
  })
})

describe('ما اختاره زائراً يدخل لوحته حين يعمل حسابه', () => {
  const draft = read('lib/board-draft.ts')

  it('فتح اللوحة والدخول إليها خارج ملفّات العمليات: لا يناديهما متصفّح بمعرّف حريف', () => {
    expect(draft).toMatch(/^import 'server-only'/m)
    expect(/^'use server'/m.test(draft)).toBe(false)
    for (const f of ['lib/actions/board.ts', 'lib/actions/basket.ts', 'lib/actions/auth.ts', 'lib/actions/citizen-portal.ts']) {
      expect(/export (async )?function (ensureDraft|adoptVisitorBasket)/.test(read(f)), f).toBe(false)
    }
  })

  it('القطع من الكاتالوج المنشور، والموجود في لوحته لا يُبدَّل، ثمّ تُمحى الكعكة', () => {
    const adopt = draft.slice(draft.indexOf('export async function adoptVisitorBasket'))
    expect(adopt.includes('getCatalogueByIds(ids)')).toBe(true)
    expect(adopt.includes("{ onConflict: 'project_id,article_id', ignoreDuplicates: true }")).toBe(true)
    expect(adopt.indexOf('upsert(')).toBeLessThan(adopt.indexOf('clearBasket()'))
  })

  it('التسجيل والدخول يدخلانه', () => {
    const signup = read('lib/actions/citizen-portal.ts')
    expect(signup.includes('await adoptVisitorBasket(citizen.id)')).toBe(true)
    expect(signup.indexOf('await adoptVisitorBasket(citizen.id)')).toBeLessThan(signup.indexOf("redirect(withFlash(citizenNext(str(form, 'next'), locale), 'ok', 'welcome'))"))
    const login = read('lib/actions/auth.ts')
    expect(login.includes("if (profile.kind === 'citizen') {")).toBe(true)
    expect(login.includes('await adoptVisitorBasket(citizen.id as string)')).toBe(true)
  })
})

describe('الواجهة', () => {
  it('صفحة القطعة والقائمة: زرّ واحد للحريف والزائر، وكلمة لغيرهما', () => {
    const article = read('app/[locale]/choix/[ref]/page.tsx')
    // الصفحة مخبّية (04/12/2026): الزرّ يتعرف في المتصفّح (components/ds/choix/ArticleAdd.tsx، catalogue.html 07/12/2026)
    expect(article.includes('<ArticleAdd ')).toBe(true)
    expect(article.includes('staffNote: t.basket.staffNote')).toBe(true)
    const picks = read('components/ds/choix/ArticleAdd.tsx')
    // the catalogue's own button since 09/12/2026 (manager: «no add anywhere reloads»): a form without JS, in place with it
    expect(picks.includes('<PickToggle locale={locale} articleId={articleId} back={back} initialOn={on} needAccount={needAccount} texts={texts} big id="article-add" className="ds-art-add" />')).toBe(true)
    expect(read('components/ds/choix/PickToggle.tsx').includes('action={on ? unpickArticleAction : pickArticleAction}')).toBe(true)
    expect(article.includes('texts={pickTextsOf(t, locale)}')).toBe(true)
    // نفس usePicks متاع البطاقات (components/PublicPicks.tsx)
    expect(picks.includes("import { usePicks } from '@/components/PublicPicks'")).toBe(true)
    // الحساب اللي موش حريف: كلمة، والباقي (الحريف والزائر) يختار
    expect(picks.includes('if (user && !user.citizen) {')).toBe(true)
    expect(picks.includes('{labels.staffNote}')).toBe(true)
    // لم يعد الزائر يُرسَل إلى التسجيل ليختار
    expect(article.includes('c.loginToChoose')).toBe(false)
    const list = read('app/[locale]/choix/choix-view.tsx')
    // choix.html (07/12/2026): نفس الزرّ يزيد ولّا ينحّي (toggle)
    // without a page change (09/12/2026): components/ds/choix/PickToggle.tsx, still a form for a browser without JS
    expect(list.includes('<PickToggle locale={locale} articleId={a.article_id} back={here} initialOn={mine.has(a.article_id)}')).toBe(true)
    expect(read('components/ds/choix/PickToggle.tsx').includes('action={on ? unpickArticleAction : pickArticleAction}')).toBe(true)
    expect(list.includes("const canPick = !session || !!session.citizenId")).toBe(true)
  })

  it('«ابعث مطلبك» في شريط الكاتالوج: زائرٌ اختار قطعاً يصل بلوحته، لا بشاشة التقدير التي تتجاهلها', () => {
    const list = read('app/[locale]/choix/choix-view.tsx')
    expect(list.includes("const boardSend = project?.work_kind === 'amenagement' ? `/${locale}/citoyen/projet` : `/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1`")).toBe(true)
    expect(list.includes('`/${locale}/citoyen/entrer?next=${encodeURIComponent(mine.size > 0 ? boardSend : sendTarget)}`')).toBe(true)
    // والحريف الذي له لوحة: نفس الطريق
    expect(/: draft\n\s+\? boardSend\n\s+: isCitizen/.test(list)).toBe(true)
  })

  it('«مشروعك» للزائر: الحريف يُرسَل إلى لوحته، والحساب يُطلب عند البعث وحده', () => {
    const page = read('app/[locale]/projet/page.tsx')
    expect(page.includes("if (session?.citizenId) redirect(`/${locale}/citoyen/projet`)")).toBe(true)
    expect(page.includes('visitor amenagement={shop}')).toBe(true)
    expect(page.includes('/citoyen/entrer?next=${encodeURIComponent(next)}')).toBe(true)
    expect(page.includes('robots: { index: false, follow: false }')).toBe(true)
  })

  it('الباني في رأس الصفحات للزائر كذلك', () => {
    // الحساب في الرأس (lib/header-account.ts): في الخادم، ولّا من /api/session للصفحات المخبّية (04/12/2026)
    const account = read('lib/header-account.ts')
    expect(account.includes('const visitorBasket = session ? 0 : (await readBasket()).length')).toBe(true)
    expect(account.includes("basketHref: session ? '/citoyen/projet' : '/projet',")).toBe(true)
  })

  it('النصوص بالعربية والفرنسية', () => {
    for (const f of ['lib/i18n/ar.ts', 'lib/i18n/fr.ts']) {
      const src = read(f)
      for (const key of ['basket: {', 'choice_client_only:', 'basket_full:', 'staffNote:', 'noAccountNote:']) expect(src.includes(key), `${f}: ${key}`).toBe(true)
    }
  })
})
