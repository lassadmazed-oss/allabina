import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import { WORK_KINDS, isWorkKind } from '@/lib/work-kinds'
import SimulatorView from '../../simulateur-view'

/**
 * نسخة مخبّأة على الـ CDN لـ«المعطيات» (?kind=construction|cloture|amenagement) للزائر بلا جلسة: الـmiddleware يبعث الطلب
 * لهنا بلا تغيير العنوان في المتصفّح (>1.4ث ← ~100ms). نفس الشاشة متاع ../../simulateur-view.tsx (simulateur.html متاع
 * التصميم، 07/12/2026): البطاقة والتقدير الحيني في المتصفّح، والحساب المفصّل («شوف التقدير المفصّل») يمرّ لـ/simulateur.
 */
export const revalidate = 300
export const dynamicParams = false

export function generateStaticParams() {
  return WORK_KINDS.map((kind) => ({ kind }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; kind: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/simulateur', t), title: t.sim.title }
}

export default async function CachedSimulatorForm({ params }: { params: Promise<{ locale: string; kind: string }> }) {
  const { locale, kind } = await params
  return <SimulatorView locale={toLocale(locale)} sp={{ kind: isWorkKind(kind) ? kind : 'construction' }} />
}
