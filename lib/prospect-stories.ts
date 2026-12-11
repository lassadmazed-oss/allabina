/**
 * «قصّة النجاح متاع العون» (Saif 11/12/2026: «يبعث قصة النجاح نتاعو هو … ينجم دونك يوضحها ويوثقها بصور ولا بفيديوهات»،
 * ثمّ «قصّة النجاح داخلية، والمدير يقبلها قبل النشر»). قواعد برك، بلا قاعدة بيانات: الجداول في
 * 20270421090000_prospect_stories.sql، القراية في lib/prospect-stories-queries.ts، الكتابة في lib/actions/prospect-stories.ts.
 */

export const STORY_STATUSES = ['draft', 'pending', 'approved', 'returned'] as const
export type StoryStatus = (typeof STORY_STATUSES)[number]
/** لون الحالة في الكارطة */
export const STORY_TONE: Record<StoryStatus, 'dim' | 'gold' | 'ok' | 'warn'> = { draft: 'dim', pending: 'gold', approved: 'ok', returned: 'warn' }
export const isStoryStatus = (v: unknown): v is StoryStatus => typeof v === 'string' && (STORY_STATUSES as readonly string[]).includes(v)

/** «سطرين»: من 20 حرف كي يبعثها، 1000 أقصى (نفس قيد الجدول) */
export const STORY_BODY_MIN = 20
export const STORY_BODY_MAX = 1000
/** تصاور القصّة وفيديوها */
export const STORY_PHOTOS_MAX = 6
export const STORY_VIDEOS_MAX = 1
/** سبب الرجوع: نفس قيد الجدول */
export const STORY_NOTE_MAX = 500

/** الشركة حلّت حسابها (مربوطة بحساب شريك): كيما عمود «حلّت حسابها» في اللوحة */
export const accountOpened = (p: { supplier_id: string | null }): boolean => Boolean(p.supplier_id)

/** شكون يحكي قصّة الشركة: العون اللي عندو البطاقة، وإلّا اللي زادها */
export const storyAuthorOf = (p: { owner_id: string | null; created_by: string | null }): string | null => p.owner_id ?? p.created_by

/** العون يكتب ويهبّط كي تكون مسودّة ولّا رجعتلو */
export const storyEditable = (status: StoryStatus): boolean => status === 'draft' || status === 'returned'

export const cleanStoryText = (v: unknown, max: number): string =>
  String(v ?? '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, max)

export type StoryMissing = 'story_body' | 'story_media'

/** يتبعث للإدارة كي يكون فيه سطرين وتصويرة ولّا فيديو على الأقلّ */
export function storyMissing(body: string, media: number): StoryMissing | null {
  if (body.trim().length < STORY_BODY_MIN) return 'story_body'
  if (media < 1) return 'story_media'
  return null
}

/** الفريق يشوف القصص المقبولة؛ اللي مازالت عند العون ولّا تستنّى يشوفها العون متاعها واللي يتابع الشركاء */
export function storyVisible(story: { status: StoryStatus; agent_id: string }, viewer: { userId: string; followup: boolean }): boolean {
  return story.status === 'approved' || story.agent_id === viewer.userId || viewer.followup
}
