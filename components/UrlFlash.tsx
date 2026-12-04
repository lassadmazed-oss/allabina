'use client'
import { useSearchParams } from 'next/navigation'
import { Banner } from '@/components/ui'

/**
 * الصفحات العمومية المخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): الصفحة ما تقراش `?…` في الخادم، فاللي
 * يتبدّل بيه يتقرا في المتصفّح. كلّ واحد يلزمو <Suspense> فوقو (الصفحة تتحضّر بلاه، والقطعة تجي في المتصفّح).
 */

/**
 * سطر «تمّ» ولّا «فمّا مشكل» بعد فعل (`?ok=` / `?err=`، lib/form.ts withFlash) — كيف <Flash> في components/ui.tsx.
 * النصوص اللي تلزم الصفحة برك (lib/form.ts flashTexts)، موش القاموس الكلّ.
 */
export function UrlFlash({ texts }: { texts: { ok: Record<string, string>; err: Record<string, string>; generic: string } }) {
  const params = useSearchParams()
  const err = params.get('err')
  const ok = params.get('ok')
  if (err) {
    return (
      <div className="mb-4">
        <Banner tone="bad">{texts.err[err] ?? texts.generic}</Banner>
      </div>
    )
  }
  if (ok && texts.ok[ok]) {
    return (
      <div className="mb-4">
        <Banner tone="ok">{texts.ok[ok]}</Banner>
      </div>
    )
  }
  return null
}

/** يحلّ `children` كي `?name=value`، وإلّا `otherwise` (مثلاً «شوف الكلّ» ↔ الباقي) */
export function WhenParam({ name, value, children, otherwise = null }: { name: string; value: string; children: React.ReactNode; otherwise?: React.ReactNode }) {
  return useSearchParams().get(name) === value ? children : otherwise
}

/** «استشر المعماري» على تصميم (`?modele=`): التصميم في الفورم وسطر يقولو — من تصاميمو هو برك */
export function ConsultAbout({ designs, label }: { designs: { slug: string; title: string }[]; label: string }) {
  const slug = useSearchParams().get('modele')
  const about = designs.find((d) => d.slug === slug)
  if (!about) return null
  return (
    <>
      <input type="hidden" name="model" value={about.slug} />
      <p className="rounded-lg bg-gold-soft px-3 py-2 text-sm text-brand-deep">
        {label}: <strong>{about.title}</strong>
      </p>
    </>
  )
}
