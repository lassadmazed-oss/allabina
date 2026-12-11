import 'server-only'
import type { StoryStatus } from '@/lib/prospect-stories'
import { videoLinks } from '@/lib/site-video'
import { sb } from '@/lib/supabase'

/**
 * قراية قصص النجاح متاع العون (11/12/2026). القواعد في lib/prospect-stories.ts، الكتابة في lib/actions/prospect-stories.ts.
 */

export type Story = {
  id: string
  prospect_id: string
  agent_id: string
  body: string
  status: StoryStatus
  review_note: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  sent_at: string | null
  created_at: string
  updated_at: string
}

export type StoryMedia = { id: string; story_id: string; kind: 'photo' | 'video'; storage_path: string; mime: string; size_bytes: number | null; created_at: string }

export type StoryCompany = { id: string; ref: string; company_name: string; phone: string | null; status: string; supplier_id: string | null; owner_id: string | null; created_by: string | null }

const STORY = 'id, prospect_id, agent_id, body, status, review_note, reviewed_by, reviewed_at, sent_at, created_at, updated_at'
const MEDIA = 'id, story_id, kind, storage_path, mime, size_bytes, created_at'
const COMPANY = 'id, ref, company_name, phone, status, supplier_id, owner_id, created_by'

export async function getProspectForStory(prospectId: string): Promise<StoryCompany | null> {
  const { data } = await sb().from('partner_prospects').select(COMPANY).eq('id', prospectId).maybeSingle()
  return (data as StoryCompany | null) ?? null
}

export async function getStoryOfProspect(prospectId: string): Promise<Story | null> {
  const { data } = await sb().from('partner_prospect_stories').select(STORY).eq('prospect_id', prospectId).maybeSingle()
  return (data as Story | null) ?? null
}

/** قصّة كاملة: الشركة، التصاور والفيديو (بروابط مشاهدة قصيرة الأجل) */
export async function getStoryFile(id: string): Promise<{ story: Story; company: StoryCompany | null; media: StoryMedia[]; videos: Map<string, string> } | null> {
  const { data } = await sb().from('partner_prospect_stories').select(STORY).eq('id', id).maybeSingle()
  const story = (data as Story | null) ?? null
  if (!story) return null
  const [company, { data: media }] = await Promise.all([
    getProspectForStory(story.prospect_id),
    sb().from('partner_prospect_story_media').select(MEDIA).eq('story_id', id).order('created_at', { ascending: true }).limit(20),
  ])
  const list = (media ?? []) as StoryMedia[]
  const videos = await videoLinks(list.filter((m) => m.kind === 'video').map((m) => m.storage_path))
  return { story, company, media: list, videos }
}

export type StoryCard = Story & { company: { ref: string; company_name: string } | null; photo: string | null; photos: number; videos: number }

/** القائمة: قصص عون (كلّ الحالات)، ولّا قصص الفريق بحالة وحدة — بأوّل تصويرة وعدد التصاور والفيديوات */
export async function getStoryCards(filter: { agentId?: string; status?: StoryStatus }, limit = 60): Promise<StoryCard[]> {
  let q = sb().from('partner_prospect_stories').select(STORY)
  if (filter.agentId) q = q.eq('agent_id', filter.agentId)
  if (filter.status) q = q.eq('status', filter.status)
  const { data } = await q.order('updated_at', { ascending: false }).limit(limit)
  const stories = (data ?? []) as Story[]
  if (stories.length === 0) return []
  const ids = stories.map((s) => s.id)
  const pids = [...new Set(stories.map((s) => s.prospect_id))]
  const [{ data: media }, { data: companies }] = await Promise.all([
    sb().from('partner_prospect_story_media').select('id, story_id, kind').in('story_id', ids).order('created_at', { ascending: true }).limit(ids.length * 8),
    sb().from('partner_prospects').select('id, ref, company_name').in('id', pids).limit(pids.length),
  ])
  const byCompany = new Map(((companies ?? []) as { id: string; ref: string; company_name: string }[]).map((c) => [c.id, c]))
  const rows = (media ?? []) as { id: string; story_id: string; kind: string }[]
  return stories.map((s) => {
    const own = rows.filter((m) => m.story_id === s.id)
    const photos = own.filter((m) => m.kind === 'photo')
    return { ...s, company: byCompany.get(s.prospect_id) ?? null, photo: photos[0]?.id ?? null, photos: photos.length, videos: own.length - photos.length }
  })
}

/** ملفّ صورة (للـ/api/files): القصّة متاعها باش نعرفو شكون يشوفها */
export async function getStoryPhoto(id: string): Promise<{ storage_path: string; mime: string; status: StoryStatus; agent_id: string } | null> {
  const { data } = await sb().from('partner_prospect_story_media').select('storage_path, mime, kind, partner_prospect_stories!inner(status, agent_id)').eq('id', id).eq('kind', 'photo').maybeSingle()
  if (!data) return null
  const row = data as unknown as { storage_path: string; mime: string; partner_prospect_stories: { status: StoryStatus; agent_id: string } }
  return { storage_path: row.storage_path, mime: row.mime, status: row.partner_prospect_stories.status, agent_id: row.partner_prospect_stories.agent_id }
}
