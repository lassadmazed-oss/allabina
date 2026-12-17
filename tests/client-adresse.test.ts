import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { localizedLink, renamedPath } from '@/lib/notifications'

/**
 * «citoyen» ← «client» (Saif، 17/12/2026: «احنا شركة خاصّة… نتعاملوا بروفيسيونيل»). العنوان اللي يشوفو الحريف
 * يولّي «/ar/client/…» و«/ar/admin/clients/…»؛ الروابط القديمة (إيميلات، SMS، إشعارات القاعدة، المفضّلات) تتحوّل.
 * الأسامي الداخلية (الدور `citoyen`، إيميلات الدخول `@citoyen.labina.invalid`) تقعد كيما هي: حدّ ما يشوفها.
 */
const read = (p: string) => readFileSync(p, 'utf8')

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|tsx|mjs)$/.test(name) ? [path.replace(/\\/g, '/')] : []
  })

describe('العنوان «client»', () => {
  it('الدوسيات تبدّلت: /client و/admin/clients، والقديمة ما عادش موجودة', () => {
    expect(existsSync('app/[locale]/client/(espace)/page.tsx')).toBe(true)
    expect(existsSync('app/[locale]/admin/clients/page.tsx')).toBe(true)
    expect(existsSync('app/[locale]/citoyen')).toBe(false)
    expect(existsSync('app/[locale]/admin/citoyens')).toBe(false)
  })

  it('حتّى رابط في الكود ما يمشي لـ«/citoyen» (كان التحويل والجرس)', () => {
    const allowed = new Set(['lib/notifications.ts'])
    const old = /\/citoyens?(?=[/'"`?#)]|$)/m
    const files = [...sources('app'), ...sources('components'), ...sources('lib'), 'middleware.ts']
    const hits = files.filter((f) => !allowed.has(f) && old.test(read(f).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$|\{\/\*[\s\S]*?\*\/\}/gm, '')))
    expect(hits).toEqual([])
  })

  it('الروابط القديمة تتحوّل في الحافّة (307: الرجوع للنسخة القديمة ما يتعطّلش)', () => {
    const config = read('next.config.mjs')
    expect(config).toContain("{ source: '/:locale(ar|fr)/citoyen/:path*', destination: '/:locale/client/:path*', permanent: false }")
    expect(config).toContain("{ source: '/:locale(ar|fr)/admin/citoyens/:path*', destination: '/:locale/admin/clients/:path*', permanent: false }")
    expect(config).toContain("{ source: '/citoyen/:path*', destination: '/ar/client/:path*', permanent: false }")
  })

  it('الجرس يفتح العنوان الجديد ديراكت، حتّى للإشعارات اللي كتبتها القاعدة بالعنوان القديم', () => {
    expect(renamedPath('/citoyen/demandes/x1/chantier#r-2026-11-18')).toBe('/client/demandes/x1/chantier#r-2026-11-18')
    expect(renamedPath('/citoyen')).toBe('/client')
    expect(renamedPath('/citoyen?ok=1')).toBe('/client?ok=1')
    expect(renamedPath('/admin/citoyens/x1#resets')).toBe('/admin/clients/x1#resets')
    expect(renamedPath('/citoyenne')).toBe('/citoyenne')
    expect(renamedPath('/fournisseur/demandes')).toBe('/fournisseur/demandes')
    expect(localizedLink('/citoyen/carte', 'fr')).toBe('/fr/client/carte')
    expect(localizedLink('/client/carte', 'ar')).toBe('/ar/client/carte')
  })

  it('الفضاء محمي بعنوانو الجديد، ومخبّي على المحرّكات', () => {
    expect(read('middleware.ts')).toContain('const PROTECTED = /^\\/(ar|fr)\\/(admin|fournisseur|client|connexion|tache)(\\/|$)/')
    expect(read('lib/seo.ts')).toContain('^\\/(admin|client|fournisseur|')
    expect(read('app/[locale]/client/layout.tsx')).toContain('export const metadata = NOINDEX')
  })

  it('حتّى «مواطن» ولا «Citoyen» في الكلام اللي يتقرا', () => {
    expect(read('lib/dev-login.ts')).toContain("ar: 'حريف', fr: 'Client' }")
    expect(read('lib/dev-login.ts')).not.toContain('مواطن')
  })
})
