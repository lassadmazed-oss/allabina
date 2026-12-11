import { fillText, formatSignedMoney, isolate } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import type { PrimeDict } from '@/lib/i18n/prime'

/**
 * البريم، القطعة 3ب: تصحيحات على ثلاثيات مسكّرة — فاتورة ولّا دفعة تلغات بعد التسكير (ناقص)، ولّا تسجّلت متأخّرة
 * (زايد). كلّ سطر: شكون (ولّا الصندوق)، شنوّة (الفاتورة/الدفعة)، علاش، ومن أنا ثلاثي، والمبلغ بإشارتو.
 */
export type CorrectionView = {
  key: string
  /** null: الصندوق */
  who: string | null
  kind: string
  label: string
  originQuarter: string
  reason: 'cancelled' | 'late'
  /** بالمليم */
  amount: number
}

export function quarterLabel(key: string, d: PrimeDict): string {
  const m = /^(\d{4})-Q([1-4])$/.exec(key)
  return m ? fillText(d.quarterName[Number(m[2]) as 1 | 2 | 3 | 4], { y: m[1] }) : key
}

export function correctionWhat(c: Pick<CorrectionView, 'kind' | 'label' | 'reason' | 'originQuarter'>, d: PrimeDict): string {
  const kind = d.corrKind[c.kind as keyof PrimeDict['corrKind']] ?? c.kind
  return `${kind}${c.label ? ` ${isolate(c.label)}` : ''} · ${d.corrReason[c.reason]} · ${fillText(d.corrOrigin, { q: quarterLabel(c.originQuarter, d) })}`
}

export default function CorrectionsList({ items, locale, d, showWho = true }: { items: readonly CorrectionView[]; locale: Locale; d: PrimeDict; showWho?: boolean }) {
  return (
    <ul className="grid gap-2">
      {items.map((c) => (
        <li key={c.key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
          <span className="min-w-0">
            {showWho ? <b className="block text-ink">{c.who ?? d.corrJar}</b> : null}
            <span className="block text-ink-soft">{correctionWhat(c, d)}</span>
          </span>
          <span className={`num font-bold ${c.amount < 0 ? 'text-bad' : 'text-ok'}`}>{formatSignedMoney(c.amount / 1000, locale)}</span>
        </li>
      ))}
    </ul>
  )
}
