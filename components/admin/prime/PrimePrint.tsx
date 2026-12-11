import type { ReactNode } from 'react'
import { BrandLogo } from '@/components/Brand'

/**
 * البريم، القطعة 3ب: رأس الوثيقة المطبوعة («اطبع الكشف» و«ورقة البريم») ومربّع الإمضاء — نفس رأس الوصولات:
 * اللوغو واسم الشركة وعنوانها، والعنوان والثلاثي على الجنب الآخر.
 */
export function PrimeDocHead({ brand, company, address, title, quarter, extra }: { brand: string; company: string; address: string; title: string; quarter: string; extra?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand pb-4">
      <div>
        <BrandLogo alt={brand} className="h-12 w-auto" />
        <p className="mt-1 text-xs text-muted">{company}</p>
        <p className="text-xs text-muted">{address}</p>
      </div>
      <div className="text-end">
        <h1 className="display text-xl font-bold text-brand">{title}</h1>
        <p className="text-sm font-semibold">{quarter}</p>
        {extra}
      </div>
    </header>
  )
}

export function SignBox({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="avoid-break h-28 min-w-0 flex-1 rounded-lg border border-dashed border-line p-2 text-xs">
      <p className="font-semibold text-ink">{label}</p>
      <p className="text-muted">{hint}</p>
    </div>
  )
}
