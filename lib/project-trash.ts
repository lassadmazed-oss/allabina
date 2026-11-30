import 'server-only'
import { sb } from '@/lib/supabase'

/**
 * شنوّة مربوط بمشروع (30/11/2026، سلّة المشاريع): يتعرض قبل «احذف» وقبل «امسح نهائيًا» باش صاحب المشروع يعرف شنوّة باش
 * يتخبّى ولّا يتمسح. نفس الجداول اللي يمسحها purge_project.
 */
export type ProjectFootprint = {
  reports: number
  photos: number
  workers: number
  expenses: number
  orders: number
  advances: number
  documents: number
  estimates: number
  metres: number
  requests: string[]
}

export async function getProjectFootprint(projectId: string): Promise<ProjectFootprint> {
  const count = async (table: string) => {
    const { count: n } = await sb().from(table).select('id', { count: 'exact', head: true }).eq('project_id', projectId)
    return n ?? 0
  }
  const [reports, photos, workers, expenses, orders, advances, documents, estimates, metres, { data: requests }] = await Promise.all([
    count('site_reports'),
    count('site_media'),
    count('site_workers'),
    count('actual_expenses'),
    count('purchase_orders'),
    count('site_advances'),
    count('project_documents'),
    count('cost_estimates'),
    count('metres'),
    sb().from('housing_requests').select('ref').eq('project_id', projectId).order('created_at'),
  ])
  return { reports, photos, workers, expenses, orders, advances, documents, estimates, metres, requests: ((requests ?? []) as { ref: string }[]).map((r) => r.ref) }
}
