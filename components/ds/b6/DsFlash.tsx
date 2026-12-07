'use client'

import { useSearchParams } from 'next/navigation'

/**
 * سطر «تمّ» ولّا «فمّا مشكل» بعد فعل (`?ok=` / `?err=`) في الصفحات المخبّية، بشكل التصميم (الدفعة 6، 07/12/2026):
 * نفس UrlFlash (components/UrlFlash.tsx) ونفس النصوص (lib/form.ts flashTexts)، في كبسولة حمراء ولّا خضراء بأيقونتها.
 * يلزمو <Suspense> فوقو.
 */
export function DsUrlFlash({ texts }: { texts: { ok: Record<string, string>; err: Record<string, string>; generic: string } }) {
  const params = useSearchParams()
  const err = params.get('err')
  const ok = params.get('ok')
  const text = err ? (texts.err[err] ?? texts.generic) : ok ? texts.ok[ok] : null
  if (!text) return null
  return <DsFlashLine tone={err ? 'bad' : 'ok'}>{text}</DsFlashLine>
}

/** نفس الكبسولة، للصفحات اللي تقرا `?ok/err` في الخادم */
export function DsFlashLine({ tone, children }: { tone: 'ok' | 'bad'; children: React.ReactNode }) {
  return (
    <p className={`b6-flash b6-flash--${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <svg className="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {tone === 'bad' ? <path d="M12 8v5M12 16.5v.5M10.3 3.9 2.6 17.4A2 2 0 0 0 4.3 20.4h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /> : <path d="m5 12.5 4.5 4.5L19 7.5" />}
      </svg>
      <span>{children}</span>
    </p>
  )
}
