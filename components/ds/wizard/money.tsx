import { amountWords } from '@/lib/amount-words'
import type { Locale } from '@/lib/i18n'

/**
 * المبالغ كيما wizard.js في التصميم («179 294,118 د.ت»: فراغ ما يتقصّش بين الآلاف، فاصلة قبل الملّيمات)، وتحت كلّ مبلغ
 * حروفو (`ds-words`) — للمعالج في المتصفّح ولصفحة التقدير في الخادم.
 */
export const group = (n: number) => String(Math.trunc(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
export const fmt = (n: number) => {
  const m = Math.round(Math.abs(n) * 1000)
  return `${n < 0 ? '-' : ''}${group(Math.floor(m / 1000))},${String(m % 1000).padStart(3, '0')}`
}

export function Dt({ v, locale }: { v: number; locale: Locale }) {
  return (
    <span className="ds-dt">
      <bdi dir="ltr">{fmt(v)}</bdi> {locale === 'fr' ? 'DT' : 'د.ت'}
    </span>
  )
}

export const Words = ({ v, locale, dark = false, className = '' }: { v: number; locale: Locale; dark?: boolean; className?: string }) =>
  v > 0 ? <span className={`ds-words${dark ? ' ds-words--dark' : ''}${className ? ` ${className}` : ''}`}>{amountWords(v, locale)}</span> : null
