import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DS_SPRITE } from '@/components/ds/sprite.generated'
import { iconHref, SPRITE_URL } from '@/components/ds/sprite-url'

/**
 * جولة المقارنة (08/12/2026): شريحة الأيقونات كانت كاملة في كلّ صفحة عمومية (svg.sprite: 359 عنصر وقرابة 32 KB في الـHTML
 * ونفسهم في حمولة RSC). ولّات ملفّ واحد مخبّي public/ds/sprite.svg، والأيقونات <use href="/ds/sprite.svg?v=…#i-x">.
 * الرأس يخلّي كان حيط الياجور (url(#bricks-dark) في الصفحة). AuthShell يخلّي الشريحة كاملة: صفحات المواطن (المسار 2)
 * وSignupForm مازالو بـ#i-… (موش ملفّاتي).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const FILE = read('public/ds/sprite.svg')

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(name)) out.push(p.replace(/\\/g, '/'))
  }
  return out
}

/** ملفّاتي (TRACKS.md): كلّ مسار في app/[locale] إلّا admin/client/fournisseur/tache، وcomponents/ds وlib/ds والرأس والأسفل */
const NOT_MINE = /^app\/\[locale\]\/(admin|client|fournisseur|tache)\//
const MINE = [
  ...walk('app/[locale]').filter((f) => !NOT_MINE.test(f)),
  ...walk('components/ds').filter((f) => !f.endsWith('sprite.generated.ts')),
  ...walk('lib/ds'),
  'components/PublicHeader.tsx',
  'components/SiteFooter.tsx',
]
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('الملفّ public/ds/sprite.svg', () => {
  it('هو نفس شريحة التصميم (sprite.generated.ts) في <svg>', () => {
    expect(FILE).toBe(`<svg xmlns="http://www.w3.org/2000/svg">\n${DS_SPRITE.replace(/\r\n/g, '\n').trim()}\n</svg>\n`)
  })

  it('?v= = أوّل 10 من بصمة الملفّ (كي تتبدّل الشريحة يتبدّل الرابط، والمتصفّح ما يقعدش بالقديمة)', () => {
    const sha = createHash('sha1').update(FILE).digest('hex').slice(0, 10)
    expect(SPRITE_URL).toBe(`/ds/sprite.svg?v=${sha}`)
    // السرعة 18 (21/12/2026): كلّ أيقونة من ملفّها (public/ds/i/)، بنفس البصمة — tests/vitesse-18.test.ts
    expect(iconHref('arrow')).toBe(`/ds/i/arrow.svg?v=${sha}#i-arrow`)
  })
})

describe('الأيقونات من الملفّ، موش من الصفحة', () => {
  it('ما فمّا حتّى #i-… في ملفّاتي (كلّهم iconHref)', () => {
    const raw = MINE.filter((f) => !f.endsWith('components/ds/sprite-url.ts') && /["'`]#i-/.test(code(f)))
    expect(raw).toEqual([])
  })

  it('في الـHTML المكتوب بالنصّ (الورقة): "${iconHref(…)}"، موش {iconHref(…)} متاع JSX', () => {
    const inString = MINE.filter((f) => /['"`]<[^\n]*href=\{iconHref/.test(code(f)))
    expect(inString).toEqual([])
    expect(read('components/ds/architecte/ArchitectPick.tsx')).toContain('const arrow = `<svg class="i" aria-hidden="true"><use href="${iconHref(\'arrow\')}"/></svg>`')
  })

  it("كلّ iconHref('x') و<Ico id=\"x\"> رمز موجود في الشريحة", () => {
    const ids = new Set<string>()
    for (const f of MINE) {
      for (const m of read(f).matchAll(/iconHref\('([a-z0-9-]+)'\)|<Ico id="([a-z0-9-]+)"/g)) ids.add(m[1] ?? m[2])
    }
    expect(ids.size).toBeGreaterThan(20)
    const missing = [...ids].filter((id) => !FILE.includes(`<symbol id="i-${id}"`))
    expect(missing).toEqual([])
  })

  it('الرأس: حيط الياجور برك (بلا رموز)؛ AuthShell يخلّي الشريحة كاملة لصفحات المسار 2', () => {
    const header = read('components/PublicHeader.tsx')
    expect(header).toContain('<DsSpriteDefs />')
    expect(header).not.toContain('<DsSprite />')
    const parts = read('components/ds/parts.tsx')
    expect(parts).toContain("const SPRITE_DEFS = DS_SPRITE.replace(/<symbol[\\s\\S]*?<\\/symbol>\\s*/g, '')")
    const defs = DS_SPRITE.replace(/<symbol[\s\S]*?<\/symbol>\s*/g, '')
    expect(defs).toContain('id="bricks-dark"')
    expect(defs).not.toContain('<symbol')
    expect(read('components/ds/auth/AuthShell.tsx')).toContain('<DsSprite />')
  })

  it('القائمة في التليفون والورقة: الحركة تكتب نفس الرابط', () => {
    const rt = read('lib/ds/runtime.ts')
    expect(rt).toContain("$('use', toggle).setAttribute('href', iconHref(open ? 'close' : 'menu'));")
    expect(rt).toContain(`<use href="\${iconHref('close')}"/>`)
    expect(rt).not.toContain("'#i-")
  })

  it('السهم يتقلب في الفرنسي بالرابط الجديد ($= عوض =)', () => {
    expect(read('styles/ds-extra.css')).toContain("svg:has(> use[href$='#i-arrow']) { scale: -1 1; }")
  })
})
