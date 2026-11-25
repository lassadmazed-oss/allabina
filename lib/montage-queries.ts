import 'server-only'
import { toSort, type Network } from '@/lib/montage'
import { sb } from '@/lib/supabase'

/**
 * المونتاج والنشر (25/11/2026): «الصور الكل تتلمّ في بلاصة بتاع المونتاج … وتجيب اسم المشروع متاعها». المشاريع
 * اللي فيها تصاور ولّا فيديوات، كلّ وحدة باسمها ومرجعها، الأحدث في الأوّل. لمسؤول النشر وحدو (الصفحات تفحص).
 */

export type MontageProject = {
  id: string
  name: string
  ref: string
  photos: number
  videos: number
  finals: number
  toSort: number
  last: string | null
  /** أحدث تصويرة (موش منحّاة): غلاف البطاقة */
  cover: string | null
  story: 'draft' | 'published' | null
}

type Row = { id: string; project_id: string; kind: 'photo' | 'video'; report_id: string | null; in_story: boolean; discarded_at: string | null; is_final: boolean; created_at: string }

export async function getMontageProjects(): Promise<MontageProject[]> {
  const { data } = await sb()
    .from('site_media')
    .select('id, project_id, kind, report_id, in_story, discarded_at, is_final, created_at')
    .order('created_at', { ascending: false })
    .limit(20000)
  const rows = (data ?? []) as Row[]
  const byProject = new Map<string, Omit<MontageProject, 'name' | 'ref' | 'story'>>()
  for (const m of rows) {
    const p = byProject.get(m.project_id) ?? { id: m.project_id, photos: 0, videos: 0, finals: 0, toSort: 0, last: null, cover: null }
    if (m.is_final) p.finals++
    else if (m.kind === 'photo') p.photos++
    else p.videos++
    if (toSort(m)) p.toSort++
    if (p.last === null) p.last = m.created_at
    if (p.cover === null && m.kind === 'photo' && m.discarded_at === null) p.cover = m.id
    byProject.set(m.project_id, p)
  }
  const ids = [...byProject.keys()]
  if (ids.length === 0) return []
  const [{ data: projects }, { data: stories }] = await Promise.all([
    sb().from('projects').select('id, name, ref').in('id', ids),
    sb().from('success_stories').select('project_id, status').in('project_id', ids),
  ])
  const names = new Map(((projects ?? []) as { id: string; name: string; ref: string }[]).map((p) => [p.id, p]))
  const status = new Map(((stories ?? []) as { project_id: string; status: 'draft' | 'published' }[]).map((s) => [s.project_id, s.status]))
  return ids
    .filter((id) => names.has(id))
    .map((id) => ({ ...(byProject.get(id) as Omit<MontageProject, 'name' | 'ref' | 'story'>), name: names.get(id)!.name, ref: names.get(id)!.ref, story: status.get(id) ?? null }))
}

/** عدد اللي يستنّى الفرز في الحضائر الكلّ: علامة القائمة */
export async function countToSort(): Promise<number> {
  const { count } = await sb()
    .from('site_media')
    .select('id', { count: 'exact', head: true })
    .is('report_id', null)
    .eq('in_story', false)
    .is('discarded_at', null)
    .eq('is_final', false)
  return count ?? 0
}

/**
 * منشور على شبكة: رابط حطّو المسؤول باليد، ولّا نشرتو المنصّة مباشرة (via_api، 25/11/2026). إنستغرام يحضّر الفيديو
 * قبل ما ينشر: «pending» بلا رابط حتّى يكمّل.
 */
export type MediaPost = { media_id: string; network: Network; url: string | null; posted_at: string; posted_by: string | null; via_api: boolean; status: 'pending' | 'done' }

/** روابط المنشورات على الشبكات، لكلّ فيديو نهائي */
export async function getMediaPosts(mediaIds: string[]): Promise<Map<string, MediaPost[]>> {
  const out = new Map<string, MediaPost[]>()
  if (mediaIds.length === 0) return out
  const { data } = await sb()
    .from('media_posts')
    .select('media_id, network, url, posted_at, via_api, status, users!media_posts_posted_by_fkey(full_name)')
    .in('media_id', mediaIds)
    .order('posted_at')
  type PostRow = { media_id: string; network: Network; url: string | null; posted_at: string; via_api: boolean; status: 'pending' | 'done'; users: { full_name: string } | null }
  for (const p of (data ?? []) as unknown as PostRow[]) {
    const list = out.get(p.media_id) ?? []
    list.push({ media_id: p.media_id, network: p.network, url: p.url, posted_at: p.posted_at, posted_by: p.users?.full_name ?? null, via_api: p.via_api === true, status: p.status === 'pending' ? 'pending' : 'done' })
    out.set(p.media_id, list)
  }
  return out
}
