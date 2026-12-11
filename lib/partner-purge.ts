/**
 * «امسح نهائيًا» للشركاء — شنوّة يتكتب في عنوان السلّة بعد المسح (12/12/2026). قبل: أيّ غلطة موش «tied» تتبلع، والسلّة
 * تقول «partners_purged» بلا حتّى اسم، والشركة تقعد. توّا كلّ شركة ما تمسحتش تتسمّى بسببها، وكان حتّى وحدة ما تمسحت
 * العنوان يقول «err=partners_kept»، موش «ok». دوالّ صافية: لا قاعدة ولا شبكة.
 */

/** علاش ما تمسحتش: مربوطة بديفي ولّا مشروع، عندها فاتورة باك (الفواتير ما تتمسحش)، ولّا غلطة أخرى */
export type PurgeRefusal = 'tied' | 'invoiced' | 'failed'

export function purgeRefusal(message: string | null | undefined): PurgeRefusal {
  const m = message ?? ''
  if (m.includes('tied')) return 'tied'
  if (m.includes('pack_invoices')) return 'invoiced'
  return 'failed'
}

export type PurgeTally = { purged: string[]; tied: string[]; invoiced: string[]; failed: string[]; closed: number }

/** العنوان: «kept» للمربوطين (كيما قبل)، «invoiced» و«failed» للباقي؛ «ok» كان تمسح شيء، وإلّا «err» */
export function purgeReport(r: PurgeTally): URLSearchParams {
  const report = new URLSearchParams(r.purged.length ? { ok: 'partners_purged' } : { err: 'partners_kept' })
  if (r.purged.length) report.set('del', r.purged.join(' '))
  if (r.tied.length) report.set('kept', r.tied.join(' '))
  if (r.invoiced.length) report.set('invoiced', r.invoiced.join(' '))
  if (r.failed.length) report.set('failed', r.failed.join(' '))
  if (r.closed) report.set('closed', String(r.closed))
  return report
}
