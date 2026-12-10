/**
 * The bin, as the CLIENT sees it (manager 10/12/2026): a request or a project the team put in the bin (deleted_at set)
 * is gone for him, with everything that hangs off it — its page, its offer, its quote, its contract, its payments, its
 * worksite and its papers answer «not found», and his lists skip it. The team's screens keep their own rules (the bin
 * itself, the restore).
 *
 * A request carries its project's state through ONE embed (housing_requests has one link to projects, named anyway):
 * select `REQUEST_PROJECT` next to `project_id`, then read the project through `liveProjectId`.
 */
export const REQUEST_PROJECT = 'request_project:projects!housing_requests_project_id_fkey(deleted_at)'

type Bin = { deleted_at: string | null }

/** PostgREST gives the one project as an object; the client's own typing reads an embed as a list: both are taken */
export type WithRequestProject = { project_id: string | null; request_project?: Bin | Bin[] | null }

/** the request's project, unless it is in the bin (a request read without `REQUEST_PROJECT` has none: closed by default) */
export const liveProjectId = (r: WithRequestProject): string | null => {
  const p = Array.isArray(r.request_project) ? r.request_project[0] : r.request_project
  return r.project_id && p && !p.deleted_at ? r.project_id : null
}
