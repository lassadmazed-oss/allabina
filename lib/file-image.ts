/**
 * صورة من /api/files بالمقاس اللي تتعرض بيه (السرعة، 25/11/2026).
 *
 * الصور تتخزّن كيما رفعوها (1200 بيكسل، قرابة 100 كيلو)، وأغلبها يتعرض صغير: شعار 56 بيكسل، بطاقة 300.
 * الخادم يصغّرها مرّة (?w=…، webp)، والـCDN يحفظ النسخة الصغيرة (lib/cdn-cache.ts). المتصفّح ياخو المقاس اللي
 * يلزمو من srcSet حسب الشاشة. الصورة الأصلية تقعد على نفس الرابط بلا ?w (للفتح كاملة).
 *
 * المقاسات محدودة (IMAGE_WIDTHS): حتّى واحد ما ينجّم يخدّم الخادم بمقاسات على كيفو.
 */

export const IMAGE_WIDTHS = [160, 320, 640, 960, 1280] as const
export type ImageWidth = (typeof IMAGE_WIDTHS)[number]

export function isImageWidth(value: number): value is ImageWidth {
  return (IMAGE_WIDTHS as readonly number[]).includes(value)
}

/**
 * - thumb: شعار ولّا صورة صغيرة (حتّى 80 بيكسل)
 * - small: صورة صغيرة في قائمة (حتّى 160 بيكسل)
 * - card: بطاقة في شبكة (ثلث الشاشة على الحاسوب، الشاشة كاملة على التليفون)
 * - half: نصّ الشاشة على الحاسوب
 * - wide: الشاشة كاملة
 */
const PRESETS = {
  thumb: { src: 160, set: [] as ImageWidth[], sizes: undefined },
  small: { src: 320, set: [] as ImageWidth[], sizes: undefined },
  card: { src: 640, set: [320, 640, 960] as ImageWidth[], sizes: '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw' },
  half: { src: 960, set: [640, 960, 1280] as ImageWidth[], sizes: '(min-width: 1024px) 50vw, 100vw' },
  wide: { src: 1280, set: [640, 960, 1280] as ImageWidth[], sizes: '(min-width: 1280px) 1200px, 100vw' },
} satisfies Record<string, { src: ImageWidth; set: ImageWidth[]; sizes: string | undefined }>

export type ImagePreset = keyof typeof PRESETS

/** نفس الرابط بالمقاس — كان موش من /api/files يرجع كيما هو */
export function sizedFile(url: string, width: ImageWidth): string {
  if (!url.startsWith('/api/files/')) return url
  return `${url}${url.includes('?') ? '&' : '?'}w=${width}`
}

/** src وsrcSet وsizes لصورة <img>. `sizes`: كان الصورة تتعرض بعرض آخر من متاع المقاس (صورة حذا النصّ…) */
export function fileImage(url: string, preset: ImagePreset, sizes?: string): { src: string; srcSet?: string; sizes?: string } {
  const p = PRESETS[preset]
  if (!url.startsWith('/api/files/')) return { src: url }
  return {
    src: sizedFile(url, p.src),
    ...(p.set.length ? { srcSet: p.set.map((w) => `${sizedFile(url, w)} ${w}w`).join(', '), sizes: sizes ?? p.sizes } : {}),
  }
}
