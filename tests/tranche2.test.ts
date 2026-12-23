import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { UPLOAD_RULES, checkUpload, sizeLabel, sniffMime, titleFromFilename } from '@/lib/files'
import { EDITABLE_ROLES, LOCKED_PERMISSIONS, PERMISSIONS, ROLE_MATRIX, normalizeGrant } from '@/lib/rbac'
import { canBeGeneral } from '@/lib/units'

/**
 * الشطر الثاني من المرحلة 1: الملفّات المرفوعة، التحويلات، تعديل الصلاحيات.
 * كرّاس الشروط §3.4 · §10.3 · §11.1.
 */

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(Math.max(0, 16 - b.length)).fill(0)])
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0)
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
const WEBP = bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50)
const PDF = bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37)
const EXE = bytes(0x4d, 0x5a, 0x90, 0x00)
const SVG = new TextEncoder().encode('<svg xmlns="http')
const HTML = new TextEncoder().encode('<!doctype html><')

describe('الملفّ يُعرف من بايتاته، لا من اسمه (§10.3)', () => {
  it('يتعرّف على الأنواع الأربعة المسموحة', () => {
    expect(sniffMime(JPEG)).toBe('image/jpeg')
    expect(sniffMime(PNG)).toBe('image/png')
    expect(sniffMime(WEBP)).toBe('image/webp')
    expect(sniffMime(PDF)).toBe('application/pdf')
  })

  it('ويرفض ما عداها: برنامج، SVG، صفحة HTML، ملفّ فارغ', () => {
    for (const head of [EXE, SVG, HTML, new Uint8Array(0), bytes(0x52, 0x49, 0x46, 0x46)]) {
      expect(sniffMime(head)).toBeNull()
    }
  })

  it('الصورة: JPEG و PNG و WebP — لا PDF', () => {
    expect(checkUpload('photo', 1000, JPEG)).toEqual({ ok: true, mime: 'image/jpeg', extension: 'jpg' })
    expect(checkUpload('photo', 1000, WEBP)).toMatchObject({ ok: true, extension: 'webp' })
    expect(checkUpload('photo', 1000, PDF)).toEqual({ ok: false, error: 'file_type' })
    expect(checkUpload('photo', 1000, EXE)).toEqual({ ok: false, error: 'file_type' })
  })

  it('الوثيقة: PDF و JPEG و PNG — لا WebP ولا غيره', () => {
    expect(checkUpload('document', 1000, PDF)).toEqual({ ok: true, mime: 'application/pdf', extension: 'pdf' })
    expect(checkUpload('document', 1000, PNG)).toMatchObject({ ok: true, extension: 'png' })
    expect(checkUpload('document', 1000, WEBP)).toEqual({ ok: false, error: 'file_type' })
    expect(checkUpload('document', 1000, SVG)).toEqual({ ok: false, error: 'file_type' })
  })

  it('الحجم: فارغ يُرفض، وما فوق الحدّ يُرفض', () => {
    expect(checkUpload('photo', 0, JPEG)).toEqual({ ok: false, error: 'file_missing' })
    expect(checkUpload('photo', UPLOAD_RULES.photo.maxBytes, JPEG).ok).toBe(true)
    expect(checkUpload('photo', UPLOAD_RULES.photo.maxBytes + 1, JPEG)).toEqual({ ok: false, error: 'file_too_big' })
    expect(checkUpload('document', UPLOAD_RULES.document.maxBytes + 1, PDF)).toEqual({ ok: false, error: 'file_too_big' })
  })

  it('الحدّان تحت سقف جسم الطلب في next.config', () => {
    const config = readFileSync('next.config.mjs', 'utf8')
    const limit = Number(config.match(/bodySizeLimit: '(\d+)mb'/)?.[1])
    expect(limit).toBeGreaterThan(0)
    for (const rule of Object.values(UPLOAD_RULES)) expect(rule.maxBytes).toBeLessThan(limit * 1024 * 1024)
  })

  it('الحجم يُقرأ: كيلو تحت الميغا، وفاصلة عشرية فوقها', () => {
    expect(sizeLabel(380)).toBe('1 Ko')
    expect(sizeLabel(421_888)).toBe('412 Ko')
    expect(sizeLabel(1_258_291)).toBe('1,2 Mo')
    expect(sizeLabel(8 * 1024 * 1024)).toBe('8 Mo')
  })

  it('عنوان الوثيقة من اسم الملفّ: بلا مسار ولا امتداد ولا محارف خطرة', () => {
    expect(titleFromFilename('C:\\Users\\x\\Fiche_technique CEM-I.pdf')).toBe('Fiche technique CEM-I')
    expect(titleFromFilename('../../etc/passwd')).toBe('passwd')
    expect(titleFromFilename('بطاقة تقنية.pdf')).toBe('بطاقة تقنية')
    expect(titleFromFilename('a<script>"b`.png')).not.toMatch(/[<>"`]/)
    expect(titleFromFilename('x'.repeat(300) + '.pdf').length).toBeLessThanOrEqual(120)
  })
})

describe('الملفّات لا تُقرأ إلّا بجلسة', () => {
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry)
      if (statSync(p).isDirectory()) walk(p, out)
      else out.push(p.replace(/\\/g, '/'))
    }
    return out
  }
  const all = walk('app/api').filter((f) => f.endsWith('/route.ts'))
  // المهامّ المجدولة (app/api/cron) يناديها Vercel Cron بلا جلسة: حارسها في الاختبار الذي يليه
  const isCron = (f: string) => f.replace(/\\/g, '/').startsWith('app/api/cron/')
  // /api/version (السرعة 6، 03/12/2026): رقم النسخة اللي في الموقع برك — ما يقرا لا جلسة لا قاعدة لا ملفّ
  // (tests/vitesse-6.test.ts يحرسو)، والرقم ظاهر أصلاً في روابط ملفّات الموقع
  const isVersion = (f: string) => f.replace(/\\/g, '/') === 'app/api/version/route.ts'
  // /api/session (الصفحات المخبّية، 04/12/2026): الزائر بلا حساب ينجّم يطلبو (عدد سلّتو من كعكتو هو)، وما يرجّع
  // كان حساب صاحب الطلب — حارسو في tests/static-public.test.ts
  const isOwnAccount = (f: string) => f.replace(/\\/g, '/') === 'app/api/session/route.ts'
  // /api/projet/mine (الصفحات المخبّية، المرحلة 2، 04/12/2026): نفس الشيء — الزائر يقرا سلّتو من كعكتو هو، والحريف
  // اختياراتو هو برك؛ حارسو في tests/static-public.test.ts
  const isOwnPicks = (f: string) => f.replace(/\\/g, '/') === 'app/api/projet/mine/route.ts'
  // /api/introuvable (أوديت 04/12/2026): صفحة 404 ثابتة للروبوات، ما تقرا حتّى شيء — حارسها في tests/bots-404.test.ts
  const isBots404 = (f: string) => f.replace(/\\/g, '/') === 'app/api/introuvable/route.ts'
  // /api/code-door («ادخل» المخبّية، السرعة #4، 10/12/2026): «ادخل بكود SMS» مفتوح ولّا لا — نعم/لا برك، نفس الفحص اللي
  // كانت الصفحة تعملو لكلّ زائر، ما يقرا شيء من الطلب — حارسو في tests/speed-login-door.test.ts
  const isCodeDoor = (f: string) => f.replace(/\\/g, '/') === 'app/api/code-door/route.ts'
  // /api/visite («الإحصائيات»، 23/12/2026): الزائر بلا حساب يبعث صفحتو، ما يرجّع حتّى شيء (204 ديما) وما يقرا شيء —
  // حارسو في tests/ihsaiyat-2312.test.ts
  const isVisit = (f: string) => f.replace(/\\/g, '/') === 'app/api/visite/route.ts'
  const routes = all.filter((f) => !isCron(f) && !isVersion(f) && !isOwnAccount(f) && !isOwnPicks(f) && !isBots404(f) && !isCodeDoor(f) && !isVisit(f))
  const crons = all.filter(isCron)

  it('كلّ مسار API يفحص الجلسة قبل أيّ قراءة', () => {
    expect(routes.length).toBeGreaterThan(0)
    for (const f of routes) {
      const full = readFileSync(f, 'utf8')
      // الاستثناءان: صورة عرض سكني منشور وصورة نموذج مسكن منشور (واجهة الموقع). فرعاهما
      // يُحرَسان في الاختبار التالي، وكلّ ما عداهما يبقى خلف الجلسة.
      const publicStart = full.indexOf("if (kind === 'offer') {")
      const gate = full.indexOf('  const session = await getSession()')
      const src = publicStart === -1 ? full : full.slice(0, publicStart) + full.slice(gate)
      const session = src.indexOf('await getSession()')
      const firstRead = Math.min(...['sb()', 'readStored('].map((needle) => src.indexOf(needle, src.indexOf('export async function'))).filter((i) => i >= 0))
      expect(session, `${f}: بلا getSession`).toBeGreaterThan(-1)
      expect(session, `${f}: يقرأ قبل فحص الجلسة`).toBeLessThan(firstRead)
      expect(src, f).toMatch(/if \(!session\) return new Response\(null, \{ status: 401 \}\)/)
    }
  })

  it('مسار المهمّة المجدولة: لا يقرأ من الطلب إلّا سرّه، لا يُرجع إلّا أعداداً، ولا يمسّ القاعدة بنفسه', () => {
    // وتقرير الجمعة للمدير العامّ (25/11/2026)
    // والخادم يقعد سخون (السرعة، 03/12/2026)
    // ومقاس الصور القديمة (السرعة U1، 10/12/2026)
    expect(crons.map((f) => f.replace(/\\/g, '/')).sort()).toEqual(['app/api/cron/emails/route.ts', 'app/api/cron/photo-sizes/route.ts', 'app/api/cron/visites/route.ts', 'app/api/cron/warm/route.ts', 'app/api/cron/weekly-report/route.ts'])
    for (const f of crons) {
      const src = readFileSync(f, 'utf8')
      // GET وحده
      expect(src.match(/export async function (\w+)/g), f).toEqual(['export async function GET'])
      // السرّ إن كُتب يُفحص قبل أيّ عمل
      const guard = src.indexOf("request.headers.get('authorization')")
      expect(guard, f).toBeGreaterThan(-1)
      expect(guard, f).toBeLessThan(src.search(/await (runDailyEmails|sendWeeklyReport|warmUp|sizeOldPhotos|rollVisits)\(\)/))
      // لا شيء آخر يُقرأ من الطلب: لا جسم، لا عنوان، لا كعكات
      expect(src, f).not.toMatch(/request\.(json|text|formData|url|nextUrl|cookies)|searchParams|cookies\(/)
      // والقاعدة لا تُمسّ هنا: التذكير اليومي، ثمّ ما بقي في طابور إيميلات الإشعار — رسالة لكلّ حدث
      expect(src, f).not.toMatch(/\bsb\(\)|readStored\(/)
      // الخادم يقعد سخون (03/12/2026): رحلة صغيرة في lib/warm.ts، والجواب فارغ
      if (f.includes('/warm/') || f.includes('\\warm\\')) {
        expect(src, f).toContain('await warmUp()')
        expect(src, f).toContain('return new Response(null, { status: 204')
        expect(src, f).not.toContain('Response.json')
        continue
      }
      if (f.includes('photo-sizes')) {
        expect(src, f).toContain('const counts = await sizeOldPhotos()')
        expect(src, f).toContain("return Response.json(counts ?? { waiting: true }, { headers: { 'Cache-Control': 'no-store' } })")
        continue
      }
      if (f.includes('visites')) {
        expect(src, f).toContain('const done = await rollVisits()')
        continue
      }
      if (f.includes('weekly-report')) {
        expect(src, f).toContain('return Response.json(result,')
        continue
      }
      expect(src, f).toContain('await flushNotificationEmails(200)')
      // والمنشورات المبرمجة اللي جا وقتها (30/11/2026): أعداد برك
      expect(src, f).toContain('await runDueSocialPosts(5)')
      // وتنبيهات الحضيرة متاع الصباح (30/11/2026): نهار بلا تقرير، السبت — أعداد برك
      expect(src, f).toContain('await runSiteAlerts()')
      // وpending/ (أوديت 06/12/2026): الملفّات الكبار اللي ما تكمّلتش — عدد برك
      expect(src, f).toContain('await sweepPendingUploads()')
      // «التجربة 3 شهور» (14/12/2026): تنبيهات الـ15 يوم — أعداد برك
      expect(src, f).toContain('await runTrialNotices()')
      expect(src, f).toContain('return Response.json({ ...result, notifications, social, site, pending, trials }')
    }
  })

  it('الملفّات العمومية خمسة فقط: صورة عرض سكني، صورة نموذج مسكن، صورة شريك، صورة إعلان، وصورة قصّة نجاح — ومتى كانت منشورة', () => {
    const route = readFileSync('app/api/files/[kind]/[id]/route.ts', 'utf8')
    const gate = route.indexOf('  const session = await getSession()')
    const before = route.slice(route.indexOf('export async function GET'), gate)
    // قبل فحص الجلسة: هذه الفروع الخمسة، لا غير
    expect([...before.matchAll(/if \(kind === '(\w+)'\)/g)].map((m) => m[1])).toEqual(['offer', 'model', 'partner', 'ad', 'site'])

    // صورة الإعلان: للعموم متى كان ظاهراً اليوم (النظرة ad_showcase وحدها تقرّر)؛ المخفيّ والمنتهي
    // لمن يطّلع على الشركاء — والجواب «غير موجود» لغيره، قبل أيّ قراءة من التخزين
    const ad = route.slice(route.indexOf("if (kind === 'ad') {"), route.indexOf("if (kind === 'site') {"))
    expect(ad.match(/from\('(\w+)'\)/g)).toEqual(["from('ad_showcase')", "from('ads')"])
    expect(ad).toContain("if (!(viewer?.kind === 'staff' && viewer.permissions.has('suppliers.read'))) return notFound()")
    expect(ad.indexOf('if (!shown)')).toBeGreaterThan(-1)
    expect(ad.indexOf('if (!shown)')).toBeLessThan(ad.indexOf("from('ads')"))
    // القراية من التخزين في imageResponse (النسخة الصغيرة ولّا الأصلية، السرعة 04/12/2026)
    expect(ad.indexOf("from('ads')")).toBeLessThan(ad.indexOf("imageResponse('ad'"))
    expect(ad).toContain("shown ? 'public, max-age=3600' : 'private, no-store'")

    // صورة الحضيرة: للعموم متى اختيرت للقصّة والقصّة منشورة؛ وغير ذلك لمن يمرّ بباب الحضيرة
    const site = route.slice(route.indexOf("if (kind === 'site') {"), gate)
    expect(site).toContain("const inStory = media.in_story === true && story?.status === 'published'")
    // وتصاور تقرير منشورو «تقدّم الأشغال» تصادق عليه (المنشورات، 30/11/2026) — موش المنحّاة، وموش قبل المصادقة
    expect(site).toContain('media.report_id && !media.discarded_at')
    expect(site).toContain(".in('status', ['scheduled', 'publishing', 'partial', 'published'])")
    expect(site).toContain('const published = inStory || Boolean(post)')
    // ومسؤول النشر والمونتاج (الحضائر الكلّ)، واللي يصوّر لقصّة الحضيرة (25/11/2026)
    expect(site).toContain('if (!published && !viewer) return notFound()')
    expect(site).toContain("const publisher = viewer.kind === 'staff' && viewer.permissions.has('media.publish')")
    expect(site).toContain('const team = publisher || (await getSiteAccess(viewer, media.project_id)) || (await getStoryAccess(viewer, media.project_id))')
    // والحريف مولى المشروع: تصاور التقارير المصادق عليها برك (29/11/2026، tests/client-chantier.test.ts)
    expect(site).toContain('if (!team && !client) return notFound()')
    // القراية من التخزين تبدا في firstRead (النسخة الصغيرة ولّا الأصلية، السرعة 04/12/2026)
    // (كانت تلوّج على «if (!published)» اللي ما ثمّاش، فتعدّي ديما: توّا الشرط الحقيقي)
    expect(site.indexOf('if (!published && !viewer) return notFound()')).toBeGreaterThan(-1)
    expect(site.indexOf('if (!published && !viewer) return notFound()')).toBeLessThan(site.indexOf("firstRead('site'"))

    // صورة الشريك: للعموم متى كان في الدليل (حساب مفعَّل + باك جارٍ) والقطعة، إن وُجدت، منشورة؛
    // وغير ذلك لصاحبها أو لمن يطّلع على الشركاء — ولا أحد غيرهما
    const partner = route.slice(route.indexOf("if (kind === 'partner') {"), route.indexOf("if (kind === 'ad') {"))
    expect(partner).toContain("from('partner_directory')")
    expect(partner).toContain("=== 'published'")
    expect(partner).toContain('viewer.supplierId === media.supplier_id')
    expect(partner).toContain("viewer.permissions.has('suppliers.read')")
    expect(partner).toContain('if (!owner && !staff) return notFound()')

    for (const [kind, table] of [
      ['offer', 'housing_offers'],
      ['model', 'house_model_images'],
    ] as const) {
      const start = route.indexOf(`if (kind === '${kind}') {`)
      const block = route.slice(start, route.indexOf('\n  }\n', start))
      // لا يقرأ إلّا جدوله، وغير المنشور يطلب جلسة موظّف يدير المطالب
      expect(block.match(/from\('(\w+)'\)/g), kind).toEqual([`from('${table}')`])
      expect(block, kind).toMatch(/const published = .*status === 'published'/)
      if (kind === 'offer') {
        expect(block, kind).toMatch(/if \(!published\) \{\s+const viewer = await getSession\(\)\s+if \(!viewer \|\| viewer\.kind !== 'staff' \|\| !viewer\.permissions\.has\('citizens\.models'\)\) return notFound\(\)/)
      } else {
        // تصميم لم يُنشر: من يدير النماذج، والمعماري صاحبه — ولا أحد غيرهما (19/11/2026)
        expect(block, kind).toContain('viewer.supplierId === model?.architect_id')
        expect(block, kind).toContain("viewer?.kind === 'staff' && viewer.permissions.has('citizens.models')")
        expect(block, kind).toContain('if (!owner && !staff) return notFound()')
      }
      // القراية من التخزين في imageResponse (السرعة، 04/12/2026)
      expect(block.indexOf('if (!published)'), kind).toBeGreaterThan(-1)
      expect(block.indexOf('if (!published)'), kind).toBeLessThan(block.indexOf(`imageResponse('${kind}'`))
      expect(block, kind).not.toContain('readStored(')
    }
    // ولا قراءة قبل الفرعين
    expect(route.slice(0, route.indexOf("if (kind === 'offer') {"))).not.toMatch(/readStored\(|sb\(\)/)
  })

  it('السلّتان خاصّتان، ولا رابط عمومي ولا رابط موقَّع يُعطى للمتصفّح', () => {
    const storage = readFileSync('lib/storage.ts', 'utf8')
    expect(storage).toMatch(/public: false/)
    expect(storage).toMatch(/^import 'server-only'/m)
    // استثناءان (24/11 و30/11/2026): فيديو قصّة النجاح (lib/site-video.ts) والوثائق الكبار (lib/large-files.ts) — الاستضافة
    // ما تعدّيش ملفّ بحجمهم، فالمتصفّح ياخذ رابط موقّع قصير الأجل (رفع لملفّ جديد باسم عشوائي، ومشاهدة بعد فحص الجلسة).
    // حدودهم محروسة في tests/histoire-medias.test.ts وtests/fichiers-kbar.test.ts
    for (const f of [...walk('app'), ...walk('lib'), ...walk('components')].filter((p) => /\.tsx?$/.test(p) && !/lib[\\/](site-video|large-files)\.ts$/.test(p))) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/getPublicUrl|createSignedUrl/)
    }
  })

  it('اسم الملفّ في التخزين مولَّد: اسم الرافع لا يدخل المسار', () => {
    const storage = readFileSync('lib/storage.ts', 'utf8')
    expect(storage).toMatch(/const path = `\$\{randomUUID\(\)\}\.\$\{checked\.extension\}`/)
    expect(storage).not.toMatch(/file\.name/)
  })

  it('المزوّد يحذف وثيقته هو، ووثيقة غيره لا تصله', () => {
    const portal = readFileSync('lib/actions/portal.ts', 'utf8')
    const remove = portal.slice(portal.indexOf('export async function deleteProductDocumentAction'))
    expect(remove).toMatch(/\.eq\('supplier_id', session\.supplierId\)/)
    const route = readFileSync('app/api/files/[kind]/[id]/route.ts', 'utf8')
    expect(route).toMatch(/doc\.supplier_id === session\.supplierId/)
    // وثيقة مزوّدٍ آخر: الجواب «غير موجود»، لا «ممنوع»
    expect(route).not.toMatch(/status: 403/)
  })
})

describe('لا تحويل بين وحدتين غير متوافقتين (§3.4)', () => {
  it('العامّ بين وحدتين من نفس البُعد القابل للقيس فقط', () => {
    expect(canBeGeneral('mass', 'mass')).toBe(true)
    expect(canBeGeneral('volume', 'volume')).toBe(true)
    expect(canBeGeneral('package', 'mass')).toBe(false)
    expect(canBeGeneral('volume', 'mass')).toBe(false)
    // كيسان مختلفان ليسا نفس الكيس: «تعبئة» و«عدد» و«جملة» لا تحويل عامّ بينها
    expect(canBeGeneral('package', 'package')).toBe(false)
    expect(canBeGeneral('count', 'count')).toBe(false)
    expect(canBeGeneral('lump', 'lump')).toBe(false)
  })

  it('ونفس القاعدة محروسة في القاعدة، مع منع الزوج المكرَّر بالاتّجاهين', () => {
    const sql = readFileSync('supabase/migrations/20261117100000_catalogue_tranche2.sql', 'utf8')
    expect(sql).toMatch(/d_from is distinct from d_to or d_from not in \('mass', 'length', 'area', 'volume'\)/)
    expect(sql).toMatch(/before insert or update on unit_conversions/)
    expect(sql).toMatch(/least\(from_unit, to_unit\),\s*greatest\(from_unit, to_unit\)/)
  })

  it('معامل التحويل لا يُحذف من الشفرة: يُوقَف', () => {
    const src = readFileSync('lib/actions/units.ts', 'utf8')
    expect(src).not.toMatch(/from\('unit_conversions'\)[\s\S]{0,80}\.delete\(/)
  })
})

describe('تعديل الصلاحيات من اللوحة لا يفتح باباً ولا يقفل آخر (§11.1)', () => {
  it('المدير العامّ والمزوّد والمواطن خارج التعديل', () => {
    expect(EDITABLE_ROLES).not.toContain('super_admin')
    expect(EDITABLE_ROLES).not.toContain('fournisseur')
    expect(EDITABLE_ROLES).not.toContain('citoyen')
    for (const role of ['super_admin', 'fournisseur', 'citoyen', 'inconnu']) {
      expect(normalizeGrant(role, ['catalog.read'])).toBeNull()
    }
  })

  it('إدارة الحسابات وفضاء المزوّد لا يُمنحان ولو طُلبا', () => {
    expect(LOCKED_PERMISSIONS).toEqual(['users.manage', 'supplier.self'])
    expect(normalizeGrant('admin', ['users.manage', 'supplier.self', 'catalog.read'])).toEqual(['catalog.read'])
  })

  it('من يدير أو يصادق يطّلع: صلاحية الاطّلاع تُضاف وحدها', () => {
    expect(normalizeGrant('ingenieur', ['prices.validate'])).toEqual(['prices.read', 'prices.validate'])
    expect(normalizeGrant('ingenieur', ['catalog.materials', 'suppliers.file'])).toEqual([
      'catalog.read',
      'catalog.materials',
      'suppliers.read',
      'suppliers.file',
    ])
    // الثلاث المقسَّمة (25/11/2026) لا تُكتب من اللوحة
    expect(normalizeGrant('ingenieur', ['catalog.manage', 'suppliers.manage', 'citizens.manage'])).toEqual([])
  })

  it('الرموز المجهولة تسقط، والنتيجة بلا تكرار وبترتيب ثابت', () => {
    expect(normalizeGrant('admin', ['zzz.read', 'audit.read', 'audit.read', 'catalog.read'])).toEqual(['catalog.read', 'audit.read'])
    expect(normalizeGrant('agent_commercial', [])).toEqual([])
  })

  it('المصفوفة الأصلية تمرّ كما هي: «ارجع للإعدادات الأصلية» يرجع فعلاً للأصل', () => {
    for (const role of EDITABLE_ROLES) {
      expect(normalizeGrant(role, ROLE_MATRIX[role])).toEqual(PERMISSIONS.filter((p) => ROLE_MATRIX[role].includes(p)))
    }
  })

  it('والأقفال الثلاثة مكرَّرة في القاعدة', () => {
    const sql = readFileSync('supabase/migrations/20261117100000_catalogue_tranche2.sql', 'utf8')
    expect(sql).toMatch(/v_kind <> 'staff' or p_role = 'super_admin'/)
    expect(sql).toMatch(/array\['users\.manage', 'supplier\.self'\]/)
  })
})

describe('المزوّد يقترح مادّة، ولا يُدخلها الكاتالوج بنفسه (§4.2)', () => {
  const sql = readFileSync('supabase/migrations/20261117100000_catalogue_tranche2.sql', 'utf8')
  const portal = readFileSync('lib/actions/portal.ts', 'utf8')

  it('المادّة المقترحة تدخل «تنتظر المصادقة» باسم مقترِحها', () => {
    const fn = sql.slice(sql.indexOf('create function propose_material'), sql.indexOf('create function set_supplier_categories'))
    expect(fn).toMatch(/'pending', p_supplier, p_actor/)
    expect(fn).toMatch(/supplier is not active/)
    expect(fn).toMatch(/material already exists/)
  })

  it('وفضاء المزوّد لا يكتب حالة مادّة ولا يدرج في جدول الموادّ مباشرةً', () => {
    const code = portal.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(code).not.toMatch(/from\('materials'\)[\s\S]{0,60}\.(insert|update|delete)\(/)
    expect(code).not.toMatch(/status: 'validated'/)
  })
})
