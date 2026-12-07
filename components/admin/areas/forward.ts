/**
 * V4 (agent 4): an old address's query carried to the screen that replaced it, so a saved link, a bookmark or an
 * action that still comes back to the old address lands on the same filter, with its message (ok / err).
 * Pure: the redirect pages and their tests share it.
 */
export type Query = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

export function forwardHref(
  to: string,
  sp: Query,
  { keep = [], rename = {}, set = {} }: { keep?: readonly string[]; rename?: Record<string, string>; set?: Record<string, string> } = {}
): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(set)) q.set(k, v)
  for (const k of [...keep, 'ok', 'err']) {
    const v = one(sp[k])
    if (v) q.set(k, v.slice(0, 200))
  }
  for (const [from, k] of Object.entries(rename)) {
    const v = one(sp[from])
    if (v) q.set(k, v.slice(0, 200))
  }
  const s = q.toString()
  return s ? `${to}?${s}` : to
}
