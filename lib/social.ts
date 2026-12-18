/**
 * المنشورات على فيسبوك وإنستغرام وتيك توك (30/11/2026، سيف: «كيما في مزاد … أي حاجة تهبط تجيني هوني نشوف شنو
 * فما انونسي للسوشيال ميديا، وانا نبرو فيها ولا نصلح فيها ولا نزيدها ولا نمنجلها»).
 *
 * هنا الحاجات الصافية (بلا قاعدة): النصّ المولَّد لكلّ شبكة، الرابط المتتبَّع، الوقت المبرمج بتوقيت تونس، وحالة
 * المنشور من نتائج شبكاتو. النصّ بالعربي ثمّ بالفرنسي، بلا ذكاء اصطناعي: قالب ثابت حسب المصدر.
 * فيسبوك ياخو الرابط كامل؛ إنستغرام وتيك توك الرابط ما يتنقرش فيهم، فيقولو «الرابط في البروفيل».
 */

export const CHANNELS = ['facebook', 'instagram', 'tiktok'] as const
export type Channel = (typeof CHANNELS)[number]
export const isChannel = (v: string): v is Channel => (CHANNELS as readonly string[]).includes(v)

export const BODY_MIN = 10
/** حدّ إنستغرام وتيك توك؛ فيسبوك أوسع، نفس الحدّ للكلّ */
export const BODY_MAX = 2200
/** إنستغرام: عشر صور في المنشور على الأكثر؛ فيسبوك: نوريو أربعة */
export const MAX_PHOTOS: Record<Channel, number> = { facebook: 4, instagram: 10, tiktok: 10 }

export const POST_STATUSES = ['pending', 'scheduled', 'publishing', 'published', 'partial', 'refused'] as const
export type PostStatus = (typeof POST_STATUSES)[number]
export type ResultStatus = 'pending' | 'done' | 'failed' | 'manual'
export type ManualReason = 'no_account' | 'no_instagram' | 'tiktok_manual' | 'no_photo' | 'video_format'

/** التبويبات: «للمصادقة»، «الطابور» (مبرمج ولّا يستنّى يد)، «منشورة»، «مرفوضة»، «الحسابات» */
export const TABS = ['review', 'queue', 'published', 'refused', 'accounts'] as const
export type Tab = (typeof TABS)[number]
export const isTab = (v: string | undefined): v is Tab => !!v && (TABS as readonly string[]).includes(v)
export const TAB_STATUSES: Record<Exclude<Tab, 'accounts'>, PostStatus[]> = {
  review: ['pending'],
  queue: ['scheduled', 'publishing', 'partial'],
  published: ['published'],
  refused: ['refused'],
}

/**
 * عشرة منشورات في الصفحة (03/12/2026، صاحب المشروع: «صغّر صفحة المنشورات»): كلّ منشور فيه ثلاث معاينات بصورها
 * ونصّها، فـ35 منشور كانو 1.1 ميغا و105 خانة نصّ و172 تصويرة في ضربة.
 */
export const PAGE_SIZE = 10
/** رقم الصفحة من العنوان ولّا الاستمارة: 1 كان موش رقم صحيح */
export const toPage = (v: unknown): number => {
  const n = Number(v)
  return Number.isInteger(n) && n >= 1 && n <= 9999 ? n : 1
}
export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / PAGE_SIZE))

export type StorySource = {
  kind: 'story'
  slug: string
  title_ar: string
  title_fr: string
  summary_ar: string | null
  summary_fr: string | null
}
export type ModelSource = {
  kind: 'model'
  slug: string
  title_ar: string
  title_fr: string
  summary_ar: string | null
  summary_fr: string | null
  area_m2: number
  bedrooms: number | null
  floors: number
}
/**
 * الفيديو النهائي متاع المونتاج (الدفعة الثانية، 30/11/2026): مشروعو، وقصّتو كان تنشرت (عنوانها وملخّصها ورابطها)؛
 * بلا قصّة منشورة: اسم المشروع، والرابط «ابدا مشروعك».
 */
export type VideoSource = {
  kind: 'video'
  /** رمز قصّة النجاح المنشورة، ولّا null */
  slug: string | null
  title_ar: string
  title_fr: string
  summary_ar: string | null
  summary_fr: string | null
  /** التعليق اللي تكتب مع الفيديو في المونتاج */
  caption: string | null
}
/**
 * شريك جديد (الدفعة الثالثة، 30/11/2026: «أي شريك جديد … أي أرشيتكت جديد … كيف أي بنك»): اسم الشركة، نوعها، ولايتها،
 * وجملتها. الاتّصال ديما عبر اللَّبنة: لا تليفون ولا إيميل متاع الشريك في المنشور، الرابط لصفحتو في الموقع.
 */
export type PartnerSource = {
  kind: 'partner'
  /** رمز صفحة الشريك (frn-0012) */
  slug: string
  /** نوع الحساب: architecte، architecteinterieur، banque، ولّا مزوّد بصنفو */
  trade: string
  title_ar: string
  title_fr: string
  trade_ar: string
  trade_fr: string
  place_ar: string | null
  place_fr: string | null
  /** جملتو القصيرة (tagline) ولّا أوّل تقديمو */
  about: string | null
  /** ظاهر في الموقع توّا (فعّال وعندو باك يخدم): صفحتو وتصاويرو يتحلّو للناس */
  visible: boolean
}
/**
 * تقدّم الأشغال (الدفعة الثالثة): تقرير يومي صودق عليه بتصاويرو. بلا اسم المشروع ولا الحريف (ينجّم يكون فيه اسم
 * الحريف): نوع الأشغال والولاية والمرحلة. الرابط للقصّة كان تنشرت، وإلّا «ابدا مشروعك».
 */
export type ProgressSource = {
  kind: 'progress'
  slug: string | null
  title_ar: string
  title_fr: string
  phase_ar: string | null
  phase_fr: string | null
  /** تاريخ التقرير (YYYY-MM-DD) */
  date: string
}
export type SocialSource = StorySource | ModelSource | VideoSource | PartnerSource | ProgressSource

/** صفحة المصدر في الموقع (بالعربي: الواجهة الأولى للموقع). فيديو ولّا تقدّم بلا قصّة منشورة ← «ابدا مشروعك» */
export function sourcePath(source: SocialSource): string {
  if (source.kind === 'model') return `/ar/modeles/${source.slug}`
  if (source.kind === 'partner') return `/ar/partenaires/${source.slug}`
  if ((source.kind === 'video' || source.kind === 'progress') && !source.slug) return '/ar/commencer'
  return `/ar/realisations/${source.slug}`
}

/** الرابط بعلامات التتبّع: نعرفو قدّاش جاب كلّ منشور من زيارة */
export function trackedUrl(base: string, path: string, channel: Channel, ref: string): string {
  const q = new URLSearchParams({ utm_source: channel, utm_medium: 'social', utm_campaign: ref.toLowerCase() })
  return `${base.replace(/\/+$/, '')}${path}?${q.toString()}`
}

const HASHTAGS: Record<SocialSource['kind'], string> = {
  story: '#اللبنة #بناء #دار #تونس #AlLabina #construction #maison #Tunisie',
  model: '#اللبنة #نماذج_مساكن #دار #فيلا #تونس #AlLabina #maison #villa #architecture #Tunisie',
  video: '#اللبنة #بناء #حضيرة #دار #تونس #AlLabina #chantier #construction #Tunisie',
  partner: '#اللبنة #شركاء_اللبنة #بناء #تونس #AlLabina #partenaires #construction #Tunisie',
  progress: '#اللبنة #تقدّم_الأشغال #حضيرة #بناء #تونس #AlLabina #chantier #construction #Tunisie',
}

/** أوّل جملة من نصّ طويل (تقديم الشريك): 220 حرف على الأكثر */
function firstSentence(text: string | null): string {
  const t = clean(text).replace(/\s+/g, ' ')
  if (!t) return ''
  const cut = t.split(/(?<=[.!؟?])\s/)[0] ?? t
  return cut.length > 220 ? `${cut.slice(0, 217).trimEnd()}…` : cut
}

const clean = (s: string | null | undefined): string => (s ?? '').replace(/\s+\n/g, '\n').trim()
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many)

/**
 * النصّ المولَّد لشبكة: العربي ثمّ الفرنسي، والرابط (فيسبوك) ولّا «الرابط في البروفيل» (إنستغرام وتيك توك)،
 * والمرجع في الآخر باش نلقاو المنشور. ما يفوتش 2200 حرف.
 */
export function generateBody(source: SocialSource, channel: Channel, ref: string, base: string): string {
  const url = trackedUrl(base, sourcePath(source), channel, ref)
  const linkAr = channel === 'facebook' ? url : '🔗 الرابط في البروفيل'
  const linkFr = channel === 'facebook' ? '' : '🔗 Lien dans la bio'
  const lines: string[] = []
  if (source.kind === 'story') {
    lines.push(`✨ قصّة نجاح مع اللَّبنة: ${source.title_ar}`)
    if (clean(source.summary_ar)) lines.push(clean(source.summary_ar))
    lines.push(`👈 الصور والتفاصيل: ${linkAr}`)
    lines.push('')
    lines.push(`✨ Une réussite AL LABINA : ${source.title_fr}`)
    if (clean(source.summary_fr)) lines.push(clean(source.summary_fr))
    lines.push(channel === 'facebook' ? '👉 Photos et détails : lien ci-dessus' : `👉 Photos et détails : ${linkFr}`)
  } else if (source.kind === 'partner') {
    // معماري، بنك، ولّا شريك: الترحيب بالنوع، الولاية، جملتو، والرابط لصفحتو (الاتّصال عبر اللَّبنة)
    const head: Record<string, [string, string]> = {
      architecte: ['🏛️ معماري جديد معانا في اللَّبنة', '🏛️ Un nouvel architecte rejoint AL LABINA'],
      architecteinterieur: ['🛋️ معماري داخلي جديد معانا في اللَّبنة', '🛋️ Un nouvel architecte d’intérieur rejoint AL LABINA'],
      banque: ['🏦 بنك شريك جديد في اللَّبنة', '🏦 Une nouvelle banque partenaire d’AL LABINA'],
    }
    const [ar, frHead] = head[source.trade] ?? ['🤝 شريك جديد في اللَّبنة', '🤝 Un nouveau partenaire rejoint AL LABINA']
    const facts = (trade: string, place: string | null) => [trade, place].filter(Boolean).join(' · ')
    const cta = source.trade === 'banque' ? ['👈 تمويل مشروعك معاهم عبر اللَّبنة', '👉 Financez votre projet avec eux via AL LABINA'] : ['👈 شوف أعمالو وتواصل معاه عبر اللَّبنة', '👉 Découvrez son travail et contactez-le via AL LABINA']
    lines.push(`${ar}: ${source.title_ar}`)
    lines.push(facts(source.trade_ar, source.place_ar))
    const about = firstSentence(source.about)
    if (about) lines.push(about)
    lines.push(`${cta[0]}: ${linkAr}`)
    lines.push('')
    lines.push(`${frHead} : ${source.title_fr}`)
    lines.push(facts(source.trade_fr, source.place_fr))
    lines.push(channel === 'facebook' ? `${cta[1]} : lien ci-dessus` : `${cta[1]} : ${linkFr}`)
  } else if (source.kind === 'progress') {
    // بلا اسم المشروع ولا الحريف: النوع والولاية والمرحلة
    lines.push(`🏗️ تقدّم الأشغال مع اللَّبنة: ${source.title_ar}`)
    if (source.phase_ar) lines.push(`المرحلة: ${source.phase_ar}`)
    lines.push(`${source.slug ? '👈 القصّة كاملة بالصور' : '👈 ابدا مشروعك معانا'}: ${linkAr}`)
    lines.push('')
    lines.push(`🏗️ Avancement des travaux AL LABINA : ${source.title_fr}`)
    if (source.phase_fr) lines.push(`Étape : ${source.phase_fr}`)
    const ctaFr = source.slug ? '👉 L’histoire complète en photos' : '👉 Lancez votre projet avec nous'
    lines.push(channel === 'facebook' ? `${ctaFr} : lien ci-dessus` : `${ctaFr} : ${linkFr}`)
  } else if (source.kind === 'video') {
    // من الحضيرة: التعليق متاع المونتاج (ولّا ملخّص القصّة)، ثمّ القصّة كاملة ولّا «ابدا مشروعك»
    const story = Boolean(source.slug)
    lines.push(`🎬 من حضائر اللَّبنة: ${source.title_ar}`)
    const textAr = clean(source.caption) || clean(source.summary_ar)
    if (textAr) lines.push(textAr)
    lines.push(`${story ? '👈 القصّة كاملة بالصور' : '👈 ابدا مشروعك معانا'}: ${linkAr}`)
    lines.push('')
    lines.push(`🎬 Sur les chantiers AL LABINA : ${source.title_fr}`)
    if (clean(source.summary_fr)) lines.push(clean(source.summary_fr))
    const ctaFr = story ? '👉 L’histoire complète en photos' : '👉 Lancez votre projet avec nous'
    lines.push(channel === 'facebook' ? `${ctaFr} : lien ci-dessus` : `${ctaFr} : ${linkFr}`)
  } else {
    const rooms = source.bedrooms ?? 0
    const factsAr = [`${source.area_m2} م²`, rooms ? `${rooms} ${plural(rooms, 'غرفة', 'غرف')}` : '', `${source.floors} ${plural(source.floors, 'طابق', 'طوابق')}`].filter(Boolean).join(' · ')
    const factsFr = [`${source.area_m2} m²`, rooms ? `${rooms} ${plural(rooms, 'chambre', 'chambres')}` : '', `${source.floors} ${plural(source.floors, 'niveau', 'niveaux')}`].filter(Boolean).join(' · ')
    lines.push(`🏡 نموذج مسكن: ${source.title_ar}`)
    lines.push(factsAr)
    if (clean(source.summary_ar)) lines.push(clean(source.summary_ar))
    lines.push(`👈 الواجهة والمخطّطات واحسب كلفتو: ${linkAr}`)
    lines.push('')
    lines.push(`🏡 Modèle de maison : ${source.title_fr}`)
    lines.push(factsFr)
    if (clean(source.summary_fr)) lines.push(clean(source.summary_fr))
    lines.push(channel === 'facebook' ? '👉 Façade, plans et coût : lien ci-dessus' : `👉 Façade, plans et coût : ${linkFr}`)
    lines.push('')
    // الصور مولَّدة بالذكاء الاصطناعي: نقولوها، كيما في الموقع
    lines.push('ℹ️ صور توضيحية · Images illustratives')
  }
  lines.push('')
  lines.push(HASHTAGS[source.kind])
  lines.push(ref)
  return lines.join('\n').slice(0, BODY_MAX)
}

/** نصّ مكتوب بيد: بين 10 و2200 حرف */
export function bodyOk(text: string): boolean {
  const n = text.trim().length
  return n >= BODY_MIN && n <= BODY_MAX
}

/**
 * «برمج»: حقل datetime-local («2026-12-01T09:30») مكتوب بتوقيت تونس (+01:00، بلا توقيت صيفي) ← وقت مطلق.
 * فارغ ← توّا. غالط ولّا فات ← null.
 */
export function parseSchedule(value: string, now: Date = new Date()): { ok: true; at: Date | null } | { ok: false } {
  const v = value.trim()
  if (!v) return { ok: true, at: null }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return { ok: false }
  const at = new Date(`${v}:00+01:00`)
  if (Number.isNaN(at.getTime())) return { ok: false }
  // دقيقة وإلّا فات: «توّا»
  if (at.getTime() <= now.getTime() + 60_000) return { ok: true, at: null }
  return { ok: true, at }
}

/** وقت مطلق ← «2026-12-01T09:30» بتوقيت تونس (لحقل datetime-local) */
export function toTunisLocal(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 60 * 60_000)
  return d.toISOString().slice(0, 16)
}

/** حالة المنشور من نتائج شبكاتو: الكلّ تنشر ← «منشور»؛ وإلّا (يد ولّا غلطة) ← «ناقص» */
export function statusFromResults(results: readonly { status: ResultStatus }[]): 'published' | 'partial' {
  return results.length > 0 && results.every((r) => r.status === 'done') ? 'published' : 'partial'
}

/** رابط منشور كتبو واحد بيدو: لازم يكون من الشبكة متاعو */
export function postUrlOk(channel: Channel, url: string): boolean {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return false
  }
  if (u.protocol !== 'https:') return false
  const host = u.hostname.replace(/^www\.|^m\.|^web\./, '')
  if (channel === 'facebook') return host === 'facebook.com' || host === 'fb.com' || host === 'fb.watch'
  if (channel === 'instagram') return host === 'instagram.com'
  return host === 'tiktok.com' || host.endsWith('.tiktok.com')
}

// ── إنستغرام: «فشل» والمنشور طالع (18/12/2026) ──
//
// سيف: «the instagram dont post». في الحقيقة المنشورات طالعة في allabina11، أما إنستغرام رجّع وقت النشر
// «Application request limit reached» (4/2207051: حسبو سبام بعد ستّة منشورات في خمس دقايق نهار 02/12)، والموقع
// سجّل «فشل». توّا: بعد كلّ غلطة نفتّشو في آخر منشورات الحساب بالنصّ؛ والقدم يتصلّحو بزرّ «ثبّت في إنستغرام».

/** مفتاح مقارنة النصّ: إنستغرام يرجّع النصّ كيما هو، أما نقارنو بلا فراغات ولا أسطر، وأوّل 80 حرف برك */
export function captionKey(text: string | null | undefined): string {
  return (text ?? '').normalize('NFC').replace(/\s+/g, '').toLowerCase().slice(0, 80)
}

/**
 * منشور إنستغرام اللي يطابق نصّنا، تنشر في الوقت المعقول: من `from` (دقيقتين قبل، الساعات ما تتطابقش ديما) لـ`to`.
 * `taken`: منشورات تعطات لنتيجة أخرى — كلّ منشور يتحسب مرّة برك.
 */
export function matchInstagramPost<T extends { id: string; caption?: string; timestamp?: string }>(
  body: string,
  media: readonly T[],
  window: { from: Date; to: Date },
  taken: ReadonlySet<string> = new Set(),
): T | null {
  const key = captionKey(body)
  if (key.length < 20) return null
  const from = window.from.getTime() - 2 * 60_000
  const to = window.to.getTime()
  const inWindow = media.filter((m) => {
    const at = m.timestamp ? Date.parse(m.timestamp) : NaN
    return !taken.has(m.id) && Number.isFinite(at) && at >= from && at <= to
  })
  const exact = inWindow.find((m) => captionKey(m.caption) === key)
  if (exact) return exact
  // القالب تبدّل شوية من بعد (منشورات قديمة): أوّل 40 حرف (العنوان)، كان منشور واحد برك في الوقت هذاك
  const near = inWindow.filter((m) => captionKey(m.caption).slice(0, 40) === key.slice(0, 40))
  return near.length === 1 ? near[0] : null
}

/** سبب غلطة إنستغرام اللي نعرفوه، باش يتكتب بالعربي (والنصّ متاع Meta يقعد تحتو صغير) */
export type InstagramErrorKind = 'spam' | 'daily' | 'token' | 'processing'
export function instagramErrorKind(error: string | null | undefined): InstagramErrorKind | null {
  const e = error ?? ''
  if (/^4\/2207051\b/.test(e) || /^4 · /.test(e) || /Application request limit reached/i.test(e)) return 'spam'
  if (/^9\/2207042\b/.test(e) || /^9 · /.test(e)) return 'daily'
  if (/^190\b/.test(e) || /access token|session has expired/i.test(e)) return 'token'
  if (/instagram still processing/i.test(e)) return 'processing'
  return null
}

/** نصف ساعة على الأقلّ بين منشور إنستغرام والآخر (باش ما يحسبوش سبام) */
export const IG_GAP_MINUTES = 30
export function instagramSlotAt(lastActivity: string | null | undefined): Date | null {
  if (!lastActivity) return null
  const at = Date.parse(lastActivity)
  return Number.isFinite(at) ? new Date(at + IG_GAP_MINUTES * 60_000) : null
}
export const instagramSlotFree = (lastActivity: string | null | undefined, now: Date = new Date()): boolean => {
  const slot = instagramSlotAt(lastActivity)
  return !slot || slot.getTime() <= now.getTime()
}
