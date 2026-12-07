/**
 * أيّ باب مفتوح (07/12/2026، «كلّ فضاء خمسة أبواب»): الباب يتعلّم على مسارو وعلى مسارات أخرى تابعة ليه (`also`)،
 * و`*` تعوّض قطعة وحدة من المسار — «/ar/citoyen/demandes/*\/chantier» يعلّم «صور الورشة» في صفحة حضيرة أيّ مطلب.
 * الأطول يربح: «/ar/citoyen» ما يبلعش «/ar/citoyen/devis».
 */

export type NavMatchable = { href: string; exact?: boolean; also?: readonly string[] }

/** طول المطابقة (عدد حروف النمط)، و-1 كي ما يطابقش */
export function matchLength(pathname: string, pattern: string, exact: boolean = false): number {
  const path = pattern.split('?')[0].split('#')[0]
  const want = path.split('/')
  const have = pathname.split('/')
  if (have.length < want.length || (exact && have.length !== want.length)) return -1
  for (let i = 0; i < want.length; i++) if (want[i] !== '*' && want[i] !== have[i]) return -1
  return path.length
}

/** الباب المفتوح: أطول مطابقة بين المسار ومسارات كلّ باب */
export function activeNav(pathname: string, items: readonly NavMatchable[]): string | null {
  let best: string | null = null
  let length = -1
  for (const item of items) {
    for (const [pattern, exact] of [[item.href, !!item.exact] as const, ...(item.also ?? []).map((p) => [p, false] as const)]) {
      const n = matchLength(pathname, pattern, exact)
      if (n > length) {
        best = item.href
        length = n
      }
    }
  }
  return best
}
