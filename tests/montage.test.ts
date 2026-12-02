import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { NETWORKS, isNetwork, postUrlOk, sectionOf, toSort } from '@/lib/montage'
import { PERMISSIONS, ROLE_MATRIX } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'
import { storyAccessOf } from '@/lib/sites'

/**
 * المونتاج والنشر — صاحب المشروع (25/11/2026): «شوف الصور اللي تجينا من عند أي واحد عطيناه الأوبسيون بتاع التصوير،
 * دونك احنا نمنجوها ونرجعوها سكس ستوري … ما فما حتى واحد ينشر … إلا اللي مش نعطيوه البوبليكاسيون يثبت فيها
 * ويمنتجها ويخرجها فيديو واضح ومزيان … حتى المونتاج راهو تاج عنا»، ثمّ «صور كل مشروع … تجي تبع المشروع هذاك».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270114090000_montage.sql')
const ACTIONS = read('lib/actions/montage.ts')
const SITES = read('lib/actions/sites.ts')
const MEDIA = read('lib/actions/story-media.ts')
const body = (src: string, name: string) => {
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function ', start + 1)
  return src.slice(start, next < 0 ? undefined : next)
}

describe('العلامة: مسؤول النشر والمونتاج', () => {
  it('علامة وحدة للشخص، في مجموعة الحضائر، والإدارة عندها', () => {
    expect(PERMISSIONS).toContain('media.publish')
    expect(RIGHTS_GROUPS.find((g) => g.key === 'sites')?.codes).toContain('media.publish')
    expect(ROLE_MATRIX.super_admin).toContain('media.publish')
    expect(ROLE_MATRIX.admin).toContain('media.publish')
    // ما تتعطاش لدور آخر من البذرة: الإدارة تعطيها لشخص من بطاقتو
    for (const role of ['resp_technique', 'chef_projet', 'chef_chantier', 'architecte', 'photographe'] as const) expect(ROLE_MATRIX[role], role).not.toContain('media.publish')
    expect(SQL).toContain("('media.publish', 'sites',")
    expect(SQL).toContain("  ('super_admin', 'media.publish'),\n  ('admin', 'media.publish')\n) as m (role_code, permission_code)")
    expect(read('lib/rbac.ts')).toContain("'media.publish': 'sites.work',")
  })

  it('المسؤول يدخل كلّ قصّة؛ اللي يصوّر يبعث برك', () => {
    expect(storyAccessOf(new Set(['sites.work', 'media.publish']), null, null)).toMatchObject({ prepare: true, publisher: true })
    expect(storyAccessOf(new Set(['sites.work']), null, 'morning')).toMatchObject({ prepare: true, publisher: false })
    expect(storyAccessOf(new Set(['media.publish']), null, null)).toBeNull()
  })
})

describe('الخام', () => {
  it('ما يبعثو المصوّرون يمشي للخام، موش للقصّة', () => {
    expect(body(MEDIA, 'uploadStoryPhotosAction')).toContain('in_story: false,')
    expect(body(MEDIA, 'saveStoryVideoAction')).toContain('in_story: false,')
    expect(MEDIA).not.toContain('in_story: true')
  })

  it('يستنّى الفرز: من فريق القصّة، موش في القصّة، موش منحّى، موش نهائي', () => {
    const base = { report_id: null, in_story: false, discarded_at: null, is_final: false }
    expect(toSort(base)).toBe(true)
    expect(toSort({ ...base, report_id: 'r1' })).toBe(false)
    expect(toSort({ ...base, in_story: true })).toBe(false)
    expect(toSort({ ...base, discarded_at: '2026-11-25T10:00:00Z' })).toBe(false)
    expect(toSort({ ...base, is_final: true })).toBe(false)
    expect(sectionOf({ ...base, is_final: true, in_story: true })).toBe('final')
    expect(sectionOf({ ...base, discarded_at: 'x' })).toBe('discarded')
    expect(sectionOf({ ...base, in_story: true })).toBe('story')
    expect(sectionOf(base)).toBe('raw')
  })

  it('«والزايدة ينحيها»: تتخبّى وتخرج من القصّة، وما تتفسخش — وترجع بضغطة', () => {
    const discard = body(ACTIONS, 'discardMediaAction')
    expect(discard).toContain("{ discarded_at: new Date().toISOString(), discarded_by: actor.userId, in_story: false }")
    expect(discard).toContain('{ discarded_at: null, discarded_by: null }')
    expect(discard).not.toContain('.delete(')
    expect(SQL).toContain('check (discarded_at is null or not in_story)')
    // المنحّاة ما تدخلش القصّة
    expect(body(SITES, 'setStoryMediaAction')).toContain("if (on) update = update.is('discarded_at', null)")
  })
})

describe('الفيديو النهائي والنشر على الشبكات', () => {
  it('الفيديو النهائي: مباشرة للتخزين، يتفحص، ويتسجّل «نهائي»', () => {
    expect(body(ACTIONS, 'prepareFinalVideoAction')).toContain("if (size > VIDEO_MAX_BYTES) return { ok: false, error: 'video_too_big' }")
    const save = body(ACTIONS, 'saveFinalVideoAction')
    expect(save).toContain('const file = await checkUploadedVideo(path)')
    expect(save).toContain('is_final: true,')
    expect(save).toContain('await removeVideo(path)')
    expect(SQL).toContain("check (not is_final or (kind = 'video' and storage_path is not null))")
  })

  it('ثلاث شبكات، ورابط المنشور من نطاق الشبكة المختارة', () => {
    expect([...NETWORKS]).toEqual(['facebook', 'instagram', 'tiktok'])
    expect(isNetwork('youtube')).toBe(false)
    expect(postUrlOk('facebook', 'https://www.facebook.com/allabina/videos/123')).toBe(true)
    expect(postUrlOk('facebook', 'https://fb.watch/abc123/')).toBe(true)
    expect(postUrlOk('instagram', 'https://www.instagram.com/reel/abc/')).toBe(true)
    expect(postUrlOk('tiktok', 'https://www.tiktok.com/@allabina/video/1')).toBe(true)
    // شبكة أخرى، http، نطاق يقلّد، فراغ
    expect(postUrlOk('tiktok', 'https://www.instagram.com/reel/abc/')).toBe(false)
    expect(postUrlOk('facebook', 'http://www.facebook.com/x/y/z')).toBe(false)
    expect(postUrlOk('facebook', 'https://facebook.com.evil.example/x')).toBe(false)
    expect(postUrlOk('instagram', 'https://www.instagram.com/re el/')).toBe(false)
    expect(SQL).toContain("network text not null check (network in ('facebook', 'instagram', 'tiktok')),")
    expect(SQL).toContain('unique (media_id, network)')
    expect(SQL).toContain('alter table media_posts enable row level security;')
  })

  it('الرابط لفيديو نهائي متاع نفس المشروع برك', () => {
    for (const name of ['savePostAction', 'removePostAction']) {
      expect(body(ACTIONS, name), name).toContain(".eq('id', id).eq('project_id', projectId).eq('is_final', true).maybeSingle()")
    }
    expect(body(ACTIONS, 'savePostAction')).toContain("if (!postUrlOk(network, url)) redirect(")
  })
})

describe('ما ينشر حدّ كان المسؤول', () => {
  it('كلّ عملية المونتاج: علامة المسؤول أوّل سطر', () => {
    const names = [...ACTIONS.matchAll(/export async function (\w+)\(/g)].map((m) => m[1])
    expect(names).toEqual(['discardMediaAction', 'prepareFinalVideoAction', 'saveFinalVideoAction', 'savePostAction', 'removePostAction'])
    for (const name of names) expect(body(ACTIONS, name), name).toContain("requireStaff(locale, 'media.publish')")
  })

  it('القصّة: العنوان والاختيار للمسؤول، والنشر بعلامتو', () => {
    for (const name of ['saveStoryAction', 'setStoryMediaAction']) expect(body(SITES, name), name).toContain("if (!access.publisher) redirect(withFlash(page, 'err', 'forbidden'))")
    expect(body(SITES, 'publishStoryAction')).toContain("const actor = await requireStaff(locale, 'media.publish')")
  })

  it('الشاشتان والقائمة: للمسؤول وحدو', () => {
    for (const file of ['app/[locale]/admin/montage/page.tsx', 'app/[locale]/admin/montage/[id]/page.tsx']) expect(read(file), file).toContain("await requireStaff(locale, 'media.publish')")
    expect((read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))).toContain("if (has('media.publish')) {")
    // تصاوير الحضائر الكلّ للمسؤول، وتصاوير القصّة لمن يصوّرلها
    expect(read('app/api/files/[kind]/[id]/route.ts')).toContain("viewer.permissions.has('media.publish')")
  })

  it('كلّ مشروع وحدو باسمو، الأحدث في الأوّل', () => {
    const q = read('lib/montage-queries.ts')
    expect(q).toContain(".order('created_at', { ascending: false })")
    expect(q).toContain("sb().from('projects').select('id, name, ref').in('id', ids)")
    expect(read('app/[locale]/admin/montage/page.tsx')).toContain('{p.name}')
  })
})

describe('الكلمات', () => {
  it('بالعربي والفرنسي، بنفس المفاتيح', () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v ? keys(v).map((x) => `${k}.${x}`) : [k])).sort()
    expect(keys(fr.montage)).toEqual(keys(ar.montage))
    expect(ar.nav.montage).toBe('المونتاج والنشر')
    for (const k of ['media_discarded', 'media_restored', 'final_video_added', 'post_saved', 'post_removed'] as const) {
      expect(ar.msg[k], k).toBeTruthy()
      expect(fr.msg[k], k).toBeTruthy()
    }
    expect(ar.err.post_url).toBeTruthy()
    expect(ar.chantier.publishByDirection).toContain('مسؤول النشر والمونتاج')
  })
})
