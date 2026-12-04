'use client'
import Link from 'next/link'
import { createContext, useContext, useEffect, useState } from 'react'

/**
 * طريقة البناء في صفحة النموذج (04/12/2026، «سرعة الصفحات العمومية»).
 *
 * الصفحة تتحضّر مرّة وتتخبّى لكلّ زائر، فما تنجّمش تقرا ?methode= من الرابط. الخادم يحسب التقدير بكلّ طريقة مسبقاً
 * (نفس الحساب متاع المحاكي)، ويرسم كلّ واحد في لوحة؛ هنا نوريو لوحة الطريقة المختارة برك. الأزرار تبدّل الطريقة في
 * المتصفّح بلا ما ترجع للخادم، وتكتبها في الرابط (?methode=…) كيف قبل، باش الرابط يتبعث ويتفتح على نفس الطريقة.
 * رابط «احسب بالتفصيل» يمشي للمحاكي بالطريقة المختارة.
 */

type Methods = { codes: string[]; selected: string; choose: (code: string) => void }
const MethodContext = createContext<Methods | null>(null)

export function MethodProvider({ codes, defaultCode, children }: { codes: string[]; defaultCode: string; children: React.ReactNode }) {
  const [selected, setSelected] = useState(defaultCode)
  // الرابط اللي جا بيه (?methode=…): يتقرا كي تتحلّ الصفحة
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('methode')
    if (asked && codes.includes(asked)) setSelected(asked)
  }, [codes])
  const choose = (code: string) => {
    if (!codes.includes(code)) return
    setSelected(code)
    const url = new URL(window.location.href)
    url.searchParams.set('methode', code)
    // نفس الصفحة: Next ما يعاودش يطلبها (history متاع المتصفّح، Next 14.1+ يتبعها)
    window.history.replaceState(window.history.state, '', url)
  }
  return <MethodContext.Provider value={{ codes, selected, choose }}>{children}</MethodContext.Provider>
}

const useMethods = (): Methods => {
  const methods = useContext(MethodContext)
  if (!methods) throw new Error('MethodProvider ناقص')
  return methods
}

/** زرّ طريقة: مضغوط كي تكون هي المختارة */
export function MethodChip({ code, children }: { code: string; children: React.ReactNode }) {
  const { selected, choose } = useMethods()
  const on = code === selected
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => choose(code)}
      className={`tap cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}
    >
      {children}
    </button>
  )
}

/** التقدير بطريقة وحدة (يترسم في الخادم): يبان كي تكون هي المختارة */
export function MethodPanel({ code, children }: { code: string; children: React.ReactNode }) {
  const { selected } = useMethods()
  return (
    <div data-method={code} hidden={code !== selected}>
      {children}
    </div>
  )
}

/** «احسب بالتفصيل»: المحاكي بالطريقة المختارة */
export function MethodLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  const { selected } = useMethods()
  return (
    <Link href={selected ? `${href}&method=${encodeURIComponent(selected)}` : href} className={className}>
      {children}
    </Link>
  )
}
