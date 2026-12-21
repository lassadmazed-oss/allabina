import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { iconHref } from '@/components/ds/sprite-url'
import { allDesigns, designById, shownDesigns, SHOWN_IDS } from '@/lib/maison-eco/catalog'
// @ts-expect-error — a plain .mjs helper shared with scripts/split-sprite.mjs
import { splitSprite } from '../scripts/lib/sprite-split.mjs'

/**
 * السرعة 18 (21/12/2026، «customers still have the slowness problem… small pieces… more aggressive»): قياسات على تليفون
 * مبطّأ (معالج ×4، 4G). كلّ حاجة هنا تثبّت قطعة وحدة.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('الخادم بحذا القاعدة', () => {
  it('Vercel في باريس (cdg1)، كيما Supabase (eu-west-3) من 19/12', () => {
    expect(JSON.parse(read('vercel.json')).regions).toEqual(['cdg1'])
  })
})

describe('تصويرة الشريك الباردة: رحلة أقلّ، ونفس الحماية', () => {
  const route = code('app/api/files/[kind]/[id]/route.ts')
  const partner = route.slice(route.indexOf("if (kind === 'partner')"), route.indexOf("if (kind === 'ad')"))

  it('الملفّ يتجاب وقت فحص «ظاهر ولّا لا»، وما يتبعث كان بعد الفحص', () => {
    const read = partner.indexOf('speculative(firstRead(')
    const check = partner.indexOf("from('partner_directory')")
    const deny = partner.indexOf('return notFound()', check)
    const send = partner.indexOf('imageResponse(')
    expect(read).toBeGreaterThan(-1)
    expect(read).toBeLessThan(check)
    expect(deny).toBeLessThan(send)
    expect(partner).toContain('want, stored)')
  })

  it('القراية اللي ما تتبعثش ما تطيّحش الخادم (غلطتها متاخذة)', () => {
    expect(route).toMatch(/function speculative\(read: Promise<Blob \| null>\): Promise<Blob \| null> \{\s*read\.catch\(\(\) => undefined\)/)
  })
})

describe('الأيقونات: ملفّ لكلّ أيقونة', () => {
  const sprite = read('public/ds/sprite.svg')
  const files = splitSprite(sprite) as Record<string, string>

  it('public/ds/i = الشريحة مقصوصة (scripts/split-sprite.mjs)، ولا ملفّ زايد', () => {
    expect(Object.keys(files).length).toBe([...sprite.matchAll(/<symbol\b/g)].length)
    expect(readdirSync('public/ds/i').sort()).toEqual(Object.keys(files).map((id) => `${id}.svg`).sort())
    for (const [id, svg] of Object.entries(files)) expect(read(`public/ds/i/${id}.svg`), id).toBe(svg)
  })

  it('كلّ ملفّ فيه رمزو برك، والتدرّج اللي يستعملو (الشعار الذهبي)', () => {
    for (const [id, svg] of Object.entries(files)) {
      expect([...svg.matchAll(/<symbol\b/g)].length, id).toBe(1)
      expect(svg, id).toContain(`<symbol id="i-${id}"`)
      for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(svg, `${id} → ${m[1]}`).toContain(`id="${m[1]}"`)
    }
    expect(files.logo).toContain('<linearGradient id="lg-gold"')
    expect(files.arrow).not.toContain('<defs>')
  })

  it('iconHref يشير للملفّ، بالبصمة، والـ#i-… في الآخر (السهم يتقلب بالفرنسي: use[href$=\'#i-arrow\'])', () => {
    expect(iconHref('arrow')).toMatch(/^\/ds\/i\/arrow\.svg\?v=[0-9a-f]{10}#i-arrow$/)
    expect(read('styles/ds-extra.css')).toContain("svg:has(> use[href$='#i-arrow']) { scale: -1 1; }")
  })
})

describe('المنزل الاقتصادي: المخطّطات تتحسب كي تتطلب', () => {
  it('ما فمّا حتّى بناء للـ84 مخطّط كي الملفّ يتحلّ', () => {
    const catalog = code('lib/maison-eco/catalog.ts')
    expect(catalog).not.toMatch(/^export const CATALOG\b/m)
    expect(catalog).toContain('const BUILT = new Map<string, Design>()')
  })

  it('نفس المخطّط في كلّ طلب، والـ84 مازالو موجودين للتجارب', () => {
    expect(designById('100-medina')).toBe(designById('100-medina'))
    expect(designById('999-nope')).toBeNull()
    expect(designById('100-nope')).toBeNull()
    expect(allDesigns()).toHaveLength(84)
    expect(shownDesigns().map((d) => d.id)).toEqual([...SHOWN_IDS])
  })
})
