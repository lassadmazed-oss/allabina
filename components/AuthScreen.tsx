import Image from 'next/image'
import Link from 'next/link'
import { BrandLogo } from '@/components/Brand'
import type { Dict, Locale } from '@/lib/i18n'
import Icon from '@/components/Icon'

/**
 * شاشة الدخول والتسجيل على طريقة مزاد (صاحب المشروع، 03/12/2026: «ليتاب نتاع لا كرياسيون دو كونت نحبها كيما مزاد»):
 * في الشاشة الكبيرة تصويرة على جنب وعليها الوعد وثلاث نقاط، والكارت على الجنب الآخر. في التليفون التصويرة فوق
 * والكارت طالع عليها. النقاط حاجات موجودة في الموقع — لا أرقام ولا وعود.
 */
export default function AuthScreen({ locale, t, title, wide = false, children, below }: { locale: Locale; t: Dict; title?: string; wide?: boolean; children: React.ReactNode; below?: React.ReactNode }) {
  const a = t.authScreen
  return (
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-2">
      <aside className="relative h-56 overflow-hidden sm:h-72 lg:sticky lg:top-0 lg:h-dvh">
        <Image src="/accueil/maison.webp" alt="" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-brand-deep/85 via-brand-deep/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 hidden p-10 text-white lg:block xl:p-14">
          <p className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">{a.heroEyebrow}</p>
          <p className="display mt-4 max-w-md text-4xl leading-tight font-extrabold xl:text-5xl">{a.heroTitle}</p>
          <ul className="mt-6 grid gap-4">
            {a.points.map((p) => (
              <li key={p.title} className="flex items-center gap-3">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 backdrop-blur"><Icon name="check" className="size-5" /></span>
                <span>
                  <span className="block text-sm font-bold">{p.title}</span>
                  <span className="block text-xs text-white/80">{p.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="relative z-10 -mt-16 px-4 pb-10 sm:-mt-24 lg:mt-0 lg:grid lg:place-items-center lg:py-10">
        <div className={`mx-auto w-full ${wide ? 'max-w-lg' : 'max-w-md'}`}>
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-lg sm:p-8">
            <Link href={`/${locale}`} className="mx-auto block w-fit">
              <BrandLogo alt={t.brand} className="h-14 w-auto sm:h-16" />
            </Link>
            {title ? <h1 className="display mt-4 mb-6 text-center text-2xl font-extrabold text-ink">{title}</h1> : <div className="mb-5" />}
            {children}
          </div>
          {below && <div className="mt-5 grid gap-2 text-center text-sm text-muted">{below}</div>}
        </div>
      </main>
    </div>
  )
}
