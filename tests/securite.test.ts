import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EMAIL_MAX, isEmailAddress } from '@/lib/form'
import { tradeLocked } from '@/lib/partners'

/**
 * السيكيوريتي — الخمسة العاجلين (صاحب المشروع، 24/11/2026: «ادرس لي السيكيورتي … شنو نعملوا في الرزن»،
 * ثمّ «إيه، ابدا بالخمسة العاجلين»).
 */

const read = (p: string) => readFileSync(p, 'utf8')
const bodyOf = (file: string, name: string) => {
  const src = read(file)
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

describe('1. استرجاع كلمة السرّ: الإيميل اللي يتسجّل هو اللي وصلو الرمز', () => {
  const SQL = read('supabase/migrations/20261223090000_securite.sql')
  const CODES = read('lib/account-codes.ts')

  it('الرمز يتحفظ معه العنوان اللي مشالو', () => {
    expect(SQL).toContain('alter table account_codes add column if not exists sent_to text')
    expect(SQL).toContain('char_length(sent_to) <= 254')
    expect(CODES).toContain('created_by: actorId, sent_to: sentTo')
    expect(CODES).toContain('sentTo: row.claimed_sent_to ?? null')
    expect(read('lib/reset-flow.ts')).toContain("issueCode(citizen.id, 'reset', actorId, EMAIL_CODE_TTL_MINUTES, to)")
  })

  it('كي يستعمل الرمز: العنوان من الرمز، موش من طلب الاسترجاع', () => {
    const redeem = bodyOf('lib/actions/citizen-portal.ts', 'redeemCodeAction')
    expect(redeem).toContain('checked.sentTo && !sameEmail(citizen.email as string | null, checked.sentTo)')
    expect(redeem).not.toMatch(/from\('password_reset_requests'\)\.select\('email'\)/)
  })

  it('زرّ العون: العنوان اللي شافو، والجديد يحتاج تأكيد المكالمة، وما يتسجّلش وقت البعث', () => {
    const agent = bodyOf('lib/actions/citizens.ts', 'emailResetCodeAction')
    expect(agent).toContain("const to = normalizeEmail(str(form, 'email'))")
    expect(agent).toContain("'reset_email_changed'")
    expect(agent).toContain("form.get('confirmed') !== 'on'")
    expect(agent).not.toContain("from('citizens').update({ email")
    const page = read('app/[locale]/admin/citoyens/[id]/page.tsx')
    expect(page).toContain('<input type="hidden" name="email" value={pendingReset.email} />')
    expect(page).toContain('name="confirmed" required')
  })

  it('النصوص بالعربية والفرنسية', () => {
    for (const f of ['lib/i18n/ar.ts', 'lib/i18n/fr.ts']) {
      const src = read(f)
      for (const key of ['resetConfirmCall:', 'reset_email_changed:', 'reset_confirm_call:', 'tradeLockedHint:']) expect(src.includes(key), `${f}: ${key}`).toBe(true)
    }
  })
})

describe('2. المهنة: الشريك يبدّلها ما دام حسابه في الانتظار، ومن بعد الفريق وحده', () => {
  it('مقفولة بعد القبول وبعد الإيقاف', () => {
    expect(tradeLocked('pending')).toBe(false)
    expect(tradeLocked('active')).toBe(true)
    expect(tradeLocked('suspended')).toBe(true)
    expect(tradeLocked(undefined)).toBe(true)
  })

  it('«واجهتي» تقرا المهنة من القاعدة قبل ما تكتب', () => {
    const save = bodyOf('lib/actions/partners.ts', 'savePartnerProfileAction')
    expect(save).toContain("select('trade, status').eq('id', session.supplierId)")
    expect(save).toContain("tradeLocked(current.status as string) ? (current.trade as string) : tradeForKind(str(form, 'trade'), str(form, 'category'), current.trade as string)")
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')).toContain('tradeLocked(supplier?.status as string | undefined) ?')
  })
})

describe('3. الإيميل: الحدّ قبل النمط', () => {
  it('254 حرف على الأكثر', () => {
    expect(EMAIL_MAX).toBe(254)
    expect(isEmailAddress('client@example.tn')).toBe(true)
    expect(isEmailAddress(`${'a'.repeat(250)}@x.tn`)).toBe(false)
    expect(isEmailAddress('pas-un-email')).toBe(false)
  })

  it('نصّ طويل برشا يرجع في رمشة', () => {
    const evil = `a@${'.'.repeat(1_000_000)}@a`
    const t = performance.now()
    expect(isEmailAddress(evil)).toBe(false)
    expect(performance.now() - t).toBeLessThan(50)
  })

  it('حتّى عملية ما عندها نمطها وحدها', () => {
    for (const f of readdirSync('lib/actions')) {
      const src = read(join('lib/actions', f))
      expect(src, f).not.toMatch(/const EMAIL = \//)
      expect(src, f).not.toMatch(/\bEMAIL\.test\(/)
    }
  })

  it('تسجيل الشريك: كلّ خانة بحدّها', () => {
    const signup = bodyOf('lib/actions/auth.ts', 'supplierSignupAction')
    expect(signup).toContain("company: field('company', 120)")
    expect(signup).toContain("email: field('email', EMAIL_MAX + 1).toLowerCase()")
  })
})

describe('4. الكوكي وحماية الصفحات', () => {
  it('كوكي الجلسة مخبّية على الجافاسكريبت، وما تمشيش كان على https في الإنتاج', () => {
    const src = read('lib/session-cookie.ts')
    expect(src).toContain('httpOnly: true')
    expect(src).toContain("secure: process.env.NODE_ENV === 'production'")
    expect(src).toContain("sameSite: 'lax'")
    for (const f of ['middleware.ts', 'lib/supabase.ts']) expect(read(f), f).toContain('cookieOptions: SESSION_COOKIE_OPTIONS')
  })

  it('CSP وحماية الإطار على الصفحات، وعارض PDF مسيّب', () => {
    const config = read('next.config.mjs')
    for (const rule of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'"]) expect(config).toContain(rule)
    expect(config).toContain("source: '/((?!api/).*)'")
    expect(config).toContain("{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }")
    expect(config).toContain("{ key: 'X-Content-Type-Options', value: 'nosniff' }")
    // عنوانين من برّا وبركة: Cloudflare Turnstile، وكان مفتاح الموقع موجود وقت البناء (24/11/2026)؛
    // ومربّعات خريطة «شركاء اللّبنة» (05/12/2026) — تصاور برك (img-src)، لا سكريبت ولا اتّصال؛
    // وخطّ Google للعروض التجارية في /presentations وحدها (06/12/2026، tests/presentations.test.ts يثبّت إنّو موش للموقع)
    expect(config.match(/https?:\/\/(?!localhost)[^\s'"`]+/g)).toEqual([
      'https://challenges.cloudflare.com',
      'https://tile.openstreetmap.org',
      'https://fonts.googleapis.com',
      'https://fonts.gstatic.com',
    ])
    expect(config).toContain(`"img-src 'self' data: blob: https://tile.openstreetmap.org"`)
    expect(config).toContain("const turnstile = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '').trim() ? ' https://challenges.cloudflare.com' : ''")
  })
})

describe('5. التذكير اليومي', () => {
  it('بلا سرّ في الإنتاج: يُرفض', () => {
    const route = read('app/api/cron/emails/route.ts')
    expect(route).toContain("if (!secret && process.env.NODE_ENV === 'production')")
    expect(route.indexOf("process.env.NODE_ENV === 'production'")).toBeLessThan(route.indexOf('runDailyEmails()'))
  })
})
