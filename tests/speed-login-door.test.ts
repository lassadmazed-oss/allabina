import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { middleware } from '@/middleware'
import { isBarePath, parentOf } from '@/lib/back'
import { SESSION_COOKIE_OPTIONS } from '@/lib/session-cookie'

/**
 * السرعة #4 (المدير 10/12/2026، الخيار B): «ادخل» كانت تتحضّر في كلّ زيارة (≈300 ms في الخادم، MISS ديما على
 * الموقع). الزائر بلا جلسة، على الموقع (موش جهاز التطوير)، ياخو نسختها المخبّية «/connexion/porte»: نفس الشاشتين،
 * بلا حتّى قراية في الخادم. «next» والكود يتكمّلو في المتصفّح. الصفحة الحيّة تقعد لصاحب الجلسة، لـlocalhost
 * (حسابات التجربة)، لـ?dev=… وللعمليات.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const PAGE = read('app/[locale]/connexion/page.tsx')
const DOOR = read('app/[locale]/connexion/porte/page.tsx')
const VIEWS = read('components/ds/auth/LoginViews.tsx')
const CLIENT = read('components/ds/auth/DoorClient.tsx')
const API = read('app/api/code-door/route.ts')

/** وين يمشي الطلب: العنوان المخبّي (rewrite)، ولّا null = الصفحة الحيّة */
async function served(url: string, init: { method?: string; cookie?: string; host?: string } = {}) {
  const headers = new Headers()
  if (init.cookie) headers.set('cookie', init.cookie)
  if (init.host) headers.set('host', init.host)
  const res = await middleware(new NextRequest(url, { method: init.method ?? 'GET', headers }))
  const to = res.headers.get('x-middleware-rewrite')
  return to ? new URL(to).pathname + new URL(to).search : null
}

describe('السرعة #4: «ادخل» المخبّية للزائر بلا جلسة', () => {
  it('الزائر على الموقع: النسخة المخبّية، بلا «?…» (نسخة وحدة في الـCDN)', async () => {
    expect(await served('https://allabina.site/ar/connexion')).toBe('/ar/connexion/porte')
    expect(await served('https://allabina.site/fr/connexion')).toBe('/fr/connexion/porte')
    expect(await served('https://allabina.site/ar/connexion?next=%2Far%2Fcitoyen%2Fprojets')).toBe('/ar/connexion/porte')
    expect(await served('https://allabina.site/ar/connexion?utm_source=fb&fbclid=x')).toBe('/ar/connexion/porte')
    expect(await served('https://www.allabina.site/ar/connexion')).toBe('/ar/connexion/porte')
    // الجهاز من رأس Host كيما أزرار التجربة (lib/dev-login.ts): next start على جهاز يبني العنوان بـlocalhost ديما
    expect(await served('http://localhost:3302/ar/connexion', { host: 'allabina.site' })).toBe('/ar/connexion/porte')
    expect(await served('http://localhost:3302/ar/connexion', { host: '192.168.1.20:3302' })).toBe('/ar/connexion/porte')
  })

  it('الصفحة الحيّة: صاحب الجلسة، جهاز التطوير، ?dev=…، فرز آخر، والعمليات', async () => {
    const session = `${SESSION_COOKIE_OPTIONS.name}=x`
    expect(await served('https://allabina.site/ar/connexion', { cookie: session })).toBeNull()
    expect(await served('https://allabina.site/ar/connexion', { cookie: `${SESSION_COOKIE_OPTIONS.name}.0=x` })).toBeNull()
    expect(await served('http://localhost:3300/ar/connexion')).toBeNull()
    expect(await served('http://127.0.0.1:3300/ar/connexion')).toBeNull()
    expect(await served('http://app.localhost:3300/ar/connexion')).toBeNull()
    expect(await served('https://allabina.site/ar/connexion', { host: 'localhost:3300' })).toBeNull()
    expect(await served('https://allabina.site/ar/connexion', { host: '[::1]:3300' })).toBeNull()
    expect(await served('https://allabina.site/ar/connexion?dev=missing')).toBeNull()
    expect(await served('https://allabina.site/ar/connexion?next=%2Far&x=1')).toBeNull()
    expect(await served('https://allabina.site/ar/connexion', { method: 'POST' })).toBeNull()
    expect(await served('https://allabina.site/ar/connexion/espaces')).toBeNull()
  })

  it('نفس الرسم في الخادم وفي المتصفّح: النسخة تتحضّر تحت /connexion/porte والمتصفّح يقرا /connexion', () => {
    // BareBack (التخطيط) وBackArrow (AuthShell) يرسمو حسب المسار: كان يختلفو، React يعاود يرسم الصفحة كاملة
    for (const l of ['ar', 'fr']) {
      expect(parentOf(`/${l}/connexion/porte`)).toBe(parentOf(`/${l}/connexion`))
      expect(isBarePath(`/${l}/connexion/porte`)).toBe(isBarePath(`/${l}/connexion`))
    }
    expect(parentOf('/ar/connexion')).toBe('/ar')
  })

  it('النسخة المخبّية ما تقرا شيء في الخادم، والبناء يوقف كان تزاد قراية', () => {
    expect(DOOR).toContain("export const dynamic = 'error'")
    expect(DOOR).not.toMatch(/getSession|cookies\(|headers\(|searchParams|codeFlow|devLoginEnabled|connection\(/)
    expect(DOOR).toContain('<AuthShell locale={locale} flow="login" after={null}>')
    expect(DOOR).toContain('<LoginViews locale={locale} t={t} withCode cached signupHref={`/${locale}/citoyen/entrer`} />')
    // noindex: نفس التخطيط (connexion/layout.tsx)، وrobots يسكّر /ar/connexion وكلّ ما تحتو
    expect(read('app/[locale]/connexion/layout.tsx')).toContain('export const metadata = NOINDEX')
    expect(read('app/robots.ts')).toContain("'/ar/connexion', '/fr/co")
  })

  it('نفس الشاشتين للزوز: الحيّة تبعث next والكود من الخادم، المخبّية من المتصفّح', () => {
    expect(PAGE).toContain("<LoginViews locale={locale} t={t} next={typeof next === 'string' ? next : undefined} withCode={withCode} signupHref={signupHref} />")
    expect(PAGE).toContain('const withCode = (await codeFlow()) !== null')
    expect(VIEWS).toContain('nextFromUrl={cached}')
    expect(VIEWS).toContain('<CodeDoor check={cached}>')
    expect(VIEWS).toContain('<LinkWithNext id="login-code" to="code" locale={locale} className="ax-card">')
    expect(VIEWS).toContain('<LinkWithNext id="login-signup" to="signup" locale={locale}>')
    expect(read('components/ds/auth/LoginFormDs.tsx')).toContain('{nextFromUrl && <NextFromUrl />}')
  })

  it('في المتصفّح: next من العنوان (في Suspense، بنفس الرابط قبل)، والكود يتنحّى كان الخادم قال «مسكّر» برك', () => {
    expect(CLIENT.startsWith("'use client'")).toBe(true)
    expect(CLIENT.match(/useSearchParams\(\)/g)).toHaveLength(2)
    expect(CLIENT.match(/<Suspense/g)).toHaveLength(2)
    expect(CLIENT).toContain("to === 'code' ? clientDoor(locale, next, true) : `/${locale}/citoyen/entrer${next ? `?next=${encodeURIComponent(next)}` : ''}`")
    // نفس رابط التسجيل اللي تبنيه الصفحة الحيّة
    expect(PAGE).toContain("const signupHref = `/${locale}/citoyen/entrer${typeof next === 'string' ? `?next=${encodeURIComponent(next)}` : ''}`")
    expect(CLIENT).toContain("fetch('/api/code-door', { cache: 'no-store' })")
    expect(CLIENT).toContain('if (live && d?.code === false) setOpen(false)')
    expect(API).toContain("Response.json({ code: (await codeFlow()) !== null }, { headers: { 'Cache-Control': 'private, no-store' } })")
    expect(API).toContain("export const dynamic = 'force-dynamic'")
    // بلا جلسة (الزائر ما عندوش): GET وحده، ما يقرا شيء من الطلب، ويرجّع نعم/لا برك (tests/tranche2.test.ts يستثنيه)
    expect(API.match(/export async function (\w+)/g)).toEqual(['export async function GET'])
    expect(API).toContain('export async function GET() {')
    expect(API).not.toMatch(/request|cookies\(|headers\(|getSession|searchParams/)
    expect(API.match(/Response\.json\(/g)).toHaveLength(1)
  })
})
