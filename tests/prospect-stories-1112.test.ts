import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PROSPECTION_BOARD } from '@/lib/i18n/prospection-board'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import { STORY_BODY_MIN, STORY_STATUSES, accountOpened, cleanStoryText, isStoryStatus, storyAuthorOf, storyEditable, storyMissing, storyVisible } from '@/lib/prospect-stories'

/**
 * «قصّة النجاح متاع العون» (Saif 11/12/2026: «يبعث قصة النجاح نتاعو هو … يوثقها بصور ولا بفيديوهات»، ثمّ «قصّة النجاح
 * داخلية، والمدير يقبلها قبل النشر»، و«ا نبني «أ» بالخطّة هذي»).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MIGRATION = '20270421090000_prospect_stories.sql'
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const ACTIONS = read('lib/actions/prospect-stories.ts')
const row = (kind: string, payload: NotificationRow['payload']): NotificationRow => ({ id: 1, kind, request_id: null, payload, link: '/admin/prospection/histoires/x', read_at: null, created_at: '2026-12-11T08:00:00Z' })

describe('the tables and the bell', () => {
  it('one story per company, with its photos and video; server-only (RLS on, no policy)', () => {
    const sql = read(`supabase/migrations/${MIGRATION}`)
    expect(sql).toContain('create table partner_prospect_stories (')
    expect(sql).toContain('prospect_id uuid not null unique references partner_prospects (id) on delete cascade')
    expect(sql).toContain("status text not null default 'draft' check (status in ('draft', 'pending', 'approved', 'returned'))")
    expect(sql).toContain('create table partner_prospect_story_media (')
    expect(sql).toContain("kind text not null check (kind in ('photo', 'video'))")
    expect(sql).toContain('alter table partner_prospect_stories enable row level security;')
    expect(sql).toContain('alter table partner_prospect_story_media enable row level security;')
    expect(sql).not.toMatch(/create policy/i)
  })

  it('the bell rule keeps every kind of the missions one and adds the two story kinds', () => {
    expect(kinds(MIGRATION)).toEqual([...kinds('20270420090000_prospect_missions.sql'), 'staff.prospect_story', 'prospect_story_decided'])
  })

  it('the manager reads the company and who wrote it; the agent reads the decision and the reason', () => {
    expect(notificationLine(row('staff.prospect_story', { ref: 'PRS-0224', name: 'SYPHAX BETON', by: 'Agent' }), ar, 'ar').text).toBe('قصّة نجاح جديدة تستنّى موافقتك: SYPHAX BETON — Agent')
    expect(notificationLine(row('prospect_story_decided', { name: 'SYPHAX BETON', status: 'approved', note: null }), ar, 'ar').text).toBe('قصّة النجاح متاعك تقبلت — SYPHAX BETON')
    expect(notificationLine(row('prospect_story_decided', { name: 'SYPHAX BETON', status: 'returned', note: 'التصاور مظلمة' }), ar, 'ar').text).toBe('قصّة النجاح متاعك رجعتلك تصلّحها — SYPHAX BETON: «التصاور مظلمة»')
    expect(notificationLine(row('prospect_story_decided', { name: 'Magic', status: 'approved' }), fr, 'fr').text).toBe('Votre récit de réussite est accepté — Magic')
  })

  it('both notices open the story in the admin bell (a link under /admin), never a client space', () => {
    expect(ACTIONS).toContain("`/admin/prospection/histoires/${id}`, session.userId)")
    expect(ACTIONS).toContain('`/admin/prospection/histoires/${id}`,\n  )')
  })
})

describe('the rules', () => {
  it('four states, only draft and returned stay with the agent', () => {
    expect(STORY_STATUSES).toEqual(['draft', 'pending', 'approved', 'returned'])
    expect(STORY_STATUSES.filter(storyEditable)).toEqual(['draft', 'returned'])
    expect(isStoryStatus('approved')).toBe(true)
    expect(isStoryStatus('published')).toBe(false)
  })

  it('a story is written once the company has opened its account, by the agent who has its card', () => {
    expect(accountOpened({ supplier_id: 'sup' })).toBe(true)
    expect(accountOpened({ supplier_id: null })).toBe(false)
    expect(storyAuthorOf({ owner_id: 'agent', created_by: 'boss' })).toBe('agent')
    expect(storyAuthorOf({ owner_id: null, created_by: 'boss' })).toBe('boss')
  })

  it('sent with two lines and one photo or video at least', () => {
    expect(storyMissing('', 3)).toBe('story_body')
    expect(storyMissing('x'.repeat(STORY_BODY_MIN - 1), 3)).toBe('story_body')
    expect(storyMissing('x'.repeat(STORY_BODY_MIN), 0)).toBe('story_media')
    expect(storyMissing('x'.repeat(STORY_BODY_MIN), 1)).toBeNull()
    expect(cleanStoryText('  a\r\nb  ', 10)).toBe('a\nb')
    expect(cleanStoryText('x'.repeat(20), 5)).toBe('xxxxx')
  })

  it('internal: the team sees approved stories; the rest only their agent and the manager', () => {
    const story = (status: (typeof STORY_STATUSES)[number]) => ({ status, agent_id: 'agent' })
    expect(storyVisible(story('approved'), { userId: 'other', followup: false })).toBe(true)
    expect(storyVisible(story('pending'), { userId: 'other', followup: false })).toBe(false)
    expect(storyVisible(story('draft'), { userId: 'agent', followup: false })).toBe(true)
    expect(storyVisible(story('pending'), { userId: 'boss', followup: true })).toBe(true)
  })
})

describe('the actions and the files route', () => {
  it('the agent writes only his own story, the manager decides, a reason is required to send it back', () => {
    expect(ACTIONS).toContain("if (story.agent_id !== session.userId) return { error: 'forbidden' }")
    expect(ACTIONS).toContain("if (!storyEditable(story.status)) return { error: 'story_locked' }")
    expect(ACTIONS).toContain("if (storyAuthorOf(company) !== session.userId) redirect(withFlash(back, 'err', 'story_not_yours'))")
    expect(ACTIONS).toContain("if (!accountOpened(company)) redirect(withFlash(back, 'err', 'story_no_account'))")
    expect(ACTIONS).toContain("const session = await requireStaff(locale, 'suppliers.followup')")
    expect(ACTIONS).toContain("if (decision === 'returned' && !note) redirect(")
    // قرار واحد: القصّة لازم تكون تستنّى (زوز مديرين في نفس الوقت)
    expect(ACTIONS).toContain(".eq('status', 'pending')")
  })

  it('the bell only: no SMS, no e-mail', () => {
    const imports = ACTIONS.split('\n').filter((l) => l.startsWith('import '))
    expect(imports.join('\n')).not.toMatch(/sms|mail|outbox/i)
  })

  it('photos go through the site bucket (no GPS/EXIF), the video straight to storage, and the route is team-only', () => {
    expect(ACTIONS).toContain("const stored = await storeUpload('site', file)")
    expect(ACTIONS).toContain('const file = await checkUploadedVideo(path)')
    const route = read('app/api/files/[kind]/[id]/route.ts')
    expect(route).toContain("if (kind === 'prospect-story') {")
    expect(route).toContain("if (!photo || viewer?.kind !== 'staff' || !viewer.permissions.has('suppliers.read')) return notFound()")
    expect(route).toContain("'private, max-age=86400, immutable'")
  })

  it('never on a public page', () => {
    // القراية ما تتعملش كان في الإدارة، باب الزيارة متاع العون، ومسلك الملفّات (فريق برك)
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name).replace(/\\/g, '/')] : []))
    const readers = ['app', 'components'].flatMap(walk).filter((f) => read(f).includes('prospect-stories-queries'))
    expect(readers.filter((f) => !f.startsWith('app/[locale]/admin/') && f !== 'app/[locale]/tache/commercial/page.tsx' && f !== 'app/api/files/[kind]/[id]/route.ts')).toEqual([])
    expect(read('app/[locale]/admin/prospection/histoires/page.tsx')).toContain("requireStaff(locale, 'suppliers.read')")
    expect(read('app/[locale]/admin/prospection/histoires/[id]/page.tsx')).toContain('if (!storyVisible(story, { userId: session.userId, followup: manager })) notFound()')
  })
})

describe('the words', () => {
  it('Arabic and French have the same keys, and French uses a narrow space before «:» and «?»', () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : [k]))
    expect(keys(PROSPECTION_BOARD.fr.story)).toEqual(keys(PROSPECTION_BOARD.ar.story))
    const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'object' ? flat(v) : [v as string]))
    for (const text of flat(PROSPECTION_BOARD.fr.story)) expect(text).not.toMatch(/ [:?]/)
  })
})
