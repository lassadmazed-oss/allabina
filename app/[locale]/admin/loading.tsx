import { PageSkeleton } from '@/components/admin/kit/Skeleton'
import { LOADING_LABEL } from '@/components/admin/loading-label'

/**
 * Every click in the admin answers at once (V4 speed: "a visible response under 100 ms"): this skeleton shows while the
 * server builds the page. A section with its own `loading.tsx` shows its own shape instead.
 * (loading.tsx gets no params: the language comes from the URL on the client side, so both texts are short and neutral.)
 */
export default function AdminLoading() {
  return <PageSkeleton label={LOADING_LABEL} />
}
