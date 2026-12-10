import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { articleAllowance } from '@/lib/choices'
import { UNLIMITED, dbLimit, isInfinite, limitOf, limitText, queryLimit, readLimits, usedOf } from '@/lib/pack-limits'
import { articlePhotoAllowance, catalogAllowance, isUnlimited, photoAllowance } from '@/lib/partners'

// owner 10/12/2026: «PACK 299: catalog and post images UNLIMITED» — NULL in the packs table, Infinity in memory
describe('a pack limit: NULL in the database, Infinity in memory', () => {
  it('reads NULL as unlimited and anything else as a whole number ≥ 0', () => {
    expect(limitOf(null)).toBe(UNLIMITED)
    expect(limitOf(12)).toBe(12)
    expect(limitOf('6')).toBe(6)
    expect(limitOf(-3)).toBe(0)
    expect(limitOf(undefined)).toBe(0)
    expect(readLimits({ code: 'premium', max_photos: null, max_articles: null, max_catalogs: 12, max_ref_projects: null })).toEqual({
      code: 'premium',
      max_photos: UNLIMITED,
      max_articles: UNLIMITED,
      max_catalogs: 12,
      // not one of the four: left as it is
      max_ref_projects: null,
    })
    expect(dbLimit(UNLIMITED)).toBeNull()
    expect(dbLimit(20)).toBe(20)
    expect(isInfinite(UNLIMITED) && isInfinite(null) && !isInfinite(5000)).toBe(true)
  })

  it('every check and every sum holds as it is: never blocks, nothing hidden, no «0 left»', () => {
    const premium = { max_photos: UNLIMITED, max_articles: UNLIMITED, max_catalogs: UNLIMITED, max_article_photos: UNLIMITED, is_free: false }
    expect(9999 >= photoAllowance(premium)).toBe(false)
    expect(9999 >= articleAllowance(premium)).toBe(false)
    expect(catalogAllowance(premium)).toBe(UNLIMITED)
    expect(articlePhotoAllowance(premium)).toBe(UNLIMITED)
    expect(Math.max(0, photoAllowance(premium) - 40)).toBe(UNLIMITED)
    expect([1, 2, 3].slice(0, premium.max_photos)).toEqual([1, 2, 3])
    expect(isUnlimited(premium.max_articles)).toBe(true)
    // the old 5000 still reads unlimited; a number still limits
    expect(isUnlimited(5000)).toBe(true)
    expect(isUnlimited(120)).toBe(false)
    expect(6 >= photoAllowance({ max_photos: 6, is_free: false })).toBe(true)
  })

  it('text, a SQL limit and a counter say it in words, not «Infinity» or «0»', () => {
    expect(limitText(UNLIMITED, 'بلا حدود')).toBe('بلا حدود')
    expect(limitText(6, 'بلا حدود', (n) => `${n} صور`)).toBe('6 صور')
    expect(usedOf(7, UNLIMITED)).toBe('7')
    expect(usedOf(2, 6)).toBe('2 / 6')
    expect(queryLimit(UNLIMITED)).toBeUndefined()
    expect(queryLimit(undefined)).toBeUndefined()
    expect(queryLimit(20)).toBe(20)
  })

  it('the reads go through it, before and after the public cache (its JSON turns Infinity into null)', () => {
    const q = readFileSync('lib/partner-queries.ts', 'utf8')
    expect(q).toContain('max_photos: limitOf(p.max_photos),')
    expect(q).toContain('max_article_photos: limitOf(p.max_article_photos),')
    expect(q).toContain('...readLimits(row),')
    expect(q).toContain('return data ? readLimits(data as RunningPack) : null')
    expect(q).toContain('const n = queryLimit(limit)')
    const c = readFileSync('lib/public-cache.ts', 'utf8')
    expect(c).toContain('export const publicPacks = cache(async () => (await keptPacks()).map(readLimits))')
    expect(c).toContain('(await keptDirectory(trade, governorate, specialty)).map(readLimits)')
    expect(c).toContain('return row ? readLimits(row) : null')
  })
})
