/**
 * المونتاج والنشر — صاحب المشروع (25/11/2026): «شوف الصور اللي تجينا من عند أي واحد عطيناه الأوبسيون بتاع التصوير،
 * دونك احنا نمنجوها ونرجعوها سكس ستوري … على الفيسبوك وعلى الانستغرام وعلى التيك توك … ما فما حتى واحد ينشر
 * … إلا اللي مش نعطيوه البوبليكاسيون»، ثمّ «صور كل مشروع … تجي تبع المشروع هذاك».
 *
 * دوال صافية (بلا قاعدة): الشبكات، رابط المنشور، والخام اللي يستنّى الفرز. المنصّة ما تنشرش وحدها على الشبكات
 * (يلزم حسابات «بزنس» للشركة وموافقة Meta وTikTok): المسؤول ينشر من تليفونو ويحطّ الرابط.
 */

export const NETWORKS = ['facebook', 'instagram', 'tiktok'] as const
export type Network = (typeof NETWORKS)[number]
export const isNetwork = (v: string): v is Network => (NETWORKS as readonly string[]).includes(v)

/** نطاقات كلّ شبكة: رابط منشور فيسبوك يجي من فيسبوك، موش من موقع آخر */
const HOSTS: Record<Network, RegExp> = {
  facebook: /(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i,
  instagram: /(^|\.)instagram\.com$/i,
  tiktok: /(^|\.)tiktok\.com$/i,
}

/** رابط المنشور كما يُقبل: https، بلا فراغ، من نطاق الشبكة المختارة، بين 14 و300 حرف (نفس قيد القاعدة) */
export function postUrlOk(network: Network, url: string): boolean {
  if (url.length < 14 || url.length > 300 || /\s/.test(url) || !url.startsWith('https://')) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && HOSTS[network].test(parsed.hostname) && !parsed.username && !parsed.password
  } catch {
    return false
  }
}

export type MontageMediaFlags = { report_id: string | null; in_story: boolean; discarded_at: string | null; is_final: boolean }

/**
 * يستنّى الفرز: بعثو فريق القصّة (موش صورة تقرير اليوم)، مازال ما دخلش القصّة، ما تنحّاش، وموش فيديو نهائي.
 * صور تقارير اليوم تبان في الخام زادة، أمّا ما تتحسبش «جديدة»: هي جات مع التقرير.
 */
export const toSort = (m: MontageMediaFlags): boolean => m.report_id === null && !m.in_story && m.discarded_at === null && !m.is_final

/** في أيّ قسم تبان: الفيديو النهائي، في القصّة، المنحّاة، ولّا الخام */
export function sectionOf(m: MontageMediaFlags): 'final' | 'story' | 'discarded' | 'raw' {
  if (m.is_final) return 'final'
  if (m.discarded_at !== null) return 'discarded'
  if (m.in_story) return 'story'
  return 'raw'
}
