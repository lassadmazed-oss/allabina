import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PHOTOS, photoFile, type PhotoName } from '@/components/ds/v4/photos'
import { HINT_COOKIE, SHORT_SESSION_COOKIE, hintOptions, isSessionCookie, sessionOnly, wantsShortSession } from '@/lib/ds/remember'
import { SESSION_COOKIE_OPTIONS } from '@/lib/session-cookie'

/**
 * V4، المسار 1 (الصفحات العمومية): اللي لازم يقعد صحيح في كلّ صفحة تتعاود تتبنى.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const form = (entries: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(entries)) f.set(k, v)
  return f
}

describe('«خلّيني داخل في الجهاز هذا» (الدخول)', () => {
  it('محلولة = تقعد كيما قبل؛ منحّية = جلسة المتصفّح برك', () => {
    expect(wantsShortSession(form({ remember_shown: '1', remember: 'on' }))).toBe(false)
    expect(wantsShortSession(form({ remember_shown: '1' }))).toBe(true)
    // فورمولار قديم (بلا الخانة): ما يتبدّل شيء
    expect(wantsShortSession(form({}))).toBe(false)
  })

  it('كعكة الجلسة وقطعها، وبلا مدّة', () => {
    expect(isSessionCookie('labina-session')).toBe(true)
    expect(isSessionCookie('labina-session.0')).toBe(true)
    expect(isSessionCookie('labina-session-x')).toBe(false)
    expect(isSessionCookie(SHORT_SESSION_COOKIE)).toBe(false)
    const { name: _n, ...base } = SESSION_COOKIE_OPTIONS
    const out = sessionOnly({ ...base, maxAge: 400 * 86400, expires: new Date() })
    expect(out).not.toHaveProperty('maxAge')
    expect(out).not.toHaveProperty('expires')
    expect(out).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' })
  })

  it('الخانة في الفورمولار، محلولة افتراضياً، والدخول نفسو ما تبدّلش', () => {
    const f = read('components/ds/auth/LoginFormDs.tsx')
    expect(f).toContain('<input type="hidden" name="remember_shown" value="1" />')
    expect(f).toContain('<input type="checkbox" name="remember" defaultChecked />')
    const a = read('lib/ds/login-action.ts')
    expect(a).toContain('return await loginAction(prev, form)')
    expect(a).toContain('throw error')
  })

  it('الدخول يحطّ علامة «عندو حساب» بنفسو (Next يرمي كعكات الصفحة اللي بعد العملية)، بنفس خصائص الـmiddleware', () => {
    expect(HINT_COOKIE).toBe('labina-hint')
    expect(hintOptions(false)).toMatchObject({ path: '/', sameSite: 'lax', httpOnly: false, maxAge: 60 * 60 * 24 * 30 })
    expect(hintOptions(true)).not.toHaveProperty('maxAge')
    expect(hintOptions(true)).toMatchObject({ path: '/', httpOnly: false })
    expect(read('lib/ds/login-action.ts')).toContain("store.set(HINT_COOKIE, '1', hintOptions(short))")
    // نفس العلامة اللي يحطّها الـmiddleware (withHint): كان تتبدّل غادي، تتبدّل هنا زادة
    expect(read('middleware.ts')).toContain("response.cookies.set(ACCOUNT_HINT_COOKIE, '1', { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', httpOnly: false, maxAge: 60 * 60 * 24 * 30 })")
  })
})

describe('لبنات V4 (components/ds/v4)', () => {
  it('كلّ تصويرة في PHOTOS موجودة بكلّ عروضها (webp، وavif وين مكتوب)', () => {
    for (const [name, p] of Object.entries(PHOTOS)) {
      for (const w of p.widths) {
        expect(existsSync(`public${photoFile(name as PhotoName, w, 'webp')}`), `${name}-${w}.webp`).toBe(true)
        if (p.avif) expect(existsSync(`public${photoFile(name as PhotoName, w, 'avif')}`), `${name}-${w}.avif`).toBe(true)
      }
    }
  })

  it('«ما لقيناهاش» و«ممنوع»: شاشة «باب» بالتصويرة، زرّ رئيسي واحد، وبلا جلسة في الخادم', () => {
    const nf = read('components/ds/v4/NotFoundV4.tsx')
    expect(nf.split('btn btn-primary').length - 1).toBe(1)
    expect(nf).toContain('<TileGrid tiles={doorTiles(locale, x.doors)}')
    // الشريحة (32 KB) في قطعة وحدها، تتحمّل كي الرابط المكسور تحت قسم عمومي برك؛ ولا في not-found.tsx (يتبعث مع كلّ صفحة)
    expect(nf).toContain("dynamic(() => import('@/components/ds/parts').then((m) => m.DsSprite))")
    expect(nf).toContain('{isPublicPath(pathname) && <LazySprite />}')
    expect(read('app/[locale]/not-found.tsx')).not.toContain('DsSprite')
    const forbidden = read('app/[locale]/interdit/page.tsx')
    expect(forbidden).toContain('photo="phase-structure"')
    expect(forbidden).not.toMatch(/getSession|cookies\(|headers\(/)
  })
})
