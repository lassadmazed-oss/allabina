import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { needLink, notificationLine, requestRefOf, transportLink } from '@/lib/notifications'

/**
 * صاحب المشروع (03/12/2026): «كي ننزل على النوتيفيكاسيون تهزني لين للحاجة هذيك مثلا يجيني طلب سلعة … يهزني
 * طول طلب السلعة» و«الابليكاسيون رزينا ياسر … خلينا نشوف شنو هما المشاكل اللي يرزقوا فيها ونحلوهم».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const queries = read('lib/notification-queries.ts')
const needPage = read('app/[locale]/admin/chantiers/[id]/besoin/[need]/page.tsx')
const transportPage = read('app/[locale]/admin/chantiers/[id]/transport/[transport]/page.tsx')
const siteDay = read('components/SiteDay.tsx')
const money = read('lib/actions/site-money.ts')

describe('الإشعار يهزّ للطلب بعينو', () => {
  it('طلب السلعة والنقلة: النوع والمرجع ← الجدول', () => {
    for (const kind of ['staff.site_need', 'staff.site_need_approved', 'site_need_decided'])
      expect(requestRefOf({ kind, payload: { ref: 'BES-00012' } })).toEqual({ table: 'site_needs', ref: 'BES-00012' })
    for (const kind of ['staff.site_transport', 'site_transport_decided'])
      expect(requestRefOf({ kind, payload: { ref: 'NAQ-00003' } })).toEqual({ table: 'site_transports', ref: 'NAQ-00003' })
    // نوع آخر، ولّا مرجع ناقص ← الرابط القديم يقعد
    expect(requestRefOf({ kind: 'staff.request_new', payload: { ref: 'DEM-00006' } })).toBeNull()
    expect(requestRefOf({ kind: 'staff.site_need', payload: {} })).toBeNull()
    expect(requestRefOf({ kind: 'staff.site_need', payload: { ref: '  ' } })).toBeNull()
  })

  it('الرابط: شاشة الطلب في الحضيرة، بلغة القارئ', () => {
    const t = { id: '11111111-1111-4111-8111-111111111111', project_id: '22222222-2222-4222-8222-222222222222' }
    expect(needLink(t)).toBe(`/admin/chantiers/${t.project_id}/besoin/${t.id}`)
    expect(transportLink(t)).toBe(`/admin/chantiers/${t.project_id}/transport/${t.id}`)
    const row = { id: 7, kind: 'staff.site_need', request_id: null, payload: { ref: 'BES-00012' }, link: needLink(t), read_at: null, created_at: '2026-12-03T10:00:00Z' }
    expect(notificationLine(row, ar, 'ar').href).toBe(`/ar${needLink(t)}`)
  })

  it('الجرس وقائمة الإشعارات والرابط القديم: الكلّ يمرّ بـwithPreciseLinks، رحلة وحدة لكلّ جدول', () => {
    expect(queries.match(/await withPreciseLinks\(/g)).toHaveLength(3)
    expect(queries).toContain(".in('ref', [...refs[table]])")
    expect(queries).toContain('if (refs.site_needs.size === 0 && refs.site_transports.size === 0) return rows')
    // «امشي خوذ السلعة» (الشراءات 3أ، 11/12/2026): نفس الشاشة، على بطاقة الشركة
    expect(queries).toContain('return link ? { ...row, link: pickup ? `${link}#pickup` : link } : row')
  })

  it('شاشة طلب السلعة: فريق الحضيرة اللي يشوف الطلبات ولّا الشراءات، وإلّا «ما لقيناهاش»', () => {
    expect(needPage).toContain('const session = await requireStaff(locale)')
    // السرعة (11/12/2026): المعرّفات تتفحص قبل أيّ قراية، والـ404 بعد الجلسة كيما قبل
    expect(needPage).toContain('const valid = isUuid(id) && isUuid(needId)')
    expect(needPage.indexOf('const session = await requireStaff(locale)')).toBeLessThan(needPage.indexOf('if (!valid) notFound()'))
    expect(needPage).toContain('getSiteNeed(id, needId)')
    expect(needPage).toContain('const siteSees = !!access && (access.supply || access.all || access.validator)')
    expect(needPage).toContain("const officeSees = has('purchases.read') || has('purchases.needs') || has('purchases.request')")
    expect(needPage).toContain('if (!siteSees && !officeSees) notFound()')
    expect(needPage).toContain("canDecide={has('purchases.needs')}")
    // الطلب من حضيرة أخرى ما يتلقاش
    expect(read('lib/site-day-queries.ts')).toMatch(/\.eq\('id', id\)\s*\.eq\('project_id', projectId\)\s*\.maybeSingle\(\)/)
  })

  it('شاشة طلب النقلة: نفس القاعدة', () => {
    expect(transportPage).toContain('const valid = isUuid(id) && isUuid(transportId)')
    expect(transportPage.indexOf('const session = await requireStaff(locale)')).toBeLessThan(transportPage.indexOf('if (!valid) notFound()'))
    expect(transportPage).toContain('const siteSees = !!access && seesTransports(access)')
    expect(transportPage).toContain("const officeSees = has('purchases.read') || has('purchases.transport')")
    expect(transportPage).toContain('if (!siteSees && !officeSees) notFound()')
    expect(transportPage).toContain("canDecide={has('purchases.transport')}")
  })

  it('القرار من شاشة الطلب يرجع لها، والنتيجة فوق', () => {
    expect(siteDay).toContain('<input type="hidden" name="from" value="detail" />')
    expect(money).toContain("const fromDetail = str(form, 'from') === 'detail'")
    expect(money).toContain('if (fromDetail) detail = `/${locale}/admin/chantiers/${need.project_id}/besoin/${need.id}`')
    expect(money).toContain('if (fromDetail) detail = `/${locale}/admin/chantiers/${transport.project_id}/transport/${transport.id}`')
  })

  it('في القوائم، مرجع الطلب يحلّ شاشتو', () => {
    expect(siteDay).toContain('export const needHref = ')
    expect(siteDay).toContain('export const transportHref = ')
    expect(siteDay).toContain('id={`need-${need.id}`}')
    expect(siteDay).toContain('id={`transport-${x.id}`}')
  })

  it('الكلمات بالزوز لغات', () => {
    for (const d of [ar, fr]) {
      for (const k of ['detailTitle', 'open', 'decided', 'toPurchase', 'toPurchaseHint', 'siteAll', 'pendingAll'] as const) expect(d.chantier.needs[k], k).toBeTruthy()
      for (const k of ['detailTitle', 'open', 'decided', 'siteAll', 'pendingAll'] as const) expect(d.chantier.transports[k], k).toBeTruthy()
    }
  })
})

describe('السرعة', () => {
  it('الخادم يقعد سخون: cron كلّ خمس دقايق، محمي كيما البقيّة', () => {
    const crons = JSON.parse(read('vercel.json')).crons as { path: string; schedule: string }[]
    expect(crons).toContainEqual({ path: '/api/cron/warm', schedule: '*/5 * * * *' })
    const route = read('app/api/cron/warm/route.ts')
    expect(route).toContain('timingSafeEqual')
    expect(route).toContain("if (secret && !sameBearer(request.headers.get('authorization'), secret))")
    expect(route).toContain("if (!secret && process.env.NODE_ENV === 'production')")
    expect(read('lib/warm.ts')).toContain("select('code', { count: 'exact', head: true })")
  })

  it('تصاور الحضيرة: تتخزّن نهار في التلفون، والتثبّت والقراية مع بعضهم', () => {
    const files = read('app/api/files/[kind]/[id]/route.ts')
    expect(files).toContain("published ? SITE_PUBLIC_CACHE : 'private, max-age=86400, immutable'")
    expect(files).not.toContain("'private, max-age=600'")
  })

  it('المنشورات المبرمجة: موش ورا صفحات الإدارة — الكرون متاع السخونة كلّ خمس دقايق (السرعة 6)', () => {
    const layout = read('app/[locale]/admin/layout.tsx')
    expect(layout).not.toContain('runDueSocialPosts')
    expect(layout).not.toContain('after(')
    expect(read('lib/warm.ts')).toContain("await runDueSocialPosts().catch((e) => console.error('social due', e))")
  })
})
