import { PageSkeleton } from '@/components/admin/kit/Skeleton'
import { getDict, toLocale } from '@/lib/i18n'

/**
 * Every click in the admin answers at once (V4 speed: "a visible response under 100 ms"): this skeleton shows while the
 * server builds the page. A section with its own `loading.tsx` shows its own shape instead.
 * (loading.tsx gets no params: the language comes from the URL on the client side, so both texts are short and neutral.)
 */
export default function AdminLoading() {
  return <PageSkeleton label={`${getDict(toLocale('ar')).v4admin.loading} · ${getDict(toLocale('fr')).v4admin.loading}`} />
}
