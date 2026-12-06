import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- next.config.mjs جافاسكريبت بلا تعريف أنواع
import rawConfig, { PRESENTATION_DECKS } from '../next.config.mjs'

/**
 * العروض التجارية على التابلات (06/12/2026) — صاحب المشروع: «للثلاثة عروض نحبّ نحلّهم على التابلات … زيد
 * راوتر باش نحلّهم في البراوزر … اعمل اللي يلزم». الملفّات جاهزة من دوسي `allabina-presentations` في
 * public/presentations، والتصاور والأيقونات داخل نفس الدوسي (ما فمّاش «../»).
 */

type Redirect = { source: string; destination: string; permanent: boolean }
type HeaderRule = { source: string; headers: { key: string; value: string }[] }
const config = rawConfig as { redirects: () => Promise<Redirect[]>; headers: () => Promise<HeaderRule[]> }

const DIR = 'public/presentations'
const PAGES = ['index', ...(PRESENTATION_DECKS as string[])]

describe('العروض التجارية (public/presentations)', () => {
  it('الثلاثة عروض وصفحة الاختيار موجودين', () => {
    expect(PRESENTATION_DECKS).toEqual(['client', 'fournisseurs', 'architectes'])
    for (const page of PAGES) expect(existsSync(join(DIR, `${page}.html`)), page).toBe(true)
  })

  it('كلّ ملفّ تطلبو الصفحات موجود في نفس الدوسي، وما فمّا حتّى «../»', () => {
    for (const page of PAGES) {
      const html = readFileSync(join(DIR, `${page}.html`), 'utf8')
      expect(html, page).not.toContain('../')
      const local = [...html.matchAll(/(?:src|href)="([^"#:?]+\.(?:webp|png|jpg|css|js|html))"/g)].map((m) => m[1])
      expect(local.length, page).toBeGreaterThan(0)
      for (const file of local) expect(existsSync(join(DIR, file)), `${page} → ${file}`).toBe(true)
    }
    for (const file of ['deck.css', 'deck.js', 'demos.js']) expect(readFileSync(join(DIR, file), 'utf8')).not.toContain('../')
  })

  it('ما يبعثو شيء لحتّى خادم: لا fetch ولا فورم، والخطّ من Google برك', () => {
    for (const file of readdirSync(DIR).filter((f) => /\.(html|js)$/.test(f))) {
      const text = readFileSync(join(DIR, file), 'utf8')
      expect(text, file).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|<form|localStorage|document\.cookie/)
      const hosts = new Set([...text.matchAll(/(?:src|href)="https:\/\/([^/"]+)/g)].map((m) => m[1]))
      for (const host of hosts) expect(['fonts.googleapis.com', 'fonts.gstatic.com'], `${file}: ${host}`).toContain(host)
    }
  })

  it('/presentations وروابطها القصيرة تتحوّل للملفّات (قبل الـmiddleware)', async () => {
    const redirects = await config.redirects()
    expect(redirects).toContainEqual({ source: '/presentations', destination: '/presentations/index.html', permanent: false })
    const deck = redirects.find((r) => r.source.startsWith('/presentations/:deck('))
    expect(deck?.destination).toBe('/presentations/:deck.html')
    for (const name of PRESENTATION_DECKS as string[]) expect(deck?.source).toContain(name)
  })

  it('الخطّ من Google مسموح في العروض وحدها، وما تطلعش في Google', async () => {
    const rules = await config.headers()
    const site = rules.find((r) => r.source === '/((?!api/).*)')?.headers.find((h) => h.key === 'Content-Security-Policy')?.value ?? ''
    const index = rules.findIndex((r) => r.source === '/presentations/:path*')
    expect(index).toBeGreaterThan(rules.findIndex((r) => r.source === '/((?!api/).*)'))
    const deck = rules[index].headers
    const csp = deck.find((h) => h.key === 'Content-Security-Policy')?.value ?? ''
    expect(csp).toContain('https://fonts.googleapis.com')
    expect(csp).toContain('https://fonts.gstatic.com')
    // باقي القواعد كيما الموقع: سكريبتات الموقع وحدو، ولا إطار من برّا
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("frame-ancestors 'self'")
    expect(site).not.toContain('fonts.g')
    expect(deck).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' })
  })
})
