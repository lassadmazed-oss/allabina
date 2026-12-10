/**
 * A pack's limits (owner 10/12/2026: «PACK 299: catalog and post images UNLIMITED»). In the database a limit is a whole
 * number, or NULL = unlimited (premium's articles, catalogues, gallery photos and photos per article; the packs table,
 * migration 20270417090000). In memory NULL becomes Infinity, at the three reads (lib/partner-queries.ts: getPacks, the
 * directory, getRunningPack): every check and every bit of arithmetic then holds as it is — `used >= max` never blocks,
 * `max - used` is Infinity, `slice(0, max)` keeps all, `Math.max(4, max)` stays Infinity. What does NOT hold is text
 * (formatNumber prints 0 for Infinity), a SQL `.limit()`, and a form's value: those go through the helpers below.
 */
export const UNLIMITED = Number.POSITIVE_INFINITY

/** the four limits a pack may lift */
export const LIFTABLE = ['max_photos', 'max_articles', 'max_catalogs', 'max_article_photos'] as const
export type Liftable = (typeof LIFTABLE)[number]

/** a value read from the database: null = unlimited; anything else a whole number ≥ 0 (a missing column: 0) */
export const limitOf = (v: unknown): number => (v === null ? UNLIMITED : Math.max(0, Math.trunc(Number(v)) || 0))

/** a row read with some of the four limits: each one present read through limitOf */
export function readLimits<T extends object>(row: T): T {
  const out = { ...row } as Record<string, unknown>
  for (const k of LIFTABLE) if (k in out) out[k] = limitOf(out[k])
  return out as T
}

export const isInfinite = (max: number | null | undefined): boolean => max === null || max === UNLIMITED

/** back to the database: Infinity → NULL */
export const dbLimit = (max: number): number | null => (max === UNLIMITED ? null : max)

/** for a SQL `.limit(n)`: undefined when unlimited (no limit at all) */
export const queryLimit = (max: number | undefined): number | undefined => (max === undefined || !Number.isFinite(max) ? undefined : max)

/** a limit as text: `fmt(n)`, or the word for unlimited */
export const limitText = (max: number, unlimited: string, fmt: (n: number) => string = String): string => (Number.isFinite(max) ? fmt(max) : unlimited)

/** «used / max», or «used» alone when unlimited */
export const usedOf = (used: number, max: number, fmt: (n: number) => string = String): string => (Number.isFinite(max) ? `${fmt(used)} / ${fmt(max)}` : fmt(used))
