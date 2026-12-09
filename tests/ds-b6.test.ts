import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { renderEmail } from '@/lib/email-templates'

/**
 * التصميم، الدفعة 6 (07/12/2026، «اخدم على الصفحات الكلّ اللي ما صمّمتهاش باش يوليو كيما الجديد»): الصفحات العمومية
 * اللي ما عندهاش تصميم من صاحب المشروع، صفحة «ما فمّاش أنترنت» والإيميلات — بلبنات التصميم، وبنفس السلوك.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const count = (s: string, needle: string) => s.split(needle).length - 1

describe('«ما لقيناهاش» و«ممنوع»', () => {
  it('بلبنات التصميم، والحساب يتعرف في المتصفّح (الصفحات العمومية تبقى مخبّية)', () => {
    // «ما لقيناهاش» بسيطة بلا تصاور (صاحب المشروع 09/12)؛ «ممنوع» تقعد شاشة «باب» (components/ds/v4/kit.tsx DoorScreen)
    const view = read('components/ds/v4/NotFoundV4.tsx')
    expect(read('components/ds/v4/kit.tsx')).toContain('<div className="ds">')
    expect(view).toContain('<div className="ds">')
    expect(view).not.toContain('<DoorScreen')
    expect(view).toContain('<AccountLoader locale={locale} />')
    expect(view).toContain('id="introuvable-home"')
    expect(view).toContain('id="introuvable-contact"')
    expect(view).toContain('<BackArrow label={x.back} signedIn={signedIn} />')
    const forbidden = read('app/[locale]/interdit/page.tsx')
    expect(forbidden).toContain('<DoorScreen')
    expect(forbidden).toContain('export const metadata = NOINDEX')
    expect(forbidden).not.toMatch(/getSession|cookies\(|headers\(/)
    const actions = read('components/ds/b6/ForbiddenActions.tsx')
    expect(actions).toContain('id="interdit-home" href={user.home}')
    expect(actions).toContain('<span className="acct-visitor contents">')
  })
})

describe('«نزّل تطبيق اللَّبنة»', () => {
  it('مخبّية، والأندرويد بالـAPK، والآيفون بخطوات Safari', () => {
    const page = read('app/[locale]/application/page.tsx')
    expect(page).toContain('export const revalidate = 300')
    // V4: الواجهة الغامقة بالتصويرة تحت الرأس الشفّاف، والزرّ الوحيد يعرف التليفون (components/ds/v4/InstallV4.tsx)
    expect(page).toContain('<PublicHeader locale={locale} t={t} path="/application" overlay />')
    expect(page).toContain('<InstallMain texts={i} v4={v4} />')
    const install = read('components/ds/v4/InstallV4.tsx')
    expect(install).toContain("} else if (device === 'android') {")
    expect(install).toContain('<a id="install-apk" href={APK_PATH} download="allabina.apk"')
    expect(install).toContain('<Steps steps={texts.iosSteps} />')
    expect(install).toContain('useInstallState()')
    // InstallApp يبقى كيما هو للنافذة والشريط؛ زدنا كان الكشف المشترك
    expect(read('components/InstallApp.tsx')).toContain('export function useInstallState()')
  })
})

describe('«مهني وتحبّ تخدم مع اللَّبنة؟»', () => {
  it('نفس الاستمارة ونفس العملية، والصفحة مخبّية', () => {
    const page = read('app/[locale]/professionnels/page.tsx')
    expect(page).toContain('export const revalidate = 300')
    expect(page).not.toMatch(/getSession|cookies\(|headers\(/)
    // V4: الحرف ولّاو هوما الاختيار (راديو craft)، والاختياري مطوي — نفس الأسامي ونفس الفعل
    expect(page).toContain('<form action={submitProApplicationAction} className="ax-form v4-pro-form">')
    expect(page).toContain('<input type="radio" name="craft" value={c} required={k === 0} />')
    for (const name of ['full_name', 'phone', 'craft_other', 'about', 'experience_years', 'governorate', 'cv', 'email']) expect(page).toContain(`name="${name}"`)
    expect(page).toContain('<input name="company_url" tabIndex={-1} autoComplete="off" />')
    expect(count(page, '<Turnstile />')).toBe(1)
    expect(page).toContain('<WhenParam name="envoye" value="1" otherwise={form}>')
  })
})

describe('«مشروعك» ورابط المشاركة', () => {
  // V4 (07/12/2026): لوحة جديدة components/ds/v4/BoardV4.tsx (DsBoard تنحّات)
  const board = read('components/ds/v4/BoardV4.tsx')

  it('كلّ مبلغ وتحته حروفه', () => {
    expect(count(board, '<AmountWords ')).toBe(count(board, 'formatMoney('))
  })

  it('الزائر ينحّي ويبدّل ويختار؛ رابط المشاركة للقراءة وحدها', () => {
    expect(board).toMatch(/\{visitor && \(\s*<form action=\{unpickArticleAction\} className="v4-pick-x">/)
    expect(board).toMatch(/\{visitor && \(\s*<Link\s+href=\{`\/\$\{locale\}\/choix\?categorie=\$\{l\.category_code\}`\}/)
    expect(board).toContain('{visitor && open.length > 0 && (')
    const shared = read('app/[locale]/projet/[token]/page.tsx')
    expect(shared).toContain('<BoardV4')
    expect(shared).not.toMatch(/\svisitor\b/)
    expect(read('app/[locale]/projet/page.tsx')).toContain('<BoardV4')
  })

  it('لوحة الفضاءات والإدارة (BoardView) ما تبدّلتش', () => {
    expect(read('components/BoardView.tsx')).toContain('export default function BoardView({')
  })
})

describe('«العروض السكنية»', () => {
  it('مخبّية، و«يهمّني» يتبدّل في المتصفّح كيما كان في الخادم', () => {
    const page = read('app/[locale]/offres/page.tsx')
    expect(page).toContain('export const revalidate = 300')
    expect(page).not.toMatch(/getSession|session/)
    const interest = read('components/ds/b6/OfferInterest.tsx')
    // حساب إدارة ولّا شريك: بلا زرّ؛ الحريف: المطلب ديراكت؛ الزائر: الدخول ثمّ المطلب
    expect(interest).toContain('if (user && !user.citizen) return null')
    expect(interest).toContain('href={user?.citizen ? depositHref : visitorHref}')
  })
})

describe('صفحة «ما فمّاش أنترنت»', () => {
  it('كلّ شيء فيها: حتّى طلب للخارج', () => {
    const offline = read('public/offline.html')
    expect(offline).not.toMatch(/\s(src|href)="(?!data:)|url\((?!#)|@import/)
    expect(offline).toContain("addEventListener('online'")
    expect(read('public/sw.js')).toContain("const CACHE = 'labina-offline-v4'")
  })
})

describe('الإيميلات', () => {
  const data = { company: 'Société Test', pack: 'Pack Vitrine', amountHt: 1142.4, amountVat: 217.056, amountTtc: 1359.456, withholdingRate: 1, withholding: 13.595, net: 1345.861 }

  it('ألوان التصميم، بلا صورة ولا svg (برامج البريد)', () => {
    const { html } = renderEmail('pack.subscribed', 'fr', data, 'https://www.allabina.site')
    expect(html).toContain('#14171A')
    expect(html).toContain('#F6C324')
    expect(html).not.toMatch(/#12313c|#e4af66|<svg|<img/i)
  })

  it('في HTML: تحت كلّ مبلغ حروفو؛ النصّ الخام ما تبدّلش', () => {
    const mail = renderEmail('pack.subscribed', 'fr', data, 'https://www.allabina.site')
    expect(mail.html).toContain('mille cent quarante-deux dinars et quatre cents millimes')
    expect(mail.html).toContain('mille trois cent quarante-cinq dinars et huit cent soixante et un millimes')
    expect(mail.text).not.toContain('mille cent quarante-deux')
  })
})


it('«ما لقيناهاش» تتحضّر مع كلّ صفحة: الورقة الخفيفة بلا CSS التصميم ولا الشريحة، والثقيل يتحمّل وقت يلزم', () => {
  // V4: نفس الطريقة، بالشاشة الجديدة
  expect(read('app/[locale]/not-found.tsx')).toContain("import NotFoundV4View, { type NotFoundV4Texts } from '@/components/ds/v4/NotFoundV4View'")
  const view = read('components/ds/v4/NotFoundV4View.tsx')
  expect(view).toContain("const NotFoundV4 = dynamic(() => import('@/components/ds/v4/NotFoundV4'))")
  expect(view).not.toMatch(/import '[^']+\.css'/)
  expect(view).not.toContain('components/ds/parts')
  expect(read('components/ds/v4/NotFoundV4.tsx')).toContain("import '@/styles/ds/style.css'")
})
