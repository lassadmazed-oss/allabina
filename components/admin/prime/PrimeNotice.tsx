import type { PrimeDict } from '@/lib/i18n/prime'

/** «تمّ» ولّا الغلطة متاع «قواعد البريم» (نصوصها في lib/i18n/prime.ts) */
export default function PrimeNotice({ ok, err, d }: { ok?: string; err?: string; d: PrimeDict }) {
  if (err) {
    const text = (d.err as Record<string, string>)[err] ?? d.err.generic
    return (
      <p className="ak-notice ak-notice--bad" role="alert">
        {text}
      </p>
    )
  }
  if (ok) {
    const text = (d.ok as Record<string, string>)[ok]
    if (!text) return null
    return (
      <p className="ak-notice ak-notice--ok" role="status">
        {text}
      </p>
    )
  }
  return null
}
