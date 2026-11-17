import type { Metadata, Viewport } from 'next'
import { Cairo } from 'next/font/google'
import { notFound } from 'next/navigation'
import { dirOf, getDict, isLocale } from '@/lib/i18n'
import '../globals.css'

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-cairo',
  display: 'swap',
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = getDict(isLocale(locale) ? locale : 'ar')
  return { title: { default: t.brand, template: `%s — ${t.brand}` }, description: t.tagline }
}

export const viewport: Viewport = { themeColor: '#0e3a5b' }

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()

  return (
    <html lang={locale} dir={dirOf(locale)} className={cairo.variable}>
      <body>{children}</body>
    </html>
  )
}
