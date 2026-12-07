/** URL helpers of the kit: plain TypeScript, no JSX (tests import them). */

/** the same URL with one param set (or removed when `value` is empty); keeps the other params */
export function withParam(path: string, params: Record<string, string | string[] | undefined>, key: string, value: string | null | undefined): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (k === key || k === 'ok' || k === 'err' || k === 'page' || v === undefined) continue
    for (const one of Array.isArray(v) ? v : [v]) q.append(k, one)
  }
  if (value) q.set(key, value)
  const s = q.toString()
  return s ? `${path}?${s}` : path
}
