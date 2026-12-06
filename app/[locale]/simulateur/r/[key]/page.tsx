import { notFound } from 'next/navigation'
import { filterKey, readFilterKey } from '@/lib/filter-key'
import { getDict, toLocale } from '@/lib/i18n'
import { publicMethods, publicModels } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import SimulatorView from '../../simulateur-view'

/**
 * تقدير الزائر بمعطيات روابط النماذج، مخبّي (السرعة، 06/12/2026): «/simulateur?type=villa&area=220&floors=2» ←
 * «/simulateur/r/type.villa~area.220~floors.2» (الـmiddleware، lib/filter-key.ts) والعنوان في المتصفّح ما يتبدّلش.
 * كلّ تقدير يتحضّر مرّة ويتخبّى لكلّ زائر (5 دقايق، ولّا revalidatePublic كي تتبدّل الأثمان).
 * بلا جلسة: صاحب الحساب يمشي للمحاكي العادي (../../page.tsx). روابط النماذج تتسخّن بعد كلّ نشرة (warm:pages).
 */
export const revalidate = 300

/** روابط النماذج («احسب كلفة هذا النموذج»، بلا طريقة وبكلّ طريقة: MethodLink) وصفحات الطرق تتحضّر في البناء؛ الأخرى أوّل مرّة */
export async function generateStaticParams(): Promise<{ key: string }[]> {
  const [models, methods] = await Promise.all([publicModels(), publicMethods()])
  // «احسب بهذه الطريقة» من صفحات الطرق (?method=bloc وحدها)
  const keys = new Set<string>(methods.map((x) => filterKey('simulateur', new URLSearchParams({ method: x.code }))).filter((k): k is string => !!k))
  for (const model of models) {
    for (const method of ['', ...methods.map((x) => x.code)]) {
      const q = new URLSearchParams({ type: model.housing_type, area: String(model.area_m2), floors: String(model.floors) })
      if (method) q.set('method', method)
      const key = filterKey('simulateur', q)
      if (key) keys.add(key)
    }
  }
  return [...keys].map((key) => ({ key }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/simulateur', t), title: t.sim.title }
}

export default async function CachedEstimate({ params }: { params: Promise<{ locale: string; key: string }> }) {
  const { locale, key } = await params
  const sp = readFilterKey('simulateur', key)
  if (!sp) notFound()
  return <SimulatorView locale={toLocale(locale)} sp={sp} />
}
