import '@/styles/v4/espaces.css'
import '@/styles/v4/company-space.css'
import { NOINDEX } from '@/lib/seo'

/**
 * فضاء الشريك وتسجيلو: ما يدخلش للبحث. قبل (حتّى 04/12/2026) كان التخطيط العامّ ([locale]/layout.tsx) يحسبها من مسار الطلب؛ توّا
 * الصفحات العمومية تعطي مسارها هي (pageSeo) باش تتخبّى، والفضاءات تاخذ noindex من هنا.
 */
export const metadata = NOINDEX

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
