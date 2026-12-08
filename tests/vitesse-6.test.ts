import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { GET as version } from '@/app/api/version/route'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * السرعة 6 (03/12/2026، صاحب المشروع: «مازال رزين ياسر السيت اي حاجه تخلينا نجمو نخدمو اكثر باريحيه واسرع»).
 * سجلّ Vercel متاع 24 ساعة:
 * 1. التطبيق المحلول على التليفون يقعد مربوط بالنسخة القديمة (Skew Protection، 12 ساعة) — نسخة باردة؛
 * 2. «صادق وانشر» يستنّى Meta حتّى دقيقة (طلب وقف بعد 60 ثانية)؛
 * 3. صفحتا «المنشورات» و«المونتاج» في خادم وحدهم (maxDuration = 60) ما يسخّنو حتّى حدّ.
 */

const read = (f: string) => readFileSync(f, 'utf8')

describe('التطبيق يرجع للنسخة الجديدة كي ترجعلو', () => {
  const saved = { build: process.env.VERCEL_DEPLOYMENT_ID, commit: process.env.APP_COMMIT }
  afterEach(() => {
    if (saved.build === undefined) delete process.env.VERCEL_DEPLOYMENT_ID
    else process.env.VERCEL_DEPLOYMENT_ID = saved.build
    if (saved.commit === undefined) delete process.env.APP_COMMIT
    else process.env.APP_COMMIT = saved.commit
  })

  it('/api/version: النسخة اللي في الموقع توّا، بلا حفظ', async () => {
    process.env.VERCEL_DEPLOYMENT_ID = 'dpl_test123'
    process.env.APP_COMMIT = 'c661764'
    const res = version()
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    // commit: النشر التلقائي (08/12/2026) يعرف بيه شنوّة الكود اللي منشور
    expect(await res.json()).toEqual({ build: 'dpl_test123', commit: 'c661764' })
    delete process.env.VERCEL_DEPLOYMENT_ID
    delete process.env.APP_COMMIT
    expect(await version().json()).toEqual({ build: '', commit: '' })
    // ما يقرا حتّى حاجة من الطلب ولا من القاعدة، والـmiddleware ما يمرّش عليه
    const src = read('app/api/version/route.ts')
    expect(src).not.toMatch(/sb\(\)|getSession|cookies|request/)
    expect(read('middleware.ts')).toContain("matcher: ['/((?!_next/|api/|")
  })

  it('الصفحة تعرف نسختها من الخادم، وتسأل بعد دقيقة غياب', () => {
    const layout = read('app/[locale]/layout.tsx')
    expect(layout).toContain("<FreshOnResume build={process.env.VERCEL_DEPLOYMENT_ID ?? ''} />")
    const src = read('components/FreshOnResume.tsx')
    expect(src).toContain('const AWAY_MS = 60_000')
    expect(src).toContain("fetch('/api/version', { cache: 'no-store' })")
    // نعاودو نحلّو كان النسخة تبدّلت برك، والصفحة قدّامك، وما كتبت حتّى حاجة
    // (السرعة 10: نفس الشرط في سطرين — النسخة تبدّلت، ثمّ الرجوع بعد غياب والصفحة قدّامك وما كتبت حتّى حاجة)
    expect(src).toContain("if (typeof live !== 'string' || live === '' || live === build) return")
    expect(src).toContain("if (mode === 'reload' && !typed.current && document.visibilityState === 'visible') window.location.reload()")
    expect(src).toContain("document.addEventListener('input', onTyping, true)")
    expect(src).toContain("document.addEventListener('change', onTyping, true)")
    // آيفون: الرجوع من الذاكرة
    expect(src).toContain("if (event.persisted) void askVersion('reload')")
    // بلا نسخة (على الجهاز): ما يعمل شي
    expect(src).toContain('if (!build) return')
  })
})

describe('«صادق وانشر» و«عاود» ما يستنّاوش Meta', () => {
  const actions = read('lib/actions/social.ts')
  const publish = read('lib/social-publish.ts')

  it('يحجزو المنشور («يتنشر…») قبل ما يرجعو، والنشر ورا الجواب', () => {
    expect(actions).toContain("after(() => publishClaimed(postId, actorId).catch((e) => console.error('social publish', postId, e)))")
    expect(actions).toContain('if (await claimPost(post.id)) publishLater(post.id, actor.userId)')
    expect(actions).toContain("if (!(await claimPost(post.id))) redirect(withFlash(page(locale, 'queue', post.id, n), 'err', 'social_locked'))")
    expect(actions).not.toContain('await publishPost(')
    expect(actions).not.toContain('await publishClaimed(')
    expect(actions.match(/'social_publishing'/g)).toHaveLength(2)
    // الحجز هو نفسو: زوز عمليات مع بعضهم، وحدة برك تنشر
    expect(publish).toContain(".update({ status: 'publishing' }).eq('id', postId).in('status', ['scheduled', 'partial'])")
    expect(publish).toContain('if (!(await claimPost(postId))) return null\n  return publishClaimed(postId, actorId)')
  })

  it('البطاقة تتبدّل وحدها ما دام فمّا منشور «يتنشر…»', () => {
    const page = read('app/[locale]/admin/publications/page.tsx')
    expect(page).toContain("<RefreshWhile active={posts.some((post) => post.status === 'publishing')} />")
    const src = read('components/RefreshWhile.tsx')
    expect(src).toContain('router.refresh()')
    expect(src).toContain("if (document.visibilityState !== 'visible') return")
    expect(src).toContain('every = 4000, max = 30')
  })

  it('الكلمة بالعربي والفرنسي', () => {
    expect(ar.msg.social_publishing).toContain('ما تستنّاش')
    expect(fr.msg.social_publishing).toContain('continue seule')
  })
})

describe('الصفحات الثقيلة في الخادم السخون', () => {
  it('«المنشورات» و«المونتاج»: المدّة العادية — ما عادش خادم وحدهم', () => {
    expect(read('app/[locale]/admin/publications/page.tsx')).not.toContain('export const maxDuration')
    expect(read('app/[locale]/admin/montage/[id]/page.tsx')).not.toContain('export const maxDuration')
  })

  it('المنشورات المبرمجة: في الكرون متاع السخونة، بعد الرحلة للقاعدة', () => {
    const warm = read('lib/warm.ts')
    expect(warm.indexOf("select('code', { count: 'exact', head: true })")).toBeLessThan(warm.indexOf('await runDueSocialPosts()'))
    expect(read('app/[locale]/admin/layout.tsx')).not.toContain('runDueSocialPosts')
  })
})
