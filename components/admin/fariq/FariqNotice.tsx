import type { FariqDict } from '@/lib/i18n/fariq'

/** «تمّ» ولّا الغلطة متاع ملفّات الفريق (نصوصها في lib/i18n/fariq.ts، موش في القاموس الكبير) */
export default function FariqNotice({ ok, err, d }: { ok?: string; err?: string; d: FariqDict }) {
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
