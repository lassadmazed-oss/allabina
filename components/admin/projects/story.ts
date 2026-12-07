import type { FileFacts } from '@/lib/project-file'

/**
 * «شنوّة صار» (order F, F6.2): the last things that happened on a file, newest first, one short line each. Pure: read from
 * the facts the file already loads (lib/project-file-queries.ts getFileFacts), no extra query.
 */

export type StoryKey = 'opened' | 'request' | 'metre' | 'devisSent' | 'devisOk' | 'offerSent' | 'offerYes' | 'offerNo' | 'contract' | 'report' | 'received'
export type StoryItem = { key: StoryKey; at: string }

/** how many lines the story shows (the rest is in «كلّ التفاصيل») */
export const STORY_LINES = 5

export function fileStory(f: FileFacts, max = STORY_LINES): StoryItem[] {
  const out: StoryItem[] = [{ key: 'opened', at: f.createdAt }]
  for (const r of f.requests) out.push({ key: 'request', at: r.created_at })
  for (const m of f.metres) if (m.status === 'validated' && m.validated_at) out.push({ key: 'metre', at: m.validated_at })
  for (const v of f.versions) {
    if (v.submitted_at) out.push({ key: 'devisSent', at: v.submitted_at })
    if (v.status === 'validated' && v.decided_at) out.push({ key: 'devisOk', at: v.decided_at })
  }
  for (const o of f.offers) {
    out.push({ key: 'offerSent', at: o.sent_at })
    if (o.responded_at && o.status === 'accepted') out.push({ key: 'offerYes', at: o.responded_at })
    if (o.responded_at && o.status === 'declined') out.push({ key: 'offerNo', at: o.responded_at })
  }
  if (f.contractSignedOn) out.push({ key: 'contract', at: f.contractSignedOn })
  // only the last report sent: a worksite sends one a day
  const lastReport = f.reports.map((r) => r.submitted_at).filter((x): x is string => !!x).sort().at(-1)
  if (lastReport) out.push({ key: 'report', at: lastReport })
  if (f.receivedOn) out.push({ key: 'received', at: f.receivedOn })
  return out
    .map((x, i) => ({ x, i }))
    .sort((a, b) => b.x.at.localeCompare(a.x.at) || b.i - a.i)
    .slice(0, max)
    .map(({ x }) => x)
}

/** call and WhatsApp links for a Tunisian number (8 digits, with or without +216); null when it is not one */
export function contactLinks(phone: string | null): { tel: string; wa: string } | null {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^216(?=\d{8}$)/, '')
  if (!/^\d{8}$/.test(digits)) return null
  return { tel: `tel:+216${digits}`, wa: `https://wa.me/216${digits}` }
}
