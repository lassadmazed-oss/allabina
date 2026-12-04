import type { ReactNode } from 'react'
import type { Dict } from '@/lib/i18n'

/**
 * «النسخة الفرنسية» تحت نموذج الشريك (04/12/2026، المشكل 2 في أوديت 04/12): خانات اختيارية بجنب
 * النصّ الأصلي. مسكّرة كي تكون فارغة باش ما تثقّلش النموذج، ومحلولة كي فيها حاجة.
 * الخانات اللي داخلها: `dir="ltr" lang="fr"`.
 */
export default function FrenchFields({ t, filled = false, className = '', children }: { t: Dict; filled?: boolean; className?: string; children: ReactNode }) {
  const f = t.common.frenchVersion
  return (
    <details className={`rounded-xl border border-line bg-canvas px-3 ${className}`} open={filled}>
      <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-brand">
        {f.title} <span className="text-xs font-normal text-muted">({filled ? f.filled : t.common.optional})</span>
      </summary>
      <p className="text-xs leading-6 text-muted">{f.hint}</p>
      <div className="mt-3 grid gap-3 pb-3">{children}</div>
    </details>
  )
}
