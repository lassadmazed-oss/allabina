import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { AL_LABINA_PAGE_ID, META_CONFIG_ID, containerState, facebookVideoUrl, instagramAccepts, oauthDialogUrl, openWith, pickPage, scrubMeta, sealWith } from '@/lib/meta-core'

/**
 * الربط مع Meta — صاحب المشروع (25/11/2026): «lets link it with the meta … so we can post through the apps … on the
 * facebook and instagram directly … i want a full link».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270117090000_meta.sql')
const META = read('lib/meta.ts')
const ACTIONS = read('lib/actions/meta.ts')
const CONNECT = read('app/api/meta/connect/route.ts')
const CALLBACK = read('app/api/meta/callback/route.ts')

describe('مفتاح الصفحة مشفّر', () => {
  it('يتفتح بنفس السرّ برك، وحرف واحد مبدّل ما يتفتحش', () => {
    const sealed = sealWith('app-secret-1', 'page-token-xyz')
    expect(sealed.startsWith('v1.')).toBe(true)
    expect(sealed).not.toContain('page-token-xyz')
    expect(openWith('app-secret-1', sealed)).toBe('page-token-xyz')
    expect(openWith('app-secret-2', sealed)).toBeNull()
    const parts = sealed.split('.')
    const flipped = `${parts[0]}.${parts[1]}.${parts[2]}.${parts[3].slice(0, -2)}${parts[3].endsWith('AA') ? 'BB' : 'AA'}`
    expect(openWith('app-secret-1', flipped)).toBeNull()
    expect(openWith('', sealed)).toBeNull()
    // كلّ مرّة شيفرة أخرى (iv عشوائي)
    expect(sealWith('app-secret-1', 'page-token-xyz')).not.toBe(sealed)
  })

  it('المفتاح يتحفظ مشفّراً، وما يمشي للشاشة', () => {
    expect(CALLBACK).toContain('page_token_enc: sealToken(page.access_token)')
    expect(SQL).toContain("page_token_enc text not null check (page_token_enc like 'v1.%')")
    expect(SQL).toContain('alter table meta_connection enable row level security;')
    // ما يقرا المفتاح كان الخادم وقت النشر
    const conn = META.slice(META.indexOf('export async function getMetaConnection'), META.indexOf('async function pageToken'))
    expect(conn).not.toContain('page_token_enc')
    expect(META.startsWith("import 'server-only'")).toBe(true)
  })

  it('الغلطة تتسجّل بلا مفتاح', () => {
    expect(scrubMeta('Invalid token EAAGm0PX4ZCpsBAKZCZBabcdefghijklmnopqrstuvwxyz012345 for page')).toBe('Invalid token […] for page')
  })
})

describe('الدخول متاع فيسبوك', () => {
  it('config_id متاع «Publication Al Labina» والرجوع لعنوان الموقع', () => {
    const url = new URL(oauthDialogUrl('1668426014733733', 'https://www.allabina.site/api/meta/callback', 'st4te'))
    expect(url.origin).toBe('https://www.facebook.com')
    expect(url.searchParams.get('config_id')).toBe(META_CONFIG_ID)
    expect(url.searchParams.get('redirect_uri')).toBe('https://www.allabina.site/api/meta/callback')
    expect(url.searchParams.get('state')).toBe('st4te')
    expect(url.searchParams.get('scope')).toBeNull()
    expect(META).toContain('export const metaRedirectUri = (): string => `${siteUrl()}/api/meta/callback`')
  })

  it('الربط لمسؤول النشر وحدو، والرمز لازم يرجع هو بالضبط', () => {
    for (const route of [CONNECT, CALLBACK]) {
      expect(route).toContain('if (!session) return new Response(null, { status: 401 })')
      expect(route).toContain("!session.permissions.has('media.publish')")
    }
    expect(CONNECT).toContain("randomBytes(24).toString('base64url')")
    expect(CONNECT).toContain("{ httpOnly: true, secure: true, sameSite: 'lax', path: '/api/meta', maxAge: 600 }")
    expect(CALLBACK).toContain("if (!same(state, url.searchParams.get('state') ?? '')) return back('err=meta_state')")
    expect(CALLBACK).toContain('timingSafeEqual(x, y)')
  })

  it('صفحة «Al Labina» قبل غيرها', () => {
    const page = (id: string) => ({ id, name: id, access_token: `t-${id}` })
    expect(pickPage([page('11111111'), page(AL_LABINA_PAGE_ID)])?.id).toBe(AL_LABINA_PAGE_ID)
    expect(pickPage([page('11111111')])?.id).toBe('11111111')
    expect(pickPage([{ id: '22222222', name: 'x', access_token: '' }])).toBeNull()
    expect(pickPage([])).toBeNull()
  })
})

describe('النشر', () => {
  it('كلّ عملية: مسؤول النشر أوّل سطر، ولفيديو نهائي متاع المشروع', () => {
    const names = [...ACTIONS.matchAll(/export async function (\w+)\(/g)].map((m) => m[1])
    expect(names).toEqual(['publishFacebookAction', 'publishInstagramAction', 'finishInstagramAction', 'disconnectMetaAction'])
    expect(ACTIONS.match(/requireStaff\(locale, 'media\.publish'\)/g)?.length).toBe(4)
    expect(ACTIONS).toContain(".eq('id', id).eq('project_id', projectId).eq('is_final', true).maybeSingle()")
  })

  it('مرّة وحدة لكلّ شبكة، والرابط يتسجّل وحدو', () => {
    expect(ACTIONS).toContain("if (await alreadyPosted(media.id, 'facebook'))")
    expect(ACTIONS).toContain("if (await alreadyPosted(media.id, 'instagram'))")
    expect(ACTIONS).toContain('url: facebookVideoUrl(posted.data.id)')
    expect(facebookVideoUrl('123')).toBe('https://www.facebook.com/watch/?v=123')
    expect(SQL).toContain("check (status = 'pending' or url is not null)")
  })

  it('إنستغرام: MP4 برك، يحضّر ثمّ ينشر، ولّا يقعد «يتحضّر»', () => {
    expect(instagramAccepts('video/mp4')).toBe(true)
    expect(instagramAccepts('video/webm')).toBe(false)
    expect(containerState('FINISHED')).toBe('ready')
    expect(containerState('ERROR')).toBe('failed')
    expect(containerState('IN_PROGRESS')).toBe('waiting')
    expect(ACTIONS).toContain("status: 'pending'")
    // المدّة العادية (300 ثانية) تكفي، والصفحة في نفس الخادم السخون متاع الإدارة (السرعة 6، 03/12/2026)
    expect(read('app/[locale]/admin/montage/[id]/page.tsx')).not.toContain('export const maxDuration')
  })
})

describe('الكلمات', () => {
  it('بالعربي والفرنسي', () => {
    for (const k of ['meta_connected', 'meta_disconnected', 'meta_posted', 'meta_ig_processing'] as const) expect(ar.msg[k] && fr.msg[k], k).toBeTruthy()
    for (const k of ['meta_state', 'meta_denied', 'meta_no_page', 'meta_failed', 'meta_unavailable', 'meta_not_connected', 'meta_already', 'meta_ig_format'] as const) {
      expect(ar.err[k] && fr.err[k], k).toBeTruthy()
    }
    expect(ar.montage.metaConnect).toBe('اربط فيسبوك وإنستغرام')
  })
})
