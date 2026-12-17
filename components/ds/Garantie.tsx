import { GUARANTEE, type GuaranteeKind } from '@/lib/garantie'
import type { Locale } from '@/lib/i18n'
import '@/styles/ds-garantie.css'

const MARK: Record<GuaranteeKind, string> = { ours: '✓', partner: '↔', not: '✕' }

/**
 * «شنوّة نضمنو؟» (Saif 17/12/2026): ثلاثة أسطر، علينا عشر سنين / على الشريك / موش علينا — نفس النصّ في كلّ بلاصة
 * (lib/garantie.ts). `as` = مستوى العنوان في الصفحة اللي تحطّو فيها؛ `compact` = بلا الجملة اللي تحت العنوان.
 */
export default function Garantie({ locale, id, as: H = 'h2', compact = false }: { locale: Locale; id: string; as?: 'h2' | 'h3'; compact?: boolean }) {
  const L = (x: { ar: string; fr: string }) => (locale === 'fr' ? x.fr : x.ar)
  return (
    <div className={`gx${compact ? ' gx--compact' : ''}`} id={id}>
      <H className="gx-t" id={`${id}-t`}>
        {L(GUARANTEE.title)}
      </H>
      {!compact && <p className="gx-lede">{L(GUARANTEE.lede)}</p>}
      <ul className="gx-list" aria-labelledby={`${id}-t`}>
        {GUARANTEE.lines.map((line) => (
          <li key={line.kind} className={`gx-i gx-i--${line.kind}`}>
            <span className="gx-mark" aria-hidden="true">
              {MARK[line.kind]}
            </span>
            <div>
              <b>{L(line.title)}</b>
              <p>{L(line.body)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
