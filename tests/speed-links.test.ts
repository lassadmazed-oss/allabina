import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SITE_URL, siteBase } from '@/lib/seo'

/**
 * Speed (manager 10/12/2026, #3a): every link the app writes for someone outside the page (emails, SMS codes, partner
 * invitations, the pitch's client link) uses the address the site answers on, https://www.allabina.site/<locale>. Any
 * other spelling of it (no www, http) used to cost the visitor a 308 redirect before the page even started.
 */
const read = (path: string) => readFileSync(path, 'utf8')

describe('siteBase: one spelling of the site address', () => {
  it('no www, http, upper case or a trailing slash become https://www.allabina.site', () => {
    for (const raw of ['https://allabina.site', 'http://allabina.site/', 'http://www.allabina.site', 'https://www.allabina.site//', 'HTTPS://AllaBina.site', ' https://allabina.site ']) {
      expect(siteBase(raw)).toBe(SITE_URL)
    }
    expect(SITE_URL).toBe('https://www.allabina.site')
  })

  it('other hosts stay as they are (the local machine, a preview), without the trailing slash', () => {
    expect(siteBase('http://localhost:3300/')).toBe('http://localhost:3300')
    expect(siteBase('https://allabina-git-v1.vercel.app')).toBe('https://allabina-git-v1.vercel.app')
    expect(siteBase('https://allabina.site.evil.com')).toBe('https://allabina.site.evil.com')
  })
})

describe('the links sent out all come from siteUrl()', () => {
  it('emails: siteUrl() passes the setting through siteBase', () => {
    expect(read('lib/emails.ts')).toContain('export const siteUrl = (): string => siteBase(process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || SITE_URL)')
  })

  it('SMS code (WebOTP line @host): the same address, no second copy of the setting', () => {
    const codes = read('lib/phone-codes.ts')
    expect(codes).toContain(String.raw`const host = siteUrl().replace(/^https?:\/\//, '')`)
    expect(codes).not.toContain('process.env.SITE_URL')
  })

  it('partner invitation and the pitch links: the site address, not the host the admin browses', () => {
    for (const file of ['components/admin/areas/partners/PartnerFile.tsx', 'app/[locale]/admin/prospection/presentation/page.tsx']) {
      const src = read(file)
      expect(src).toContain('const origin = siteUrl()')
      expect(src).not.toContain('x-forwarded-host')
    }
  })
})
