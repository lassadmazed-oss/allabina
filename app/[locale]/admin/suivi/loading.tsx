import { PageSkeleton } from '@/components/admin/kit/Skeleton'
import { LOADING_LABEL } from '@/components/admin/loading-label'

/** V4 speed: shown at once on click (and prefetched with the link), shaped like the follow-up board (one column per stage) */
export default function Loading() {
  return <PageSkeleton label={LOADING_LABEL} shape="board" tiles={false} />
}
