import 'server-only'
import { projectLeadOf, type ProjectLead } from '@/lib/client-space'
import { getMissionProjects, getPartnerMissions, partnerView, type Mission, type MissionProject } from '@/lib/mission-queries'
import type { FileStage } from '@/lib/project-file'
import { getFileSteps } from '@/lib/project-file-queries'
import { sb } from '@/lib/supabase'
import { focusMission } from '../homes'

/**
 * (Lives outside the partner space's folder, like `leads.ts`: §10.3 keeps the clients' and the projects' tables out of
 * the partner space's own files. What leaves here is what the architect already sees on his mission page — the
 * project without its name (`partnerView`) — plus the file's stage, never an amount.)
 *
 * The architect's home (order F, owner's go 07/12): the mission in hand, the project it is about, how far the file
 * is (the 7 bars), the team member who follows it (call · WhatsApp), and the other missions waiting for his answer.
 */
export type ArchitectHome = {
  mission: Mission | null
  project: MissionProject | null
  stage: FileStage | null
  lead: ProjectLead | null
  /** missions sent to him and not answered yet, the focused one left out */
  waiting: Mission[]
  /** all his missions («الكلّ (n)») */
  count: number
}

export async function getArchitectHome(supplierId: string): Promise<ArchitectHome> {
  const missions = await getPartnerMissions(supplierId)
  const mission = focusMission(missions)
  const waiting = missions.filter((m) => m.status === 'sent' && m.id !== mission?.id)
  if (!mission) return { mission: null, project: null, stage: null, lead: null, waiting, count: missions.length }

  const [projects, { data: file }, lead] = await Promise.all([
    getMissionProjects([mission.project_id]),
    sb().from('projects').select('id, status, created_at, contract_signed_on, contract_amount').eq('id', mission.project_id).maybeSingle(),
    projectLeadOf(mission.project_id),
  ])
  const full = projects.get(mission.project_id)
  const steps = file
    ? await getFileSteps([
        {
          id: file.id as string,
          status: file.status as string,
          created_at: file.created_at as string,
          contract_signed_on: (file.contract_signed_on as string | null) ?? null,
          contract_priced: file.contract_amount !== null,
        },
      ])
    : null
  return {
    mission,
    project: full ? partnerView(full) : null,
    stage: steps?.get(mission.project_id)?.stage ?? null,
    lead,
    waiting,
    count: missions.length,
  }
}
