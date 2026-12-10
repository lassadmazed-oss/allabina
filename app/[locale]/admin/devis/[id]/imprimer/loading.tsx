import { PageSkeleton } from '@/components/admin/kit/Skeleton'
import { LOADING_LABEL } from '@/components/admin/loading-label'

export default function Loading() {
  return <PageSkeleton label={LOADING_LABEL} shape="sheet" tiles={false} chips={false} back />
}
