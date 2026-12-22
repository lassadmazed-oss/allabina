import { after } from 'next/server'
import { getSession, type Session } from '@/lib/auth'
import { SITE_PUBLIC_CACHE, cdnCache } from '@/lib/cdn-cache'
import { isImageWidth, type ImageWidth } from '@/lib/file-image'
import { resizePhoto } from '@/lib/photo-resize'
import { isFinancialDocument } from '@/lib/citizens'
import { SERVE_DIRECT_ABOVE, extensionOf, opensInBrowser, type FileMime, type UploadKind } from '@/lib/files'
import { isUuid } from '@/lib/form'
import { partnerMaySeeDocument } from '@/lib/mission-queries'
import { citizenSeesSiteMedia } from '@/lib/client-site'
import { getSiteAccess, getStoryAccess } from '@/lib/site-queries'
import { signedFileUrl } from '@/lib/large-files'
import { taskSeesPlans, taskSeesSite } from '@/lib/tache'
import { readStored, readVariant, storeVariant, type VariantExt } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { houseIdOf } from '@/lib/house-team'
import { partnersOffice } from '@/lib/partner-office'
import { storyVisible } from '@/lib/prospect-stories'
import { getStoryPhoto } from '@/lib/prospect-stories-queries'

/**
 * الملفّات تُقرأ من هنا، لا من التخزين مباشرةً — §10.3.
 *
 *   /api/files/photo/<رقم الصورة>      /api/files/document/<معرّف الوثيقة>
 *
 * السلّتان خاصّتان، ولا رابط عمومي: كلّ طلب يمرّ بالجلسة ثمّ بقاعدة من يرى ماذا.
 * - الموظّف: بصلاحية الاطّلاع على الكاتالوج.
 * - المزوّد: صور الموادّ المصادَق عليها (وما اقترحه هو)، ووثائق الكاتالوج
 *   ووثائقه. وثيقة مزوّدٍ آخر لا تصله — والجواب «غير موجود»، لا «ممنوع»،
 *   حتّى لا يُعرف وجودها.
 * - المواطن: وثائق مطالبه هو (/api/files/citizen/…)، ولا شيء غيرها.
 * - وثائق المشاريع (/api/files/project/…): للموظّفين؛ والمعماري يشوف وثائق مهامو هو برك (اللي اختارها الفريق
 *   واللي رفعها هو) — مهام المعماريين، 25/11/2026.
 * - صورة عرض سكني منشور (/api/files/offer/…): للعموم — هي واجهة الموقع.
 * - صورة نموذج مسكن منشور (/api/files/model/…): للعموم كذلك.
 * - صورة إعلان ظاهر اليوم (/api/files/ad/…): للعموم؛ المخفيّ والمنتهي لمن يطّلع على الشركاء.
 * - صورة حضيرة (/api/files/site/…): لفريق الحضيرة ولمن يدير الحضائر؛ وللعموم متى
 *   اختيرت لقصّة نجاح منشورة.
 */

const notFound = () => new Response(null, { status: 404 })

type MaterialRef = { status: string; proposed_by_supplier: string | null } | null

function staffCanRead(session: Session): boolean {
  return session.kind === 'staff' && session.permissions.has('catalog.read')
}

/** مادّة يراها هذا المزوّد: في الكاتالوج المصادَق عليه، أو اقترحها هو */
function supplierSeesMaterial(session: Session, material: MaterialRef): boolean {
  if (!session.supplierId || !material) return false
  return material.status === 'validated' || material.proposed_by_supplier === session.supplierId
}

function fileResponse(blob: Blob, mime: string, name: string, cache: string): Response {
  const headers: Record<string, string> = {
    'Content-Type': mime,
    'Content-Length': String(blob.size),
    // الاسم مولَّد هنا (حروف لاتينية وأرقام): لا اسم من الرافع في رأس الجواب.
    // الصورة والـPDF يتحلّو في المتصفّح؛ Excel و3D يتهبّطو للتحميل
    'Content-Disposition': `${opensInBrowser(mime) ? 'inline' : 'attachment'}; filename="${name}"`,
    // العمومية تتحفظ زادة في الـCDN (lib/cdn-cache.ts)
    'Cache-Control': cdnCache(cache),
    // المتصفّح لا يخمّن نوعاً آخر غير الذي تثبّتنا منه عند الرفع
    'X-Content-Type-Options': 'nosniff',
  }
  // الصورة لا تشغّل شيئاً ولو فُتحت وحدها. الـPDF يُترك لقارئ المتصفّح:
  // القارئ لا يشتغل داخل sandbox، وهو معزول عن الموقع أصلاً.
  if (mime !== 'application/pdf') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox"
  return new Response(blob, { headers })
}

/**
 * ملفّ كبير (فوق 4 ميغا، 30/11/2026): الاستضافة ما تعدّيش جوابو. بعد نفس فحص الجلسة، رابط موقّع قصير (خمس دقايق)
 * من التخزين: Excel و3D يتهبّطو باسمهم، الـPDF والصورة يتحلّو.
 */
async function bigFile(kind: 'citizen' | 'project', path: string, mime: string, name: string): Promise<Response> {
  const url = await signedFileUrl(kind, path, opensInBrowser(mime) ? null : name)
  if (!url) return notFound()
  return new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'private, no-store' } })
}

/**
 * الصورة بالمقاس اللي تتعرض بيه (?w=…، السرعة 25/11/2026 — lib/file-image.ts): بعد نفس الفحص، نفس الحماية
 * ونفس مدّة الحفظ؛ تولّي webp. الـCDN يحفظ كلّ مقاس وحدو، فالتصغير يصير مرّة. كان التصغير ما نجحش: الأصلية.
 */
export async function GET(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const search = new URL(request.url).searchParams
  const width = Number(search.get('w'))
  // ?f=jpg (المنشورات، 30/11/2026): إنستغرام يجيب الصورة من الرابط ويقبل JPEG برك
  // ?f=avif (السرعة S2، 10/12/2026): <source type="image/avif"> في «قصص النجاح»؛ المتصفّح اللي ما يقبلوش ياخو WebP من الـ<img>
  const f = search.get('f')
  const want: Want = isImageWidth(width) ? { width, ext: f === 'jpg' ? 'jpg' : f === 'avif' ? 'avif' : 'webp' } : null
  return serve(context, want)
}

type Want = { width: ImageWidth; ext: VariantExt } | null

const RESIZABLE = /^image\/(jpeg|png|webp)$/

async function serve({ params }: { params: Promise<{ kind: string; id: string }> }, want: Want): Promise<Response> {
  const { kind, id } = await params

  // صورة عرض سكني (§12.1): الملفّ الوحيد الذي يُقرأ بلا جلسة — ومتى كان العرض
  // منشوراً فقط. المسودّة والمؤرشَف لمن يدير العروض.
  if (kind === 'offer') {
    if (!isUuid(id)) return notFound()
    const { data: offer } = await sb().from('housing_offers').select('id, status, photo_path, photo_mime').eq('id', id).maybeSingle()
    if (!offer?.photo_path) return notFound()
    const published = offer.status === 'published'
    if (!published) {
      const viewer = await getSession()
      if (!viewer || viewer.kind !== 'staff' || !viewer.permissions.has('citizens.models')) return notFound()
    }
    const mime = (offer.photo_mime ?? 'image/jpeg') as FileMime
    return imageResponse('offer', offer.photo_path, mime, `offre-${offer.id.slice(0, 8)}.${extensionOf(mime)}`, published ? 'public, max-age=3600' : 'private, no-store', want)
  }

  // صورة نموذج مسكن (واجهة 3D، مخطّط…): للعموم متى كان النموذج منشوراً —
  // والمسودّة والمؤرشَف لمن يدير النماذج. الصورة لا تتبدّل تحت نفس المعرّف.
  if (kind === 'model') {
    if (!isUuid(id)) return notFound()
    const { data: image } = await sb().from('house_model_images').select('id, storage_path, mime, house_models(status, architect_id)').eq('id', id).maybeSingle()
    if (!image) return notFound()
    const model = image.house_models as unknown as { status: string; architect_id: string | null } | null
    const published = model?.status === 'published'
    if (!published) {
      // قبل النشر: من يدير النماذج، والمعماري صاحب التصميم — ولا أحد غيرهما
      const viewer = await getSession()
      const owner = !!viewer?.supplierId && viewer.supplierId === model?.architect_id
      const staff = viewer?.kind === 'staff' && viewer.permissions.has('citizens.models')
      if (!owner && !staff) return notFound()
    }
    const mime = image.mime as FileMime
    return imageResponse('model', image.storage_path, mime, `modele-${image.id.slice(0, 8)}.${extensionOf(mime)}`, published ? 'public, max-age=604800, immutable' : 'private, no-store', want)
  }

  // صورة شريك (أعماله أو قطعة من كاتالوجه): للعموم متى كان الشريك ظاهراً — حساب مفعَّل
  // وباك جارٍ — وكانت القطعة، إن وُجدت، منشورة. غير ذلك: لصاحبها ولمن يدير الشركاء.
  if (kind === 'partner') {
    if (!isUuid(id)) return notFound()
    const { data: media } = await sb().from('partner_media').select('id, supplier_id, article_id, storage_path, mime').eq('id', id).maybeSingle()
    if (!media) return notFound()
    // السرعة 18 (21/12/2026، «الحرفاء مازالو يشكيو من البطء»): الملفّ يتجاب من التخزين وقت فحص «ظاهر ولّا لا» — رحلة
    // أقلّ لكلّ تصويرة باردة. ما يتبعث كان بعد ما الفحص يقبل (speculative()).
    const stored = speculative(firstRead('partner', media.storage_path, media.mime as FileMime, want))
    const [{ data: listed }, { data: article }] = await Promise.all([
      sb().from('partner_directory').select('supplier_id').eq('supplier_id', media.supplier_id).maybeSingle(),
      media.article_id ? sb().from('partner_articles').select('status').eq('id', media.article_id).maybeSingle() : Promise.resolve({ data: null }),
    ])
    const published = !!listed && (!media.article_id || (article as { status: string } | null)?.status === 'published')
    if (!published) {
      const viewer = await getSession()
      const owner = !!viewer?.supplierId && viewer.supplierId === media.supplier_id
      const staff = viewer?.kind === 'staff' && viewer.permissions.has('suppliers.read')
      // عضو فريق يهبّط منتوجات «اللَّبنة» (22/12/2026): تصاورها، وهي مازالت تستنّى
      const house = !!viewer && !owner && !staff && (await houseIdOf(viewer)) === media.supplier_id
      if (!house) {
        if (!owner && !staff) return notFound()
      }
    }
    const mime = media.mime as FileMime
    return imageResponse('partner', media.storage_path, mime, `partenaire-${media.id.slice(0, 8)}.${extensionOf(mime)}`, published ? 'public, max-age=604800, immutable' : 'private, no-store', want, stored)
  }

  // صورة إعلان (المساحات الإشهارية): للعموم متى كان الإعلان ظاهراً اليوم — مفعَّل، في مدّته، في
  // مساحة مفعَّلة (النظرة ad_showcase). المخفيّ أو المنتهي يراه الفريق وحده في لوحته.
  if (kind === 'ad') {
    if (!isUuid(id)) return notFound()
    const { data: shown } = await sb().from('ad_showcase').select('id').eq('id', id).maybeSingle()
    if (!shown) {
      const viewer = await getSession()
      if (!(viewer?.kind === 'staff' && viewer.permissions.has('suppliers.read'))) return notFound()
    }
    const { data: ad } = await sb().from('ads').select('id, storage_path, mime').eq('id', id).maybeSingle()
    if (!ad) return notFound()
    const mime = ad.mime as FileMime
    return imageResponse('ad', ad.storage_path as string, mime, `pub-${ad.id.slice(0, 8)}.${extensionOf(mime)}`, shown ? 'public, max-age=3600' : 'private, no-store', want)
  }

  // صورة حضيرة: للعموم متى اختيرت لقصّة نجاح منشورة. غير ذلك: لفريق هذه الحضيرة ولمن يدير
  // الحضائر، وللحريف مولى المشروع إذا كانت من تقرير صادقت عليه الإدارة (29/11/2026) — وصورة حضيرةِ غيره «غير موجودة».
  if (kind === 'site') {
    if (!isUuid(id)) return notFound()
    // السرعة (03/12/2026، «رزينا ياسر»): تقرير فيه عشرة تصاور = عشرة طلبات مع بعضها، وكلّ واحد كان يستنّى خمس رحلات
    // وحدة ورا وحدة — والخادم يحلّ نسخ جديدة باش يلحق. توّا الجلسة مع الصورة، القصّة والمنشور مع بعضهم، والملفّ
    // يتجاب وقت فحص الفريق.
    const [{ data: media }, viewer] = await Promise.all([
      sb().from('site_media').select('id, project_id, report_id, storage_path, mime, in_story, discarded_at').eq('id', id).eq('kind', 'photo').maybeSingle(),
      getSession(),
    ])
    if (!media?.storage_path) return notFound()
    const [{ data: story }, { data: post }] = await Promise.all([
      media.in_story ? sb().from('success_stories').select('status').eq('project_id', media.project_id).maybeSingle() : Promise.resolve({ data: null }),
      // تقدّم الأشغال (المنشورات، 30/11/2026): تصاور تقرير صودق على منشورو — للعموم، Meta تجيبهم من الرابط
      media.report_id && !media.discarded_at
        ? sb().from('social_posts').select('id').eq('report_id', media.report_id).in('status', ['scheduled', 'publishing', 'partial', 'published']).maybeSingle()
        : Promise.resolve({ data: null }),
    ])
    const inStory = media.in_story === true && story?.status === 'published'
    const published = inStory || Boolean(post)
    if (!published && !viewer) return notFound()
    const mime = (media.mime ?? 'image/jpeg') as FileMime
    if (!published && viewer) {
      // مسؤول النشر والمونتاج يشوف تصاوير الحضائر الكلّ، واللي يصوّر لقصّة يشوف تصاويرها (25/11/2026)
      const publisher = viewer.kind === 'staff' && viewer.permissions.has('media.publish')
      // المهام بالكعبة (07/12/2026): التصوير، القصص وتقرير الجمعة يشوفو تصاور ورشات نطاقهم (taskSeesSite)
      const team = publisher || (await getSiteAccess(viewer, media.project_id)) || (await getStoryAccess(viewer, media.project_id)) || taskSeesSite(viewer, media.project_id)
      // الحريف يتفرّج برك: تصاور التقارير المصادق عليها في مشروعو (lib/client-site.ts)
      const client = !team && !!viewer.citizenId && (await citizenSeesSiteMedia(viewer.citizenId, media))
      if (!team && !client) return notFound()
    }
    const stored = firstRead('site', media.storage_path, mime, want)
    // الصورة ما تتبدّلش تحت نفس المعرّف: الخاصّة تتحفظ في تليفون صاحبها نهار (كانت عشر دقايق، وكلّ رجوع للتقرير
    // يعاود يطلب التصاور الكلّ) — كيما تصاور الكاتالوج
    return imageResponse('site', media.storage_path, mime, `chantier-${media.id.slice(0, 8)}.${extensionOf(mime)}`, published ? SITE_PUBLIC_CACHE : 'private, max-age=86400, immutable', want, stored)
  }

  // قصّة النجاح متاع العون (11/12/2026، «داخلية، والمدير يقبلها»): للفريق اللي يشوف الشركاء برك، حتّى المقبولة؛ اللي
  // مازالت ما تقبلتش لصاحبها وللّي يتابع الشركاء. نفس سلّة صور الحضائر (بلا GPS ولا EXIF) ونفس النسخ الصغيرة.
  if (kind === 'prospect-story') {
    if (!isUuid(id)) return notFound()
    const [photo, viewer] = await Promise.all([getStoryPhoto(id), getSession()])
    if (!photo || viewer?.kind !== 'staff' || !viewer.permissions.has('suppliers.read')) return notFound()
    if (!storyVisible(photo, { userId: viewer.userId, followup: viewer.permissions.has('suppliers.followup') })) return notFound()
    const mime = photo.mime as FileMime
    return imageResponse('site', photo.storage_path, mime, `histoire-${id.slice(0, 8)}.${extensionOf(mime)}`, 'private, max-age=86400, immutable', want)
  }

  const session = await getSession()
  if (!session) return new Response(null, { status: 401 })
  if (session.mustChangePassword) return new Response(null, { status: 401 })

  if (kind === 'photo') {
    if (!/^\d{1,12}$/.test(id)) return notFound()
    const { data: image } = await sb()
      .from('material_images')
      .select('id, storage_path, mime, materials(status, proposed_by_supplier)')
      .eq('id', Number(id))
      .maybeSingle()
    if (!image) return notFound()
    const material = image.materials as unknown as MaterialRef
    if (!staffCanRead(session) && !supplierSeesMaterial(session, material)) return notFound()

    const mime = (image.mime ?? 'image/jpeg') as FileMime
    // الصورة لا تتبدّل تحت نفس الرقم: تُحفظ في المتصفّح يوماً
    return imageResponse('photo', image.storage_path, mime, `photo-${image.id}.${extensionOf(mime)}`, 'private, max-age=86400, immutable', want)
  }

  if (kind === 'document') {
    if (!isUuid(id)) return notFound()
    const { data: doc } = await sb()
      .from('material_documents')
      .select('id, storage_path, mime, supplier_id, materials(status, proposed_by_supplier)')
      .eq('id', id)
      .maybeSingle()
    if (!doc) return notFound()
    const material = doc.materials as unknown as MaterialRef
    const allowed =
      staffCanRead(session) ||
      (!!session.supplierId &&
        (doc.supplier_id === session.supplierId || (doc.supplier_id === null && supplierSeesMaterial(session, material))))
    if (!allowed) return notFound()

    const blob = await readStored('document', doc.storage_path)
    if (!blob) return notFound()
    const mime = doc.mime as FileMime
    return fileResponse(blob, mime, `document-${doc.id.slice(0, 8)}.${extensionOf(mime)}`, 'private, max-age=300')
  }

  // وثائق مطلب سكن: للموظّفين بصلاحية المواطنين؛ وإثبات المداخيل بصلاحية
  // المعطيات المالية فوقها. والمواطن يفتح وثائق مطالبه هو — وثيقة مطلبِ
  // غيره «غير موجودة». المزوّد لا يصلها أبداً (§10.3).
  if (kind === 'citizen') {
    if (!isUuid(id)) return notFound()
    const asStaff = session.kind === 'staff' && session.permissions.has('citizens.read')
    const asOwner = !!session.citizenId
    if (!asStaff && !asOwner) return notFound()
    const { data: doc } = await sb()
      .from('application_documents')
      .select('id, kind, storage_path, mime, size_bytes, housing_requests(citizen_id, deleted_at)')
      .eq('id', id)
      .maybeSingle()
    if (!doc) return notFound()
    const request = doc.housing_requests as unknown as { citizen_id: string; deleted_at: string | null } | null
    const owner = request?.citizen_id
    if (!asStaff) {
      // a binned request's papers are gone for him, as the request is (manager 10/12/2026, lib/client-bin.ts)
      if (owner !== session.citizenId || request?.deleted_at) return notFound()
    } else if (owner !== session.citizenId && isFinancialDocument(doc.kind) && !session.permissions.has('citizens.finance')) {
      return notFound()
    }
    const mime = doc.mime as FileMime
    const name = `piece-${doc.id.slice(0, 8)}.${extensionOf(mime)}`
    if (Number(doc.size_bytes) > SERVE_DIRECT_ABOVE) return bigFile('citizen', doc.storage_path, mime, name)
    const blob = await readStored('citizen', doc.storage_path)
    if (!blob) return notFound()
    return fileResponse(blob, mime, name, 'private, no-store')
  }

  // ملفّ طلب مهني («مهني تحبّ تخدم؟»): للفريق وحده. المزوّد والمواطن لا يصلانه أبداً،
  // وصاحب الطلب نفسه بلا حساب: ما بعثه لا يُقرأ من الخارج.
  if (kind === 'candidature') {
    if (!isUuid(id)) return notFound()
    // who opens «طلبات المهنيين» (lib/partner-office.ts): not the sales agent (11/12/2026)
    if (session.kind !== 'staff' || !partnersOffice(session.permissions)) return notFound()
    const { data: doc } = await sb().from('pro_applications').select('id, ref, cv_path, cv_mime').eq('id', id).maybeSingle()
    if (!doc?.cv_path) return notFound()
    const blob = await readStored('candidature', doc.cv_path as string)
    if (!blob) return notFound()
    const mime = doc.cv_mime as FileMime
    return fileResponse(blob, mime, `candidature-${String(doc.ref).toLowerCase()}.${extensionOf(mime)}`, 'private, no-store')
  }

  // وثائق المشروع وعملياته (فواتير، إثباتات دفع…): للموظّفين وحدهم، بصلاحية
  // الشراءات أو الميزانية. المزوّد والمواطن لا يصلانها أبداً (§10.3).
  if (kind === 'project') {
    if (!isUuid(id)) return notFound()
    const staff = session.kind === 'staff' && (session.permissions.has('purchases.read') || session.permissions.has('budgets.read') || session.permissions.has('projects.missions'))
    // المعماري: وثيقة اختارها الفريق لمهمة متاعو، ولّا رفعها هو في مهمة متاعو — وما ثمّاش غيرها
    const architect = !!session.supplierId && (await partnerMaySeeDocument(session.supplierId, id))
    // مهمّة «المتري والديفي» (T8، 07/12/2026): المخطّطات برك — حتّى وثيقة أخرى (فاتورة، وصل…)
    const plansOnly = !staff && !architect && taskSeesPlans(session)
    if (plansOnly) return projectDocument(id, 'plan')
    if (!staff && !architect) return notFound()
    return projectDocument(id, null)
  }

  return notFound()
}

/** وثيقة مشروع بعد فحص الحماية (kind: نوع الوثيقة المسموح، ولّا الكلّ) */
async function projectDocument(id: string, kind: 'plan' | null): Promise<Response> {
  let query = sb().from('project_documents').select('id, storage_path, mime, size_bytes').eq('id', id)
  if (kind) query = query.eq('kind', kind)
  const { data: doc } = await query.maybeSingle()
  if (!doc) return notFound()
  const mime = doc.mime as FileMime
  const name = `document-${doc.id.slice(0, 8)}.${extensionOf(mime)}`
  if (Number(doc.size_bytes) > SERVE_DIRECT_ABOVE) return bigFile('project', doc.storage_path, mime, name)
  const blob = await readStored('project', doc.storage_path)
  if (!blob) return notFound()
  return fileResponse(blob, mime, name, 'private, max-age=300')
}

/**
 * قراية بدات قبل ما الفحص يكمّل: كان الفحص رفض، الجواب 404 والقراية تتنسى — غلطتها ما تطيّحش الخادم
 * (unhandled rejection). كان قبل، imageResponse يستنّاها كيما العادة.
 */
function speculative(read: Promise<Blob | null>): Promise<Blob | null> {
  read.catch(() => undefined)
  return read
}

/** أوّل قراية من التخزين: النسخة الصغيرة كي تتطلب (lib/storage.ts)، وإلّا الأصلية */
function firstRead(kind: UploadKind, path: string, mime: string, want: Want): Promise<Blob | null> {
  return want && RESIZABLE.test(mime) ? readVariant(kind, path, want.width, want.ext) : readStored(kind, path)
}

/**
 * صورة بعد فحص الحماية. بالمقاس: النسخة المحفوظة كي تكون؛ وإلّا تتصغّر الأصلية مرّة، وتتحفظ بعد ما يوصل الجواب،
 * فالنشر الجاي (CDN فارغ) ما يعاودش يصغّر (السرعة، 04/12/2026). كان التصغير ما نجحش: الأصلية.
 */
async function imageResponse(
  kind: UploadKind,
  path: string,
  mime: FileMime,
  name: string,
  cache: string,
  want: Want,
  first: Promise<Blob | null> = firstRead(kind, path, mime, want)
): Promise<Response> {
  if (!want || !RESIZABLE.test(mime)) {
    const blob = await first
    return blob ? fileResponse(blob, mime, name, cache) : notFound()
  }
  const outMime = want.ext === 'jpg' ? 'image/jpeg' : want.ext === 'avif' ? 'image/avif' : 'image/webp'
  const outName = name.replace(/\.(jpe?g|png|webp)$/, `-${want.width}.${want.ext}`)
  const kept = await first
  if (kept) return fileResponse(kept, outMime, outName, cache)
  const original = await readStored(kind, path)
  if (!original) return notFound()
  try {
    const small = await resizePhoto(Buffer.from(await original.arrayBuffer()), want.width, want.ext)
    after(() => storeVariant(kind, path, want.width, want.ext, small))
    return fileResponse(new Blob([small]), outMime, outName, cache)
  } catch {
    return fileResponse(original, mime, name, cache)
  }
}

