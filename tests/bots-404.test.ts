import { readFileSync } from 'node:fs'
import type { NextConfig } from 'next'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- next.config.mjs جافاسكريبت بلا تعريف أنواع
import rawConfig from '../next.config.mjs'
import { GET } from '@/app/api/introuvable/route'

const nextConfig = rawConfig as NextConfig

/**
 * بقايا أوديت 04/12/2026: الروبوات اللي تفتّش على /wp-login.php و/.env كانت تاخذ قشرة Next الفارغة (قريب 266 كيلو)،
 * وما كانش فمّا /.well-known/security.txt.
 */
const read = (file: string) => readFileSync(file, 'utf8')

type Rewrite = { source: string; destination: string }
const afterFiles = async (): Promise<Rewrite[]> => {
  const rewrites = (await nextConfig.rewrites?.()) as { afterFiles?: Rewrite[] } | undefined
  return rewrites?.afterFiles ?? []
}
// نفس المعنى متاع :path(…) في Next: المسار كامل بلا «/» الأولى
const caught = async (path: string) =>
  (await afterFiles()).some((rule) => {
    const inner = /^\/:path\((.*)\)$/.exec(rule.source)?.[1] ?? ''
    return new RegExp(`^(?:${inner})$`).test(path.slice(1))
  })

describe('روابط الروبوات: صفحة 404 صغيرة', () => {
  it('الروابط بامتداد اللي برّا اللغات، والدوسيات اللي تبدا بنقطة، تمشي لـ/api/introuvable، بعد الملفّات الحقيقية', async () => {
    const rules = await afterFiles()
    expect(rules).toHaveLength(2)
    for (const rule of rules) expect(rule.destination).toBe('/api/introuvable')
    for (const path of ['/wp-login.php', '/.env', '/xmlrpc.php', '/wp-admin/install.php', '/backup.sql', '/.git/config.bak']) {
      expect(await caught(path), path).toBe(true)
    }
    // أوديت 06/12/2026: بلا امتداد في الآخر، حتّى تحت /ar
    for (const path of ['/.git/config', '/.git/HEAD', '/.aws/credentials', '/ar/.git/HEAD', '/fr/.env', '/.well-known/nothing']) {
      expect(await caught(path), path).toBe(true)
    }
    // صفحات الموقع، الـAPI وملفّات Next ما تتمسّش (الملفّات الحقيقية تتبعث قبل afterFiles أصلاً)
    for (const path of ['/ar/modeles/villa-1.5', '/fr/choix/x.y', '/api/files/a.pdf', '/_next/static/chunks/a.js', '/ar', '/admin']) {
      expect(await caught(path), path).toBe(false)
    }
    // موش beforeFiles: هكّا sitemap.xml وrobots.txt والأيقونات وملفّات public يقعدو كيف ما هوما
    expect(read('next.config.mjs')).toContain('afterFiles: [')
    expect(read('next.config.mjs')).not.toContain('beforeFiles')
  })

  it('الصفحة: 404، صغيرة، ثابتة، noindex، بالعربي والفرنسي، وما تقرا حتّى شيء', async () => {
    const res = GET()
    expect(res.status).toBe(404)
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600')
    const html = await res.text()
    expect(html.length).toBeLessThan(2000)
    expect(html).toContain('<meta name="robots" content="noindex">')
    expect(html).toContain('<html lang="ar" dir="rtl">')
    expect(html).toContain('href="/ar"')
    expect(html).toContain('href="/fr"')
    // حتّى رقم في النصّ (ما يتقلبش)
    expect(html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, '')).not.toMatch(/\d/)
    const source = read('app/api/introuvable/route.ts')
    expect(source).toContain("export const dynamic = 'force-static'")
    expect(source).not.toMatch(/getSession|supabase|cookies\(|headers\(\)/)
  })
})

describe('/.well-known/security.txt', () => {
  const txt = read('public/.well-known/security.txt')
  const field = (name: string) => new RegExp(`^${name}: (.+)$`, 'm').exec(txt)?.[1]

  it('فيه Contact وExpires (RFC 9116)، والإيميل هو إيميل الشركة المنشور', () => {
    expect(field('Contact')).toBe('mailto:contact@allabina.site')
    expect(read('lib/company.ts')).toContain("email: 'contact@allabina.site'")
    expect(field('Canonical')).toBe('https://www.allabina.site/.well-known/security.txt')
  })

  it('Expires مازال ما فاتش — كي يقرب، بدّلو بعام آخر', () => {
    const expires = new Date(field('Expires') ?? '')
    expect(Number.isNaN(expires.getTime())).toBe(false)
    expect(expires.getTime(), 'security.txt: Expires فات، بدّلو').toBeGreaterThan(Date.now())
  })
})
