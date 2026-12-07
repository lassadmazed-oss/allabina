import { PageSkeleton } from '@/components/admin/kit/Skeleton'
import { LOADING_LABEL } from '@/components/admin/loading-label'

/** V4 speed: shown at once on click (and prefetched with the link), shaped like one project file and its pages (budget, handover, edit) */
export default function Loading() {
  return <PageSkeleton label={LOADING_LABEL} shape="file" tiles={false} chips={false} back />
}
