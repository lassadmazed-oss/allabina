import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  BODY_MAX,
  CHANNELS,
  PAGE_SIZE,
  TABS,
  bodyOk,
  generateBody,
  pageCount,
  parseSchedule,
  postUrlOk,
  sourcePath,
  statusFromResults,
  toPage,
  toTunisLocal,
  trackedUrl,
  type ModelSource,
  type StorySource,
  type PartnerSource,
  type ProgressSource,
  type VideoSource,
} from '@/lib/social'

const read = (path: string) => readFileSync(path, 'utf8')
const SQL = read('supabase/migrations/20270220090000_publications.sql')
const ACTIONS = read('lib/actions/social.ts')
const PAGE = read('app/[locale]/admin/publications/page.tsx')
const LAYOUT = (read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))
const FILES = read('app/api/files/[kind]/[id]/route.ts')
const PUBLISH = read('lib/social-publish.ts')
const CRON = read('app/api/cron/emails/route.ts')

const BASE = 'https://www.allabina.site'
const story: StorySource = { kind: 'story', slug: 'dar-sfax', title_ar: 'دار بطابق في صفاقس', title_fr: 'Maison à étage à Sfax', summary_ar: 'من الأساس حتّى التشطيب.', summary_fr: 'Des fondations aux finitions.' }
const model: ModelSource = {
  kind: 'model',
  slug: 'villa-300-verre',
  title_ar: 'فيلا فاخرة من البلّار',
  title_fr: 'Villa de luxe vitrée',
  summary_ar: 'صالون محاط بالبلّار.',
  summary_fr: 'Séjour entouré de verre.',
  area_m2: 300,
  bedrooms: 5,
  floors: 2,
}

/**
 * سيف (30/11/2026، بتصويرة «Réseaux» متاع مزاد): «قصص النجاح اعتبارها بابليكاسيون كيما في مزاد … أي حاجة تهبط تجيني
 * هوني نشوف شنو فما انونسي للسوشيال ميديا، وانا نبرو فيها ولا نصلح فيها ولا نزيدها ولا نمنجلها».
 */
describe('المنشورات: النصّ المولَّد لكلّ شبكة', () => {
  it('فيسبوك ياخو الرابط كامل بعلامات التتبّع؛ إنستغرام وتيك توك «الرابط في البروفيل»', () => {
    const fb = generateBody(story, 'facebook', 'LB-ABC123', BASE)
    expect(fb).toContain('https://www.allabina.site/ar/realisations/dar-sfax?utm_source=facebook&utm_medium=social&utm_campaign=lb-abc123')
    expect(fb).toContain('✨ قصّة نجاح مع اللَّبنة: دار بطابق في صفاقس')
    expect(fb).toContain('Une réussite AL LABINA : Maison à étage à Sfax')
    for (const channel of ['instagram', 'tiktok'] as const) {
      const text = generateBody(story, channel, 'LB-ABC123', BASE)
      expect(text).not.toContain('https://')
      expect(text).toContain('🔗 الرابط في البروفيل')
      expect(text).toContain('Lien dans la bio')
    }
  })

  it('النموذج: المساحة والغرف والطوابق بالعربي والفرنسي، و«صور توضيحية» (الصور بالذكاء الاصطناعي)', () => {
    const text = generateBody(model, 'facebook', 'LB-0F0F0F', BASE)
    expect(text).toContain('300 م² · 5 غرف · 2 طوابق')
    expect(text).toContain('300 m² · 5 chambres · 2 niveaux')
    expect(text).toContain('/ar/modeles/villa-300-verre?utm_source=facebook')
    expect(text).toContain('ℹ️ صور توضيحية · Images illustratives')
    expect(generateBody(story, 'facebook', 'LB-0F0F0F', BASE)).not.toContain('Images illustratives')
  })

  it('المرجع في الآخر، والنصّ ما يفوتش 2200 حرف', () => {
    for (const channel of CHANNELS) {
      const text = generateBody({ ...story, summary_ar: 'ب'.repeat(5000) }, channel, 'LB-ABC123', BASE)
      expect(text.length).toBeLessThanOrEqual(BODY_MAX)
      expect(generateBody(story, channel, 'LB-ABC123', BASE).endsWith('LB-ABC123')).toBe(true)
    }
  })

  it('رابط المصدر ورابط التتبّع', () => {
    expect(sourcePath(story)).toBe('/ar/realisations/dar-sfax')
    expect(sourcePath(model)).toBe('/ar/modeles/villa-300-verre')
    expect(trackedUrl('https://x.tn/', '/ar/modeles/a', 'instagram', 'LB-AA')).toBe('https://x.tn/ar/modeles/a?utm_source=instagram&utm_medium=social&utm_campaign=lb-aa')
  })
})

describe('المنشورات: التثبّت', () => {
  it('النصّ بين 10 و2200 حرف', () => {
    expect(bodyOk('قصير')).toBe(false)
    expect(bodyOk('نصّ منشور كافي')).toBe(true)
    expect(bodyOk('x'.repeat(2201))).toBe(false)
  })

  it('«برمج» بتوقيت تونس (+01:00)؛ فارغ ولّا فات = توّا؛ غالط = خطأ', () => {
    const now = new Date('2026-11-30T10:00:00Z')
    const at = parseSchedule('2026-12-05T09:30', now)
    expect(at.ok && at.at?.toISOString()).toBe('2026-12-05T08:30:00.000Z')
    expect(parseSchedule('', now)).toEqual({ ok: true, at: null })
    expect(parseSchedule('2026-11-30T10:30', now)).toEqual({ ok: true, at: null })
    expect(parseSchedule('05/12/2026 09:30', now)).toEqual({ ok: false })
    expect(toTunisLocal('2026-12-05T08:30:00.000Z')).toBe('2026-12-05T09:30')
  })

  it('الحالة: الكلّ تنشر ← «منشور»، وإلّا «ناقص»', () => {
    expect(statusFromResults([{ status: 'done' }, { status: 'done' }])).toBe('published')
    expect(statusFromResults([{ status: 'done' }, { status: 'manual' }])).toBe('partial')
    expect(statusFromResults([{ status: 'failed' }])).toBe('partial')
    expect(statusFromResults([])).toBe('partial')
  })

  it('رابط «نشرتها بيدي» لازم من نفس الشبكة وبـhttps', () => {
    expect(postUrlOk('tiktok', 'https://www.tiktok.com/@allabina11/video/1')).toBe(true)
    expect(postUrlOk('tiktok', 'https://vm.tiktok.com/abc')).toBe(true)
    expect(postUrlOk('facebook', 'https://www.facebook.com/61596999448685/posts/1')).toBe(true)
    expect(postUrlOk('instagram', 'https://www.instagram.com/p/abc/')).toBe(true)
    expect(postUrlOk('tiktok', 'https://www.facebook.com/x')).toBe(false)
    expect(postUrlOk('facebook', 'http://www.facebook.com/x')).toBe(false)
    expect(postUrlOk('instagram', 'https://instagram.com.evil.tn/p/1')).toBe(false)
    expect(postUrlOk('facebook', 'pas un lien')).toBe(false)
  })
})

describe('المنشورات: القاعدة', () => {
  it('اللي يتنشر في الموقع (قصّة، نموذج) يجيب منشوراً يستنّى؛ اللي يرجع مسودّة يتنحّى منشورو اللي مازال ما تنشرش', () => {
    expect(SQL).toContain('create trigger success_stories_social after insert or update of status on success_stories')
    expect(SQL).toContain('create trigger house_models_social after insert or update of status on house_models')
    expect(SQL).toContain("delete from social_posts where story_project_id = new.project_id and status in ('pending', 'scheduled');")
    expect(SQL).toContain("delete from social_posts where model_id = new.id and status in ('pending', 'scheduled');")
    // منشور واحد لكلّ مصدر
    expect(SQL).toContain('create unique index social_posts_story_idx on social_posts (story_project_id) where story_project_id is not null;')
    expect(SQL).toContain('create unique index social_posts_model_idx on social_posts (model_id) where model_id is not null;')
  })

  it('مرّة وحدة: القصص المنشورة والنماذج اللي تنشرت في الثلاث أيّام اللي فاتو', () => {
    expect(SQL).toContain("select 'story', project_id from success_stories where status = 'published'")
    expect(SQL).toContain("where status = 'published' and published_at >= now() - interval '3 days'")
  })

  it('الحدود: 2200 حرف، المبرمج بوقتو، المنشور بيد برابطو، والمرجع LB-XXXXXX', () => {
    expect(SQL).toContain('char_length(body_facebook) between 10 and 2200')
    expect(SQL).toContain("check (status <> 'scheduled' or scheduled_for is not null)")
    expect(SQL).toContain("check (status <> 'done' or url is not null)")
    expect(SQL).toContain("('LB-' || upper(substr(replace(id::text, '-', ''), 1, 6)))")
    expect(SQL).toContain('alter table social_posts enable row level security;')
    expect(SQL).toContain('alter table social_post_results enable row level security;')
  })
})

describe('المنشورات: الشاشة والصلاحية', () => {
  it('كلّ عملية لمسؤول النشر والمونتاج (media.publish)', () => {
    const actions = ACTIONS.match(/export async function \w+Action/g) ?? []
    // 7: «ثبّت في إنستغرام» (18/12/2026)
    expect(actions.length).toBe(7)
    expect(ACTIONS.match(/requireStaff\(locale, 'media\.publish'\)/g)?.length).toBe(7)
    expect(PAGE).toContain("await requireStaff(locale, 'media.publish')")
  })

  it('التبويبات كيما في مزاد، والزرّ «صادق وانشر» بالشبكات و«برمج»', () => {
    expect([...TABS]).toEqual(['review', 'queue', 'published', 'refused', 'accounts'])
    expect(ar.social.tabs).toEqual({ review: 'للمصادقة', queue: 'الطابور', published: 'منشورة', refused: 'مرفوضة', accounts: 'الحسابات' })
    expect(fr.social.tabs).toEqual({ review: 'À valider', queue: 'File', published: 'Publiés', refused: 'Refusés', accounts: 'Comptes' })
    expect(ar.social.approve).toBe('صادق وانشر')
    expect(fr.social.approve).toBe('Valider et publier')
    expect(PAGE).toContain('<input type="datetime-local" name="scheduled_for"')
    expect(PAGE).toContain('name="channels" value={channel}')
  })

  it('في القائمة فوق بعد اللوحة، بعلامة اللي يستنّى؛ والمبرمج اللي جا وقتو يتنشر وحدو', () => {
    expect(LAYOUT).toContain("items.push({ href: `${base}/publications`, label: t.nav.publications, badge: socialToDo || undefined, icon: 'megaphone' })")
    expect(LAYOUT.indexOf('/publications`')).toBeLessThan(LAYOUT.indexOf('/projets`'))
    // (السرعة 6، 03/12/2026): الكرون متاع السخونة كلّ خمس دقايق، موش ورا صفحات الإدارة
    expect(LAYOUT).not.toContain('runDueSocialPosts')
    expect(read('lib/warm.ts')).toContain('await runDueSocialPosts()')
    expect(CRON).toContain('await runDueSocialPosts(5)')
    // زوز عمليات مع بعضهم: وحدة برك تنشر
    expect(PUBLISH).toContain(".update({ status: 'publishing' }).eq('id', postId).in('status', ['scheduled', 'partial'])")
  })

  it('الصور لإنستغرام JPEG (?f=jpg)، والتيك توك بيد', () => {
    // ?f=avif زادة (السرعة S2، 10/12/2026)؛ ?f=jpg كيما هو
    expect(FILES).toContain("ext: f === 'jpg' ? 'jpg' : f === 'avif' ? 'avif' : 'webp'")
    // إعدادات التصغير ولّاو مصدر وحيد (lib/photo-resize.ts)، يستعملوها الخادم والرفع
    expect(read('lib/photo-resize.ts')).toContain('.jpeg({ quality: 86, mozjpeg: true })')
    expect(PUBLISH).toContain('?w=1280&f=jpg')
    expect(PUBLISH).toContain("if (channel === 'tiktok') return { status: 'manual', manual_reason: 'tiktok_manual' }")
  })
})

/** الدفعة الثانية (30/11/2026، «زيد الفيديوات النهائية متاع المونتاج للمنشورات») */
describe('المنشورات: الفيديو النهائي متاع المونتاج', () => {
  const VSQL = read('supabase/migrations/20270223090000_publications_videos.sql')
  const MONTAGE = read('app/[locale]/admin/montage/[id]/page.tsx')
  const withStory: VideoSource = { kind: 'video', slug: 'dar-sfax', title_ar: 'دار بطابق في صفاقس', title_fr: 'Maison à étage à Sfax', summary_ar: 'ملخّص القصّة.', summary_fr: 'Résumé.', caption: 'صبّ السقف الأوّل' }
  const noStory: VideoSource = { kind: 'video', slug: null, title_ar: 'مشروع النصر', title_fr: 'مشروع النصر', summary_ar: null, summary_fr: null, caption: null }

  it('بقصّة منشورة: التعليق متاع المونتاج، ورابط القصّة كاملة', () => {
    const fb = generateBody(withStory, 'facebook', 'LB-V1DE00', BASE)
    expect(fb).toContain('🎬 من حضائر اللَّبنة: دار بطابق في صفاقس')
    expect(fb).toContain('صبّ السقف الأوّل')
    expect(fb).not.toContain('ملخّص القصّة.')
    expect(fb).toContain('👈 القصّة كاملة بالصور: https://www.allabina.site/ar/realisations/dar-sfax?utm_source=facebook')
    expect(fb).toContain('🎬 Sur les chantiers AL LABINA : Maison à étage à Sfax')
    expect(fb).toContain('#حضيرة')
    expect(sourcePath(withStory)).toBe('/ar/realisations/dar-sfax')
  })

  it('بلا قصّة منشورة: اسم المشروع و«ابدا مشروعك»؛ إنستغرام وتيك توك «الرابط في البروفيل»', () => {
    expect(sourcePath(noStory)).toBe('/ar/commencer')
    expect(generateBody(noStory, 'facebook', 'LB-V1DE00', BASE)).toContain('👈 ابدا مشروعك معانا: https://www.allabina.site/ar/commencer?utm_source=facebook')
    const ig = generateBody(noStory, 'instagram', 'LB-V1DE00', BASE)
    expect(ig).toContain('👈 ابدا مشروعك معانا: 🔗 الرابط في البروفيل')
    expect(ig).toContain('Lancez votre projet avec nous : 🔗 Lien dans la bio')
    expect(ig).not.toContain('Images illustratives')
  })

  it('القاعدة: الفيديو النهائي يجيب منشوراً؛ ينحّى ولّا يرجع خام ← اللي مازال ما تنشرش يتنحّى', () => {
    expect(VSQL).toContain("check (source_kind in ('story', 'model', 'video'))")
    expect(VSQL).toContain("check ((source_kind = 'video') = (video_media_id is not null))")
    expect(VSQL).toContain('create unique index if not exists social_posts_video_idx on social_posts (video_media_id) where video_media_id is not null;')
    expect(VSQL).toContain('create trigger site_media_social after insert or update of is_final, discarded_at on site_media')
    expect(VSQL).toContain("delete from social_posts where video_media_id = new.id and status in ('pending', 'scheduled');")
    // مرّة وحدة: اللي مازال ما تنشرش من «المونتاج والنشر»
    expect(VSQL).toContain('and not exists (select 1 from media_posts p where p.media_id = m.id)')
    expect(VSQL).toContain("'video_format'")
    expect(VSQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('النشر: فيسبوك فيديو، إنستغرام Reel MP4/MOV برك، والحاوية اللي تتحضّر تكمّل وحدها', () => {
    expect(PUBLISH).toContain("if (!instagramAccepts(video.mime)) return { status: 'manual', manual_reason: 'video_format' }")
    expect(PUBLISH).toContain('const res = await postFacebookVideo(link, body)')
    expect(PUBLISH).toContain('const container = await createInstagramReel(link, body)')
    expect(PUBLISH).toContain("return { status: 'pending', external_id: containerId }")
    expect(PUBLISH).toContain(".from('social_post_results').select('post_id').eq('channel', 'instagram').eq('status', 'pending')")
  })

  it('ما يتنشرش مرّتين: «المونتاج والنشر» و«المنشورات» يشوفو نفس الروابط', () => {
    // تنشر قبل من المونتاج: ناخذو رابطو
    expect(PUBLISH).toContain(".from('media_posts').select('url, external_id').eq('media_id', post.video.id).eq('network', channel).eq('status', 'done')")
    // تنشر من المنشورات (وحدو ولّا بيد): يتسجّل في المونتاج
    expect(PUBLISH).toContain("await syncMontage(post, channel, outcome, actorId)")
    expect(ACTIONS).toContain(".from('media_posts')")
    expect(MONTAGE).toContain('{t.social.fromMontage}')
  })

  it('الشاشة: الفيديو يتشاف في المعاينة ويتهبّط للنشر بيد، والروابط الموقّعة من lib/site-video برك', () => {
    expect(PAGE).toContain("import { videoDownloadLinks, videoLinks } from '@/lib/site-video'")
    expect(PAGE).toContain('<video src={videoSrc} controls preload="metadata" playsInline')
    expect(PAGE).toContain('⬇ {s.video}')
    expect(PAGE).not.toMatch(/createSignedUrl/)
    expect(ar.social.kinds.video).toBe('فيديو من الحضيرة')
    expect(fr.social.kinds.video).toBe('Vidéo de chantier')
    expect(ar.social.manual.video_format).toContain('MP4')
  })
})

/** الدفعة الثالثة (30/11/2026): «أي تقدّم في أي مشروع … أي شريك جديد … أي أرشيتكت … كيف أي بنك» */
describe('المنشورات: شريك جديد وتقدّم الأشغال', () => {
  const PSQL = read('supabase/migrations/20270226090000_publications_partners.sql')
  const partner = (trade: string, visible = true): PartnerSource => ({
    kind: 'partner',
    slug: 'frn-0012',
    trade,
    title_ar: 'مكتب النور',
    title_fr: 'مكتب النور',
    trade_ar: 'معماري',
    trade_fr: 'Architecte',
    place_ar: 'صفاقس',
    place_fr: 'Sfax',
    about: 'نصمّمو ديار عصرية بالبلّار. وعندنا خبرة عشرين عام.',
    visible,
  })
  const progress: ProgressSource = { kind: 'progress', slug: null, title_ar: 'منزل فردي في صفاقس', title_fr: 'Maison individuelle à Sfax', phase_ar: 'الأساسات', phase_fr: 'Fondations', date: '2026-11-28' }

  it('معماري: ترحيب بالنوع والولاية وأوّل جملة من تقديمو، والرابط لصفحتو (الاتّصال عبر اللَّبنة)', () => {
    const fb = generateBody(partner('architecte'), 'facebook', 'LB-PA0001', BASE)
    expect(fb).toContain('🏛️ معماري جديد معانا في اللَّبنة: مكتب النور')
    expect(fb).toContain('معماري · صفاقس')
    expect(fb).toContain('نصمّمو ديار عصرية بالبلّار.')
    expect(fb).not.toContain('عشرين عام')
    expect(fb).toContain('👈 شوف أعمالو وتواصل معاه عبر اللَّبنة: https://www.allabina.site/ar/partenaires/frn-0012?utm_source=facebook')
    expect(fb).toContain('🏛️ Un nouvel architecte rejoint AL LABINA : مكتب النور')
    expect(sourcePath(partner('architecte'))).toBe('/ar/partenaires/frn-0012')
  })

  it('بنك ومعماري داخلي ومزوّد: كلّ واحد بجملتو', () => {
    expect(generateBody(partner('banque'), 'facebook', 'LB-PA0001', BASE)).toContain('🏦 بنك شريك جديد في اللَّبنة')
    expect(generateBody(partner('banque'), 'facebook', 'LB-PA0001', BASE)).toContain('👈 تمويل مشروعك معاهم عبر اللَّبنة')
    expect(generateBody(partner('architecteinterieur'), 'instagram', 'LB-PA0001', BASE)).toContain('🛋️ معماري داخلي جديد معانا في اللَّبنة')
    expect(generateBody(partner('aluminium'), 'tiktok', 'LB-PA0001', BASE)).toContain('🤝 شريك جديد في اللَّبنة')
    // لا تليفون ولا إيميل متاع الشريك
    expect(generateBody(partner('materiaux'), 'facebook', 'LB-PA0001', BASE)).not.toMatch(/@|\+216|\b\d{8}\b/)
  })

  it('تقدّم الأشغال: النوع والولاية والمرحلة، بلا اسم المشروع ولا الحريف؛ بلا قصّة ← «ابدا مشروعك»', () => {
    const fb = generateBody(progress, 'facebook', 'LB-PR0001', BASE)
    expect(fb).toContain('🏗️ تقدّم الأشغال مع اللَّبنة: منزل فردي في صفاقس')
    expect(fb).toContain('المرحلة: الأساسات')
    expect(fb).toContain('Étape : Fondations')
    expect(fb).toContain('👈 ابدا مشروعك معانا: https://www.allabina.site/ar/commencer?utm_source=facebook')
    expect(sourcePath({ ...progress, slug: 'dar-sfax' })).toBe('/ar/realisations/dar-sfax')
  })

  it('القاعدة: شريك يولّي فعّال (موش «مثال») ← منشور؛ تقرير صودق عليه بتصاورو ← منشور', () => {
    expect(PSQL).toContain("check (source_kind in ('story', 'model', 'video', 'partner', 'progress'))")
    expect(PSQL).toContain("and new.company_name not like '%(مثال)'")
    expect(PSQL).toContain('create trigger suppliers_social after insert or update of status on suppliers')
    expect(PSQL).toContain("delete from social_posts where supplier_id = new.id and status in ('pending', 'scheduled');")
    expect(PSQL).toContain("exists (select 1 from site_media m where m.report_id = new.id and m.kind = 'photo' and m.discarded_at is null)")
    expect(PSQL).toContain('create trigger site_reports_social after update of status on site_reports')
    expect(PSQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('شريك موش ظاهر في الموقع: ما يتصادقش عليه وما يتنشرش', () => {
    expect(ACTIONS).toContain("if (post.source?.kind === 'partner' && !post.source.visible) redirect(withFlash(page(locale, 'review', post.id, n), 'err', 'social_partner_hidden'))")
    expect(PUBLISH).toContain("if (post.source.kind === 'partner' && !post.source.visible) return { status: 'failed', error: 'partner not visible on the site' }")
    expect(ar.err.social_partner_hidden).toContain('باك')
    expect(ar.social.kinds.partner).toBe('شريك جديد')
    expect(ar.social.kinds.progress).toBe('تقدّم الأشغال')
    expect(fr.social.kinds.progress).toBe('Avancement des travaux')
  })
})

/** «زيد الشركاء الموجودين توّا للمنشورات» (30/11/2026): الفعّالين قبل المشغّل */
describe('المنشورات: الشركاء الموجودين', () => {
  const BSQL = read('supabase/migrations/20270228090000_publications_partenaires_existants.sql')
  it('كلّ شريك فعّال (موش «مثال») ما عندوش منشور، مرّة وحدة، بترتيب دخولو', () => {
    expect(BSQL).toContain("insert into social_posts (source_kind, supplier_id, created_at)")
    expect(BSQL).toContain("where s.status = 'active'")
    expect(BSQL).toContain("and s.company_name not like '%(مثال)'")
    expect(BSQL).toContain('and not exists (select 1 from social_posts p where p.supplier_id = s.id)')
    expect(BSQL).toContain('row_number() over (order by s.created_at, s.id)')
    expect(BSQL).toContain('on conflict do nothing;')
    // بيانات برك
    expect(BSQL).not.toMatch(/create (or replace )?function|alter table|create trigger/i)
  })
})

/** «زيد التقارير القديمة متاع الحضيرة للمنشورات» (30/11/2026): المصادق عليها قبل المشغّل */
describe('المنشورات: التقارير القديمة', () => {
  const RSQL = read('supabase/migrations/20270302090000_publications_rapports_existants.sql')
  it('كلّ تقرير مصادق عليه فيه تصويرة موش منحّاة، مرّة وحدة، بترتيب نهارو', () => {
    expect(RSQL).toContain('insert into social_posts (source_kind, report_id, created_at)')
    expect(RSQL).toContain("where r.status = 'validated'")
    expect(RSQL).toContain("and exists (select 1 from site_media m where m.report_id = r.id and m.kind = 'photo' and m.discarded_at is null)")
    expect(RSQL).toContain('and not exists (select 1 from social_posts p where p.report_id = r.id)')
    expect(RSQL).toContain('row_number() over (order by r.report_date, r.created_at, r.id)')
    expect(RSQL).toContain('on conflict do nothing;')
    expect(RSQL).not.toMatch(/create (or replace )?function|alter table|create trigger/i)
  })
})

/** «زيد نماذج المساكن القديمة للمنشورات» (30/11/2026): المنشورة قبل الثلاث أيّام */
describe('المنشورات: النماذج القديمة', () => {
  const MSQL = read('supabase/migrations/20270303090000_publications_modeles_existants.sql')
  it('كلّ نموذج منشور ما عندوش منشور، مرّة وحدة، بترتيب نشرو', () => {
    expect(MSQL).toContain('insert into social_posts (source_kind, model_id, created_at)')
    expect(MSQL).toContain("where h.status = 'published'")
    expect(MSQL).toContain('and not exists (select 1 from social_posts p where p.model_id = h.id)')
    expect(MSQL).toContain('row_number() over (order by h.published_at nulls first, h.created_at, h.id)')
    expect(MSQL).toContain('on conflict do nothing;')
    expect(MSQL).not.toMatch(/create (or replace )?function|alter table|create trigger/i)
  })
})

/** «زيد الفيديوات القديمة متاع المونتاج للمنشورات» (30/11/2026) */
describe('المنشورات: الفيديوات القديمة', () => {
  const VSQL = read('supabase/migrations/20270304090000_publications_videos_existantes.sql')
  it('كلّ فيديو نهائي موش منحّى ما عندوش منشور، حتّى اللي تنشر في شبكة من المونتاج، مرّة وحدة', () => {
    expect(VSQL).toContain('insert into social_posts (source_kind, video_media_id, created_at)')
    expect(VSQL).toContain('where m.is_final')
    expect(VSQL).toContain('and m.discarded_at is null')
    expect(VSQL).toContain('and not exists (select 1 from social_posts p where p.video_media_id = m.id)')
    expect(VSQL).not.toContain('media_posts q')
    expect(VSQL).toContain('row_number() over (order by m.created_at, m.id)')
    expect(VSQL).toContain('on conflict do nothing;')
    expect(VSQL).not.toMatch(/create (or replace )?function|alter table|create trigger/i)
  })

  it('شبكة تنشر فيها الفيديو قبل من المونتاج: رابطها، قبل تيك توك وقبل ربط Meta — ما يتعاودش', () => {
    const fn = PUBLISH.slice(PUBLISH.indexOf('async function publishChannel('))
    const earlier = fn.indexOf(".from('media_posts').select('url, external_id').eq('media_id', post.video.id).eq('network', channel).eq('status', 'done')")
    expect(earlier).toBeGreaterThan(0)
    expect(earlier).toBeLessThan(fn.indexOf("if (channel === 'tiktok') return { status: 'manual', manual_reason: 'tiktok_manual' }"))
    expect(earlier).toBeLessThan(fn.indexOf("if (!connected) return { status: 'manual', manual_reason: 'no_account' }"))
    // مرّة وحدة برك في الملفّ
    expect(PUBLISH.split(".from('media_posts').select('url, external_id')").length - 1).toBe(1)
  })
})

describe('صفحة المنشورات أخفّ (03/12/2026، «صغّر صفحة المنشورات»)', () => {
  const QUERIES = read('lib/social-queries.ts')
  const EDITOR = read('components/SocialTextEditor.tsx')
  const CSS = read('app/globals.css')

  it('عشرة في الصفحة، والرقم من العنوان محمي', () => {
    expect(PAGE_SIZE).toBe(10)
    expect(pageCount(0)).toBe(1)
    expect(pageCount(10)).toBe(1)
    expect(pageCount(11)).toBe(2)
    expect(pageCount(35)).toBe(4)
    for (const bad of [undefined, '', 'abc', '0', '-2', '1.5', '99999']) expect(toPage(bad)).toBe(1)
    expect(toPage('3')).toBe(3)
  })

  it('القاعدة تقرا الصفحة برك، بترتيب ثابت', () => {
    expect(QUERIES).toContain('.range(from, from + PAGE_SIZE - 1)')
    expect(QUERIES).toContain(".order('id', { ascending: true })")
    expect(QUERIES).not.toContain('.limit(60)')
    expect(PAGE).toContain("getSocialPosts(TAB_STATUSES[tab], tab === 'review', pageNo)")
  })

  it('«العشرة اللي قبل / اللي بعد»، والصفحة الفارغة ترجع للأخيرة', () => {
    expect(PAGE).toContain('<nav id="social-pages" aria-label={s.pager.label}')
    expect(PAGE).toContain("if (tab !== 'accounts' && posts.length === 0 && pageNo > pages) {")
    for (const d of [ar, fr]) for (const k of ['label', 'page', 'of', 'prev', 'next'] as const) expect(d.social.pager[k], k).toBeTruthy()
  })

  it('كلّ استمارة ترجّع لنفس الصفحة', () => {
    // 6: «ثبّت في إنستغرام» (18/12/2026)
    expect(PAGE.match(/\{pageField\}/g)).toHaveLength(6)
    expect(PAGE).toContain("...(pageNo > 1 ? { page: String(pageNo) } : {})")
    expect(ACTIONS).toContain("const pageNo = (form: FormData): number => toPage(str(form, 'page'))")
    expect(ACTIONS).toContain("${n > 1 ? `&page=${n}` : ''}")
    // للتبويب الآخر (الطابور بعد المصادقة): الصفحة الأولى؛ «عاود» يقعد في نفس الصفحة (النشر ورا الجواب، السرعة 6)
    expect(ACTIONS).toContain("redirect(withFlash(page(locale, 'queue', post.id), 'ok', 'social_publishing'))")
    expect(ACTIONS).toContain("redirect(withFlash(page(locale, 'queue', post.id, n), 'ok', 'social_publishing'))")
  })

  it('الكلمات الطويلة اللي تتعاود ثلاث مرّات في كلّ منشور: اسم قصير، نفس الشكل', () => {
    expect(PAGE).toContain('<span className="social-chip">')
    expect(EDITOR).toContain('className="social-save"')
    expect(EDITOR).toContain('className="social-text"')
    expect(CSS).toContain('.social-text {\n    @apply w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-[13px] leading-6 text-ink focus:border-brand focus:outline-none;')
    expect(CSS).toContain('.social-chip {\n    @apply inline-flex min-h-8 items-center gap-1 rounded-full border border-line-strong bg-surface px-3 text-xs font-semibold text-muted transition peer-checked:')
    expect(CSS).toContain('.social-save {\n    @apply min-h-8 rounded-lg border border-line-strong px-3 font-semibold text-ink transition')
  })
})
